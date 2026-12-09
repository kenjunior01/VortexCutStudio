// VortexCut Studio — procedural music synthesis driven by AI parameters.
// Renders a unique track with OfflineAudioContext (deterministic per seed),
// then encodes to WAV for the timeline. Fully local — no network.
import { getAudioContext } from './procedural'

export interface MusicParams {
  title: string
  mood: string
  bpm: number
  rootMidi: number
  minor: boolean
  energy: number
  drums: boolean
  bass: boolean
  melody: boolean
  pads: boolean
  arp: boolean
  swing: number
  brightness: number
  intensityCurve: number
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function hashParams(p: MusicParams, variation: number): number {
  const s = `${p.bpm}|${p.rootMidi}|${p.minor ? 1 : 0}|${p.energy.toFixed(2)}|${p.drums ? 1 : 0}${p.bass ? 1 : 0}${p.melody ? 1 : 0}${p.pads ? 1 : 0}${p.arp ? 1 : 0}|${p.swing.toFixed(2)}|${p.brightness.toFixed(2)}|${p.intensityCurve}|${variation}`
  let h = 2166136261
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return h >>> 0
}

const midi = (n: number) => 440 * Math.pow(2, (n - 69) / 12)

const MINOR_STEPS = [0, 3, 7, 10, 12, 15, 19, 22]
const MAJOR_STEPS = [0, 4, 7, 11, 12, 16, 19, 23]
// chord roots relative to key root (i - VI - III - VII natural minor / I - V - vi - IV major)
const MINOR_PROG = [0, 8, 3, 10]
const MAJOR_PROG = [0, 7, 9, 5]

interface SynthCtx {
  ctx: OfflineAudioContext
  noise: AudioBuffer
  rand: () => number
  brightness: number
  master: GainNode
}

function kick(s: SynthCtx, t: number, gain = 1) {
  const o = s.ctx.createOscillator()
  const g = s.ctx.createGain()
  o.frequency.setValueAtTime(150, t)
  o.frequency.exponentialRampToValueAtTime(42, t + 0.12)
  g.gain.setValueAtTime(0.9 * gain, t)
  g.gain.exponentialRampToValueAtTime(0.001, t + 0.24)
  o.connect(g).connect(s.master)
  o.start(t); o.stop(t + 0.3)
}

function hat(s: SynthCtx, t: number, gain = 0.3, open = false) {
  const src = s.ctx.createBufferSource()
  src.buffer = s.noise
  const f = s.ctx.createBiquadFilter()
  f.type = 'highpass'
  f.frequency.value = 6000 + s.brightness * 5000
  const g = s.ctx.createGain()
  const dur = open ? 0.18 : 0.05
  g.gain.setValueAtTime(gain, t)
  g.gain.exponentialRampToValueAtTime(0.001, t + dur)
  src.connect(f).connect(g).connect(s.master)
  src.start(t, s.rand() * 0.5, dur + 0.05)
}

function clap(s: SynthCtx, t: number, gain = 0.5) {
  const src = s.ctx.createBufferSource()
  src.buffer = s.noise
  const f = s.ctx.createBiquadFilter()
  f.type = 'bandpass'
  f.frequency.value = 1800
  f.Q.value = 0.9
  const g = s.ctx.createGain()
  g.gain.setValueAtTime(gain, t)
  g.gain.exponentialRampToValueAtTime(0.001, t + 0.16)
  src.connect(f).connect(g).connect(s.master)
  src.start(t, s.rand() * 0.5, 0.2)
}

function bassNote(s: SynthCtx, t: number, note: number, dur: number, gain = 0.5) {
  const o = s.ctx.createOscillator()
  o.type = s.brightness > 0.6 ? 'sawtooth' : 'sine'
  o.frequency.value = midi(note)
  const f = s.ctx.createBiquadFilter()
  f.type = 'lowpass'
  f.frequency.setValueAtTime(700 + s.brightness * 800, t)
  f.frequency.exponentialRampToValueAtTime(260, t + dur)
  const g = s.ctx.createGain()
  g.gain.setValueAtTime(0.0001, t)
  g.gain.exponentialRampToValueAtTime(gain, t + 0.02)
  g.gain.exponentialRampToValueAtTime(0.001, t + dur)
  o.connect(f).connect(g).connect(s.master)
  o.start(t); o.stop(t + dur + 0.05)
}

function pluck(s: SynthCtx, t: number, note: number, dur: number, gain = 0.3) {
  const o = s.ctx.createOscillator()
  o.type = s.brightness > 0.7 ? 'square' : 'triangle'
  o.frequency.value = midi(note)
  const g = s.ctx.createGain()
  g.gain.setValueAtTime(0.0001, t)
  g.gain.exponentialRampToValueAtTime(gain, t + 0.015)
  g.gain.exponentialRampToValueAtTime(0.001, t + dur)
  o.connect(g).connect(s.master)
  o.start(t); o.stop(t + dur + 0.05)
}

function padChord(s: SynthCtx, t: number, notes: number[], dur: number, gain = 0.12) {
  notes.forEach(n => {
    const o = s.ctx.createOscillator()
    o.type = 'sawtooth'
    o.frequency.value = midi(n)
    o.detune.value = (s.rand() - 0.5) * 14
    const f = s.ctx.createBiquadFilter()
    f.type = 'lowpass'
    f.frequency.value = 900 + s.brightness * 900
    const g = s.ctx.createGain()
    g.gain.setValueAtTime(0.0001, t)
    g.gain.linearRampToValueAtTime(gain, t + dur * 0.3)
    g.gain.setValueAtTime(gain, t + dur * 0.7)
    g.gain.linearRampToValueAtTime(0.0001, t + dur)
    o.connect(f).connect(g).connect(s.master)
    o.start(t); o.stop(t + dur + 0.05)
  })
}

/** Render the track described by params. Deterministic for equal params+variation. */
export async function renderMusic(params: MusicParams, durationSec: number, variation = 0): Promise<AudioBuffer> {
  const sampleRate = 44100
  const ctx = new OfflineAudioContext(2, Math.ceil(durationSec * sampleRate), sampleRate)
  const rand = mulberry32(hashParams(params, variation))
  // per-render master chain: bus → compressor → destination
  const comp = ctx.createDynamicsCompressor()
  comp.threshold.value = -12
  comp.ratio.value = 6
  comp.connect(ctx.destination)
  const master = ctx.createGain()
  master.gain.value = 0.85
  master.connect(comp)
  const s: SynthCtx = { ctx, noise: makeNoise(ctx), rand, brightness: params.brightness, master }

  const spb = 60 / params.bpm // seconds per beat
  const barLen = 4 * spb
  const bars = Math.max(2, Math.round(durationSec / barLen))
  const total = bars * barLen
  const prog = params.minor ? MINOR_PROG : MAJOR_PROG
  const scaleSteps = params.minor ? MINOR_STEPS : MAJOR_STEPS

  // intensity per bar (0..1) based on curve
  const intensity = (b: number) => {
    const x = bars > 1 ? b / (bars - 1) : 0
    if (params.intensityCurve === 1) return 0.35 + 0.65 * x
    if (params.intensityCurve === 2) return 1 - 0.5 * x
    return 0.75
  }
  const swing = (e: number) => (e % 2 === 1 ? params.swing * spb * 0.5 : 0)

  for (let b = 0; b < bars; b++) {
    const bt = b * barLen
    const inten = intensity(b)
    const chordRoot = params.rootMidi + prog[b % prog.length]
    const chordNotes = params.minor
      ? [chordRoot, chordRoot + 3, chordRoot + 7, chordRoot + 12]
      : [chordRoot, chordRoot + 4, chordRoot + 7, chordRoot + 12]

    // intro bar: pads only
    const sparse = params.intensityCurve === 1 && b === 0
    const outro = params.intensityCurve !== 2 && b >= bars - 1

    if (params.pads) padChord(s, bt, chordNotes.map(n => n + 12), barLen * 1.05, 0.05 + 0.07 * inten)

    if (params.drums && !sparse && !outro) {
      const fourFloor = params.energy > 0.7
      for (let q = 0; q < 4; q++) {
        const t = bt + q * spb + swing(q * 2)
        if (fourFloor || q === 0 || (params.energy <= 0.7 && q === 2)) kick(s, t, 0.85 * inten)
        if (fourFloor) hat(s, t + spb / 2 + swing(q * 2 + 1), 0.16 + 0.12 * inten, q % 2 === 1)
        else if (q % 2 === 1) hat(s, t, 0.14 + 0.1 * inten)
      }
      if (fourFloor || params.energy > 0.45) clap(s, bt + 2 * spb, 0.32 * inten)
      if (params.energy > 0.5) hat(s, bt + 3.75 * spb, 0.12, true)
    }

    if (params.bass && !outro) {
      const pattern = params.energy > 0.6 ? 8 : 4
      for (let e = 0; e < pattern; e++) {
        const t = bt + e * (barLen / pattern) + swing(e)
        const deg = e % 4 === 3 && params.energy > 0.5 ? 2 : 0
        bassNote(s, t, params.rootMidi + prog[b % prog.length] + deg, (barLen / pattern) * 0.85, 0.34 + 0.12 * inten)
      }
    }

    if (params.arp && !sparse) {
      for (let e = 0; e < 8; e++) {
        const t = bt + e * spb * 0.5 + swing(e)
        const n = chordNotes[e % chordNotes.length] + 24
        pluck(s, t, n, spb * 0.28, 0.08 + 0.05 * inten)
      }
    }

    if (params.melody && !sparse && b >= 1) {
      const notes = 4 + Math.floor(rand() * 3)
      for (let n = 0; n < notes; n++) {
        const step = scaleSteps[Math.floor(rand() * scaleSteps.length)]
        const t = bt + (n * barLen) / notes + swing(n)
        const oct = rand() > 0.7 ? 24 : 12
        pluck(s, t, params.rootMidi + step + oct, (barLen / notes) * 0.9, 0.16 + 0.1 * inten)
      }
    }
  }

  // master fade in/out
  const g = master.gain
  g.setValueAtTime(0.0001, 0)
  g.linearRampToValueAtTime(0.85, 0.35)
  g.setValueAtTime(0.85, Math.max(0.4, total - 1.6))
  g.linearRampToValueAtTime(0.0001, total)

  return await ctx.startRendering()
}

function makeNoise(ctx: OfflineAudioContext): AudioBuffer {
  const buf = ctx.createBuffer(1, Math.floor(ctx.sampleRate), ctx.sampleRate)
  const d = buf.getChannelData(0)
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1
  return buf
}

/** Encode an AudioBuffer as a 16-bit PCM WAV file. */
export function encodeWav(buffer: AudioBuffer): ArrayBuffer {
  const numCh = Math.min(2, buffer.numberOfChannels)
  const len = buffer.length
  const bytes = 44 + len * numCh * 2
  const view = new DataView(new ArrayBuffer(bytes))
  const wstr = (off: number, str: string) => { for (let i = 0; i < str.length; i++) view.setUint8(off + i, str.charCodeAt(i)) }
  wstr(0, 'RIFF')
  view.setUint32(4, bytes - 8, true)
  wstr(8, 'WAVE')
  wstr(12, 'fmt ')
  view.setUint32(16, 16, true)
  view.setUint16(20, 1, true)
  view.setUint16(22, numCh, true)
  view.setUint32(24, buffer.sampleRate, true)
  view.setUint32(28, buffer.sampleRate * numCh * 2, true)
  view.setUint16(32, numCh * 2, true)
  view.setUint16(34, 16, true)
  wstr(36, 'data')
  view.setUint32(40, len * numCh * 2, true)
  const chans: Float32Array[] = []
  for (let c = 0; c < numCh; c++) chans.push(buffer.getChannelData(c))
  let off = 44
  for (let i = 0; i < len; i++) {
    for (let c = 0; c < numCh; c++) {
      const v = Math.max(-1, Math.min(1, chans[c][i]))
      view.setInt16(off, v < 0 ? v * 0x8000 : v * 0x7fff, true)
      off += 2
    }
  }
  return view.buffer
}

/** Decode WAV bytes back to an AudioBuffer on the main audio context. */
export async function decodeWav(data: ArrayBuffer): Promise<AudioBuffer> {
  return await getAudioContext().decodeAudioData(data.slice(0))
}
