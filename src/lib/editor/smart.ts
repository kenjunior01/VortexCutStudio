'use client'

// VortexCut Studio — Smart AI editing tools (client-side, no server round-trip):
//   reframe (aspect change + center crop), beat-synced cuts, silence removal,
//   caption builder from transcription and AI voice track placement.
import { useEditor } from './store'
import { player } from './player'
import { defaultClip, makeTextClip, uid, clamp, projectDuration, sortClips } from './utils'
import { computeWaveform, getAudioContext, musicBpm } from './procedural'
import type { Clip, MediaAsset, TextState } from './types'

// ---------- congelar quadro (freeze frame) ----------

const FREEZE_DUR = 2.5

/**
 * Freeze the current frame of a media clip into a still image clip inserted
 * right after it on the same track (subsequent clips shift right). Works for
 * video/image assets; the freeze persists across reloads via its dataUrl.
 */
export async function freezeFrame(clipId?: string): Promise<boolean> {
  const st = useEditor.getState()
  const clip = st.clips.find(c => c.id === (clipId || st.selectedClipId) && c.kind === 'media')
  if (!clip) { st.pushToast('Selecione um clipe de vídeo ou imagem para congelar'); return false }
  const asset = clip.assetId ? st.assets[clip.assetId] : undefined
  const el = asset?.el
  const drawable = el instanceof HTMLVideoElement || el instanceof HTMLImageElement || el instanceof HTMLCanvasElement
  if (!asset || !el || !drawable) {
    st.pushToast('Congelar quadro não está disponível para este clipe')
    return false
  }
  const track = st.tracks.find(t => t.id === clip.trackId)
  if (!track || track.locked) { st.pushToast('A trilha está bloqueada — destrave para editar'); return false }

  const src = el instanceof HTMLVideoElement ? { w: el.videoWidth, h: el.videoHeight }
    : el instanceof HTMLImageElement ? { w: el.naturalWidth, h: el.naturalHeight }
    : { w: el.width, h: el.height }
  if (!src.w || !src.h) { st.pushToast('O frame ainda não carregou — tente de novo'); return false }

  // The video element is kept frame-synced to the playhead by the player loop,
  // so drawing the element grabs exactly the frame on screen right now.
  const c = document.createElement('canvas')
  c.width = src.w
  c.height = src.h
  const ctx = c.getContext('2d')
  if (!ctx) return false
  try { ctx.drawImage(el, 0, 0, src.w, src.h) } catch { return false }
  const dataUrl = c.toDataURL('image/jpeg', 0.92)

  const img = new Image()
  img.src = dataUrl
  try { await img.decode() } catch { /* canvas JPEG dataUrl decodes reliably */ }

  const assetId = uid('asset')
  const freezeAsset: MediaAsset = {
    id: assetId,
    kind: 'image',
    name: 'Quadro congelado',
    duration: FREEZE_DUR,
    dataUrl,
    thumbnail: dataUrl,
    el: img,
    audioBuffer: null,
    waveform: [],
    tags: ['freeze'],
    category: 'freeze',
  }
  const insertAt = clip.start + clip.duration
  const newClip = defaultClip({
    trackId: clip.trackId,
    kind: 'media',
    name: 'Quadro congelado',
    assetId,
    start: insertAt,
    duration: FREEZE_DUR,
    fit: 'cover',
  })

  st.snapshot()
  useEditor.setState(s => ({
    assets: { ...s.assets, [assetId]: freezeAsset },
    clips: [
      ...s.clips.map(k => (k.trackId === clip.trackId && k.start >= insertAt - 0.001 ? { ...k, start: k.start + FREEZE_DUR } : k)),
      newClip,
    ],
    selectedClipId: newClip.id,
  }))
  player.setDuration(projectDuration(useEditor.getState().clips))
  useEditor.getState().saveNow()
  st.pushToast('Quadro congelado por 2,5s inserido após o clipe')
  return true
}

// ---------- reframe inteligente ----------

const ASPECTS_OK = new Set(['16:9', '9:16', '1:1', '4:5'])

/** Change project aspect and re-fit every media clip (center crop, cover). */
export function reframeProject(aspect: string): boolean {
  if (!ASPECTS_OK.has(aspect)) return false
  const st = useEditor.getState()
  st.snapshot()
  useEditor.setState(s => ({
    project: { ...s.project, aspectId: aspect },
    clips: s.clips.map(c => (c.kind === 'media'
      ? { ...c, fit: 'cover' as const, x: 0, y: 0, scale: 1 }
      : c)),
  }))
  useEditor.getState().saveNow()
  return true
}

