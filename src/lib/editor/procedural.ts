// VortexCut Studio — Procedural media generation (stock videos, images, music, SFX)
import type { MediaAsset, ProceduralDraw } from './types'
import { STOCK_IMAGE_LIST, STOCK_VIDEO_LIST } from './presets'

const R = (i: number) => {
  const x = Math.sin(i * 127.1 + 311.7) * 43758.5453
  return x - Math.floor(x)
}

function makeCanvas(w: number, h: number): { c: HTMLCanvasElement; ctx: CanvasRenderingContext2D } {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  const ctx = c.getContext('2d') as CanvasRenderingContext2D
  return { c, ctx }
}

// ---------- PROCEDURAL VIDEO DRAW FUNCTIONS ----------

const drawOrbs: ProceduralDraw = (ctx, t, w, h) => {
  ctx.fillStyle = '#0b0817'
  ctx.fillRect(0, 0, w, h)
  const n = 7
  for (let i = 0; i < n; i++) {
    const px = (0.15 + 0.7 * R(i)) * w + Math.sin(t * (0.5 + R(i + 9)) + i * 2) * w * 0.12
    const py = (0.15 + 0.7 * R(i + 3)) * h + Math.cos(t * (0.4 + R(i + 5)) + i) * h * 0.1
    const rad = (0.08 + 0.14 * R(i + 7)) * Math.min(w, h)
    const hue = 250 + R(i + 2) * 90
    const g = ctx.createRadialGradient(px, py, 0, px, py, rad)
    g.addColorStop(0, `hsla(${hue},90%,72%,0.95)`)
    g.addColorStop(0.45, `hsla(${hue},85%,55%,0.45)`)
    g.addColorStop(1, 'hsla(260,80%,20%,0)')
    ctx.fillStyle = g
    ctx.beginPath()
    ctx.arc(px, py, rad, 0, Math.PI * 2)
    ctx.fill()
  }
  ctx.fillStyle = 'rgba(255,255,255,0.85)'
  for (let i = 0; i < 40; i++) {
    const px = ((R(i) + t * 0.01 * (i % 3)) % 1) * w
    const py = ((R(i + 50) + t * 0.008 * (i % 2)) % 1) * h
    ctx.globalAlpha = 0.2 + 0.6 * Math.abs(Math.sin(t * 2 + i))
    ctx.fillRect(px, py, 2, 2)
  }
  ctx.globalAlpha = 1
}

