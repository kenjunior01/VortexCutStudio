// VortexCut Studio — canvas compositor / frame renderer
import type { Clip, FilterState, MaskShape, MediaAsset, ProjectState, Track, BlendMode, ChromaKey, MediaAnim } from './types'
import { filterToCss, clamp, sourceTimeAt, evalKeyframes } from './utils'

interface Scene {
  tracks: Track[]
  clips: Clip[]
  assets: Record<string, MediaAsset>
  project: ProjectState
}

// lazy offscreen buffers
const bufs: Record<string, HTMLCanvasElement> = {}
function getBuf(key: string, w: number, h: number): { c: HTMLCanvasElement; ctx: CanvasRenderingContext2D } {
  let c = bufs[key]
  if (!c) {
    c = document.createElement('canvas')
    bufs[key] = c
  }
  if (c.width !== w || c.height !== h) {
    c.width = w
    c.height = h
  }
  const ctx = c.getContext('2d') as CanvasRenderingContext2D
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.clearRect(0, 0, w, h)
  return { c, ctx }
}

function hashNoise(t: number, seed = 0): number {
  const x = Math.sin(t * 12.9898 + seed * 78.233) * 43758.5453
  return (x - Math.floor(x)) * 2 - 1
}

const easeOut = (p: number) => 1 - Math.pow(1 - clamp(p, 0, 1), 3)
const easeBack = (p: number) => {
  const c1 = 1.70158, c3 = c1 + 1
  const x = clamp(p, 0, 1)
  return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2)
}

function sourceSize(asset: MediaAsset): { sw: number; sh: number } {
  if (asset.el instanceof HTMLVideoElement) return { sw: asset.el.videoWidth || 1280, sh: asset.el.videoHeight || 720 }
  if (asset.el instanceof HTMLImageElement) return { sw: asset.el.naturalWidth || 1280, sh: asset.el.naturalHeight || 1280 }
  if (asset.el instanceof HTMLCanvasElement) return { sw: asset.el.width, sh: asset.el.height }
  return { sw: 0, sh: 0 }
}

// ---------- ART FILTERS ----------
// Draw the raw source (video/image/proc) into an offscreen ctx
function drawRawSource(ctx: CanvasRenderingContext2D, clip: Clip, asset: MediaAsset, localSrcTime: number, w: number, h: number) {
  if (asset.kind === 'proc-video' && asset.draw) {
    asset.draw(ctx, localSrcTime, w, h)
  } else if (asset.el) {
    const { sw, sh } = sourceSize(asset)
    if (sw && sh) {
      // blurred backdrop behind contain-fit bars (CapCut-style "Fundo")
      if (clip.backdrop === 'blur' && clip.fit === 'contain') {
        const fitB = Math.max(w / sw, h / sh)
        const bw = sw * fitB
        const bh = sh * fitB
        ctx.save()
        ctx.filter = 'blur(26px) brightness(0.62) saturate(1.25)'
        try { ctx.drawImage(asset.el, (w - bw) / 2, (h - bh) / 2, bw, bh) } catch { /* not ready */ }
        ctx.restore()
      }
      // crop: fraction trimmed from each edge of the source
      const c = clip.crop
      if (c && (c.l > 0 || c.r > 0 || c.t > 0 || c.b > 0)) {
        const scw = sw * (1 - c.l - c.r)
        const sch = sh * (1 - c.t - c.b)
        if (scw > 4 && sch > 4) {
          const fit = clip.fit === 'contain' ? Math.min(w / scw, h / sch) : Math.max(w / scw, h / sch)
          const dw = scw * fit, dh = sch * fit
          try { ctx.drawImage(asset.el, sw * c.l, sh * c.t, scw, sch, (w - dw) / 2, (h - dh) / 2, dw, dh) } catch { /* not ready */ }
          return
        }
      }
      const fit = clip.fit === 'contain' ? Math.min(w / sw, h / sh) : Math.max(w / sw, h / sh)
      const dw = sw * fit, dh = sh * fit
      try { ctx.drawImage(asset.el, (w - dw) / 2, (h - dh) / 2, dw, dh) } catch { /* not ready */ }
    }
  } else {
    ctx.fillStyle = '#111'
    ctx.fillRect(0, 0, w, h)
  }
}

function drawArtSource(ctx: CanvasRenderingContext2D, clip: Clip, asset: MediaAsset, localSrcTime: number, w: number, h: number) {
  const art = clip.art && clip.art !== 'none' ? clip.art : null
  if (!art) {
    drawRawSource(ctx, clip, asset, localSrcTime, w, h)
    return
  }
  // raw frame in its own buffer so art can re-process it
  const raw = getBuf('art-raw', w, h)
  drawRawSource(raw.ctx, clip, asset, localSrcTime, w, h)

  switch (art) {
    case 'watercolor': {
      // SVG feTurbulence displacement (defs injected by the editor shell)
      try { ctx.filter = `url(#vc-art-watercolor) saturate(1.5) contrast(1.12) brightness(1.06)` } catch { ctx.filter = 'none' }
      ctx.drawImage(raw.c, 0, 0)
      ctx.filter = 'none'
      // painterly double-stroke + paper grain
      ctx.save()
      ctx.globalCompositeOperation = 'soft-light'
      ctx.globalAlpha = 0.5
      ctx.drawImage(raw.c, 2.5, 1.5)
      ctx.globalAlpha = 0.3
      ctx.drawImage(raw.c, -2, -1.5)
      ctx.restore()
      ctx.save()
      ctx.globalAlpha = 0.16
      for (let i = 0; i < 900; i++) {
        const x = Math.abs(hashNoise(i * 1.31, 11)) * w
        const y = Math.abs(hashNoise(i * 2.17, 5)) * h
        ctx.fillStyle = i % 3 ? 'rgba(255,255,255,0.5)' : 'rgba(120,110,160,0.45)'
        ctx.fillRect(x, y, 2, 2)
      }
      ctx.restore()
      break
    }
    case 'oil': {
      // chunky brush look: repeated offsets + saturation/contrast punch
      ctx.save()
      ctx.filter = 'saturate(1.75) contrast(1.35) brightness(1.02)'
      ctx.drawImage(raw.c, 0, 0)
      ctx.globalAlpha = 0.45
      for (const [dx, dy] of [[3, 1], [-2, 2], [1, -3], [-3, -2]]) {
        ctx.drawImage(raw.c, dx, dy)
      }
      ctx.globalAlpha = 0.3
      ctx.filter = 'saturate(2.1) contrast(1.5) blur(1px)'
      ctx.drawImage(raw.c, 0, 0)
      ctx.restore()
      ctx.filter = 'none'
      // impasto highlights
      ctx.save()
      ctx.globalCompositeOperation = 'overlay'
      ctx.globalAlpha = 0.22
      for (let i = 0; i < 260; i++) {
        const x = Math.abs(hashNoise(i * 3.7, 21)) * w
        const y = Math.abs(hashNoise(i * 2.9, 13)) * h
        ctx.fillStyle = hashNoise(i, 31) > 0 ? 'rgba(255,255,255,0.6)' : 'rgba(0,0,0,0.5)'
        const r = 2 + (i % 3)
        ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill()
      }
      ctx.restore()
      break
    }
    case 'cartoon': {
      // flat cel look: punchy colors + dark ink edges
      ctx.save()
      ctx.filter = 'saturate(2.4) contrast(2.2) brightness(1.08)'
      ctx.drawImage(raw.c, 0, 0)
      ctx.restore()
      // edge map: blurred inverted copy minus original → outlines
      const edge = getBuf('art-edge', w, h)
      edge.ctx.filter = 'blur(2.5px) invert(1) grayscale(1)'
      edge.ctx.drawImage(raw.c, 0, 0)
      edge.ctx.filter = 'none'
      ctx.save()
      ctx.globalCompositeOperation = 'multiply'
      ctx.filter = 'contrast(3.2) brightness(1.55) grayscale(1)'
      ctx.drawImage(edge.c, 0, 0)
      ctx.restore()
      ctx.filter = 'none'
      break
    }
    case 'halftone': {
      // print look: crunchy contrast + dot screen overlay
      ctx.save()
      ctx.filter = 'saturate(1.35) contrast(1.75) brightness(1.04)'
      ctx.drawImage(raw.c, 0, 0)
      ctx.restore()
      const dot = halftoneTile()
      if (dot) {
        const pattern = ctx.createPattern(dot, 'repeat')
        if (pattern) {
          ctx.save()
          ctx.globalCompositeOperation = 'multiply'
          ctx.globalAlpha = 0.5
          ctx.fillStyle = pattern
          ctx.fillRect(0, 0, w, h)
          ctx.restore()
        }
      }
      break
    }
  }
}