// ---------- cortes no ritmo ----------

export interface BeatSyncReport {
  bpm: number
  scenes: number
  beat: number
}

/** Re-time every video scene so each cut lands exactly on a music beat. */
export function syncCutsToBpm(): BeatSyncReport | null {
  const st = useEditor.getState()
  const musicClip = st.clips.find(c => c.kind === 'media' && (c.assetId ?? '').startsWith('music-'))
  if (!musicClip) return null
  const bpm = musicBpm(musicClip.assetId!)
  const beat = 60 / bpm
  const videoTrackIds = new Set(st.tracks.filter(t => t.type === 'video').map(t => t.id))
  const scenes = sortClips(st.clips.filter(c => c.kind === 'media' && videoTrackIds.has(c.trackId)))
  if (scenes.length < 1) return null

  st.snapshot()
  // Grid starts at the first scene; total span is preserved.
  const t0 = scenes[0].start
  const span = scenes.reduce((m, c) => Math.max(m, c.start + c.duration), 0) - t0
  const totalBeats = Math.max(scenes.length, Math.round(span / beat))
  // Distribute beats proportionally to current durations; last scene closes the grid.
  const wSum = scenes.reduce((a, c) => a + c.duration, 0) || 1
  const beats: number[] = []
  scenes.forEach((c, i) => {
    if (i === scenes.length - 1) {
      const used = beats.reduce((a, b) => a + b, 0)
      beats.push(Math.max(1, totalBeats - used))
    } else {
      beats.push(clamp(Math.round((c.duration / wSum) * totalBeats), 1, 64))
    }
  })

  let t = t0
  const byId = new Map(scenes.map(c => [c.id, c]))
  useEditor.setState(s => ({
    clips: s.clips.map(c => {
      const sc = byId.get(c.id)
      if (!sc) return c
      const idx = scenes.indexOf(sc)
      const dur = Math.round(beats[idx] * beat * 100) / 100
      const clip = { ...c, start: Math.round(t * 100) / 100, duration: dur }
      t += dur
      return clip
    }),
  }))
  const dur = useEditor.getState().clips.reduce((m, c) => Math.max(m, c.start + c.duration), 0)
  player.setDuration(Math.max(dur, 0.001))
  useEditor.getState().saveNow()
  return { bpm, scenes: scenes.length, beat }
}

/** True when the current project can benefit from beat-synced cuts. */
export function canSyncToBpm(): boolean {
  const st = useEditor.getState()
  return st.clips.some(c => c.kind === 'media' && (c.assetId ?? '').startsWith('music-'))
    && st.clips.some(c => c.kind === 'media' && st.tracks.find(t => t.id === c.trackId)?.type === 'video')
}

// ---------- auto-corte inteligente (remove silêncios) ----------

export interface SilenceReport {
  removed: number
  newDuration: number
}

/**
 * Detect low-energy regions in an audio clip and rebuild the buffer without
 * them. Clips after it on the same track slide left to stay tight.
 */
