// VortexCut Studio — audio scheduling engine (Web Audio API)
import type { Clip, MediaAsset, Track, VoiceFxType } from './types'
import { gainAt } from './utils'
import { getAudioContext } from './procedural'

interface ActiveSource {
  src: AudioBufferSourceNode
  gain: GainNode
  clip: Clip
  stopAt: number // ctx time
  fxDispose: () => void
  duck?: { a: number; b: number }[] // timeline spans where music ducks under voice
}

/** Music volume multiplier at timeline time t (1 = normal, ~0.2 under voice). */
function duckLevel(spans: { a: number; b: number }[] | undefined, t: number): number {
  if (!spans?.length) return 1
  let level = 1
  for (const s of spans) {
    if (t >= s.a - 0.28 && t <= s.b + 0.28) {
      const inD = Math.min(1, Math.max(0, (t - (s.a - 0.28)) / 0.28))
      const outD = Math.min(1, Math.max(0, (s.b + 0.28 - t) / 0.28))
      level = Math.min(level, 1 - 0.78 * Math.min(inD, outD))
    }
  }
  return level
}

interface FxChain {
  input: AudioNode
  output: AudioNode
  dispose: () => void
  rate?: number // playbackRate multiplier (pitch shift)
}

/**
 * Build a per-clip voice-FX node chain. Returns null for 'none' (dry path).
 * Sources created here are started at `when` and stopped at `stopAt`.
 */
function buildVoiceFx(ctx: AudioContext, type: VoiceFxType, when: number, stopAt: number): FxChain | null {
  if (type === 'none') return null
  const sources: AudioScheduledSourceNode[] = []
  const dispose = () => {
    for (const n of sources) {
      try { n.stop() } catch { /* noop */ }
      try { n.disconnect() } catch { /* noop */ }
    }
  }
  const gainNode = () => ctx.createGain()

  switch (type) {
    case 'chipmunk': {
      // pitch up via playbackRate + bright high-shelf
      const hs = ctx.createBiquadFilter()
      hs.type = 'highshelf'
      hs.frequency.value = 2200
      hs.gain.value = 3
      return { input: hs, output: hs, dispose, rate: 1.32 }
    }
    case 'deep': {
      // pitch down + warm low-shelf
      const ls = ctx.createBiquadFilter()
      ls.type = 'lowshelf'
      ls.frequency.value = 320
      ls.gain.value = 4.5
      return { input: ls, output: ls, dispose, rate: 0.8 }
    }
    case 'robot': {
      // ring modulator: square LFO modulates a gain node's gain (±1)
      const ring = gainNode()
      ring.gain.value = 0
      const osc = ctx.createOscillator()
      osc.type = 'square'
      osc.frequency.value = 46
      const depth = gainNode()
      depth.gain.value = 1
      osc.connect(depth)
      depth.connect(ring.gain)
      osc.start(when)
      osc.stop(stopAt + 0.15)
      sources.push(osc)
      return { input: ring, output: ring, dispose }
    }
    case 'echo': {
      const input = gainNode()
      const out = gainNode()
      const delay = ctx.createDelay(1.2)
      delay.delayTime.value = 0.27
      const fb = gainNode()
      fb.gain.value = 0.34
      const wet = gainNode()
      wet.gain.value = 0.4
      const dry = gainNode()
      dry.gain.value = 1
      input.connect(dry); dry.connect(out)
      input.connect(delay); delay.connect(wet); wet.connect(out)
      delay.connect(fb); fb.connect(delay)
      return { input, output: out, dispose }
    }
    case 'radio': {
      // narrow AM band
      const hp = ctx.createBiquadFilter()
      hp.type = 'highpass'; hp.frequency.value = 480
      const lp = ctx.createBiquadFilter()
      lp.type = 'lowpass'; lp.frequency.value = 3100
      const peak = ctx.createBiquadFilter()
      peak.type = 'peaking'; peak.frequency.value = 1400; peak.gain.value = 5; peak.Q.value = 1.2
      hp.connect(lp); lp.connect(peak)
      return { input: hp, output: peak, dispose }
    }
    case 'stadium': {
      // double delay reverb-ish tail
      const input = gainNode()
      const out = gainNode()
      const wet = gainNode()
      wet.gain.value = 0.5
      const lp = ctx.createBiquadFilter()
      lp.type = 'lowpass'; lp.frequency.value = 4000
      const d1 = ctx.createDelay(1.5); d1.delayTime.value = 0.19
      const d2 = ctx.createDelay(1.5); d2.delayTime.value = 0.37
      const fb = gainNode(); fb.gain.value = 0.42
      const dry = gainNode(); dry.gain.value = 1
      input.connect(dry); dry.connect(out)
      input.connect(d1); input.connect(d2)
      d1.connect(lp); d2.connect(lp); lp.connect(wet); wet.connect(out)
      lp.connect(fb); fb.connect(d1); fb.connect(d2)
      return { input, output: out, dispose }
    }
    default:
      return null
  }
}

export class AudioEngine {
  private ctx: AudioContext | null = null
  private master: GainNode | null = null
  private streamDest: MediaStreamAudioDestinationNode | null = null
  private active = new Map<string, ActiveSource>()
  private startedForTime = -1