// cached halftone tile (rotated dot screen)
let halftoneTileCache: HTMLCanvasElement | null = null
function halftoneTile(): HTMLCanvasElement | null {
  if (halftoneTileCache) return halftoneTileCache
  try {
    const size = 8
    const c = document.createElement('canvas')
    c.width = size
    c.height = size
    const tc = c.getContext('2d')
    if (!tc) return null
    tc.fillStyle = 'rgba(255,255,255,0)'
    tc.fillRect(0, 0, size, size)
    tc.fillStyle = 'rgba(0,0,0,0.55)'
    tc.beginPath()
    tc.arc(size / 2, size / 2, size * 0.28, 0, Math.PI * 2)
    tc.fill()
    tc.beginPath()
    tc.arc(0, 0, size * 0.16, 0, Math.PI * 2)
    tc.fill()
    tc.beginPath()
    tc.arc(size, size, size * 0.16, 0, Math.PI * 2)
    tc.fill()
    tc.beginPath()
    tc.arc(size, 0, size * 0.16, 0, Math.PI * 2)
    tc.fill()
    tc.beginPath()
    tc.arc(0, size, size * 0.16, 0, Math.PI * 2)
    tc.fill()
    halftoneTileCache = c
    return c
  } catch {
    return null
  }
}

/** Warm/cool + green/magenta grade via soft overlay passes (not CSS-filterable). */
function applyGrade(ctx: CanvasRenderingContext2D, f: FilterState, w: number, h: number) {
  const temp = f.temperature ?? 0
  const tint = f.tint ?? 0
  if (!temp && !tint) return
  ctx.save()
  ctx.globalCompositeOperation = 'overlay'
  if (temp) {
    ctx.fillStyle = temp > 0 ? `rgba(255,148,60,${0.5 * temp})` : `rgba(70,160,255,${0.5 * -temp})`
    ctx.fillRect(0, 0, w, h)
  }
  if (tint) {
    ctx.fillStyle = tint > 0 ? `rgba(255,70,190,${0.4 * tint})` : `rgba(90,255,130,${0.4 * -tint})`
    ctx.fillRect(0, 0, w, h)
  }
  ctx.restore()
}

/** Build a shape-mask path centered on the frame. */
function maskPath(ctx: CanvasRenderingContext2D, shape: MaskShape, w: number, h: number) {
  const cx = w / 2, cy = h / 2
  const s = Math.min(w, h)
  ctx.beginPath()
  switch (shape) {
    case 'circle':
      ctx.ellipse(cx, cy, s * 0.5, s * 0.5, 0, 0, Math.PI * 2)
      break
    case 'rounded': {
      const rw = w * 0.92, rh = h * 0.92, r = s * 0.14
      const x0 = cx - rw / 2, y0 = cy - rh / 2
      ctx.moveTo(x0 + r, y0)
      ctx.arcTo(x0 + rw, y0, x0 + rw, y0 + rh, r)
      ctx.arcTo(x0 + rw, y0 + rh, x0, y0 + rh, r)
      ctx.arcTo(x0, y0 + rh, x0, y0, r)
      ctx.arcTo(x0, y0, x0 + rw, y0, r)
      ctx.closePath()
      break
    }
    case 'star': {
      const R = s * 0.52, r = R * 0.44
      for (let i = 0; i < 10; i++) {
        const ang = -Math.PI / 2 + (i * Math.PI) / 5
        const rad = i % 2 === 0 ? R : r
        const px = cx + Math.cos(ang) * rad
        const py = cy + Math.sin(ang) * rad
        if (i === 0) ctx.moveTo(px, py)
        else ctx.lineTo(px, py)
      }
      ctx.closePath()
      break
    }
    case 'heart': {
      const size = s * 0.62
      const top = cy - size * 0.42
      ctx.moveTo(cx, top + size * 0.34)
      ctx.bezierCurveTo(cx, top + size * 0.12, cx - size * 0.5, top - size * 0.14, cx - size * 0.5, top + size * 0.28)
      ctx.bezierCurveTo(cx - size * 0.5, top + size * 0.66, cx - size * 0.18, top + size * 0.86, cx, top + size * 1.12)
      ctx.bezierCurveTo(cx + size * 0.18, top + size * 0.86, cx + size * 0.5, top + size * 0.66, cx + size * 0.5, top + size * 0.28)
      ctx.bezierCurveTo(cx + size * 0.5, top - size * 0.14, cx, top + size * 0.12, cx, top + size * 0.34)
      ctx.closePath()
      break
    }
    case 'hexagon': {
      const R = s * 0.52
      for (let i = 0; i < 6; i++) {
        const ang = -Math.PI / 2 + (i * Math.PI) / 3
        const px = cx + Math.cos(ang) * R
        const py = cy + Math.sin(ang) * R
        if (i === 0) ctx.moveTo(px, py)
        else ctx.lineTo(px, py)
      }
      ctx.closePath()
      break
    }
    case 'diamond': {
      const R = s * 0.54
      ctx.moveTo(cx, cy - R)
      ctx.lineTo(cx + R * 0.82, cy)
      ctx.lineTo(cx, cy + R)
      ctx.lineTo(cx - R * 0.82, cy)
      ctx.closePath()
      break
    }
    default: break
  }
}