export function removeSilencesFromClip(clipId?: string): SilenceReport | null {
  const st = useEditor.getState()
  const selected = clipId ?? st.selectedClipId ?? undefined
  const clip = selected
    ? st.clips.find(c => c.id === selected && c.kind === 'media')
    : st.clips.find(c => c.kind === 'media' && !!st.assets[c.assetId ?? '']?.audioBuffer)
  if (!clip) return null
  const asset = st.assets[clip.assetId ?? '']
  const buffer = asset?.audioBuffer
  if (!buffer || buffer.duration < 2) return null

  const ctx = getAudioContext()
  const sr = buffer.sampleRate
  const win = Math.round(sr * 0.05) // 50ms RMS window
  const hop = Math.round(sr * 0.025) // 25ms hop
  const chans = buffer.numberOfChannels
  const data: Float32Array[] = []
  for (let ch = 0; ch < chans; ch++) data.push(buffer.getChannelData(ch))

  const rms: number[] = []
  for (let i = 0; i + win <= buffer.length; i += hop) {
    let sum = 0
    for (const d of data) for (let j = 0; j < win; j++) sum += d[i + j] * d[i + j]
    rms.push(Math.sqrt(sum / (win * chans)))
  }
  if (!rms.length) return null
  const peak = Math.max(...rms)
  const thr = Math.max(0.012, peak * 0.045)
  const minSilence = Math.round(0.32 / 0.025) // ~320ms of quiet counts as silence
  const pad = Math.round(sr * 0.1) // keep 100ms breathing room

  // Build keep ranges [start, end) in samples
  const ranges: Array<[number, number]> = []
  let runStart = -1
  let silenceLen = 0
  for (let k = 0; k < rms.length; k++) {
    if (rms[k] < thr) {
      if (runStart < 0) runStart = k
      silenceLen++
    } else if (runStart >= 0) {
      if (silenceLen >= minSilence) ranges.push([runStart * hop, k * hop])
      runStart = -1
      silenceLen = 0
    }
  }
  if (runStart >= 0 && silenceLen >= minSilence) ranges.push([runStart * hop, buffer.length])
  // Build the speak ranges (complement of long silences)
  const speak: Array<[number, number]> = []
  let cursor = 0
  for (const [a, b] of ranges) {
    if (a > cursor) speak.push([cursor, a])
    cursor = b
  }
  if (cursor < buffer.length) speak.push([cursor, buffer.length])
  if (!speak.length) return null

  let outLen = 0
  for (const [a, b] of speak) outLen += (b - a) + (a > 0 ? pad : 0)
  if (outLen >= buffer.length - sr * 0.25) return null // not worth it

  const out = ctx.createBuffer(chans, Math.max(1, outLen), sr)
  let w = 0
  for (const [a, b] of speak) {
    if (a > 0) w += pad // silence breathing room before speech
    const n = b - a
    for (let ch = 0; ch < chans; ch++) {
      const src = data[ch].subarray(a, a + n)
      out.getChannelData(ch).set(src, w)
    }
    w += n
  }

  const removed = Math.max(0, buffer.duration - out.duration)
  const newAsset: MediaAsset = { ...asset, audioBuffer: out, waveform: computeWaveform(out), duration: out.duration }
  const trackId = clip.trackId

  // Remap caption/text clips that overlap the audio span through the same
  // silence map, so karaoke subtitles stay glued to the shortened voice.
  const remap = (t: number): number => {
    const src = (t - clip.start) * sr // seconds → samples
    if (src <= 0) return clip.start
    let acc = 0 // output position in samples
    for (const [a, b] of speak) {
      const padHere = a > 0 ? pad : 0
      if (src < b) {
        const local = Math.min(Math.max(0, src - a), b - a)
        return clip.start + (acc + padHere + local) / sr
      }
      acc += padHere + (b - a)
    }
    return clip.start + out.duration
  }
  const audioSpan = [clip.start, clip.start + clip.duration] as const
  const overlapsAudio = (c: Clip) =>
    c.kind === 'text' && c.start < audioSpan[1] - 0.02 && c.start + c.duration > audioSpan[0] + 0.02

  st.snapshot()
  useEditor.setState(s => ({
    assets: { ...s.assets, [asset.id]: newAsset },
    clips: s.clips
      .map(c => (c.id === clip.id ? { ...c, duration: Math.round(out.duration * 100) / 100 } : c))
      // slide later clips on the same track left by the removed time
      .map(c => (c.trackId === trackId && c.start >= clip.start + clip.duration - 0.01
        ? { ...c, start: Math.max(0, Math.round((c.start - removed) * 100) / 100) }
        : c))
      // re-time overlapping captions through the silence map
      .map(c => {
        if (!overlapsAudio(c)) return c
        const s2 = remap(c.start)
        const e2 = remap(c.start + c.duration)
        const dur2 = Math.max(0.4, e2 - s2)
        return { ...c, start: Math.round(Math.min(s2, e2) * 100) / 100, duration: Math.round(dur2 * 100) / 100 }
      }),
  }))
  const dur = useEditor.getState().clips.reduce((m, c) => Math.max(m, c.start + c.duration), 0)
  player.setDuration(Math.max(dur, 0.001))
  useEditor.getState().saveNow()
  return { removed, newDuration: out.duration }
}

// ---------- legendas por transcrição ----------

export interface CaptionBlock {
  text: string
  start: number
  duration: number
}