const drawNeon: ProceduralDraw = (ctx, t, w, h) => {
  ctx.fillStyle = '#07070f'
  ctx.fillRect(0, 0, w, h)
  // sun
  const sy = h * 0.32
  const g = ctx.createLinearGradient(0, sy - h * 0.18, 0, sy + h * 0.05)
  g.addColorStop(0, '#ff61d2')
  g.addColorStop(1, '#7c3aed')
  ctx.fillStyle = g
  ctx.beginPath()
  ctx.arc(w / 2, sy, h * 0.17, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = '#07070f'
  for (let i = 0; i < 6; i++) ctx.fillRect(w / 2 - h * 0.2, sy + h * 0.02 + i * h * 0.024, h * 0.4, h * 0.011)
  // horizon glow
  const hz = h * 0.62
  const glow = ctx.createLinearGradient(0, hz - 20, 0, hz + 30)
  glow.addColorStop(0, 'rgba(34,211,238,0)')
  glow.addColorStop(0.5, 'rgba(34,211,238,0.7)')
  glow.addColorStop(1, 'rgba(34,211,238,0)')
  ctx.fillStyle = glow
  ctx.fillRect(0, hz - 20, w, 50)
  // grid
  ctx.strokeStyle = 'rgba(34,211,238,0.55)'
  ctx.lineWidth = Math.max(1, w / 900)
  const off = (t * 0.6) % 1
  for (let i = 0; i < 14; i++) {
    const p = (i + off) / 14
    const y = hz + p * p * (h - hz) * 1.15
    ctx.globalAlpha = Math.min(1, p * 2)
    ctx.beginPath()
    ctx.moveTo(0, y)
    ctx.lineTo(w, y)
    ctx.stroke()
  }
  for (let i = -9; i <= 9; i++) {
    ctx.globalAlpha = 0.7
    ctx.beginPath()
    ctx.moveTo(w / 2 + i * w * 0.045, hz)
    ctx.lineTo(w / 2 + i * w * 0.28, h)
    ctx.stroke()
  }
  ctx.globalAlpha = 1
}

const drawWaves: ProceduralDraw = (ctx, t, w, h) => {
  const bg = ctx.createLinearGradient(0, 0, 0, h)
  bg.addColorStop(0, '#031525')
  bg.addColorStop(1, '#0a3d5c')
  ctx.fillStyle = bg
  ctx.fillRect(0, 0, w, h)
  const layers = 5
  for (let l = 0; l < layers; l++) {
    const baseY = h * (0.42 + l * 0.11)
    const amp = h * (0.05 + 0.025 * l)
    const speed = 1.1 - l * 0.16
    const lg = ctx.createLinearGradient(0, baseY - amp, 0, h)
    lg.addColorStop(0, `hsla(${190 + l * 12},85%,${58 - l * 6}%,0.85)`)
    lg.addColorStop(1, `hsla(${200 + l * 10},80%,${22 - l * 2}%,0.95)`)
    ctx.fillStyle = lg
    ctx.beginPath()
    ctx.moveTo(0, h)
    for (let x = 0; x <= w; x += w / 60) {
      const y = baseY + Math.sin((x / w) * Math.PI * (2.4 + l * 0.6) + t * speed + l * 1.7) * amp + Math.sin(t * 0.7 + l) * h * 0.008
      ctx.lineTo(x, y)
    }
    ctx.lineTo(w, h)
    ctx.closePath()
    ctx.fill()
  }
}

const drawSunset: ProceduralDraw = (ctx, t, w, h) => {
  const sky = ctx.createLinearGradient(0, 0, 0, h)
  sky.addColorStop(0, '#2b1055')
  sky.addColorStop(0.45, '#7597de')
  sky.addColorStop(0.62, '#ff9a5a')
  sky.addColorStop(1, '#ff5e62')
  ctx.fillStyle = sky
  ctx.fillRect(0, 0, w, h)
  const sunY = h * 0.52 + Math.sin(t * 0.35) * h * 0.02
  const sg = ctx.createRadialGradient(w * 0.5, sunY, 0, w * 0.5, sunY, h * 0.2)
  sg.addColorStop(0, '#fff7d6')
  sg.addColorStop(0.4, '#ffd166')
  sg.addColorStop(1, 'rgba(255,209,102,0)')
  ctx.fillStyle = sg
  ctx.fillRect(0, 0, w, h)
  ctx.fillStyle = '#fff3c4'
  ctx.beginPath()
  ctx.arc(w * 0.5, sunY, h * 0.085, 0, Math.PI * 2)
  ctx.fill()
  // clouds
  for (let i = 0; i < 6; i++) {
    const cx = ((R(i) + t * 0.012 * (1 + R(i + 4))) % 1.3 - 0.15) * w
    const cy = h * (0.14 + 0.3 * R(i + 8))
    const cw = w * (0.12 + 0.14 * R(i + 2))
    ctx.fillStyle = `rgba(255,255,255,${0.10 + 0.12 * R(i + 5)})`
    ctx.beginPath()
    ctx.ellipse(cx, cy, cw, cw * 0.22, 0, 0, Math.PI * 2)
    ctx.fill()
  }
  // hills
  ctx.fillStyle = '#1a0b2e'
  ctx.beginPath()
  ctx.moveTo(0, h)
  for (let x = 0; x <= w; x += w / 40) ctx.lineTo(x, h * 0.78 + Math.sin(x / w * 5.2 + 1) * h * 0.05)
  ctx.lineTo(w, h)
  ctx.fill()
  ctx.fillStyle = '#0e0620'
  ctx.beginPath()
  ctx.moveTo(0, h)
  for (let x = 0; x <= w; x += w / 40) ctx.lineTo(x, h * 0.87 + Math.sin(x / w * 3.4) * h * 0.04)
  ctx.lineTo(w, h)
  ctx.fill()
}

const drawParticles: ProceduralDraw = (ctx, t, w, h) => {
  const bg = ctx.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, Math.max(w, h) * 0.7)
  bg.addColorStop(0, '#191233')
  bg.addColorStop(1, '#070512')
  ctx.fillStyle = bg
  ctx.fillRect(0, 0, w, h)
  const n = 60
  const pts: { x: number; y: number }[] = []
  for (let i = 0; i < n; i++) {
    const sp = 0.02 + R(i) * 0.05
    const x = ((R(i * 3) + t * sp * (R(i) > 0.5 ? 1 : -1)) % 1 + 1) % 1 * w
    const y = ((R(i * 7) + t * sp * 0.6) % 1 + 1) % 1 * h
    pts.push({ x, y })
    const rad = (1 + R(i + 2) * 2.6) * (Math.min(w, h) / 700)
    ctx.fillStyle = `hsla(${262 + R(i + 1) * 80},90%,${68 + R(i) * 15}%,${0.35 + R(i + 5) * 0.5})`
    ctx.beginPath()
    ctx.arc(x, y, rad, 0, Math.PI * 2)
    ctx.fill()
  }
  ctx.strokeStyle = 'rgba(167,139,250,0.14)'
  ctx.lineWidth = 1
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      const dx = pts[i].x - pts[j].x
      const dy = pts[i].y - pts[j].y
      const d2 = dx * dx + dy * dy
      if (d2 < (w * 0.055) ** 2) {
        ctx.beginPath()
        ctx.moveTo(pts[i].x, pts[i].y)
        ctx.lineTo(pts[j].x, pts[j].y)
        ctx.stroke()
      }
    }
  }
}