/** BlendMode → canvas composite operation. */
const BLEND_OPS: Record<BlendMode, GlobalCompositeOperation> = {
  normal: 'source-over',
  multiply: 'multiply',
  screen: 'screen',
  overlay: 'overlay',
  softLight: 'soft-light',
  hardLight: 'hard-light',
  lighten: 'lighten',
  darken: 'darken',
  difference: 'difference',
}

function blendOf(clip: Clip): GlobalCompositeOperation {
  return BLEND_OPS[clip.blend ?? 'normal'] ?? 'source-over'
}

function hexToRgb(hex: string): [number, number, number] {
  const h = hex.replace('#', '')
  const n = parseInt(h.length === 3 ? h.split('').map(c => c + c).join('') : h, 16)
  return Number.isFinite(n) ? [(n >> 16) & 255, (n >> 8) & 255, n & 255] : [0, 255, 0]
}

/**
 * Chroma key: zero the alpha of pixels close to the key color, with a smooth
 * feathered edge and optional spill suppression on partially kept pixels.
 * Runs on the finished clip buffer (works for video, images, proc assets,
 * and plays nicely with grade + effects that were already applied).
 */
function applyChromaKey(ctx: CanvasRenderingContext2D, w: number, h: number, chroma: ChromaKey) {
  let img: ImageData
  try { img = ctx.getImageData(0, 0, w, h) } catch { return }
  const d = img.data
  const [kr, kg, kb] = hexToRgb(chroma.color)
  const norm = 441.67 // max RGB distance
  const thr = (0.08 + clamp(chroma.similarity, 0, 1) * 0.5) * norm
  const feather = Math.max(0.02, clamp(chroma.feather, 0, 1)) * 0.45 * norm
  const hard = thr + feather
  const spillR = kr >= kg && kr >= kb
  const spillG = kg > kr && kg >= kb
  for (let i = 0; i < d.length; i += 4) {
    const a = d[i + 3]
    if (a === 0) continue
    const dr = d[i] - kr, dg = d[i + 1] - kg, db = d[i + 2] - kb
    const dist = Math.sqrt(dr * dr + dg * dg + db * db)
    if (dist <= thr) {
      d[i + 3] = 0
      continue
    }
    if (dist < hard) {
      const keep = (dist - thr) / feather
      d[i + 3] = a * keep
    }
    // spill suppression: pull the dominant key channel toward the other two
    // (stronger the closer the pixel is to the key range)
    if (chroma.spill && dist < hard * 2) {
      const wgt = Math.max(0, 1 - dist / (hard * 2)) * 0.8
      if (spillG) {
        const avg = (d[i] + d[i + 2]) / 2
        d[i + 1] = d[i + 1] * (1 - wgt) + avg * wgt
      } else if (spillR) {
        const avg = (d[i + 1] + d[i + 2]) / 2
        d[i] = d[i] * (1 - wgt) + avg * wgt
      } else {
        const avg = (d[i] + d[i + 1]) / 2
        d[i + 2] = d[i + 2] * (1 - wgt) + avg * wgt
      }
    }
  }
  ctx.putImageData(img, 0, 0)
}

