import { DEFAULT_FILTER, DEFAULT_TEXT, type Clip, type ClipEffect, type ClipKind, type FilterState, type Keyframe, type MediaAsset, type TextState, type Track, type TrackType, type Transition } from './types'

export function uid(prefix = 'id'): string {
  return `${prefix}_${Math.random().toString(36).slice(2, 9)}${Date.now().toString(36).slice(-4)}`
}

export function clamp(v: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, v))
}

export function formatTime(t: number, showFrames = false, fps = 30): string {
  const safe = Math.max(0, t)
  const m = Math.floor(safe / 60)
  const s = Math.floor(safe % 60)
  if (!showFrames) {
    const cs = Math.floor((safe % 1) * 10)
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}.${cs}`
  }
  const f = Math.floor((safe % 1) * fps)
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}:${String(f).padStart(2, '0')}`
}

export function filterToCss(f: FilterState): string {
  const parts: string[] = []
  if (f.brightness !== 1) parts.push(`brightness(${f.brightness})`)
  if (f.contrast !== 1) parts.push(`contrast(${f.contrast})`)
  if (f.saturation !== 1) parts.push(`saturation(${f.saturation})`)
  if (f.hue !== 0) parts.push(`hue-rotate(${f.hue}deg)`)
  if (f.blur > 0) parts.push(`blur(${f.blur}px)`)
  if (f.sepia > 0) parts.push(`sepia(${f.sepia})`)
  if (f.grayscale > 0) parts.push(`grayscale(${f.grayscale})`)
  return parts.length ? parts.join(' ') : 'none'
}

export function defaultClip(partial: Partial<Clip> & { trackId: string; kind: ClipKind; name: string }): Clip {
  return {
    id: uid('clip'),
    start: 0,
    duration: 4,
    trimIn: 0,
    scale: 1,
    x: 0,
    y: 0,
    rotation: 0,
    opacity: 1,
    speed: 1,
    fit: 'cover',
    kenburns: 0,
    camera: 'none',
    filter: { ...DEFAULT_FILTER },
    effects: [],
    volume: 1,
    fadeIn: 0,
    fadeOut: 0,
    muted: false,
    voiceFx: 'none',
    transition: { type: 'none', duration: 0.5 },
    ...partial,
  }
}

export function makeTrack(type: TrackType, name: string, partial?: Partial<Track>): Track {
  return { id: uid('trk'), type, name, muted: false, locked: false, hidden: false, ...partial }
}

export function makeTextClip(trackId: string, start: number, text: Partial<TextState>, duration = 3): Clip {
  return defaultClip({
    trackId, kind: 'text', name: (text.content ?? DEFAULT_TEXT.content).slice(0, 24),
    start, duration,
    text: { ...DEFAULT_TEXT, ...text },
  })
}

export const TRACK_COLORS: Record<TrackType, string> = {
  video: '#8B5CF6',
  overlay: '#22D3EE',
  text: '#F59E0B',
  audio: '#10B981',
}

export const EFFECT_LABELS: Record<ClipEffect, string> = {
  vignette: 'Vinheta',
  grain: 'Granulado',
  shake: 'Tremor',
  zoomPulse: 'Pulso Zoom',
  letterbox: 'Cinema',
  lightLeak: 'Light Leak',
  flash: 'Flash',
  mirror: 'Espelho',
  rgbSplit: 'RGB Split',
  glitch: 'Glitch',
  pixelate: 'Pixelate',
  matrix: 'Matrix',
  bloom: 'Bloom',
  infrared: 'Infrared',
}

export function clipEnd(c: Clip): number {
  return c.start + c.duration
}

/** Find clip under time on a track */
export function clipAt(clips: Clip[], trackId: string, t: number): Clip | undefined {
  return clips.find(c => c.trackId === trackId && t >= c.start && t < c.start + c.duration)
}

/** Sort clips by start */
export function sortClips(clips: Clip[]): Clip[] {
  return [...clips].sort((a, b) => a.start - b.start)
}

export function projectDuration(clips: Clip[]): number {
  return clips.reduce((max, c) => Math.max(max, c.start + c.duration), 0)
}