const drawFire: ProceduralDraw = (ctx, t, w, h) => {
  const bg = ctx.createRadialGradient(w / 2, h * 0.85, 0, w / 2, h * 0.85, h)
  bg.addColorStop(0, '#3b0a05')
  bg.addColorStop(0.5, '#180302')
  bg.addColorStop(1, '#050101')
  ctx.fillStyle = bg
  ctx.fillRect(0, 0, w, h)
  for (let i = 0; i < 90; i++) {
    const seed = R(i)
    const life = (t * (0.25 + seed * 0.5) + R(i + 30)) % 1
    const px = w * (0.5 + Math.sin(life * 9 + i) * 0.14 * seed) + (R(i + 11) - 0.5) * w * 0.3
    const py = h * (1.02 - life * 1.05)
    const rad = (1.5 + seed * 3.5) * (Math.min(w, h) / 700) * (1 - life * 0.6)
    const hue = 8 + seed * 38
    ctx.fillStyle = `hsla(${hue},100%,${55 + seed * 25}%,${(1 - life) * 0.9})`
    ctx.beginPath()
    ctx.arc(px, py, rad, 0, Math.PI * 2)
    ctx.fill()
  }
  const glow = ctx.createRadialGradient(w / 2, h * 0.95, 0, w / 2, h * 0.95, w * 0.5)
  glow.addColorStop(0, `rgba(255,110,40,${0.28 + 0.1 * Math.sin(t * 6)})`)
  glow.addColorStop(1, 'rgba(255,110,40,0)')
  ctx.fillStyle = glow
  ctx.fillRect(0, 0, w, h)
}

const drawBokeh: ProceduralDraw = (ctx, t, w, h) => {
  ctx.fillStyle = '#120a1c'
  ctx.fillRect(0, 0, w, h)
  ctx.globalCompositeOperation = 'lighter'
  for (let i = 0; i < 22; i++) {
    const px = ((R(i) + t * 0.015 * (0.4 + R(i + 3))) % 1.2 - 0.1) * w
    const py = (R(i + 21) + Math.sin(t * (0.3 + R(i)) + i) * 0.06) * h
    const rad = (0.03 + R(i + 7) * 0.09) * Math.min(w, h)
    const hue = [320, 265, 190, 30][i % 4] + R(i) * 20
    const g = ctx.createRadialGradient(px, py, rad * 0.2, px, py, rad)
    g.addColorStop(0, `hsla(${hue},85%,70%,0.5)`)
    g.addColorStop(0.75, `hsla(${hue},85%,60%,0.22)`)
    g.addColorStop(1, `hsla(${hue},85%,55%,0)`)
    ctx.fillStyle = g
    ctx.beginPath()
    ctx.arc(px, py, rad, 0, Math.PI * 2)
    ctx.fill()
  }
  ctx.globalCompositeOperation = 'source-over'
}

const drawStorm: ProceduralDraw = (ctx, t, w, h) => {
  ctx.fillStyle = '#03120c'
  ctx.fillRect(0, 0, w, h)
  const cx = w / 2, cy = h / 2
  ctx.globalCompositeOperation = 'lighter'
  for (let a = 0; a < 3; a++) {
    ctx.strokeStyle = `hsla(${150 + a * 20},95%,60%,${0.5 + 0.4 * Math.sin(t * 9 + a * 2)})`
    ctx.lineWidth = (2 + a) * (Math.min(w, h) / 800)
    ctx.beginPath()
    let px = cx, py = cy - h * 0.3
    ctx.moveTo(px, py)
    for (let s = 0; s < 9; s++) {
      px += Math.sin(t * 7 + s * 2.7 + a * 5) * w * 0.05
      py += h * 0.075
      ctx.lineTo(px, py)
    }
    ctx.stroke()
  }
  const pulse = 0.5 + 0.5 * Math.sin(t * 4)
  const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, w * 0.4)
  g.addColorStop(0, `rgba(16,185,129,${0.25 * pulse})`)
  g.addColorStop(1, 'rgba(16,185,129,0)')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, w, h)
  ctx.globalCompositeOperation = 'source-over'
}

const VIDEO_DRAWS: Record<string, ProceduralDraw> = {
  'v-orbs': drawOrbs,
  'v-neon': drawNeon,
  'v-waves': drawWaves,
  'v-sunset': drawSunset,
  'v-particles': drawParticles,
  'v-fire': drawFire,
  'v-bokeh': drawBokeh,
  'v-storm': drawStorm,
}

// ---------- PROCEDURAL IMAGES ----------