/** Draw media clip content (full-frame) into ctx with art filters, color filters + overlay effects */
function drawMediaContent(
  ctx: CanvasRenderingContext2D, clip: Clip, asset: MediaAsset, localSrcTime: number, w: number, h: number, timelineLocal: number,
) {
  ctx.save()
  ctx.filter = filterToCss(clip.filter)

  drawArtSource(ctx, clip, asset, localSrcTime, w, h)
  ctx.restore()

  applyGrade(ctx, clip.filter, w, h)

  // ---- clip effects overlays ----
  if (clip.effects.length) {
    if (clip.effects.includes('mirror')) {
      // redraw mirrored (cheap approximation: overlay flipped copy)
      ctx.save()
      ctx.globalAlpha = 0.999
      ctx.translate(w, 0)
      ctx.scale(-1, 1)
      ctx.globalCompositeOperation = 'difference'
      ctx.filter = filterToCss(clip.filter)
      if (asset.kind === 'proc-video' && asset.draw) asset.draw(ctx, localSrcTime, w, h)
      else if (asset.el) {
        const { sw, sh } = sourceSize(asset)
        if (sw && sh) {
          const fit = Math.max(w / sw, h / sh)
          const dw = sw * fit, dh = sh * fit
          try { ctx.drawImage(asset.el, (w - dw) / 2, (h - dh) / 2, dw, dh) } catch { /* noop */ }
        }
      }
      ctx.restore()
      ctx.globalCompositeOperation = 'source-over'
    }
    if (clip.effects.includes('vignette')) {
      const g = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.42, w / 2, h / 2, Math.max(w, h) * 0.75)
      g.addColorStop(0, 'rgba(0,0,0,0)')
      g.addColorStop(1, 'rgba(0,0,0,0.5)')
      ctx.fillStyle = g
      ctx.fillRect(0, 0, w, h)
    }
    if (clip.effects.includes('grain')) {
      ctx.save()
      ctx.globalAlpha = 0.07
      for (let i = 0; i < 700; i++) {
        const x = Math.abs(hashNoise(i * 1.7 + Math.floor(timelineLocal * 24), 3)) * w
        const y = Math.abs(hashNoise(i * 2.3 + Math.floor(timelineLocal * 24), 7)) * h
        ctx.fillStyle = i % 2 ? '#fff' : '#000'
        ctx.fillRect(x, y, 2, 2)
      }
      ctx.restore()
    }
    if (clip.effects.includes('letterbox')) {
      const barH = h * 0.11
      ctx.fillStyle = '#000'
      ctx.fillRect(0, 0, w, barH)
      ctx.fillRect(0, h - barH, w, barH)
    }
    if (clip.effects.includes('lightLeak')) {
      ctx.save()
      ctx.globalCompositeOperation = 'screen'
      const g = ctx.createRadialGradient(w * 0.85, h * 0.1, 0, w * 0.85, h * 0.1, w * 0.5)
      const flick = 0.5 + 0.2 * Math.sin(timelineLocal * 3.1)
      g.addColorStop(0, `rgba(255,170,80,${0.35 * flick})`)
      g.addColorStop(0.5, `rgba(255,120,60,${0.12 * flick})`)
      g.addColorStop(1, 'rgba(255,120,60,0)')
      ctx.fillStyle = g
      ctx.fillRect(0, 0, w, h)
      ctx.restore()
    }
    if (clip.effects.includes('flash')) {
      const a = Math.max(0, 0.75 - timelineLocal * 2.2)
      if (a > 0) {
        ctx.fillStyle = `rgba(255,255,255,${a})`
        ctx.fillRect(0, 0, w, h)
      }
    }
    if (clip.effects.includes('rgbSplit')) {
      // chromatic aberration: snapshot the graded frame, then re-screen
      // red-shifted / cyan-shifted copies offset sideways
      const snap = getBuf('fx-rgb', w, h)
      snap.ctx.drawImage(ctx.canvas, 0, 0)
      const off = Math.max(2, w * 0.007)
      ctx.save()
      ctx.globalCompositeOperation = 'screen'
      ctx.globalAlpha = 0.4
      ctx.filter = 'sepia(1) saturate(9) hue-rotate(-55deg)'
      ctx.drawImage(snap.c, -off, 0, w, h)
      ctx.filter = 'sepia(1) saturate(9) hue-rotate(125deg)'
      ctx.drawImage(snap.c, off, 0, w, h)
      ctx.restore()
    }
    if (clip.effects.includes('glitch')) {
      // digital glitch: horizontal strip displacement + tinted scan blocks,
      // state changes ~11x per second (seeded, deterministic per frame)
      const seed = Math.floor(timelineLocal * 11)
      const snap = getBuf('fx-glitch', w, h)
      snap.ctx.drawImage(ctx.canvas, 0, 0)
      const slices = 5 + Math.floor(Math.abs(hashNoise(seed, 11)) * 4)
      for (let i = 0; i < slices; i++) {
        const sy = Math.abs(hashNoise(seed * 7 + i, 3)) * (h - 4)
        const sh = 3 + Math.abs(hashNoise(seed * 13 + i, 5)) * (h * 0.08)
        const dx = hashNoise(seed * 17 + i, 9) * w * 0.09
        ctx.drawImage(snap.c, 0, sy, w, sh, dx, sy, w, sh)
      }
      ctx.save()
      ctx.globalCompositeOperation = 'screen'
      for (let i = 0; i < 3; i++) {
        if (hashNoise(seed * 23 + i, 13) > 0.55) {
          const by = Math.abs(hashNoise(seed * 29 + i, 17)) * h
          const bh = 2 + Math.abs(hashNoise(seed * 31 + i, 19)) * 10
          ctx.fillStyle = i % 2 ? 'rgba(255,60,120,0.35)' : 'rgba(60,220,255,0.35)'
          ctx.fillRect(hashNoise(seed * 37 + i, 23) * w * 0.1, by, w, bh)
        }
      }
      ctx.restore()
    }
    if (clip.effects.includes('pixelate')) {
      // chunky pixels: snapshot → downscale → nearest-neighbor upscale
      const snap = getBuf('fx-pixel', w, h)
      snap.ctx.drawImage(ctx.canvas, 0, 0)
      const bw = Math.max(3, Math.round(w / 56))
      const sw = Math.max(2, Math.ceil(w / bw))
      const sh = Math.max(2, Math.ceil(h / bw))
      const small = getBuf('fx-pixel-small', sw, sh)
      small.ctx.imageSmoothingEnabled = true
      small.ctx.clearRect(0, 0, sw, sh)
      small.ctx.drawImage(snap.c, 0, 0, sw, sh)
      ctx.save()
      ctx.imageSmoothingEnabled = false
      ctx.drawImage(small.c, 0, 0, sw, sh, 0, 0, w, h)
      ctx.restore()
    }
    if (clip.effects.includes('bloom')) {
      // soft glow: blurred bright copy screened back over the graded frame
      const snap = getBuf('fx-bloom', w, h)
      snap.ctx.drawImage(ctx.canvas, 0, 0)
      ctx.save()
      ctx.globalCompositeOperation = 'screen'
      ctx.globalAlpha = 0.42
      ctx.filter = 'blur(16px) brightness(1.3) saturate(1.12)'
      ctx.drawImage(snap.c, 0, 0)
      ctx.restore()
    }
    if (clip.effects.includes('matrix')) {
      // green monochrome (luma kept, hue+sat taken from source fill) +
      // scanlines + deterministic falling code streaks
      ctx.save()
      ctx.globalCompositeOperation = 'saturation'
      ctx.fillStyle = '#808080'
      ctx.fillRect(0, 0, w, h)
      ctx.globalCompositeOperation = 'color'
      ctx.fillStyle = 'rgb(72,255,124)'
      ctx.fillRect(0, 0, w, h)
      ctx.restore()
      ctx.save()
      ctx.globalAlpha = 0.16
      ctx.fillStyle = '#000'
      for (let y = 0; y < h; y += 4) ctx.fillRect(0, y, w, 2)
      const seed = Math.floor(timelineLocal * 7)
      ctx.globalCompositeOperation = 'screen'
      for (let i = 0; i < 9; i++) {
        const cx = Math.abs(hashNoise(seed * 5 + i, 31)) * w
        const head = Math.abs(hashNoise(seed * 3 + i, 37)) * h
        const tail = 40 + Math.abs(hashNoise(seed * 7 + i, 41)) * 130
        const g = ctx.createLinearGradient(0, head - tail, 0, head)
        g.addColorStop(0, 'rgba(60,255,120,0)')
        g.addColorStop(1, `rgba(160,255,190,${0.5 * (0.4 + 0.6 * Math.abs(hashNoise(seed + i, 43)))})`)
        ctx.fillStyle = g
        ctx.fillRect(cx, head - tail, 3, tail)
      }
      ctx.restore()
    }
    if (clip.effects.includes('infrared')) {
      // infrared-film look: hue-rotated channel remix (greens go magenta/red)
      const snap = getBuf('fx-infra', w, h)
      snap.ctx.drawImage(ctx.canvas, 0, 0)
      ctx.save()
      ctx.clearRect(0, 0, w, h)
      ctx.filter = 'hue-rotate(145deg) saturate(1.6) contrast(1.18) brightness(1.02)'
      ctx.drawImage(snap.c, 0, 0)
      ctx.restore()
    }
  }

  // chroma key (green/blue screen) — cuts holes through grade + effects
  if (clip.chroma) applyChromaKey(ctx, w, h, clip.chroma)

  // shape mask: keep only the path area (crops effects + grade with it)
  const mask = clip.mask && clip.mask !== 'none' ? clip.mask : null
  if (mask) {
    ctx.save()
    ctx.globalCompositeOperation = 'destination-in'
    ctx.fillStyle = '#fff'
    maskPath(ctx, mask, w, h)
    ctx.fill()
    ctx.restore()
  }
}