/** Split raw transcription text into karaoke caption blocks spread over `total` seconds. */
export function splitCaptionBlocks(text: string, total: number, startOffset = 0, maxWords = 5): CaptionBlock[] {
  const clean = text.replace(/\s+/g, ' ').trim()
  if (!clean || total <= 0) return []
  const words = clean.split(' ')
  // weights: longer words take proportionally more time
  const weights = words.map(w => Math.max(2, w.length + 1))
  const totalW = weights.reduce((a, b) => a + b, 0)
  const scale = total / totalW

  const blocks: CaptionBlock[] = []
  let i = 0
  let t = startOffset
  while (i < words.length) {
    let n = Math.min(maxWords, words.length - i)
    // prefer breaking at sentence end when close to the limit
    for (let k = Math.min(n, maxWords) - 1; k >= Math.max(2, n - 2); k--) {
      if (/[.!?…,;:]$/i.test(words[i + k - 1])) { n = k; break }
    }
    const chunk = words.slice(i, i + n)
    let dur = chunk.reduce((a, _, k) => a + weights[i + k], 0) * scale
    dur = clamp(dur, 0.7, 6)
    blocks.push({ text: chunk.join(' '), start: Math.round(t * 100) / 100, duration: Math.round(dur * 100) / 100 })
    t += dur
    i += n
  }
  // rescale if blocks overshoot the audio span
  const end = blocks.length ? blocks[blocks.length - 1].start + blocks[blocks.length - 1].duration - startOffset : 0
  if (end > total && end > 0) {
    const k = total / end
    let acc = startOffset
    for (const b of blocks) {
      b.start = Math.round(acc * 100) / 100
      b.duration = Math.round(b.duration * k * 100) / 100
      acc += b.duration
    }
  }
  return blocks
}

/** Build karaoke text clips from caption blocks. */
export function captionClipsFromBlocks(blocks: CaptionBlock[], trackId: string, upper: boolean): Clip[] {
  return blocks.map(b => {
    const text: Partial<TextState> = {
      content: b.text,
      animation: 'karaoke',
      size: 58,
      strokeColor: '#000000',
      strokeWidth: 8,
      upper,
    }
    const clip = makeTextClip(trackId, b.start, text, b.duration)
    clip.y = 0.36
    return clip
  })
}

/** Find or create an audio track that is free over [start, start+duration). */
function freeVoiceTrack(start: number, duration: number): string {
  const st = useEditor.getState()
  const audioTracks = st.tracks.filter(t => t.type === 'audio')
  for (const t of audioTracks) {
    const busy = st.clips.some(c => c.trackId === t.id && c.start < start + duration && c.start + c.duration > start)
    if (!busy) return t.id
  }
  const id = uid('trk')
  const track = { id, type: 'audio' as const, name: 'Voz IA', muted: false, locked: false, hidden: false }
  useEditor.setState(s => ({ tracks: [...s.tracks, track] }))
  return id
}

export interface VoiceAddResult {
  start: number
  duration: number
  blocks: number
}

/**
 * Add a decoded voice buffer as its own audio track at `start` (default 0) and
 * optionally lay synchronized karaoke captions on the text track.
 */
export async function addVoiceWithCaptions(
  buffer: AudioBuffer,
  text: string,
  opts: { start?: number; upper?: boolean; captions?: boolean; label?: string } = {},
): Promise<VoiceAddResult> {
  const st0 = useEditor.getState()
  st0.snapshot()
  const start = Math.max(0, opts.start ?? 0)
  const label = (opts.label ?? 'Voz IA').slice(0, 28)

  const trackId = freeVoiceTrack(start, buffer.duration)
  const id = uid('voice')
  const asset: MediaAsset = {
    id, kind: 'audio', name: label, duration: buffer.duration,
    audioBuffer: buffer, waveform: computeWaveform(buffer),
  }
  const clip = defaultClip({
    trackId, kind: 'media', assetId: id, name: label,
    start: Math.round(start * 100) / 100, duration: Math.round(buffer.duration * 100) / 100, volume: 1,
  })

  const textTrackId = useEditor.getState().tracks.find(t => t.type === 'text')?.id
    ?? useEditor.getState().tracks.find(t => t.type === 'overlay')?.id
  const captions = opts.captions !== false && textTrackId
    ? captionClipsFromBlocks(splitCaptionBlocks(text, buffer.duration, start), textTrackId, !!opts.upper)
    : []

  useEditor.setState(s => ({
    assets: { ...s.assets, [id]: asset },
    clips: [...s.clips, clip, ...captions],
  }))
  const dur = useEditor.getState().clips.reduce((m, c) => Math.max(m, c.start + c.duration), 0)
  player.setDuration(Math.max(dur, 0.001))
  useEditor.getState().saveNow()
  return { start: clip.start, duration: clip.duration, blocks: captions.length }
}

// ---------- narração automática (merge TTS chunks) ----------