const drawAurora: ProceduralDraw = (ctx, t, w, h) => {
  const g = ctx.createLinearGradient(0, 0, w, h)
  g.addColorStop(0, '#0f0c29')
  g.addColorStop(0.5, '#8B5CF6')
  g.addColorStop(1, '#22D3EE')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, w, h)
  const g2 = ctx.createRadialGradient(w * 0.7, h * 0.3, 0, w * 0.7, h * 0.3, w * 0.6)
  g2.addColorStop(0, 'rgba(236,72,153,0.5)')
  g2.addColorStop(1, 'rgba(236,72,153,0)')
  ctx.fillStyle = g2
  ctx.fillRect(0, 0, w, h)
  void t
}

const drawCoral: ProceduralDraw = (ctx, t, w, h) => {
  const g = ctx.createLinearGradient(0, h, w, 0)
  g.addColorStop(0, '#F472B6')
  g.addColorStop(0.55, '#FB923C')
  g.addColorStop(1, '#FDE68A')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, w, h)
  ctx.fillStyle = 'rgba(255,255,255,0.12)'
  ctx.beginPath()
  ctx.ellipse(w * 0.25, h * 0.3, w * 0.3, h * 0.2, -0.4, 0, Math.PI * 2)
  ctx.fill()
  void t
}

const drawOcean: ProceduralDraw = (ctx, t, w, h) => {
  const g = ctx.createLinearGradient(0, 0, 0, h)
  g.addColorStop(0, '#0EA5E9')
  g.addColorStop(1, '#134E4A')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, w, h)
  const g2 = ctx.createRadialGradient(w * 0.3, h * 0.7, 0, w * 0.3, h * 0.7, w * 0.7)
  g2.addColorStop(0, 'rgba(34,211,238,0.55)')
  g2.addColorStop(1, 'rgba(34,211,238,0)')
  ctx.fillStyle = g2
  ctx.fillRect(0, 0, w, h)
  void t
}

const drawNoise: ProceduralDraw = (ctx, _t, w, h) => {
  ctx.fillStyle = '#2a2a30'
  ctx.fillRect(0, 0, w, h)
  for (let i = 0; i < 2600; i++) {
    const v = 40 + R(i) * 120
    ctx.fillStyle = `rgba(${v},${v},${v + 10},${0.25 + R(i + 1) * 0.5})`
    const s = 1 + R(i + 2) * 3
    ctx.fillRect(R(i + 3) * w, R(i + 4) * h, s, s)
  }
}

const drawSpot: ProceduralDraw = (ctx, t, w, h) => {
  ctx.fillStyle = '#0c0a09'
  ctx.fillRect(0, 0, w, h)
  const g = ctx.createRadialGradient(w * 0.5, h * 0.42, 0, w * 0.5, h * 0.42, h * 0.55)
  g.addColorStop(0, '#fffbe6')
  g.addColorStop(0.25, '#FACC15')
  g.addColorStop(0.6, 'rgba(250,204,21,0.25)')
  g.addColorStop(1, 'rgba(250,204,21,0)')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, w, h)
  void t
}

const drawMesh: ProceduralDraw = (ctx, t, w, h) => {
  ctx.fillStyle = '#052e26'
  ctx.fillRect(0, 0, w, h)
  const blobs: [number, number, string][] = [
    [0.25, 0.3, '#10B981'], [0.75, 0.25, '#22D3EE'], [0.6, 0.75, '#8B5CF6'], [0.2, 0.8, '#059669'],
  ]
  ctx.globalCompositeOperation = 'lighter'
  blobs.forEach(([bx, by, color], i) => {
    const px = w * bx + Math.sin(t * 0.5 + i * 2) * w * 0.04
    const py = h * by + Math.cos(t * 0.4 + i) * h * 0.04
    const g = ctx.createRadialGradient(px, py, 0, px, py, w * 0.38)
    g.addColorStop(0, color)
    g.addColorStop(1, 'rgba(0,0,0,0)')
    ctx.globalAlpha = 0.55
    ctx.fillStyle = g
    ctx.fillRect(0, 0, w, h)
  })
  ctx.globalAlpha = 1
  ctx.globalCompositeOperation = 'source-over'
}

const IMAGE_DRAWS: Record<string, ProceduralDraw> = {
  'img-gradient1': drawAurora,
  'img-gradient2': drawCoral,
  'img-gradient3': drawOcean,
  'img-noise': drawNoise,
  'img-spot': drawSpot,
  'img-mesh': drawMesh,
}

// ---------- ASSET FACTORY ----------