/** Compute transform values for a media clip */
function mediaTransform(clip: Clip, timelineLocal: number, w = 800, h = 800): { scale: number; dx: number; dy: number; rot: number; alpha: number } {
  let scale = clip.scale
  let dx = 0
  let dy = 0
  let rot = clip.rotation
  let alpha = clip.opacity

  // ◆ property keyframes (compose multiplicatively/additively so camera
  // moves, Ken Burns and entrance/exit animations stack on top)
  const kfs = clip.kf
  if (kfs) {
    const kp = clamp(timelineLocal / Math.max(0.001, clip.duration), 0, 1)
    const kScale = evalKeyframes(kfs.scale, kp)
    if (kScale !== null) scale *= kScale
    const kx = evalKeyframes(kfs.x, kp)
    if (kx !== null) dx += kx * w
    const ky = evalKeyframes(kfs.y, kp)
    if (ky !== null) dy += ky * h
    const kRot = evalKeyframes(kfs.rotation, kp)
    if (kRot !== null) rot += kRot
    const kAlpha = evalKeyframes(kfs.opacity, kp)
    if (kAlpha !== null) alpha *= clamp(kAlpha, 0, 1)
  }

  if (clip.effects.includes('shake')) {
    const amp = 6 * (Math.min(1, 1))
    dx += hashNoise(timelineLocal * 29, 1) * amp
  }
  if (clip.effects.includes('zoomPulse')) {
    scale *= 1 + 0.045 * (0.5 + 0.5 * Math.sin(timelineLocal * Math.PI * 2 * 1.1))
  }
  if (clip.kenburns !== 0) {
    const p = clamp(timelineLocal / Math.max(0.001, clip.duration), 0, 1)
    const kb = Math.abs(clip.kenburns)
    scale *= clip.kenburns > 0 ? 1 + kb * p : 1 + kb * (1 - p)
  }

  // cinematic camera-move preset (applies over the clip's duration)
  const cam = clip.camera ?? 'none'
  if (cam !== 'none') {
    const raw = clamp(timelineLocal / Math.max(0.001, clip.duration), 0, 1)
    const p = easeOut(raw)
    switch (cam) {
      case 'zoomIn':
        scale *= 1 + 0.28 * p
        break
      case 'zoomOut':
        scale *= 1 + 0.28 * (1 - p)
        break
      case 'panLeft':
        scale *= 1.18
        dx += w * 0.2 * (1 - 2 * p)
        break
      case 'panRight':
        scale *= 1.18
        dx -= w * 0.2 * (1 - 2 * p)
        break
      case 'zoomPunch': {
        // rhythmic punch every second, decaying fast (beat-sync friendly)
        const t = timelineLocal % 1
        scale *= 1 + 0.12 * Math.max(0, 1 - t / 0.16)
        break
      }
      case 'handheld': {
        // slow breathing motion — subtle, human
        const t = timelineLocal * 1.6
        dx += (hashNoise(t, 7.3) - 0.5) * 9
        dy += (hashNoise(t, 12.9) - 0.5) * 9
        rot += (hashNoise(t, 3.1) - 0.5) * 1.6
        scale *= 1.04
        break
      }
      case 'orbit':
        rot += Math.sin(timelineLocal * 0.9) * 2.6
        scale *= 1.07
        dx += Math.sin(timelineLocal * 0.9) * 22
        dy += Math.cos(timelineLocal * 0.7) * 14
        break
      case 'riseUp':
        scale *= 1.12 - 0.06 * p
        dy += h * 0.14 * (1 - p)
        break
    }
  }

  // entrance/exit animation presets (CapCut-style, `p` = 1 fully placed, 0 fully "out")
  const ad = clamp(clip.animDur ?? 0.5, 0.1, 2)
  const applyAnim = (kind: MediaAnim | undefined, pRaw: number) => {
    if (!kind || kind === 'none') return
    const p = easeOut(clamp(pRaw, 0, 1))
    switch (kind) {
      case 'fade':
        alpha *= p
        break
      case 'zoomIn':
        scale *= 0.55 + 0.45 * p
        alpha *= clamp(p * 1.8, 0, 1)
        break
      case 'zoomOut':
        scale *= 1 + 0.5 * (1 - p)
        alpha *= clamp(p * 1.8, 0, 1)
        break
      case 'slideLeft':
        dx += (1 - p) * w * 0.55
        break
      case 'slideRight':
        dx -= (1 - p) * w * 0.55
        break
      case 'slideUp':
        dy += (1 - p) * h * 0.55
        break
      case 'slideDown':
        dy -= (1 - p) * h * 0.55
        break
      case 'pop':
        scale *= Math.max(0.001, easeBack(p))
        alpha *= clamp(p * 2.2, 0, 1)
        break
      case 'spin':
        rot += (1 - p) * 240
        scale *= 0.55 + 0.45 * p
        alpha *= clamp(p * 1.6, 0, 1)
        break
      default: break
    }
  }
  if (clip.animIn) applyAnim(clip.animIn, timelineLocal / ad)
  if (clip.animOut) applyAnim(clip.animOut, (clip.duration - timelineLocal) / ad)

  return { scale, dx: dx + clip.x * w, dy: dy + clip.y * h, rot, alpha }
}

function compositeClip(
  target: CanvasRenderingContext2D, buf: HTMLCanvasElement, clip: Clip, w: number, h: number, timelineLocal: number, extraScale = 1, extraAlpha = 1, extraDx = 0, extraDy = 0, extraRot = 0,
) {
  const tr = mediaTransform(clip, timelineLocal, w, h)
  const scale = tr.scale * extraScale
  target.save()
  target.globalAlpha = clamp(tr.alpha * extraAlpha, 0, 1)
  target.globalCompositeOperation = blendOf(clip)
  target.translate(w / 2 + tr.dx + extraDx, h / 2 + tr.dy + extraDy)
  if (tr.rot || extraRot) target.rotate(((tr.rot + extraRot) * Math.PI) / 180)
  target.scale(scale, scale)
  if (clip.flipH || clip.flipV) target.scale(clip.flipH ? -1 : 1, clip.flipV ? -1 : 1)
  target.drawImage(buf, -w / 2, -h / 2, w, h)
  target.restore()
}