/** Decode a WAV/MP3 ArrayBuffer returned by the TTS route. */
export async function decodeVoiceData(data: ArrayBuffer): Promise<AudioBuffer> {
  return getAudioContext().decodeAudioData(data.slice(0))
}

/** Concatenate voice buffers with a small natural pause between chunks (mono out). */
export function mergeVoiceBuffers(parts: AudioBuffer[], gapSec = 0.28): AudioBuffer | null {
  if (!parts.length) return null
  const ctx = getAudioContext()
  const sr = ctx.sampleRate
  const gap = Math.round(gapSec * sr)
  const total = parts.reduce((a, p) => a + p.length, 0) + gap * (parts.length - 1)
  const out = ctx.createBuffer(1, Math.max(1, total), sr)
  const dst = out.getChannelData(0)
  let w = 0
  for (let i = 0; i < parts.length; i++) {
    const p = parts[i]
    // mix down to mono
    const chs = p.numberOfChannels
    for (let j = 0; j < p.length; j++) {
      let v = 0
      for (let ch = 0; ch < chs; ch++) v += p.getChannelData(ch)[j]
      dst[w + j] = v / chs
    }
    w += p.length
    if (i < parts.length - 1) w += gap
  }
  return out
}

/** Split narration script into TTS-safe chunks (≤ maxChars, sentence-aware). */
export function chunkNarration(script: string, maxChars = 800): string[] {
  const paragraphs = script.replace(/\r/g, '').split(/\n+/).map(p => p.trim()).filter(Boolean)
  const sentences: string[] = []
  for (const p of paragraphs) {
    const parts = p.match(/[^.!?…]+[.!?…]*/g) ?? [p]
    for (const s of parts) if (s.trim()) sentences.push(s.trim())
  }
  const chunks: string[] = []
  let cur = ''
  for (const s of sentences) {
    if ((cur + ' ' + s).trim().length > maxChars && cur) {
      chunks.push(cur.trim())
      cur = s
    } else {
      cur = (cur + ' ' + s).trim()
    }
    if (cur.length > maxChars) {
      chunks.push(cur.slice(0, maxChars).trim())
      cur = ''
    }
  }
  if (cur.trim()) chunks.push(cur.trim())
  return chunks.filter(Boolean)
}

// ---------- preparação de áudio para transcrição (ASR) ----------

export interface PreparedAudio {
  base64: string
  duration: number
  buffer: AudioBuffer
}

function arrayBufferToBase64(buf: ArrayBuffer): string {
  const bytes = new Uint8Array(buf)
  let binary = ''
  const chunk = 0x8000
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk))
  }
  return btoa(binary)
}

/**
 * Decode any audio/video file the browser supports, downmix to mono,
 * resample to 16 kHz and encode a compact PCM WAV for the ASR route.
 */
export async function prepareAudioForAsr(file: File, maxDuration = 330): Promise<PreparedAudio> {
  const arr = await file.arrayBuffer()
  const ctx = getAudioContext()
  const decoded = await ctx.decodeAudioData(arr.slice(0))
  if (decoded.duration > maxDuration) {
    throw new Error(`Áudio muito longo (${Math.round(decoded.duration)}s). Use até ${Math.round(maxDuration / 60)} minutos.`)
  }
  const off = new OfflineAudioContext(1, Math.max(1, Math.ceil(decoded.duration * 16000)), 16000)
  const src = off.createBufferSource()
  src.buffer = decoded
  src.connect(off.destination)
  src.start()
  const mono = await off.startRendering()

  // WAV header (PCM16 mono 16 kHz)
  const dataLen = mono.length * 2
  const bytes = new ArrayBuffer(44 + dataLen)
  const v = new DataView(bytes)
  const wstr = (off0: number, s: string) => { for (let i = 0; i < s.length; i++) v.setUint8(off0 + i, s.charCodeAt(i)) }
  wstr(0, 'RIFF'); v.setUint32(4, 36 + dataLen, true); wstr(8, 'WAVE')
  wstr(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true)
  v.setUint32(24, 16000, true); v.setUint32(28, 32000, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true)
  wstr(36, 'data'); v.setUint32(40, dataLen, true)
  const ch = mono.getChannelData(0)
  for (let i = 0; i < mono.length; i++) {
    const s = clamp(ch[i], -1, 1)
    v.setInt16(44 + i * 2, s < 0 ? s * 0x8000 : s * 0x7fff, true)
  }
  return { base64: arrayBufferToBase64(bytes), duration: decoded.duration, buffer: decoded }
}