export function createStockAssets(): MediaAsset[] {
  const videos: MediaAsset[] = STOCK_VIDEO_LIST.map(v => {
    const draw = VIDEO_DRAWS[v.id]
    const thumbC = makeCanvas(320, 180)
    draw(thumbC.ctx, 1.2, 320, 180)
    return {
      id: v.id, kind: 'proc-video', name: v.name, duration: v.duration,
      draw, thumbnail: thumbC.c.toDataURL('image/jpeg', 0.72), category: 'estoque',
    }
  })
  const images: MediaAsset[] = STOCK_IMAGE_LIST.map(im => {
    const draw = IMAGE_DRAWS[im.id]
    const full = makeCanvas(1280, 1280)
    draw(full.ctx, 0, 1280, 1280)
    const thumbC = makeCanvas(240, 240)
    thumbC.ctx.drawImage(full.c, 0, 0, 240, 240)
    return {
      id: im.id, kind: 'proc-image', name: im.name, duration: 5,
      draw, el: full.c, thumbnail: thumbC.c.toDataURL('image/jpeg', 0.72), category: 'estoque',
    }
  })
  return [...videos, ...images]
}

export function thumbnailForImported(el: HTMLVideoElement | HTMLImageElement, aspect = 16 / 9): string {
  const w = 320
  const h = Math.round(w / aspect)
  const { c, ctx } = makeCanvas(w, h)
  try {
    const sw = 'videoWidth' in el ? el.videoWidth : el.naturalWidth
    const sh = 'videoHeight' in el ? el.videoHeight : el.naturalHeight
    if (sw && sh) {
      const scale = Math.max(w / sw, h / sh)
      const dw = sw * scale, dh = sh * scale
      ctx.drawImage(el, (w - dw) / 2, (h - dh) / 2, dw, dh)
    }
  } catch { /* noop */ }
  return c.toDataURL('image/jpeg', 0.72)
}

// ---------- AUDIO SYNTHESIS ----------

function midi(n: number): number {
  return 440 * Math.pow(2, (n - 69) / 12)
}

function makeNoiseBuffer(ctx: BaseAudioContext, seconds = 1): AudioBuffer {
  const buf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * seconds), ctx.sampleRate)
  const d = buf.getChannelData(0)
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1
  return buf
}

interface SynthCtx {
  ctx: OfflineAudioContext
  noise: AudioBuffer
}

function kick(s: SynthCtx, t: number, gain = 1) {
  const o = s.ctx.createOscillator()
  const g = s.ctx.createGain()
  o.frequency.setValueAtTime(150, t)
  o.frequency.exponentialRampToValueAtTime(42, t + 0.12)
  g.gain.setValueAtTime(0.9 * gain, t)
  g.gain.exponentialRampToValueAtTime(0.001, t + 0.24)
  o.connect(g).connect(s.ctx.destination)
  o.start(t)
  o.stop(t + 0.3)
}

function hat(s: SynthCtx, t: number, gain = 0.3, open = false) {
  const src = s.ctx.createBufferSource()
  src.buffer = s.noise
  const f = s.ctx.createBiquadFilter()
  f.type = 'highpass'
  f.frequency.value = 7000
  const g = s.ctx.createGain()
  const dur = open ? 0.18 : 0.05
  g.gain.setValueAtTime(gain, t)
  g.gain.exponentialRampToValueAtTime(0.001, t + dur)
  src.connect(f).connect(g).connect(s.ctx.destination)
  src.start(t, Math.random() * 0.5, dur + 0.05)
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
  src.connect(f).connect(g).connect(s.ctx.destination)
  src.start(t, Math.random() * 0.5, 0.2)
}

function bass(s: SynthCtx, t: number, note: number, dur: number, gain = 0.5, type: OscillatorType = 'sawtooth') {
  const o = s.ctx.createOscillator()
  o.type = type
  o.frequency.value = midi(note)
  const f = s.ctx.createBiquadFilter()
  f.type = 'lowpass'
  f.frequency.setValueAtTime(900, t)
  f.frequency.exponentialRampToValueAtTime(300, t + dur)
  const g = s.ctx.createGain()
  g.gain.setValueAtTime(0.0001, t)
  g.gain.exponentialRampToValueAtTime(gain, t + 0.02)
  g.gain.exponentialRampToValueAtTime(0.001, t + dur)
  o.connect(f).connect(g).connect(s.ctx.destination)
  o.start(t)
  o.stop(t + dur + 0.05)
}

function pluck(s: SynthCtx, t: number, note: number, dur: number, gain = 0.35, type: OscillatorType = 'triangle') {
  const o = s.ctx.createOscillator()
  o.type = type
  o.frequency.value = midi(note)
  const g = s.ctx.createGain()
  g.gain.setValueAtTime(0.0001, t)
  g.gain.exponentialRampToValueAtTime(gain, t + 0.015)
  g.gain.exponentialRampToValueAtTime(0.001, t + dur)
  o.connect(g).connect(s.ctx.destination)
  o.start(t)
  o.stop(t + dur + 0.05)
}