// ---------- TEXT ----------
function drawTextClip(ctx: CanvasRenderingContext2D, clip: Clip, w: number, h: number, timelineLocal: number) {
  const t = clip.text
  if (!t) return
  const d = Math.max(0.001, t.animDuration)
  const p = clamp(timelineLocal / d, 0, 1)

  let alpha = 1
  let dy = 0
  let scale = 1
  let visibleChars = t.content.length
  let clipW = 1

  switch (t.animation) {
    case 'fadeIn': alpha = easeOut(p); break
    case 'slideUp': alpha = easeOut(p); dy = (1 - easeOut(p)) * h * 0.09; break
    case 'slideDown': alpha = easeOut(p); dy = -(1 - easeOut(p)) * h * 0.09; break
    case 'pop': alpha = Math.min(1, p * 3); scale = 0.4 + 0.6 * easeBack(p); break
    case 'typewriter': visibleChars = Math.ceil(t.content.length * easeOut(p)); break
    case 'bounce': scale = 1 + 0.28 * Math.abs(Math.sin(p * Math.PI * 2.4)) * (1 - p * 0.6); alpha = Math.min(1, p * 4); break
    case 'wipeIn': clipW = easeOut(p); alpha = 1; break
    case 'karaoke': {
      const pulse = 1 + 0.055 * Math.sin(timelineLocal * Math.PI * 2 * 2.2)
      scale = pulse
      alpha = easeOut(p)
      break
    }
    default: break
  }
  if (timelineLocal > clip.duration - 0.25) {
    alpha *= clamp((clip.duration - timelineLocal) / 0.25, 0, 1)
  }

  // ◆ property keyframes — same units as media clips, applied over the
  // text's own animation state
  const kfs = clip.kf
  let kdx = 0, kdy = 0, kRot = 0, kAlpha = 1, kScale = 1
  if (kfs) {
    const kp = clamp(timelineLocal / Math.max(0.001, clip.duration), 0, 1)
    const ks = evalKeyframes(kfs.scale, kp)
    if (ks !== null) kScale = ks
    const kx = evalKeyframes(kfs.x, kp)
    if (kx !== null) kdx = kx
    const ky = evalKeyframes(kfs.y, kp)
    if (ky !== null) kdy = ky
    const kr = evalKeyframes(kfs.rotation, kp)
    if (kr !== null) kRot = kr
    const ko = evalKeyframes(kfs.opacity, kp)
    if (ko !== null) kAlpha = clamp(ko, 0, 1)
  }

  const sizePx = t.size * (h / 1080)
  const font = `${t.italic ? 'italic ' : ''}${t.bold ? '700' : '400'} ${sizePx}px "${t.font}", sans-serif`
  ctx.save()
  ctx.font = font
  ctx.textBaseline = 'middle'

  // word-wrap long lines to fit canvas width
  const maxW = w * 0.88
  const rawLines = (t.upper ? t.content.toUpperCase() : t.content).split('\n')
  const sliced = rawLines.map(l => l.slice(0, visibleChars))
  const lines: string[] = []
  for (const seg of sliced) {
    if (ctx.measureText(seg).width <= maxW) {
      lines.push(seg)
      continue
    }
    const words = seg.split(' ')
    let cur = ''
    for (const word of words) {
      const test = cur ? `${cur} ${word}` : word
      if (ctx.measureText(test).width > maxW && cur) {
        lines.push(cur)
        cur = word
      } else {
        cur = test
      }
    }
    if (cur) lines.push(cur)
  }
  void rawLines

  const lineH = sizePx * 1.18
  const cx = w / 2 + (clip.x + kdx) * w
  const cy = h / 2 + (clip.y + kdy) * h + dy
  ctx.translate(cx, cy)
  ctx.scale(scale * kScale, scale * kScale)
  ctx.rotate(((clip.rotation + kRot) * Math.PI) / 180)
  ctx.globalAlpha = clamp(alpha * clip.opacity * kAlpha, 0, 1)

  if (clipW < 1) {
    const widest = Math.max(...lines.map(l => ctx.measureText(l).width), 10)
    ctx.beginPath()
    ctx.rect(-widest / 2 - sizePx, -lineH * lines.length, widest * clipW + sizePx * 2, lineH * lines.length * 2)
    ctx.clip()
  }

  ctx.textAlign = t.align
  const startX = t.align === 'center' ? 0 : t.align === 'left' ? -Math.max(...lines.map(l => ctx.measureText(l).width), 0) / 2 : Math.max(...lines.map(l => ctx.measureText(l).width), 0) / 2

  lines.forEach((line, i) => {
    const y = (i - (lines.length - 1) / 2) * lineH
    const x = t.align === 'center' ? 0 : t.align === 'left' ? startX : startX
    if (t.bgColor && t.bgColor !== 'transparent') {
      const wLine = ctx.measureText(line).width
      const pad = t.bgPadding * (h / 1080)
      const bx = t.align === 'center' ? -wLine / 2 - pad : t.align === 'left' ? -pad : -wLine - pad
      ctx.fillStyle = t.bgColor
      const rx = bx, ry = y - lineH / 2 - pad * 0.35, rw = wLine + pad * 2, rh = lineH + pad * 0.7
      const r = Math.min(rh / 2, 14 * (h / 1080))
      ctx.beginPath()
      ctx.roundRect(rx, ry, rw, rh, r)
      ctx.fill()
    }
    if (t.shadow) {
      ctx.shadowColor = 'rgba(0,0,0,0.6)'
      ctx.shadowBlur = 14 * (h / 1080)
      ctx.shadowOffsetY = 4 * (h / 1080)
    } else {
      ctx.shadowColor = 'transparent'
      ctx.shadowBlur = 0
    }
    if (t.strokeWidth > 0) {
      ctx.lineJoin = 'round'
      ctx.strokeStyle = t.strokeColor
      ctx.lineWidth = t.strokeWidth * (h / 1080)
      ctx.strokeText(line, x, y)
    }
    ctx.shadowColor = 'transparent'
    ctx.fillStyle = t.color
    ctx.fillText(line, x, y)
  })
  ctx.restore()
}