  private ensure(): { ctx: AudioContext; master: GainNode } {
    let ctx = this.ctx
    let master = this.master
    if (!ctx || !master) {
      ctx = getAudioContext()
      master = ctx.createGain()
      master.gain.value = 1
      master.connect(ctx.destination)
      this.ctx = ctx
      this.master = master
    }
    return { ctx, master }
  }

  getMasterStream(): MediaStream | null {
    this.ensure()
    if (!this.streamDest && this.ctx && this.master) {
      this.streamDest = this.ctx.createMediaStreamDestination()
      this.master.connect(this.streamDest)
    }
    return this.streamDest?.stream ?? null
  }

  /** Schedule every audio clip that overlaps [from, projectEnd] */
  start(from: number, clips: Clip[], tracks: Track[], assets: Record<string, MediaAsset>, projectEnd: number) {
    this.ensure()
    this.stopAll()
    const { ctx, master } = this.ensure()
    const now = ctx.currentTime
    this.startedForTime = from

    const audioTracks = new Set(tracks.filter(t => t.type === 'audio' && !t.muted).map(t => t.id))

    // voice spans (narration/dubbing clips) — music auto-ducks under them
    const voiceSpans: { a: number; b: number }[] = []
    for (const c of clips) {
      if (c.kind !== 'media' || c.muted) continue
      if (!audioTracks.has(c.trackId)) continue
      const a = c.assetId ? assets[c.assetId] : undefined
      if (a?.tags?.includes('voice')) voiceSpans.push({ a: c.start, b: c.start + c.duration })
    }

    for (const clip of clips) {
      if (clip.kind !== 'media') continue
      if (!audioTracks.has(clip.trackId)) continue
      if (clip.muted) continue
      // reversed clips play their picture backwards — synthesized reverse audio
      // isn't supported, so scheduling is skipped entirely
      if (clip.reverse) continue
      const asset = clip.assetId ? assets[clip.assetId] : undefined
      const buffer = asset?.audioBuffer
      if (!buffer) continue
      const clipEnd = clip.start + clip.duration
      if (clipEnd <= from + 0.001 || clip.start >= projectEnd) continue

      const isMusic = asset.kind === 'proc-audio' || (!!asset.tags?.includes('music') && !asset.tags?.includes('voice'))
      const duck = isMusic && voiceSpans.length ? voiceSpans : undefined

      const src = ctx.createBufferSource()
      src.buffer = buffer
      src.loop = true
      src.loopStart = 0
      src.loopEnd = buffer.duration
      const gain = ctx.createGain()

      // voice FX chain (dry when 'none')
      const fx = buildVoiceFx(ctx, clip.voiceFx ?? 'none', now + Math.max(0, clip.start - from), now + Math.max(0.2, clip.duration - Math.max(0, from - clip.start)))
      if (fx) {
        if (fx.rate) { try { src.playbackRate.value = fx.rate } catch { /* noop */ } }
        src.connect(fx.input)
        fx.output.connect(gain)
      } else {
        src.connect(gain)
      }
      gain.connect(master)

      const startOffsetInClip = Math.max(0, from - clip.start)
      // speed-aware audio: the source is consumed at `clip.speed` (kept in sync
      // with sped-up video — e.g. after "extrair áudio" on a 2× clip)
      const rate = Math.min(4, Math.max(0.25, clip.speed))
      if (Math.abs(rate - 1) > 0.01) { try { src.playbackRate.value = rate } catch { /* noop */ } }
      let bufOffset = (clip.trimIn + startOffsetInClip * rate) % buffer.duration
      if (bufOffset < 0) bufOffset += buffer.duration
      const when = now + Math.max(0, clip.start - from)
      const playDur = clip.duration - startOffsetInClip
      try {
        src.start(when, bufOffset)
        src.stop(when + playDur + 0.05)
      } catch { /* noop */ }
      src.onended = () => {
        fx?.dispose()
        this.active.delete(clip.id)
      }
      this.active.set(clip.id, { src, gain, clip, stopAt: when + playDur, fxDispose: () => fx?.dispose(), duck })
    }
  }

  /** Per-frame gain update for fades/volume */
  updateGains(timelineTime: number) {
    if (!this.ctx) return
    const now = this.ctx.currentTime
    this.active.forEach(({ gain, clip, duck }) => {
      const localT = timelineTime - clip.start
      const v = gainAt(localT, clip.duration, clip.volume, clip.fadeIn, clip.fadeOut) * duckLevel(duck, timelineTime)
      try {
        gain.gain.setTargetAtTime(Math.max(0, v), now, 0.02)
      } catch { /* noop */ }
    })
  }

  stopAll() {
    this.active.forEach(({ src, fxDispose }) => {
      try { src.stop() } catch { /* noop */ }
      try { src.disconnect() } catch { /* noop */ }
      fxDispose()
    })
    this.active.clear()
    this.startedForTime = -1
  }

  get isScheduledFor(): number {
    return this.startedForTime
  }

  /** Preview a single buffer immediately (SFX preview, music audition) */
  preview(buffer: AudioBuffer, volume = 0.9) {
    this.ensure()
    const { ctx, master } = this.ensure()
    const src = ctx.createBufferSource()
    src.buffer = buffer
    const g = ctx.createGain()
    g.gain.value = volume
    src.connect(g)
    g.connect(master)
    src.start()
  }
}

export const audioEngine = new AudioEngine()