function pad(s: SynthCtx, t: number, notes: number[], dur: number, gain = 0.14) {
  notes.forEach(n => {
    const o = s.ctx.createOscillator()
    o.type = 'sawtooth'
    o.frequency.value = midi(n)
    o.detune.value = (Math.random() - 0.5) * 14
    const f = s.ctx.createBiquadFilter()
    f.type = 'lowpass'
    f.frequency.value = 1100
    const g = s.ctx.createGain()
    g.gain.setValueAtTime(0.0001, t)
    g.gain.linearRampToValueAtTime(gain, t + dur * 0.3)
    g.gain.setValueAtTime(gain, t + dur * 0.7)
    g.gain.linearRampToValueAtTime(0.0001, t + dur)
    o.connect(f).connect(g).connect(s.ctx.destination)
    o.start(t)
    o.stop(t + dur + 0.05)
  })
}

type PatternFn = (s: SynthCtx, bars: number, spb: number) => void

// 120bpm house-ish beat
const patternBeat: PatternFn = (s, bars, spb) => {
  const total = bars * 4 * spb
  for (let b = 0; b < bars; b++) {
    const bt = b * 4 * spb
    for (let q = 0; q < 4; q++) {
      kick(s, bt + q * spb)
      hat(s, bt + q * spb + spb / 2, 0.28, q % 2 === 1)
      if (q === 2) clap(s, bt + q * spb, 0.4)
    }
    const bassLine = [45, 45, 48, 45, 43, 43, 45, 50]
    for (let e = 0; e < 8; e++) {
      bass(s, bt + e * spb * 0.5, bassLine[(b * 2 + Math.floor(e / 4)) % 8], spb * 0.42, 0.4)
    }
    if (b % 2 === 0) pad(s, bt, [69, 72, 76], 4 * spb * 2, 0.05)
    if (b >= 2) {
      for (let e = 0; e < 8; e += 2) pluck(s, bt + e * spb * 0.5, 76 + (e % 4 === 0 ? 3 : 0), spb * 0.3, 0.12, 'square')
    }
  }
  void total
}

// 85bpm lofi
const patternLofi: PatternFn = (s, bars, spb) => {
  const chords = [
    [53, 57, 60, 64], [55, 59, 62, 65], [50, 53, 57, 60], [52, 55, 59, 62],
  ]
  for (let b = 0; b < bars; b += 2) {
    const chord = chords[(b / 2) % chords.length]
    pad(s, b * 4 * spb, chord, 8 * spb, 0.09)
  }
  for (let b = 0; b < bars; b++) {
    const bt = b * 4 * spb
    const chord = chords[Math.floor(b / 2) % chords.length]
    kick(s, bt, 0.8)
    kick(s, bt + 2.5 * spb, 0.7)
    hat(s, bt + 1 * spb, 0.14)
    hat(s, bt + 3 * spb, 0.14)
    hat(s, bt + 3.75 * spb, 0.1, true)
    clap(s, bt + 2 * spb, 0.3)
    const bl = [45, 43, 41, 43]
    bass(s, bt + 0.02, bl[b % 4], spb * 1.6, 0.4, 'sine')
    bass(s, bt + 2 * spb, bl[b % 4] + 7, spb * 1.4, 0.3, 'sine')
    pluck(s, bt + 1.5 * spb, chord[b % chord.length] + 12, 0.5, 0.1, 'sine')
    pluck(s, bt + 3.5 * spb, chord[(b + 1) % chord.length] + 12, 0.5, 0.1, 'sine')
  }
}

// epic cinematic
const patternEpic: PatternFn = (s, bars, spb) => {
  for (let b = 0; b < bars; b++) {
    const bt = b * 4 * spb
    pad(s, bt, [36, 43, 48], 4 * spb, 0.11)
    kick(s, bt, 1)
    if (b % 2 === 1) { kick(s, bt + 2 * spb, 0.9); kick(s, bt + 3.5 * spb, 0.8) }
    const arpNotes = [60, 64, 67, 72, 76, 72, 67, 64]
    for (let e = 0; e < 8; e++) {
      const n = arpNotes[e] + (b % 3 === 2 ? 2 : 0)
      pluck(s, bt + e * spb * 0.5, n, spb * 0.45, 0.16 + 0.02 * (b / Math.max(1, bars - 1)), 'sawtooth')
    }
    if (b >= bars - 2) for (let q = 0; q < 8; q++) hat(s, bt + q * spb * 0.5, 0.1)
  }
}