// ---------- ELEMENTS ----------
function drawElementClip(ctx: CanvasRenderingContext2D, clip: Clip, w: number, h: number, timelineLocal: number) {
  const el = clip.element
  if (!el) return
  const d = Math.max(0.001, el.animDuration)
  const p = clamp(timelineLocal / d, 0, 1)
  let alpha = 1, scale = 1, dy = 0
  switch (el.animation) {
    case 'fadeIn': alpha = easeOut(p); break
    case 'slideUp': alpha = easeOut(p); dy = (1 - easeOut(p)) * h * 0.08; break
    case 'slideDown': alpha = easeOut(p); dy = -(1 - easeOut(p)) * h * 0.08; break
    case 'pop': alpha = Math.min(1, p * 3); scale = 0.3 + 0.7 * easeBack(p); break
    case 'bounce': scale = 1 + 0.25 * Math.abs(Math.sin(p * Math.PI * 2.2)) * (1 - p * 0.5); alpha = Math.min(1, p * 4); break
    case 'typewriter': case 'wipeIn': case 'karaoke': alpha = easeOut(p); break
    // sticker motions (elements only)
    case 'spin': case 'shakeLoop': case 'wiggle': alpha = Math.min(1, p * 6); break
    case 'float': alpha = easeOut(p); break
    case 'popOut': {
      const tail = 0.45
      const q = clamp((timelineLocal - (clip.duration - tail)) / tail, 0, 1)
      if (timelineLocal > clip.duration - tail) {
        scale = 1 - 0.85 * q * q
        alpha = 1 - q
      } else {
        scale = 0.3 + 0.7 * easeBack(p)
        alpha = Math.min(1, p * 3)
      }
      break
    }
    default: break
  }
  if (el.animation !== 'popOut' && timelineLocal > clip.duration - 0.25) alpha *= clamp((clip.duration - timelineLocal) / 0.25, 0, 1)

  // ◆ property keyframes — same units as media/text clips
  const kfs = clip.kf
  let kdx = 0, kdy = 0, kAlpha = 1, kScale = 1
  if (kfs) {
    const kp = clamp(timelineLocal / Math.max(0.001, clip.duration), 0, 1)
    const ks = evalKeyframes(kfs.scale, kp)
    if (ks !== null) kScale = ks
    const kx = evalKeyframes(kfs.x, kp)
    if (kx !== null) kdx = kx
    const ky = evalKeyframes(kfs.y, kp)
    if (ky !== null) kdy = ky
    const ko = evalKeyframes(kfs.opacity, kp)
    if (ko !== null) kAlpha = clamp(ko, 0, 1)
  }

  ctx.save()
  ctx.globalAlpha = clamp(alpha * clip.opacity * kAlpha, 0, 1)
  const cx = w / 2 + (clip.x + kdx) * w
  const cy = h / 2 + (clip.y + kdy) * h + dy
  ctx.translate(cx, cy)
  ctx.scale(scale * kScale, scale * kScale)
  let rot = clip.rotation
  // sticker motion deltas (continuous loops over time)
  if (el.animation === 'spin') rot += timelineLocal * 220
  if (el.animation === 'wiggle') rot += Math.sin(timelineLocal * 11) * 14
  if (el.animation === 'shakeLoop') {
    ctx.translate(Math.sin(timelineLocal * 34) * 5, Math.cos(timelineLocal * 27) * 4)
    rot += Math.sin(timelineLocal * 40) * 6
  }
  if (el.animation === 'float') {
    ctx.translate(Math.sin(timelineLocal * 2.3) * 7, Math.sin(timelineLocal * 3.1) * 9)
  }
  ctx.rotate((rot * Math.PI) / 180)

  const unit = h / 1080
  if (el.glyph.startsWith('CTA-') || el.glyph.startsWith('WIDGET-')) {
    const label = el.glyph === 'CTA-SUBSCRIBE' ? 'INSCREVA-SE'
      : el.glyph === 'CTA-LIKE' ? 'CURTIR 👍'
      : el.glyph === 'CTA-LINK' ? 'LINK NA BIO'
      : el.glyph === 'WIDGET-PRICE' ? 'OFERTA R$ 49,90'
      : el.glyph === 'WIDGET-LIVE' ? 'AO VIVO'
      : ''
    ctx.textBaseline = 'middle'
    if (el.glyph === 'WIDGET-BAR') {
      const bw = w * 0.4, bh = 16 * unit
      ctx.fillStyle = 'rgba(255,255,255,0.18)'
      ctx.beginPath(); ctx.roundRect(-bw / 2, -bh / 2, bw, bh, bh / 2); ctx.fill()
      const prog = clamp((timelineLocal / Math.max(0.1, clip.duration)) , 0, 1)
      ctx.fillStyle = el.color
      ctx.beginPath(); ctx.roundRect(-bw / 2, -bh / 2, bw * prog, bh, bh / 2); ctx.fill()
    } else {
      ctx.font = `700 ${el.size * unit * 0.62}px Arial`
      const tw = ctx.measureText(label).width
      const padX = 34 * unit
      const bh = el.size * unit * 1.35
      ctx.fillStyle = el.color
      ctx.beginPath()
      ctx.roundRect(-tw / 2 - padX, -bh / 2, tw + padX * 2, bh, bh / 2)
      ctx.fill()
      if (el.glyph === 'WIDGET-LIVE') {
        ctx.fillStyle = '#fff'
        const blink = 0.5 + 0.5 * Math.sin(timelineLocal * 6)
        ctx.globalAlpha = clamp(alpha * blink, 0, 1)
        ctx.beginPath(); ctx.arc(-tw / 2 - padX + 26 * unit, 0, 10 * unit, 0, Math.PI * 2); ctx.fill()
        ctx.globalAlpha = clamp(alpha * clip.opacity, 0, 1)
      }
      ctx.fillStyle = '#fff'
      ctx.textAlign = 'center'
      ctx.fillText(label, 0, 2 * unit)
    }
  } else {
    ctx.font = `${el.size * unit}px "Segoe UI Emoji", "Apple Color Emoji", sans-serif`
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(el.glyph, 0, 0)
  }
  ctx.restore()
}

// ---------- TRANSITIONS ----------
function drawTransition(
  main: CanvasRenderingContext2D, scene: Scene, clip: Clip, prev: Clip | undefined, p: number, w: number, h: number, time: number,
) {
  const type = clip.transition.type
  const e = easeOut(p)
  const bufCur = getBuf('cur', w, h)
  renderClipTo(bufCur.ctx, scene, clip, time, w, h)

  if (!prev) {
    main.drawImage(bufCur.c, 0, 0)
    return
  }
  const bufPrev = getBuf('prev', w, h)
  const prevLocal = Math.max(prev.trimIn, sourceTimeAt(prev, prev.start + prev.duration) - 0.001)
  renderMediaOnly(bufPrev.ctx, scene, prev, prevLocal, w, h)

  switch (type) {
    case 'fade':
      main.globalAlpha = 1 - e
      main.drawImage(bufPrev.c, 0, 0)
      main.globalAlpha = e
      main.drawImage(bufCur.c, 0, 0)
      main.globalAlpha = 1
      break
    case 'slideLeft':
      main.drawImage(bufPrev.c, -e * w, 0)
      main.drawImage(bufCur.c, (1 - e) * w, 0)
      break
    case 'slideRight':
      main.drawImage(bufPrev.c, e * w, 0)
      main.drawImage(bufCur.c, -(1 - e) * w, 0)
      break
    case 'slideUp':
      main.drawImage(bufPrev.c, 0, -e * h)
      main.drawImage(bufCur.c, 0, (1 - e) * h)
      break
    case 'zoom': {
      main.globalAlpha = 1 - e
      const s1 = 1 + e * 0.35
      main.save(); main.translate(w / 2, h / 2); main.scale(s1, s1); main.drawImage(bufPrev.c, -w / 2, -h / 2, w, h); main.restore()
      main.globalAlpha = e
      const s2 = 1.35 - 0.35 * e
      main.save(); main.translate(w / 2, h / 2); main.scale(s2, s2); main.drawImage(bufCur.c, -w / 2, -h / 2, w, h); main.restore()
      main.globalAlpha = 1
      break
    }
    case 'glitch': {
      main.drawImage(bufPrev.c, 0, 0)
      main.save()
      const slices = 9
      for (let i = 0; i < slices; i++) {
        const sy = (i / slices) * h
        const sh = h / slices
        const off = e > (i / slices) ? hashNoise(i * 3.7 + Math.floor(time * 30), i) * w * 0.18 * (1 - e) : w * 0.4
        main.drawImage(bufCur.c, 0, sy, w, sh, off, sy, w, sh)
      }
      main.restore()
      break
    }
    case 'spin': {
      main.globalAlpha = 1 - e
      main.drawImage(bufPrev.c, 0, 0)
      main.globalAlpha = e
      main.save()
      main.translate(w / 2, h / 2)
      main.rotate((1 - e) * Math.PI / 3)
      main.scale(0.5 + 0.5 * e, 0.5 + 0.5 * e)
      main.drawImage(bufCur.c, -w / 2, -h / 2, w, h)
      main.restore()
      main.globalAlpha = 1
      break
    }
    case 'pixel': {
      const tiny = getBuf('tiny', Math.max(8, Math.round(40 * e)), Math.max(8, Math.round(40 * e / (w / h))))
      const tctx = tiny.ctx
      tctx.imageSmoothingEnabled = false
      tctx.drawImage(e < 0.5 ? bufPrev.c : bufCur.c, 0, 0, tiny.c.width, tiny.c.height)
      main.save()
      main.globalAlpha = e < 0.5 ? 1 : e
      main.imageSmoothingEnabled = false
      main.drawImage(tiny.c, 0, 0, tiny.c.width, tiny.c.height, 0, 0, w, h)
      main.imageSmoothingEnabled = true
      main.restore()
      break
    }
    case 'wipeRight':
      main.drawImage(bufPrev.c, 0, 0)
      main.save()
      main.beginPath()
      main.rect(0, 0, e * w, h)
      main.clip()
      main.drawImage(bufCur.c, 0, 0)
      main.restore()
      break
    case 'blurDissolve': {
      main.globalAlpha = 1 - e
      main.filter = `blur(${(1 - e) * 0 + e * 10}px)`
      main.drawImage(bufPrev.c, 0, 0)
      main.filter = 'none'
      main.globalAlpha = e
      main.filter = `blur(${(1 - e) * 12}px)`
      main.drawImage(bufCur.c, 0, 0)
      main.filter = 'none'
      main.globalAlpha = 1
      break
    }
    case 'irisIn': {
      // circular reveal expanding from the center
      main.drawImage(bufPrev.c, 0, 0)
      main.save()
      main.beginPath()
      main.arc(w / 2, h / 2, e * Math.hypot(w, h) / 2, 0, Math.PI * 2)
      main.clip()
      main.drawImage(bufCur.c, 0, 0)
      main.restore()
      break
    }
    case 'flipX': {
      // prev squeezes out, cur unfolds in (horizontal flip feel)
      main.save()
      main.translate(w / 2, 0)
      main.scale(1 - p * 0.5, 1)
      main.drawImage(bufPrev.c, -w / 2, 0)
      main.restore()
      main.save()
      main.translate(w / 2, 0)
      main.scale(Math.max(0.001, p), 1)
      main.globalAlpha = Math.min(1, p * 2)
      main.drawImage(bufCur.c, -w / 2, 0)
      main.restore()
      break
    }
    default:
      main.drawImage(bufCur.c, 0, 0)
  }
}