/** Compute audio gain at local clip time with fades */
export function gainAt(localT: number, duration: number, volume: number, fadeIn: number, fadeOut: number): number {
  let g = volume
  if (fadeIn > 0 && localT < fadeIn) g *= localT / fadeIn
  if (fadeOut > 0 && localT > duration - fadeOut) g *= Math.max(0, (duration - localT) / fadeOut)
  return clamp(g, 0, 2)
}

/** Transition progress 0..1 for a clip if within its incoming transition window */
export function transitionProgress(clip: Clip, t: number): { active: boolean; p: number; prev?: Clip } {
  if (clip.transition.type === 'none' || clip.transition.duration <= 0) return { active: false, p: 0 }
  const dt = clip.transition.duration
  if (t < clip.start || t >= clip.start + dt) return { active: false, p: 0 }
  const p = clamp((t - clip.start) / dt, 0, 1)
  // previous clip = the one ending closest before this clip start on same track
  const prev = undefined
  return { active: true, p, prev }
}

/**
 * Integral of a piecewise-linear speed curve over progress [0, p], normalized
 * so curveIntegral(pts, 1) = mean(pts). This is the "source seconds per
 * timeline second" accumulator that drives speed ramps.
 */
export function curveIntegral(pts: number[], p: number): number {
  const n = pts.length - 1
  if (n < 1) return clamp(p, 0, 1)
  const x = clamp(p, 0, 1) * n
  const full = Math.floor(x)
  let acc = 0
  for (let i = 0; i < full; i++) acc += (pts[i] + pts[i + 1]) / 2
  const frac = x - full
  if (frac > 1e-9 && full < n) acc += (pts[full] + (pts[full] + (pts[full + 1] - pts[full]) * frac)) / 2 * frac
  return acc / n
}

/**
 * Evaluate a keyframe list at normalized clip progress p (0..1). Piecewise
 * linear between diamonds, clamped at both ends; a single keyframe holds its
 * value across the whole clip. Returns null when the list is empty/undefined
 * so callers skip the property entirely (zero cost when unused).
 */
export function evalKeyframes(kfs: Keyframe[] | undefined, p: number): number | null {
  if (!kfs || kfs.length === 0) return null
  if (kfs.length === 1) return kfs[0].v
  const first = kfs[0]
  const last = kfs[kfs.length - 1]
  const x = clamp(p, 0, 1)
  if (x <= first.t) return first.v
  if (x >= last.t) return last.v
  for (let i = 0; i < kfs.length - 1; i++) {
    const a = kfs[i]
    const b = kfs[i + 1]
    if (x >= a.t && x <= b.t) {
      const span = Math.max(1e-6, b.t - a.t)
      return a.v + (b.v - a.v) * ((x - a.t) / span)
    }
  }
  return first.v
}

/** Sorted, time-clamped copy of a keyframe list (store keeps lists in this shape). */
export function sortKeyframes(kfs: Keyframe[]): Keyframe[] {
  return kfs
    .map(k => ({ t: clamp(k.t, 0, 1), v: k.v }))
    .sort((a, b) => a.t - b.t)
}

/**
 * Source media time for a media clip at a timeline position — resolves the
 * linear `speed`, the speed ramp (`speedCurve`, whose average is kept in
 * `speed`) and `reverse` playback in one place, so preview and export agree.
 */
export function sourceTimeAt(clip: Clip, time: number): number {
  const p = clamp((time - clip.start) / Math.max(1e-6, clip.duration), 0, 1)
  let offset = p * clip.duration * clip.speed
  const curve = clip.speedCurve
  if (curve && curve.length >= 2) {
    // The stored `speed` is the rounded timeline-average of the ramp; scaling
    // the integral by speed/total absorbs that rounding so the ramp consumes
    // exactly duration*speed of source — trim math stays frame-exact.
    const total = curveIntegral(curve, 1)
    const scale = total > 1e-9 ? clip.speed / total : 1
    offset = curveIntegral(curve, p) * scale * clip.duration
  }
  const endSrc = clip.trimIn + clip.duration * clip.speed
  if (clip.reverse) return Math.max(clip.trimIn, endSrc - offset)
  return clip.trimIn + offset
}

export function assetLabel(a: MediaAsset): string {
  return a.name
}