// corporate upbeat
const patternCorporate: PatternFn = (s, bars, spb) => {
  const prog = [60, 65, 67, 72]
  for (let b = 0; b < bars; b++) {
    const bt = b * 4 * spb
    const root = prog[b % 4]
    pluck(s, bt, root, spb * 0.5, 0.3)
    pluck(s, bt + spb * 0.5, root + 4, spb * 0.4, 0.22)
    pluck(s, bt + spb, root + 7, spb * 0.5, 0.3)
    pluck(s, bt + spb * 1.5, root + 12, spb * 0.4, 0.22)
    pluck(s, bt + spb * 2, root + 16, spb * 0.5, 0.28)
    pluck(s, bt + spb * 2.5, root + 12, spb * 0.4, 0.2)
    pluck(s, bt + spb * 3, root + 7, spb * 0.5, 0.26)
    pluck(s, bt + spb * 3.5, root + 4, spb * 0.4, 0.2)
    if (b % 2 === 1) clap(s, bt + 2 * spb, 0.35)
    for (let q = 0; q < 4; q++) hat(s, bt + q * spb + spb / 2, 0.16)
    kick(s, bt, 0.7)
    kick(s, bt + 2 * spb, 0.6)
    bass(s, bt, root - 24, spb * 1.8, 0.35, 'triangle')
    bass(s, bt + 2 * spb, root - 17, spb * 1.6, 0.3, 'triangle')
  }
}

// suspense
const patternSuspense: PatternFn = (s, bars, spb) => {
  for (let b = 0; b < bars; b++) {
    const bt = b * 4 * spb
    pad(s, bt, [36, 39, 46], 4 * spb, 0.1)
    bass(s, bt, 33, spb * 3.5, 0.4, 'sine')
    for (let e = 0; e < 8; e++) {
      hat(s, bt + e * spb * 0.5, 0.05 + 0.01 * e, e === 7)
    }
    if (b % 2 === 1) kick(s, bt + 3 * spb, 0.8)
    const arp = [63, 66, 70, 63]
    pluck(s, bt + spb, arp[b % 4], spb * 0.7, 0.12, 'sine')
    pluck(s, bt + 3 * spb, arp[(b + 1) % 4], spb * 0.7, 0.1, 'sine')
  }
}

// tropical pop
const patternTropical: PatternFn = (s, bars, spb) => {
  const prog = [57, 62, 60, 55]
  for (let b = 0; b < bars; b++) {
    const bt = b * 4 * spb
    const root = prog[b % 4]
    kick(s, bt, 0.85)
    kick(s, bt + 1.75 * spb, 0.5)
    for (let e = 0; e < 4; e++) hat(s, bt + e * spb, 0.18)
    hat(s, bt + 2.5 * spb, 0.2, true)
    clap(s, bt + 1 * spb, 0.3)
    clap(s, bt + 3 * spb, 0.3)
    bass(s, bt, root - 12, spb * 0.7, 0.42, 'triangle')
    bass(s, bt + spb, root - 12, spb * 0.5, 0.32, 'triangle')
    bass(s, bt + 2 * spb, root - 5, spb * 0.7, 0.4, 'triangle')
    bass(s, bt + 3 * spb, root - 12, spb * 0.5, 0.32, 'triangle')
    const mel = [root + 12, root + 16, root + 19, root + 16]
    for (let e = 0; e < 4; e++) pluck(s, bt + e * spb + spb * 0.25, mel[e], spb * 0.5, 0.2, 'sine')
  }
}

const MUSIC_PATTERNS: Record<string, { pattern: PatternFn; bpm: number; bars: number }> = {
  'music-beat': { pattern: patternBeat, bpm: 120, bars: 8 },
  'music-lofi': { pattern: patternLofi, bpm: 85, bars: 8 },
  'music-epic': { pattern: patternEpic, bpm: 100, bars: 8 },
  'music-corporate': { pattern: patternCorporate, bpm: 110, bars: 8 },
  'music-suspense': { pattern: patternSuspense, bpm: 95, bars: 8 },
  'music-tropical': { pattern: patternTropical, bpm: 128, bars: 8 },
}

export function musicDuration(id: string): number {
  const m = MUSIC_PATTERNS[id]
  if (!m) return 12
  return (m.bars * 4 * 60) / m.bpm
}

/** Tempo (BPM) of a procedural music track, for beat-synced editing. */
export function musicBpm(id: string): number {
  return MUSIC_PATTERNS[id]?.bpm ?? 120
}

const musicCache = new Map<string, AudioBuffer>()

export async function getMusicBuffer(id: string): Promise<AudioBuffer | null> {
  if (musicCache.has(id)) return musicCache.get(id)!
  const m = MUSIC_PATTERNS[id]
  if (!m) return null
  const spb = 60 / m.bpm
  const duration = m.bars * 4 * spb
  const ctx = new OfflineAudioContext(2, Math.ceil(duration * 44100), 44100)
  const s: SynthCtx = { ctx, noise: makeNoiseBuffer(ctx, 2) }
  m.pattern(s, m.bars, spb)
  const buf = await ctx.startRendering()
  musicCache.set(id, buf)
  return buf
}

// ---------- SFX ----------

const sfxCache = new Map<string, AudioBuffer>()