/** Render single media clip fully into a ctx (own buffer, transitions resolved inside) */
function renderClipTo(ctx: CanvasRenderingContext2D, scene: Scene, clip: Clip, time: number, w: number, h: number) {
  const asset = clip.assetId ? scene.assets[clip.assetId] : undefined
  if (!asset) {
    ctx.fillStyle = '#111'
    ctx.fillRect(0, 0, w, h)
    return
  }
  const local = sourceTimeAt(clip, time)
  const buf = getBuf('clip', w, h)
  drawMediaContent(buf.ctx, clip, asset, local, w, h, time - clip.start)
  ctx.drawImage(buf.c, 0, 0)
}

function renderMediaOnly(ctx: CanvasRenderingContext2D, scene: Scene, clip: Clip, localSrcTime: number, w: number, h: number) {
  const asset = clip.assetId ? scene.assets[clip.assetId] : undefined
  if (!asset) {
    ctx.fillStyle = '#111'
    ctx.fillRect(0, 0, w, h)
    return
  }
  const buf = getBuf('clip', w, h)
  drawMediaContent(buf.ctx, clip, asset, localSrcTime, w, h, clip.duration - 0.01)
  ctx.drawImage(buf.c, 0, 0)
}

/** Find the clip that precedes the given clip on the same track (for transitions) */
function prevClipOf(clips: Clip[], clip: Clip): Clip | undefined {
  let best: Clip | undefined
  for (const c of clips) {
    if (c.trackId !== clip.trackId || c.id === clip.id) continue
    const end = c.start + c.duration
    if (end <= clip.start + 0.02 && (!best || end > best.start + best.duration)) best = c
  }
  return best
}

/** MAIN ENTRY: render the full frame at timeline position `time` */
export function renderFrame(main: CanvasRenderingContext2D, scene: Scene, time: number, w: number, h: number) {
  main.setTransform(1, 0, 0, 1, 0, 0)
  main.clearRect(0, 0, w, h)
  main.fillStyle = scene.project.bgColor || '#000'
  main.fillRect(0, 0, w, h)

  const typeOrder: Record<string, number> = { video: 0, overlay: 1, text: 2 }
  const visualTracks = scene.tracks
    .filter(t => t.type !== 'audio' && !t.hidden)
    .sort((a, b) => (typeOrder[a.type] ?? 9) - (typeOrder[b.type] ?? 9))

  for (const track of visualTracks) {
    if (track.locked && track.hidden) continue
    const active = scene.clips.find(c => c.trackId === track.id && time >= c.start && time < c.start + c.duration)
    if (!active) continue

    // transition window?
    const tr = active.transition
    if (tr && tr.type !== 'none' && time < active.start + tr.duration && active.start > 0.001) {
      const p = clamp((time - active.start) / Math.max(0.05, tr.duration), 0, 1)
      const prev = prevClipOf(scene.clips, active)
      drawTransition(main, scene, active, prev, p, w, h, time)
    } else if (active.kind === 'media') {
      const asset = active.assetId ? scene.assets[active.assetId] : undefined
      if (!asset) continue
      const local = sourceTimeAt(active, time)
      const buf = getBuf('clip', w, h)
      drawMediaContent(buf.ctx, active, asset, local, w, h, time - active.start)
      compositeClip(main, buf.c, active, w, h, time - active.start)
    } else if (active.kind === 'text') {
      main.save()
      main.globalCompositeOperation = blendOf(active)
      drawTextClip(main, active, w, h, time - active.start)
      main.restore()
    } else if (active.kind === 'element') {
      main.save()
      main.globalCompositeOperation = blendOf(active)
      drawElementClip(main, active, w, h, time - active.start)
      main.restore()
    }
  }
}

/** Sync helper: list of visible real video elements with their expected currentTime */
export function videoSyncList(scene: Scene, time: number): { el: HTMLVideoElement; target: number; clip: Clip }[] {
  const out: { el: HTMLVideoElement; target: number; clip: Clip }[] = []
  for (const clip of scene.clips) {
    if (clip.kind !== 'media') continue
    const asset = clip.assetId ? scene.assets[clip.assetId] : undefined
    if (asset?.kind === 'video' && asset.el instanceof HTMLVideoElement) {
      const inRange = time >= clip.start && time < clip.start + clip.duration
      if (inRange) {
        out.push({ el: asset.el, target: sourceTimeAt(clip, time), clip })
      }
    }
  }
  return out
}
