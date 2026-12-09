// VortexCut Studio — scene detection (CapCut-parity "auto-cut by scene").
// Samples frames of an imported video at low resolution, compares mean-color
// grids between consecutive samples and returns source-time cut points where
// the visual content changes hard enough to be a scene change.
// Pure utility: reads only the asset, never mutates the timeline.
import type { MediaAsset } from './types'

export interface SceneDetectOpts {
  /** diff threshold 0..255 above which a sample pair counts as a cut */
  threshold?: number
  /** minimum seconds between cuts (source time) */
  minGap?: number
  /** max samples to inspect (guards against 1h+ videos) */
  maxSamples?: number
  onProgress?: (p: number) => void
}

const GW = 6 // grid cells per row
const GH = 4 // grid cells per column

function seekTo(v: HTMLVideoElement, t: number): Promise<void> {
  return new Promise(resolve => {
    let done = false
    const finish = () => {
      if (done) return
      done = true
      v.removeEventListener('seeked', finish)
      resolve()
    }
    v.addEventListener('seeked', finish)
    setTimeout(finish, 2500) // never hang the editor on a stuck seek
    try { v.currentTime = Math.max(0, Math.min(t, (v.duration || 0) - 0.05)) } catch { finish() }
  })
}

/** Mean color of each 6x4 cell of the frame — tiny but stable signature. */
function gridSignature(ctx: CanvasRenderingContext2D, w: number, h: number): Float32Array {
  const data = ctx.getImageData(0, 0, w, h).data
  const sig = new Float32Array(GW * GH * 3)
  const cw = w / GW
  const ch = h / GH
  for (let y = 0; y < h; y++) {
    const gy = Math.min(GH - 1, Math.floor(y / ch))
    for (let x = 0; x < w; x++) {
      const gx = Math.min(GW - 1, Math.floor(x / cw))
      const i = (y * w + x) * 4
      const o = (gy * GW + gx) * 3
      sig[o] += data[i]
      sig[o + 1] += data[i + 1]
      sig[o + 2] += data[i + 2]
    }
  }
  const perCell = cw * ch
  for (let i = 0; i < sig.length; i++) sig[i] /= perCell
  return sig
}

function diff(a: Float32Array, b: Float32Array): number {
  let s = 0
  for (let i = 0; i < a.length; i++) s += Math.abs(a[i] - b[i])
  return s / a.length
}

/**
 * Detect scene-change moments (source seconds) of an imported video asset.
 * Returns [] for non-video assets, silent videos or when nothing changes.
 */
export async function detectSceneCuts(asset: MediaAsset, opts: SceneDetectOpts = {}): Promise<number[]> {
  const el = asset.el
  if (asset.kind !== 'video' || !(el instanceof HTMLVideoElement)) return []
  const src = el.src || el.currentSrc
  if (!src) return []

  const maxSamples = opts.maxSamples ?? 320
  const minGap = opts.minGap ?? 0.8

  const v = document.createElement('video')
  v.src = src
  v.muted = true
  v.playsInline = true
  v.preload = 'auto'
  v.style.position = 'fixed'
  v.style.opacity = '0'
  v.style.pointerEvents = 'none'
  v.style.width = '2px'
  document.body.appendChild(v)

  try {
    await new Promise<void>((resolve, reject) => {
      const to = setTimeout(() => reject(new Error('timeout')), 8000)
      v.onloadedmetadata = () => { clearTimeout(to); resolve() }
      v.onerror = () => { clearTimeout(to); reject(new Error('video error')) }
    })

    const W = 48
    const H = 27
    const c = document.createElement('canvas')
    c.width = W
    c.height = H
    const ctx = c.getContext('2d', { willReadFrequently: true })
    if (!ctx) return []

    const duration = Math.max(0.1, v.duration || asset.duration || 0)
    const step = Math.max(0.3, duration / maxSamples)
    const times: number[] = []
    for (let t = 0.04; t < duration - 0.06; t += step) times.push(t)
    if (times.length < 4) return []

    const sigs: Float32Array[] = []
    for (let i = 0; i < times.length; i++) {
      await seekTo(v, times[i])
      try {
        ctx.drawImage(v, 0, 0, W, H)
        sigs.push(gridSignature(ctx, W, H))
      } catch {
        sigs.push(new Float32Array(GW * GH * 3)) // black frame fallback
      }
      opts.onProgress?.((i + 1) / times.length)
    }

    // pairwise diffs
    const diffs = sigs.slice(1).map((s, i) => diff(sigs[i], s))
    const mean = diffs.reduce((a, b) => a + b, 0) / Math.max(1, diffs.length)
    const std = Math.sqrt(diffs.reduce((a, b) => a + (b - mean) * (b - mean), 0) / Math.max(1, diffs.length))
    const thr = Math.max(opts.threshold ?? 16, mean + 2.1 * std)

    const cuts: number[] = []
    let lastCut = -Infinity
    for (let i = 0; i < diffs.length; i++) {
      const t = times[i + 1]
      const d = diffs[i]
      // local-max guard avoids flagging every frame of a long flash/pan
      const isPeak = d >= thr && d >= (diffs[i - 1] ?? 0) && d >= (diffs[i + 1] ?? 0)
      if (isPeak && t - lastCut >= minGap) {
        cuts.push(Math.round(t * 100) / 100)
        lastCut = t
      }
    }
    return cuts
  } catch {
    return []
  } finally {
    v.removeAttribute('src')
    try { v.load() } catch { /* noop */ }
    v.remove()
  }
}