export async function getSfxBuffer(id: string): Promise<AudioBuffer | null> {
  if (sfxCache.has(id)) return sfxCache.get(id)!
  const durations: Record<string, number> = {
    'sfx-whoosh': 0.8, 'sfx-riser': 1.6, 'sfx-pop': 0.25, 'sfx-ding': 1.1, 'sfx-boom': 1.0, 'sfx-tick': 0.12,
  }
  const dur = durations[id] ?? 0.5
  if (!durations[id]) return null
  const ctx = new OfflineAudioContext(2, Math.ceil(dur * 44100), 44100)
  const s: SynthCtx = { ctx, noise: makeNoiseBuffer(ctx, 2) }
  const t = 0.01
  if (id === 'sfx-whoosh') {
    const src = ctx.createBufferSource(); src.buffer = s.noise
    const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 1.2
    f.frequency.setValueAtTime(300, t)
    f.frequency.exponentialRampToValueAtTime(4500, t + dur * 0.6)
    f.frequency.exponentialRampToValueAtTime(400, t + dur)
    const g = ctx.createGain()
    g.gain.setValueAtTime(0.0001, t)
    g.gain.linearRampToValueAtTime(0.7, t + dur * 0.4)
    g.gain.linearRampToValueAtTime(0.0001, t + dur)
    src.connect(f).connect(g).connect(ctx.destination)
    src.start(t); src.stop(t + dur)
  } else if (id === 'sfx-riser') {
    const o = ctx.createOscillator(); o.type = 'sawtooth'
    o.frequency.setValueAtTime(110, t)
    o.frequency.exponentialRampToValueAtTime(1400, t + dur)
    const f = ctx.createBiquadFilter(); f.type = 'lowpass'
    f.frequency.setValueAtTime(400, t)
    f.frequency.exponentialRampToValueAtTime(6000, t + dur)
    const g = ctx.createGain()
    g.gain.setValueAtTime(0.0001, t)
    g.gain.linearRampToValueAtTime(0.35, t + dur * 0.85)
    g.gain.linearRampToValueAtTime(0.0001, t + dur)
    o.connect(f).connect(g).connect(ctx.destination)
    o.start(t); o.stop(t + dur)
  } else if (id === 'sfx-pop') {
    const o = ctx.createOscillator()
    o.frequency.setValueAtTime(600, t)
    o.frequency.exponentialRampToValueAtTime(120, t + 0.12)
    const g = ctx.createGain()
    g.gain.setValueAtTime(0.8, t)
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.18)
    o.connect(g).connect(ctx.destination)
    o.start(t); o.stop(t + 0.2)
  } else if (id === 'sfx-ding') {
    ;[880, 1318].forEach((freq, i) => {
      const o = ctx.createOscillator()
      o.frequency.value = freq
      const g = ctx.createGain()
      g.gain.setValueAtTime(i === 0 ? 0.5 : 0.25, t)
      g.gain.exponentialRampToValueAtTime(0.001, t + dur)
      o.connect(g).connect(ctx.destination)
      o.start(t); o.stop(t + dur)
    })
  } else if (id === 'sfx-boom') {
    const o = ctx.createOscillator()
    o.frequency.setValueAtTime(120, t)
    o.frequency.exponentialRampToValueAtTime(28, t + 0.5)
    const g = ctx.createGain()
    g.gain.setValueAtTime(0.95, t)
    g.gain.exponentialRampToValueAtTime(0.001, t + dur)
    o.connect(g).connect(ctx.destination)
    o.start(t); o.stop(t + dur)
    const src = ctx.createBufferSource(); src.buffer = s.noise
    const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 900
    const g2 = ctx.createGain()
    g2.gain.setValueAtTime(0.5, t)
    g2.gain.exponentialRampToValueAtTime(0.001, t + 0.5)
    src.connect(f).connect(g2).connect(ctx.destination)
    src.start(t); src.stop(t + 0.6)
  } else if (id === 'sfx-tick') {
    const o = ctx.createOscillator()
    o.frequency.value = 1600
    const g = ctx.createGain()
    g.gain.setValueAtTime(0.4, t)
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.08)
    o.connect(g).connect(ctx.destination)
    o.start(t); o.stop(t + 0.1)
  }
  const buf = await ctx.startRendering()
  sfxCache.set(id, buf)
  return buf
}

export function computeWaveform(buffer: AudioBuffer, points = 500): number[] {
  const data = buffer.getChannelData(0)
  const block = Math.floor(data.length / points)
  const peaks: number[] = []
  for (let i = 0; i < points; i++) {
    let max = 0
    const startI = i * block
    for (let j = 0; j < block; j += 8) {
      const v = Math.abs(data[startI + j] || 0)
      if (v > max) max = v
    }
    peaks.push(Math.min(1, max))
  }
  return peaks
}

export function getAudioContext(): AudioContext {
  const w = window as unknown as { __vortexAudio?: AudioContext }
  if (!w.__vortexAudio) {
    w.__vortexAudio = new AudioContext()
  }
  if (w.__vortexAudio.state === 'suspended') void w.__vortexAudio.resume()
  return w.__vortexAudio
}
