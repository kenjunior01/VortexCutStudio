'use client'

// VortexCut Studio — landing page (day/night, advanced cards, icons & effects)
import './landing.css'
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import Link from 'next/link'
import { motion, useInView, useScroll, useSpring, useTransform } from 'framer-motion'
import {
  ArrowRight,
  AudioWaveform,
  AudioLines,
  Bookmark,
  Bot,
  BrainCircuit,
  Brush,
  CheckCircle2,
  ChevronDown,
  Circle,
  Clapperboard,
  Clock,
  Crop,
  Cpu,
  Database,
  Diamond,
  Download,
  Eraser,
  Film,
  Blend,
  Gauge,
  HardDrive,
  Heart,
  Hexagon,
  ImageIcon,
  Languages,
  Layers,
  Menu,
  MessageSquareText,
  Minus,
  Music,
  PictureInPicture2,
  Play,
  Quote,
  Rocket,
  ScanLine,
  Scissors,
  Shapes,
  Snowflake,
  Sparkles,
  Square,
  Star,
  Sticker,
  Type,
  Users,
  Volume1,
  Wand2,
  X,
  Zap,
} from 'lucide-react'
import { ThemeProvider, ThemeToggle } from './theme'
import StudioSplash from '@/components/editor/StudioSplash'

/* ---------- shared bits ---------- */

/** Card with mouse-tracking spotlight glow + rotating gradient ring + 3D tilt. */
export function SpotCard({
  children,
  className = '',
}: {
  children: React.ReactNode
  className?: string
}) {
  const onMove = useCallback((e: React.MouseEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect()
    e.currentTarget.style.setProperty('--mx', `${e.clientX - r.left}px`)
    e.currentTarget.style.setProperty('--my', `${e.clientY - r.top}px`)
    const px = (e.clientX - r.left) / Math.max(1, r.width) - 0.5
    const py = (e.clientY - r.top) / Math.max(1, r.height) - 0.5
    e.currentTarget.style.setProperty('--tx', `${(-py * 7).toFixed(2)}deg`)
    e.currentTarget.style.setProperty('--ty', `${(px * 7).toFixed(2)}deg`)
  }, [])
  const onLeave = useCallback((e: React.MouseEvent<HTMLDivElement>) => {
    e.currentTarget.style.setProperty('--tx', '0deg')
    e.currentTarget.style.setProperty('--ty', '0deg')
  }, [])
  return (
    <div onMouseMove={onMove} onMouseLeave={onLeave} className={`vc-spot vc-glass vc-ring rounded-2xl ${className}`}>
      {children}
    </div>
  )
}

/** Animated number that counts up when scrolled into view. */
export function CountUp({ to, suffix = '' }: { to: number; suffix?: string }) {
  const ref = useRef<HTMLSpanElement>(null)
  const inView = useInView(ref, { once: true, margin: '-40px' })
  const [val, setVal] = useState(0)
  useEffect(() => {
    if (!inView) return
    let raf = 0
    const t0 = performance.now()
    const dur = 1400
    const tick = (now: number) => {
      const p = Math.min(1, (now - t0) / dur)
      const eased = 1 - Math.pow(1 - p, 3)
      setVal(Math.round(to * eased))
      if (p < 1) raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [inView, to])
  return (
    <span ref={ref} className="tabular-nums">
      {val}
      {suffix}
    </span>
  )
}

export const fadeUp = {
  initial: { opacity: 0, y: 28 },
  whileInView: { opacity: 1, y: 0 },
  viewport: { once: true, margin: '-60px' },
  transition: { duration: 0.65, ease: [0.2, 0.8, 0.2, 1] as const },
}

/* ---------- particles (deterministic = no hydration mismatch) ---------- */
export function Particles() {
  const parts = useMemo(
    () =>
      Array.from({ length: 22 }, (_, i) => ({
        left: ((i * 37.7 + 13) % 100).toFixed(1),
        size: 2 + ((i * 7) % 4),
        delay: ((i * 5.3) % 14).toFixed(1),
        duration: (11 + ((i * 3.1) % 9)).toFixed(1),
      })),
    []
  )
  return (
    <div aria-hidden className="absolute inset-0 overflow-hidden pointer-events-none">
      {parts.map((p, i) => (
        <span
          key={i}
          className="vc-particle"
          style={{
            left: `${p.left}%`,
            bottom: '-12px',
            width: p.size,
            height: p.size,
            animationDelay: `${p.delay}s`,
            animationDuration: `${p.duration}s`,
          }}
        />
      ))}
    </div>
  )
}

/** Magnetic CTA: the button drifts gently toward the cursor while hovered. */
const REACTION_EMOJIS = ['🔥', '✨', '😂', '😮', '❤️', '👏', '🚀', '💥']

function useEmojiBurst() {
  const lastAt = useRef<Record<string, number>>({})
  return useCallback((emoji: string, x: number, y: number, count = 6, throttleMs = 0) => {
    const now = performance.now()
    const key = `${emoji}:${Math.round(x / 80)}:${Math.round(y / 80)}`
    if (throttleMs > 0 && now - (lastAt.current[key] ?? 0) < throttleMs) return
    lastAt.current[key] = now
    for (let i = 0; i < count; i++) {
      const el = document.createElement('span')
      el.className = 'vc-emoji-float'
      el.textContent = emoji
      el.setAttribute('aria-hidden', 'true')
      el.style.left = `${Math.round(x + (Math.random() * 70 - 35))}px`
      el.style.top = `${Math.round(y + (Math.random() * 24 - 12))}px`
      el.style.setProperty('--ex', `${Math.round(Math.random() * 150 - 75)}px`)
      el.style.setProperty('--er', `${Math.round(Math.random() * 54 - 27)}deg`)
      el.style.fontSize = `${18 + Math.round(Math.random() * 16)}px`
      el.style.animationDelay = `${(i * 55 + Math.random() * 60).toFixed(0)}ms`
      document.body.appendChild(el)
      setTimeout(() => el.remove(), 1600)
    }
  }, [])
}

/* ---------- kinetic wordmark: gradient wave per letter + cursor proximity lift ---------- */
export function VortexWordmark({ name, className = '', beam = false }: { name: string; className?: string; beam?: boolean }) {
  const rootRef = useRef<HTMLSpanElement>(null)
  const rafRef = useRef(0)
  const mx = useRef(-9999)
  const my = useRef(-9999)

  const apply = useCallback(() => {
    const R = 150
    const els = rootRef.current?.querySelectorAll<HTMLElement>('.wl')
    if (!els) return
    els.forEach(el => {
      const r = el.getBoundingClientRect()
      const cx = r.left + r.width / 2
      const cy = r.top + r.height / 2
      const d = Math.hypot(mx.current - cx, my.current - cy)
      if (d < R) {
        const s = 1 - d / R
        const ty = (-18 * s).toFixed(1)
        const sc = (1 + 0.2 * s).toFixed(3)
        const rz = (((mx.current - cx) / R) * 12 * s).toFixed(1)
        el.style.transform = `translateY(${ty}px) scale(${sc}) rotateZ(${rz}deg)`
      } else {
        el.style.transform = ''
      }
    })
  }, [])

  const onMove = useCallback((e: React.MouseEvent) => {
    mx.current = e.clientX
    my.current = e.clientY
    cancelAnimationFrame(rafRef.current)
    rafRef.current = requestAnimationFrame(apply)
  }, [apply])

  const onLeave = useCallback(() => {
    mx.current = -9999
    my.current = -9999
    cancelAnimationFrame(rafRef.current)
    rootRef.current?.querySelectorAll<HTMLElement>('.wl').forEach(el => { el.style.transform = '' })
  }, [])

  useEffect(() => () => cancelAnimationFrame(rafRef.current), [])

  return (
    <div
      data-name={name}
      className={`vc-wordmark-wrap ${className}`}
      style={{ fontWeight: 900, letterSpacing: '-0.02em' }}
    >
      {beam && <span className="vc-hero-beam" aria-hidden />}
      <span ref={rootRef} className="vc-wordmark" onMouseMove={onMove} onMouseLeave={onLeave} aria-label={name}>
        {[...name].map((ch, i) => (
          <span
            key={i}
            className="wl"
            style={{ ['--wd' as string]: `${(i * 0.14).toFixed(2)}s` }}
            aria-hidden
          >
            {ch}
          </span>
        ))}
      </span>
    </div>
  )
}

/* ---------- cursor trail: gradient dots following the pointer (pointer:fine only) ---------- */
export function TrailLayer() {
  useEffect(() => {
    const fine = window.matchMedia?.('(pointer: fine)').matches
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    if (!fine || reduced) return
    let last = 0
    const onMove = (e: MouseEvent) => {
      const now = performance.now()
      if (now - last < 34) return
      last = now
      if (document.querySelectorAll('.vc-trail-dot').length > 42) return
      const el = document.createElement('span')
      el.className = 'vc-trail-dot'
      el.setAttribute('aria-hidden', 'true')
      const sz = 5 + Math.round(Math.random() * 6)
      el.style.width = `${sz}px`
      el.style.height = `${sz}px`
      el.style.left = `${e.clientX}px`
      el.style.top = `${e.clientY}px`
      document.body.appendChild(el)
      setTimeout(() => el.remove(), 900)
    }
    window.addEventListener('mousemove', onMove, { passive: true })
    return () => window.removeEventListener('mousemove', onMove)
  }, [])
  return null
}

/* ---------- top scroll progress bar ---------- */
export function ScrollProgress() {
  const { scrollYProgress } = useScroll()
  const scaleX = useSpring(scrollYProgress, { stiffness: 120, damping: 26, mass: 0.3 })
  return <motion.div className="vc-progress" style={{ scaleX }} aria-hidden />
}

/* ---------- scramble/decode rotating tagline ---------- */
const SCRAMBLE_CHARS = '█▓▒░<>/\\*+·—'
export function ScrambleLine({ phrases, className = '' }: { phrases: readonly string[]; className?: string }) {
  const [text, setText] = useState(phrases[0])
  useEffect(() => {
    let alive = true
    let idx = 0
    let timer = 0
    const decode = (target: string) => {
      let frame = 0
      const total = 26
      const step = () => {
        if (!alive) return
        frame++
        const reveal = Math.floor((target.length * frame) / total)
        let out = ''
        for (let i = 0; i < target.length; i++) {
          out += i < reveal || target[i] === ' ' ? target[i] : SCRAMBLE_CHARS[Math.floor(Math.random() * SCRAMBLE_CHARS.length)]
        }
        setText(out)
        if (frame < total) {
          timer = window.setTimeout(step, 34)
        } else {
          setText(target)
          timer = window.setTimeout(() => {
            idx = (idx + 1) % phrases.length
            decode(phrases[idx])
          }, 2100)
        }
      }
      step()
    }
    timer = window.setTimeout(() => decode(phrases[1 % phrases.length]), 2600)
    return () => { alive = false; clearTimeout(timer) }
  }, [phrases])
  return <p className={`vc-scramble ${className}`} aria-hidden>{text}</p>
}

/* ---------- word-by-word blur reveal for section titles ---------- */
export function SplitReveal({ parts, className = '', delay = 0 }: {
  parts: readonly (readonly [text: string, gradient?: boolean])[]
  className?: string
  delay?: number
}) {
  let n = 0
  return (
    <h2 className={className}>
      {parts.map(([text, grad], si) =>
        text.split(' ').map((w, wi) => {
          const i = n++
          return (
            <motion.span
              key={`${si}-${wi}`}
              initial={{ opacity: 0, y: 22, filter: 'blur(8px)' }}
              whileInView={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
              viewport={{ once: true, margin: '-60px' }}
              transition={{ duration: 0.55, delay: delay + i * 0.055, ease: [0.2, 0.8, 0.2, 1] }}
              className={`inline-block ${grad ? 'vc-gradient-text' : ''}`}
            >
              {w}{'\u00A0'}
            </motion.span>
          )
        })
      )}
    </h2>
  )
}

/** Magnetic CTA: the button drifts gently toward the cursor while hovered. */
export function Magnetic({ children }: { children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null)
  const onMove = useCallback((e: React.MouseEvent) => {
    const el = ref.current
    if (!el) return
    const r = el.getBoundingClientRect()
    const dx = e.clientX - (r.left + r.width / 2)
    const dy = e.clientY - (r.top + r.height / 2)
    el.style.transform = `translate(${(dx * 0.18).toFixed(1)}px, ${(dy * 0.24).toFixed(1)}px)`
  }, [])
  const onLeave = useCallback(() => {
    if (ref.current) ref.current.style.transform = ''
  }, [])
  return (
    <div ref={ref} onMouseMove={onMove} onMouseLeave={onLeave} className="vc-magnetic inline-block">
      {children}
    </div>
  )
}

/* ---------- V22 production-slate section header ----------
   Every section opens like a reel clapperboard: mono reel chip +
   slate line, then a serif display title with the gradient accent. */
export function ReelHead({
  reel,
  kicker,
  parts,
  sub,
}: {
  reel: string
  kicker: string
  parts: readonly (readonly [text: string, gradient?: boolean])[]
  sub?: string
}) {
  return (
    <motion.div {...fadeUp} className="text-center">
      <div className="flex items-center justify-center gap-3">
        <span className="vc-reel-chip">{reel}</span>
        <span className="vc-reel-kicker">{kicker}</span>
      </div>
      <SplitReveal
        className="vc-display mt-4 text-3xl font-extrabold tracking-tight sm:text-4xl"
        parts={parts}
      />
      {sub && <p className="mx-auto mt-3 max-w-2xl text-muted-foreground">{sub}</p>}
    </motion.div>
  )
}

/** Subtle orbiting particle field over the hero; the whole system leans toward the cursor. */
function HeroVortex() {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const canvas = ref.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    const dpr = () => Math.min(2, window.devicePixelRatio || 1)
    const resize = () => {
      canvas.width = Math.floor(canvas.clientWidth * dpr())
      canvas.height = Math.floor(canvas.clientHeight * dpr())
    }
    resize()
    window.addEventListener('resize', resize)

    const pts = Array.from({ length: 48 }, (_, i) => ({
      a: (i * 97.31 + 7) % 360,
      r: 0.16 + ((i * 37.7) % 10) / 28,
      sp: 0.1 + ((i * 11.3) % 10) / 90,
      sz: 1 + ((i * 3) % 3),
      col: ['#a78bfa', '#818cf8', '#67e8f9'][i % 3],
    }))
    const mouse = { x: 0.5, y: 0.42 }
    const onMove = (e: MouseEvent) => {
      const r = canvas.getBoundingClientRect()
      mouse.x = (e.clientX - r.left) / Math.max(1, r.width)
      mouse.y = (e.clientY - r.top) / Math.max(1, r.height)
    }
    const host = canvas.parentElement
    host?.addEventListener('mousemove', onMove, { passive: true })

    let raf = 0
    let t0 = performance.now()
    const loop = (now: number) => {
      const dt = Math.min(0.05, (now - t0) / 1000)
      t0 = now
      const w = canvas.width
      const h = canvas.height
      ctx.clearRect(0, 0, w, h)
      const base = Math.min(w, h)
      const cx = w * (0.5 + (mouse.x - 0.5) * 0.14)
      const cy = h * (0.42 + (mouse.y - 0.42) * 0.14)

      // faint rotating rings
      ctx.save()
      ctx.translate(cx, cy)
      ctx.rotate(now / 9000)
      ctx.strokeStyle = 'rgba(139, 92, 246, 0.10)'
      ctx.lineWidth = 1.5 * dpr()
      ctx.setLineDash([12 * dpr(), 26 * dpr()])
      ctx.beginPath()
      ctx.arc(0, 0, base * 0.34, 0, Math.PI * 2)
      ctx.stroke()
      ctx.rotate(-now / 6200)
      ctx.strokeStyle = 'rgba(34, 211, 238, 0.08)'
      ctx.setLineDash([5 * dpr(), 18 * dpr()])
      ctx.beginPath()
      ctx.arc(0, 0, base * 0.44, 0, Math.PI * 2)
      ctx.stroke()
      ctx.restore()

      // orbiting particles
      if (!reduced) {
        for (const p of pts) {
          p.a += p.sp * dt * 1.1
          const rr = base * p.r
          const x = cx + Math.cos(p.a) * rr
          const y = cy + Math.sin(p.a) * rr * 0.62
          ctx.globalAlpha = 0.42 + 0.2 * Math.sin(p.a * 2 + now / 700)
          ctx.fillStyle = p.col
          ctx.beginPath()
          ctx.arc(x, y, p.sz * dpr(), 0, Math.PI * 2)
          ctx.fill()
        }
        ctx.globalAlpha = 1
      }
      raf = requestAnimationFrame(loop)
    }
    raf = requestAnimationFrame(loop)
    return () => {
      cancelAnimationFrame(raf)
      window.removeEventListener('resize', resize)
      host?.removeEventListener('mousemove', onMove)
    }
  }, [])
  return <canvas ref={ref} className="vc-hero-canvas" aria-hidden />
}

/* ---------- navbar ---------- */
const NAV_LINKS = [
  ['#recursos', 'Recursos'],
  ['#ia', 'Inteligência Artificial'],
  ['#comparativo', 'Comparativo'],
  ['#bancos', 'Bancos grátis'],
  ['#como', 'Como funciona'],
] as const

function Nav() {
  const [scrolled, setScrolled] = useState(false)
  const [open, setOpen] = useState(false)
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24)
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])
  return (
    <header
      className={`fixed top-0 inset-x-0 z-50 transition-all duration-500 ${
        scrolled ? 'py-2.5' : 'py-4'
      }`}
    >
      <div className="px-4">
        <nav
          className={`mx-auto flex max-w-6xl items-center justify-between gap-3 rounded-2xl px-4 py-2.5 transition-all duration-500 sm:px-5 ${
            scrolled || open ? 'vc-nav-glass shadow-lg' : 'border border-transparent bg-transparent'
          }`}
        >
        <Link href="/" className="flex min-w-max shrink-0 items-center gap-2.5 group">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-violet-500 via-indigo-500 to-cyan-400 shadow-md transition-transform group-hover:scale-110 group-hover:rotate-6">
            <span className="ml-0.5 block h-0 w-0 border-y-[7px] border-y-transparent border-l-[11px] border-l-white" />
          </span>
          <span className="hidden shrink-0 whitespace-nowrap sm:block">
            <VortexWordmark name="VortexCut Studio" className="text-[15px]" />
          </span>
        </Link>
        {/* links só a partir de xl (≥1280px) — abaixo disso a fileira (≈1,2 mil px de conteúdo) não cabe e o menu hambúrguer assume */}
        <div className="hidden items-center gap-1 xl:flex">
          {NAV_LINKS.map(([href, label]) => (
            <a
              key={href}
              href={href}
              className="whitespace-nowrap rounded-lg px-3 py-2 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground hover:bg-foreground/5"
            >
              {label}
            </a>
          ))}
          <Link
            href="/desktop"
            className="flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground hover:bg-foreground/5"
          >
            <HardDrive size={14} />
            Desktop
          </Link>
        </div>
        <div className="flex items-center gap-2.5">
          <ThemeToggle />
          <Link
            href="/editor"
            className="vc-btn-primary hidden h-9 items-center gap-1.5 whitespace-nowrap rounded-xl px-4 text-sm font-semibold sm:flex"
          >
            <Rocket size={15} />
            Abrir Editor
          </Link>
          <button
            type="button"
            onClick={() => setOpen(v => !v)}
            aria-expanded={open}
            aria-label={open ? 'Fechar menu' : 'Abrir menu'}
            className="vc-theme-toggle flex h-9 w-9 items-center justify-center rounded-xl xl:hidden"
          >
            {open ? <X size={17} /> : <Menu size={17} />}
          </button>
        </div>
        </nav>

        {/* mobile menu panel */}
        {open && (
          <motion.nav
            initial={{ opacity: 0, y: -10, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={{ duration: 0.25, ease: [0.2, 0.8, 0.2, 1] }}
            className="vc-nav-glass mx-auto mt-2 flex max-w-6xl flex-col gap-1 rounded-2xl p-3 shadow-xl xl:hidden"
          >
            {NAV_LINKS.map(([href, label]) => (
              <a
                key={href}
                href={href}
                onClick={() => setOpen(false)}
                className="rounded-xl px-4 py-3 text-sm font-semibold text-muted-foreground transition-colors hover:bg-foreground/5 hover:text-foreground"
              >
                {label}
              </a>
            ))}
            <a
              href="#faq"
              onClick={() => setOpen(false)}
              className="rounded-xl px-4 py-3 text-sm font-semibold text-muted-foreground transition-colors hover:bg-foreground/5 hover:text-foreground"
            >
              Perguntas frequentes
            </a>
            <Link
              href="/desktop"
              onClick={() => setOpen(false)}
              className="flex items-center gap-2 rounded-xl px-4 py-3 text-sm font-semibold text-muted-foreground transition-colors hover:bg-foreground/5 hover:text-foreground"
            >
              <HardDrive size={15} />
              Versão desktop
            </Link>
            <Link
              href="/editor"
              onClick={() => setOpen(false)}
              className="vc-btn-primary mt-1 flex h-11 items-center justify-center gap-2 rounded-xl text-sm font-bold"
            >
              <Rocket size={16} />
              Abrir Editor Agora
            </Link>
          </motion.nav>
        )}
      </div>
    </header>
  )
}

/* ---------- cinematic mini-render: a procedural scene painted live in the mockup ---------- */
function MiniRender() {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const canvas = ref.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    const dpr = () => Math.min(2, window.devicePixelRatio || 1)
    const resize = () => {
      canvas.width = Math.floor(canvas.clientWidth * dpr())
      canvas.height = Math.floor(canvas.clientHeight * dpr())
    }
    resize()
    window.addEventListener('resize', resize)

    const stars = Array.from({ length: 26 }, (_, i) => ({
      x: ((i * 43.7 + 11) % 100) / 100,
      y: ((i * 29.3 + 7) % 62) / 100,
      tw: ((i * 17.9) % 100) / 100,
      sz: 0.6 + ((i * 5) % 3) * 0.5,
    }))
    const orbs = [
      { x: 0.24, y: 0.4, r: 0.16, c: '139, 92, 246', sp: 0.55, ph: 0 },
      { x: 0.7, y: 0.32, r: 0.12, c: '34, 211, 238', sp: 0.4, ph: 2.1 },
      { x: 0.52, y: 0.56, r: 0.2, c: '99, 102, 241', sp: 0.32, ph: 4.2 },
    ]

    let raf = 0
    const t0 = performance.now()
    const loop = (now: number) => {
      const t = (now - t0) / 1000
      const w = canvas.width
      const h = canvas.height
      // night sky
      const sky = ctx.createLinearGradient(0, 0, 0, h)
      sky.addColorStop(0, '#0c0818')
      sky.addColorStop(0.62, '#181233')
      sky.addColorStop(1, '#0a1a2e')
      ctx.fillStyle = sky
      ctx.fillRect(0, 0, w, h)
      // twinkling stars
      for (const s of stars) {
        ctx.globalAlpha = 0.22 + 0.58 * Math.abs(Math.sin(t * 0.8 + s.tw * Math.PI * 2))
        ctx.fillStyle = '#c7d2fe'
        ctx.beginPath()
        ctx.arc(s.x * w, s.y * h * 0.62, s.sz * dpr(), 0, Math.PI * 2)
        ctx.fill()
      }
      ctx.globalAlpha = 1
      // aurora sun on the horizon
      const sunY = h * 0.46
      const sun = ctx.createRadialGradient(w * 0.5, sunY, 0, w * 0.5, sunY, Math.min(w, h) * 0.2)
      sun.addColorStop(0, 'rgba(139, 92, 246, 0.85)')
      sun.addColorStop(0.5, 'rgba(99, 102, 241, 0.35)')
      sun.addColorStop(1, 'rgba(34, 211, 238, 0)')
      ctx.fillStyle = sun
      ctx.fillRect(0, 0, w, h)
      // drifting glow orbs
      if (!reduced) {
        for (const o of orbs) {
          const ox = (o.x + Math.sin(t * o.sp + o.ph) * 0.05) * w
          const oy = (o.y + Math.cos(t * o.sp * 0.8 + o.ph) * 0.04) * h
          const rr = o.r * Math.min(w, h)
          const g = ctx.createRadialGradient(ox, oy, 0, ox, oy, rr)
          g.addColorStop(0, `rgba(${o.c}, 0.55)`)
          g.addColorStop(1, `rgba(${o.c}, 0)`)
          ctx.fillStyle = g
          ctx.fillRect(ox - rr, oy - rr, rr * 2, rr * 2)
        }
      }
      // horizon + perspective grid
      const hz = h * 0.64
      ctx.strokeStyle = 'rgba(34, 211, 238, 0.3)'
      ctx.lineWidth = 1 * dpr()
      ctx.beginPath()
      ctx.moveTo(0, hz)
      ctx.lineTo(w, hz)
      ctx.stroke()
      const vpx = w * 0.5
      for (let i = -8; i <= 8; i++) {
        ctx.beginPath()
        ctx.moveTo(vpx, hz)
        ctx.lineTo(vpx + i * w * 0.16, h)
        ctx.stroke()
      }
      for (let r = 1; r <= 5; r++) {
        const y = hz + (h - hz) * (r / 5) * (r / 5)
        ctx.globalAlpha = 0.34 - 0.05 * r
        ctx.beginPath()
        ctx.moveTo(0, y)
        ctx.lineTo(w, y)
        ctx.stroke()
      }
      ctx.globalAlpha = 1
      // running timecode
      const secs = t % 60
      ctx.fillStyle = 'rgba(255,255,255,0.6)'
      ctx.font = `${10 * dpr()}px ui-monospace, Menlo, monospace`
      ctx.fillText(`00:${secs.toFixed(2).padStart(5, '0')}`, 8 * dpr(), h - 8 * dpr())
      raf = requestAnimationFrame(loop)
    }
    raf = requestAnimationFrame(loop)
    return () => {
      cancelAnimationFrame(raf)
      window.removeEventListener('resize', resize)
    }
  }, [])
  return <canvas ref={ref} className="absolute inset-0 h-full w-full" aria-hidden />
}

/* ---------- hero editor mockup ---------- */
export function EditorMockup() {
  const clips = [
    { w: '22%', label: 'Orbs', from: 'from-violet-500', to: 'to-indigo-500' },
    { w: '30%', label: 'Grid Neon', from: 'from-indigo-500', to: 'to-cyan-500' },
    { w: '26%', label: 'Waves', from: 'from-cyan-500', to: 'to-sky-400' },
    { w: '16%', label: 'CTA', from: 'from-sky-400', to: 'to-violet-500' },
  ]
  const waves = Array.from({ length: 42 }, (_, i) => 4 + ((i * 13) % 9) * 2)
  return (
    <div className="relative mx-auto w-full max-w-3xl">
      {/* floating AI badges */}
      <div className="vc-float-badge absolute -left-3 top-8 z-20 hidden items-center gap-2 rounded-xl px-3.5 py-2.5 text-xs font-semibold sm:flex md:-left-10">
        <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-gradient-to-br from-violet-500 to-cyan-500 text-white">
          <Wand2 size={14} />
        </span>
        <span>
          Diretor IA
          <span className="block text-[10px] font-medium text-muted-foreground">8 cenas geradas</span>
        </span>
      </div>
      <div className="vc-float-badge b2 absolute -right-2 bottom-24 z-20 hidden items-center gap-2 rounded-xl px-3.5 py-2.5 text-xs font-semibold sm:flex md:-right-8">
        <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-gradient-to-br from-indigo-400 to-cyan-400 text-white">
          <CheckCircle2 size={14} />
        </span>
        <span>
          1080p exportado
          <span className="block text-[10px] font-medium text-muted-foreground">pronto para publicar</span>
        </span>
      </div>
      <div className="vc-float-badge b3 absolute -left-2 bottom-24 z-20 hidden items-center gap-2 rounded-xl px-3.5 py-2.5 text-xs font-semibold lg:flex md:-left-10">
        <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-gradient-to-br from-violet-500 to-cyan-500 text-white">
          <Diamond size={13} />
        </span>
        <span>
          Keyframes ◆
          <span className="block text-[10px] font-medium text-muted-foreground">escala animada 0.6× → 2.2×</span>
        </span>
      </div>

      {/* window */}
      <div className="vc-mock overflow-hidden rounded-2xl">
        {/* chrome */}
        <div className="flex items-center justify-between border-b border-white/10 bg-black/30 px-4 py-2.5 text-white">
          <div className="flex items-center gap-1.5">
            <span className="h-3 w-3 rounded-full bg-rose-500" />
            <span className="h-3 w-3 rounded-full bg-amber-400" />
            <span className="h-3 w-3 rounded-full bg-emerald-400" />
          </div>
          <span className="text-[11px] font-medium text-white/60">meu-video-viral.vcs</span>
          <span className="rounded-md bg-white/10 px-2 py-1 text-[10px] font-bold text-white/80">9:16</span>
        </div>

        <div className="flex text-white">
          {/* tool rail */}
          <div className="hidden flex-col items-center gap-3 border-r border-white/10 bg-black/20 px-2.5 py-4 sm:flex">
            {[Film, Type, Music, Sparkles, Bot].map((Icon, i) => (
              <span
                key={i}
                className={`flex h-8 w-8 items-center justify-center rounded-lg ${
                  i === 4
                    ? 'bg-gradient-to-br from-violet-500 to-cyan-500 text-white shadow-[0_0_14px_rgba(168,85,247,0.6)]'
                    : 'text-white/40 bg-white/5'
                }`}
              >
                <Icon size={15} />
              </span>
            ))}
          </div>
          {/* preview — a live procedural render with cinematic HUD */}
          <div className="relative flex-1">
            <div className="relative mx-auto my-4 aspect-video w-[86%] overflow-hidden rounded-xl border border-white/10 bg-[#0c0818]">
              <MiniRender />
              <span className="vc-scanline" />
              <span className="absolute inset-0 m-auto z-[4] flex h-11 w-11 items-center justify-center rounded-full bg-white/15 backdrop-blur-md ring-1 ring-white/30">
                <Play size={18} className="ml-0.5 fill-white text-white" />
              </span>
              {/* render HUD */}
              <div className="vc-hud absolute left-2.5 top-2.5 z-[4] flex items-center gap-1.5 rounded-md bg-black/45 px-2 py-1 text-[8.5px] font-bold backdrop-blur-sm">
                <span className="rec-dot" />
                render · 4k 60fps
              </div>
              <span className="vc-hud absolute right-2.5 top-2.5 z-[4] rounded-md bg-black/45 px-2 py-1 text-[8.5px] font-bold backdrop-blur-sm">
                flux · ia
              </span>
              <span className="absolute bottom-9 left-1/2 z-[4] -translate-x-1/2 whitespace-nowrap rounded-md bg-black/60 px-2.5 py-1 text-[11px] font-extrabold uppercase tracking-wide text-cyan-200">
                Garanta o seu agora
              </span>
              <div className="absolute inset-x-3 bottom-2.5 z-[4]">
                <div className="vc-hud mb-1 flex items-center justify-between text-[8px]">
                  <span>renderizando · cena 3/4</span>
                  <span>gpu · 60fps</span>
                </div>
                <div className="vc-render-bar h-1">
                  <i />
                </div>
              </div>
            </div>
            {/* inspector stubs */}
            <div className="flex gap-2 px-4 pb-4">
              {['Filtro Cinema', 'Transição Glitch', 'Keyframes ◆'].map(t => (
                <span key={t} className="rounded-md border border-white/10 bg-white/5 px-2 py-1 text-[10px] text-white/70">
                  {t}
                </span>
              ))}
            </div>
          </div>
        </div>

        {/* timeline */}
        <div className="relative border-t border-white/10 bg-black/40 px-4 py-3 text-white">
          <div className="mb-2 flex items-center justify-between">
            <div className="flex items-center gap-1.5 text-white/50">
              {[Scissors, Layers, Zap].map((Icon, i) => (
                <span key={i} className="flex h-6 w-6 items-center justify-center rounded bg-white/5">
                  <Icon size={12} />
                </span>
              ))}
            </div>
            <span className="text-[10px] font-bold text-white/60">00:08.0</span>
          </div>
          {/* video track */}
          <div className="relative mb-1.5 flex h-9 gap-1">
            {clips.map((c, i) => (
              <div
                key={i}
                className={`relative flex items-center rounded-md bg-gradient-to-r ${c.from} ${c.to} px-2 text-[10px] font-bold text-white shadow`}
                style={{ width: c.w }}
              >
                {c.label}
                {i === 1 && (
                  <>
                    <span className="vc-mock-kf" style={{ left: '16%' }} />
                    <span className="vc-mock-kf" style={{ left: '52%' }} />
                    <span className="vc-mock-kf" style={{ left: '86%' }} />
                  </>
                )}
              </div>
            ))}
          </div>
          {/* text track */}
          <div className="relative mb-1.5 flex h-5 gap-1">
            {[{ l: '8%', w: '14%' }, { l: '34%', w: '22%' }, { l: '64%', w: '18%' }].map((p, i) => (
              <div
                key={i}
                className="absolute h-5 rounded bg-violet-400/70"
                style={{ left: p.l, width: p.w }}
              />
            ))}
          </div>
          {/* audio track */}
          <div className="vc-wave flex h-6 items-center gap-[3px] overflow-hidden rounded bg-white/5 px-1.5">
            {waves.map((h, i) => (
              <span key={i} style={{ height: h, animationDelay: `${(i % 12) * 0.09}s` }} />
            ))}
          </div>
          {/* playhead */}
          <div className="vc-mock-playhead" />
        </div>
      </div>
    </div>
  )
}

const HERO_PHRASES = [
  'DIRETOR IA · TIMELINE MULTI-TRILHA',
  'KEYFRAMES ◆ · CURVA DE VELOCIDADE · REVERSO',
  'FILTROS CINEMA · TEXTO KARAOKÊ',
  'TRILHA SONORA · LEGENDAS VIRAIS',
  'EXPORTAÇÃO 1080P · 9:16 · 16:9',
  'ESTÚDIO DE IMAGEM IA · STORYBOARD',
  'BANCOS GRATUITOS · ÍCONES · VÍDEOS · TRILHAS',
  'IA INCLUSA PARA TODOS · SEM CHAVE PRÓPRIA',
] as const

/* ---------- hero ---------- */
function Hero() {
  const secRef = useRef<HTMLElement>(null)
  const glowRef = useRef<HTMLDivElement>(null)
  const rafRef = useRef(0)
  const mouse = useRef({ x: -500, y: -500 })
  const burst = useEmojiBurst()
  const lastTitleSpawn = useRef(0)

  // cinematic scroll parallax on the mockup (drifts up, scales down, fades)
  const { scrollYProgress } = useScroll({ target: secRef, offset: ['start start', 'end start'] })
  const mockY = useTransform(scrollYProgress, [0, 1], [0, -64])
  const mockScale = useTransform(scrollYProgress, [0, 1], [1, 0.94])
  const mockFade = useTransform(scrollYProgress, [0, 0.9], [1, 0.3])

  // cursor glow + tilt vars, throttled to one rAF loop
  useEffect(() => {
    const sec = secRef.current
    if (!sec) return
    const onMove = (e: MouseEvent) => {
      const r = sec.getBoundingClientRect()
      mouse.current = { x: e.clientX - r.left, y: e.clientY - r.top }
    }
    const loop = () => {
      const { x, y } = mouse.current
      const glow = glowRef.current
      if (glow && x > -400) glow.style.transform = `translate(${x - 220}px, ${y - 220}px)`
      const w = sec.offsetWidth || 1
      const h = sec.offsetHeight || 1
      const nx = (x / w - 0.5) * 2
      const ny = (y / h - 0.5) * 2
      sec.style.setProperty('--rx', `${(4 + ny * -4.5).toFixed(2)}deg`)
      sec.style.setProperty('--ry', `${(-3 + nx * 5.5).toFixed(2)}deg`)
      // aurora blobs lean gently toward the cursor (wrapper-level parallax)
      sec.style.setProperty('--ax', `${(nx * -34).toFixed(1)}px`)
      sec.style.setProperty('--ay', `${(ny * -22).toFixed(1)}px`)
      rafRef.current = requestAnimationFrame(loop)
    }
    sec.addEventListener('mousemove', onMove, { passive: true })
    rafRef.current = requestAnimationFrame(loop)
    return () => {
      sec.removeEventListener('mousemove', onMove)
      cancelAnimationFrame(rafRef.current)
    }
  }, [])

  // title sprinkles sparkles while the cursor sweeps across it
  const onTitleMove = useCallback((e: React.MouseEvent) => {
    const now = performance.now()
    if (now - lastTitleSpawn.current < 240) return
    lastTitleSpawn.current = now
    burst(REACTION_EMOJIS[Math.floor(Math.random() * 4)], e.clientX, e.clientY, 1, 0)
  }, [burst])

  const pillEnter = (e: string) => (ev: React.MouseEvent) => burst(e, ev.clientX, ev.clientY, 5, 420)
  const pillClick = (e: string) => (ev: React.MouseEvent) => burst(e, ev.clientX, ev.clientY, 10)

  return (
    <section ref={secRef} className="relative overflow-hidden px-4 pb-14 pt-28 sm:pt-32">
      <div className="vc-aurora vc-aurora-parallax">
        <span className="blob b1" />
        <span className="blob b2" />
        <span className="blob b3" />
      </div>
      <div className="vc-grid-overlay" />
      <HeroVortex />
      <Particles />
      <div ref={glowRef} className="vc-cursor-glow" aria-hidden />

      <div className="relative z-10 mx-auto max-w-6xl">
        <motion.div {...fadeUp} className="mx-auto flex w-fit items-center gap-2.5 rounded-full vc-badge px-4 py-1.5">
          <span className="dot" />
          <span className="text-xs font-semibold tracking-wide">
            Inteligência Artificial integrada — raciocínio profundo
          </span>
        </motion.div>

        {/* kinetic brand lockup — the platform name, alive */}
        <motion.div
          initial={{ opacity: 0, scale: 0.86, filter: 'blur(14px)' }}
          animate={{ opacity: 1, scale: 1, filter: 'blur(0px)' }}
          transition={{ duration: 0.9, delay: 0.12, ease: [0.2, 0.8, 0.2, 1] }}
          className="relative mt-6 text-center"
        >
          {/* swirling vortex rings behind the brand name */}
          <span className="vc-hero-vortex" aria-hidden>
            <span className="vr-glow" />
            <span className="vr-arc" />
            <span className="vr-dash" />
          </span>
          <VortexWordmark
            name="VORTEXCUT STUDIO"
            beam
            className="text-[clamp(1.8rem,5.5vw,3.3rem)]"
          />
        </motion.div>

        <motion.h1
          {...fadeUp}
          transition={{ ...fadeUp.transition, delay: 0.3 }}
          onMouseMove={onTitleMove}
          className="mx-auto mt-4 max-w-4xl text-center text-[2.1rem] font-extrabold leading-[1.07] tracking-tight sm:text-5xl sm:leading-[1.08] lg:text-[3.3rem]"
        >
          {['Edite', 'vídeos', 'como', 'um', 'estúdio.'].map((w, i) => (
            <motion.span
              key={i}
              initial={{ opacity: 0, y: 34, filter: 'blur(10px)', rotateX: 45 }}
              animate={{ opacity: 1, y: 0, filter: 'blur(0px)', rotateX: 0 }}
              transition={{ duration: 0.75, delay: 0.42 + i * 0.09, ease: [0.2, 0.8, 0.2, 1] }}
              className="inline-block"
            >
              <span className="vc-hero-word vc-display">{w}{'\u00A0'}</span>
            </motion.span>
          ))}
          <br />
          <motion.span
            initial={{ opacity: 0, y: 18, filter: 'blur(10px)' }}
            animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
            transition={{ duration: 0.85, delay: 0.92, ease: [0.2, 0.8, 0.2, 1] }}
            className="inline-block vc-gradient-text"
          >
            Crie com inteligência artificial.
          </motion.span>
        </motion.h1>

        <motion.p
          {...fadeUp}
          transition={{ ...fadeUp.transition, delay: 0.44 }}
          className="mx-auto mt-4 max-w-2xl text-center text-base leading-relaxed text-muted-foreground sm:text-lg"
        >
          Descreva a ideia em uma frase: o Diretor de IA escolhe as cenas, cortes, textos e a
          trilha — e monta tudo na timeline. Você refine e exporta em qualidade profissional,
          direto do navegador.
        </motion.p>

        <motion.div
          {...fadeUp}
          transition={{ ...fadeUp.transition, delay: 0.52 }}
          className="mt-3.5 text-center"
        >
          <ScrambleLine
            phrases={HERO_PHRASES}
            className="text-[11px] font-bold uppercase text-muted-foreground/80"
          />
        </motion.div>

        <motion.div
          {...fadeUp}
          transition={{ ...fadeUp.transition, delay: 0.6 }}
          className="mt-7 flex flex-wrap items-center justify-center gap-3.5"
        >
          <Magnetic>
            <Link
              href="/editor"
              onMouseEnter={e => burst('🚀', e.clientX, e.clientY, 6, 500)}
              className="vc-btn-primary flex h-12 items-center gap-2 rounded-xl px-7 text-[15px] font-bold"
            >
              <Rocket size={18} />
              Abrir Editor Agora
              <ArrowRight size={17} className="ml-1" />
            </Link>
          </Magnetic>
          <Magnetic>
            <a
              href="#ia"
              onMouseEnter={e => burst('✨', e.clientX, e.clientY, 5, 500)}
              className="vc-btn-ghost flex h-12 items-center gap-2 rounded-xl px-7 text-[15px] font-semibold"
            >
              <BrainCircuit size={18} className="text-violet-500 dark:text-violet-400" />
              Explorar a IA
            </a>
          </Magnetic>
        </motion.div>

        {/* reaction pills — hover/click bursts emotions */}
        <motion.div
          {...fadeUp}
          transition={{ ...fadeUp.transition, delay: 0.66 }}
          className="mt-5 flex flex-col items-center gap-2"
        >
          <div className="flex flex-wrap items-center justify-center gap-2">
            {REACTION_EMOJIS.map(e => (
              <button
                key={e}
                onMouseEnter={pillEnter(e)}
                onClick={pillClick(e)}
                className="vc-reaction-pill flex h-9 w-9 items-center justify-center rounded-lg text-[15px]"
                aria-label={`Reagir com ${e}`}
                type="button"
              >
                {e}
              </button>
            ))}
          </div>
          <p className="text-[11px] font-medium text-muted-foreground/70">
            passe o mouse nas emoções ✦ cada uma explode no ar
          </p>
        </motion.div>

        <motion.div
          {...fadeUp}
          transition={{ ...fadeUp.transition, delay: 0.72 }}
          style={{ y: mockY, scale: mockScale, opacity: mockFade }}
          className="mt-12"
        >
          <EditorMockup />
        </motion.div>
      </div>
    </section>
  )
}

/* ---------- marquee ---------- */
const MARQUEE = [
  [Sparkles, 'Diretor IA'],
  [Diamond, 'Keyframes ◆ de propriedades'],
  [Film, 'Timeline multi-trilha'],
  [Zap, '12 filtros cinema'],
  [Gauge, 'Curva de velocidade & reverso'],
  [Type, 'Texto karaoke'],
  [Music, 'Trilhas + SFX'],
  [AudioWaveform, 'Vídeos procedurais'],
  [Scissors, 'Corte e arraste'],
  [Download, 'Exportação 1080p'],
  [Clapperboard, 'Movimentos de câmera'],
  [AudioWaveform, 'Efeitos de voz'],
  [PictureInPicture2, 'Quadro no quadro'],
  [Eraser, 'Croma key'],
  [Shapes, 'Máscaras & recorte'],
  [Snowflake, 'Congelar quadro'],
  [Volume1, 'Ducking automático'],
  [ImageIcon, 'Estúdio de imagem IA'],
  [Film, 'Storyboard IA'],
  [Database, 'Bancos de mídia gratuitos'],
  [Bot, 'Copiloto de edição'],
  [Shapes, '200 mil+ ícones SVG'],
  [BrainCircuit, 'Raciocínio profundo'],
] as const

function Marquee() {
  const items = [...MARQUEE, ...MARQUEE]
  return (
    <div className="relative z-10 mx-auto max-w-6xl px-4 py-6">
      <div className="vc-filmstrip vc-marquee">
        <div className="vc-marquee-track">
          {items.map(([Icon, label], i) => (
            <span
              key={i}
              className="flex items-center gap-2 whitespace-nowrap rounded-lg px-4 py-1.5 mx-1.5 text-sm font-medium text-white/75"
            >
              <Icon size={15} className="text-violet-300" />
              {label}
            </span>
          ))}
        </div>
      </div>
    </div>
  )
}

/* ---------- stats (editorial band) ---------- */
function Stats() {
  const stats = [
    { to: 12, suffix: '', label: 'filtros cinematográficos' },
    { to: 12, suffix: '', label: 'transições animadas' },
    { to: 200, suffix: 'K+', label: 'ícones SVG nos bancos gratuitos' },
    { to: 14, suffix: '', label: 'mídias procedurais' },
    { to: 11, suffix: '', label: 'templates prontos para social' },
    { to: 26, suffix: '+', label: 'efeitos de câmera, voz e clipe' },
  ]
  return (
    <section className="relative z-10 mx-auto max-w-6xl px-4 py-10">
      <motion.div {...fadeUp} className="vc-stat-band rounded-2xl">
        <div className="vc-stat-head flex items-center gap-3">
          <span className="vc-reel-chip">ESTÚDIO</span>
          <span className="vc-reel-rule" />
          <span className="vc-reel-kicker">Números do estúdio</span>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6">
          {stats.map((s, i) => (
            <div key={i} className="vc-stat-cell px-3 py-6 text-center sm:px-4">
              <div className="vc-display text-[2.1rem] font-extrabold leading-none tracking-tight">
                <span className="vc-gradient-text">
                  <CountUp to={s.to} suffix={s.suffix} />
                </span>
              </div>
              <div className="vc-stat-label mt-2">{s.label}</div>
            </div>
          ))}
        </div>
      </motion.div>
    </section>
  )
}

/* ---------- features (bento grid with live mini-visuals) ---------- */

/** Mini multi-track timeline drawn with plain divs (aria-hidden demo). */
function MiniTimeline() {
  const waves = Array.from({ length: 34 }, (_, i) => 3 + ((i * 7) % 3) * 2)
  return (
    <div
      className="mt-4 space-y-1.5 rounded-xl border border-[var(--vc-card-border)] bg-black/20 p-3 dark:bg-black/30"
      aria-hidden
    >
      <div className="flex gap-1">
        <span className="h-5 rounded bg-gradient-to-r from-violet-500 to-indigo-500" style={{ width: '26%' }} />
        <span className="h-5 rounded bg-gradient-to-r from-indigo-500 to-cyan-500" style={{ width: '34%' }} />
        <span className="h-5 rounded bg-gradient-to-r from-cyan-500 to-sky-400" style={{ width: '22%' }} />
        <span className="h-5 rounded bg-gradient-to-r from-sky-400 to-violet-500" style={{ width: '18%' }} />
      </div>
      <div className="relative h-3">
        {[
          ['6%', '18%'],
          ['38%', '24%'],
          ['72%', '16%'],
        ].map(([l, w], i) => (
          <span key={i} className="absolute h-3 rounded bg-violet-400/70" style={{ left: l, width: w }} />
        ))}
      </div>
      <div className="vc-wave flex h-4 items-center gap-[2.5px] overflow-hidden rounded bg-white/5 px-1">
        {waves.map((h, i) => (
          <span key={i} style={{ height: h, animationDelay: `${(i % 10) * 0.08}s` }} />
        ))}
      </div>
    </div>
  )
}

/** Row of filter swatches — no invented names, just the 12-filter promise. */
function FilterSwatches() {
  const grads = [
    'from-amber-300 to-rose-400',
    'from-slate-700 to-slate-400',
    'from-fuchsia-400 to-violet-600',
    'from-amber-200 to-orange-300',
    'from-sky-300 to-indigo-400',
    'from-rose-300 to-pink-400',
  ]
  return (
    <div className="mt-4 flex items-center gap-1.5" aria-hidden>
      {grads.map((g, i) => (
        <span
          key={i}
          className={`h-10 flex-1 rounded-lg bg-gradient-to-br ${g} ring-1 ring-white/20 transition-transform duration-300 hover:scale-105`}
        />
      ))}
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-[var(--vc-card-border)] bg-[var(--vc-card-bg)] text-[11px] font-extrabold text-muted-foreground">
        +6
      </span>
    </div>
  )
}

/** Karaoke word highlight demo. */
function KaraokeDemo() {
  return (
    <div
      className="mt-4 rounded-xl border border-[var(--vc-card-border)] bg-black/20 px-3 py-3 text-center dark:bg-black/30"
      aria-hidden
    >
      <span className="text-sm font-extrabold tracking-wide text-muted-foreground">
        O MUNDO{' '}
        <b className="vc-karaoke">PRECISA</b>
        {' '}VER ISSO
      </span>
    </div>
  )
}

/** Speed ramp curve drawn as SVG. */
function SpeedCurve() {
  return (
    <svg viewBox="0 0 120 36" className="mt-4 h-9 w-full" aria-hidden>
      <defs>
        <linearGradient id="vcSpeedG" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#8b5cf6" />
          <stop offset="1" stopColor="#22d3ee" />
        </linearGradient>
      </defs>
      <path
        d="M2 32 C 26 32, 30 6, 58 6 S 92 28, 118 10"
        fill="none"
        stroke="url(#vcSpeedG)"
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeDasharray="200"
        strokeDashoffset="0"
      />
      <circle cx="58" cy="6" r="3" fill="#22d3ee" />
    </svg>
  )
}

/** Picture-in-picture layout demo. */
function PipDemo() {
  return (
    <div
      className="relative mt-4 h-[72px] overflow-hidden rounded-xl border border-[var(--vc-card-border)] bg-gradient-to-br from-violet-600/40 via-indigo-500/30 to-cyan-400/30"
      aria-hidden
    >
      <span className="absolute left-2 top-2 flex items-center gap-1 rounded bg-black/40 px-1.5 py-0.5 text-[8px] font-bold text-white/80">
        <PictureInPicture2 size={9} /> layout 3
      </span>
      <span className="absolute bottom-2 right-2 h-9 w-[34%] rounded-md border border-white/40 bg-black/60 shadow-lg backdrop-blur-sm" />
    </div>
  )
}

/** Shape mask chips. */
function MaskShapes() {
  const shapes = [Circle, Star, Heart, Hexagon, Square]
  return (
    <div className="mt-4 flex items-center justify-between gap-2" aria-hidden>
      {shapes.map((Icon, i) => (
        <span
          key={i}
          className="flex h-10 w-10 items-center justify-center rounded-xl border border-[var(--vc-card-border)] bg-[var(--vc-card-bg)] text-violet-500 transition-transform duration-300 hover:scale-110 hover:text-cyan-500 dark:text-violet-400"
        >
          <Icon size={18} />
        </span>
      ))}
    </div>
  )
}

/** Ducking: music wave dips under narration. */
function DuckingDemo() {
  const bars = Array.from({ length: 30 }, (_, i) => 4 + ((i * 11) % 4) * 2.5)
  return (
    <div className="mt-4 rounded-xl border border-[var(--vc-card-border)] bg-black/20 p-3 dark:bg-black/30" aria-hidden>
      <div className="flex items-end justify-between gap-[2px]">
        {bars.map((h, i) => (
          <span
            key={i}
            className="w-full rounded-sm bg-cyan-400/70"
            style={{ height: i >= 11 && i <= 19 ? h * 0.35 : h, transition: 'height .3s' }}
          />
        ))}
      </div>
      <div className="mt-1.5 flex justify-between text-[8.5px] font-bold uppercase tracking-wide text-muted-foreground">
        <span>trilha</span>
        <span className="text-[var(--vc-live)]">narração ativa</span>
        <span>trilha</span>
      </div>
    </div>
  )
}

/** Procedural studio thumbnails. */
function ProceduralThumbs() {
  const orbs = [
    'from-violet-500 to-indigo-500',
    'from-indigo-500 to-cyan-500',
    'from-cyan-500 to-sky-400',
    'from-sky-400 to-violet-500',
    'from-fuchsia-500 to-violet-500',
    'from-emerald-400 to-cyan-500',
  ]
  return (
    <div className="mt-4 grid grid-cols-6 gap-1.5" aria-hidden>
      {orbs.map((g, i) => (
        <span
          key={i}
          className={`relative h-10 overflow-hidden rounded-lg bg-gradient-to-br ${g} ring-1 ring-white/15 after:absolute after:inset-0 after:bg-[radial-gradient(circle_at_30%_30%,rgba(255,255,255,0.5),transparent_55%)]`}
        />
      ))}
    </div>
  )
}

type FeatureDef = {
  icon: React.ComponentType<{ size?: number }>
  title: string
  desc: string
  tag: string
  visual?: React.ComponentType
  wide?: boolean
}

const FEATURES: readonly FeatureDef[] = [
  {
    icon: Layers,
    title: 'Timeline multi-trilha',
    desc: 'Vídeo, texto, música e SFX em trilhas separadas — arraste, corte, divida, selecione vários clipes de uma vez (Ctrl/Shift) e feche o vão com exclusão ripple.',
    tag: 'Editor',
    visual: MiniTimeline,
    wide: true,
  },
  {
    icon: Sparkles,
    title: 'Filtros & efeitos',
    desc: '12 filtros (cinema, neon, dream, vintage…) e 10 efeitos de clipe — letterbox, light leak, shake, zoom pulse — em um clique.',
    tag: 'Efeitos',
    visual: FilterSwatches,
    wide: true,
  },
  {
    icon: Type,
    title: 'Texto viral animado',
    desc: '8 presets prontos para social (hook, neon, karaoke, CTA…) e 9 animações com destaque palavra por palavra.',
    tag: 'Texto',
    visual: KaraokeDemo,
  },
  {
    icon: Music,
    title: 'Áudio inteligente',
    desc: '6 trilhas e 6 efeitos sonoros posicionados nos pontos certos — riser no gancho, boom no impacto, ding no CTA.',
    tag: 'Áudio',
  },
  {
    icon: AudioWaveform,
    title: 'Estúdio procedural',
    desc: '8 vídeos e 6 imagens gerados por código — orbes mágicos, grid neon, partículas, fogo, ondas — sem precisar de nenhuma mídia.',
    tag: 'Gerador',
    visual: ProceduralThumbs,
  },
  {
    icon: Download,
    title: 'Exportação direta',
    desc: 'Renderize no próprio navegador em 9:16, 16:9, 1:1 ou 4:5 — do gancho ao post, sem sair da página.',
    tag: 'Export',
  },
  {
    icon: Clapperboard,
    title: 'Movimentos de câmera',
    desc: '9 presets cinematográficos por clipe — zoom punch no beat, pan orbital, handheld e grua — em um clique.',
    tag: 'Efeitos',
  },
  {
    icon: AudioWaveform,
    title: 'Efeitos de voz',
    desc: 'Esquilo, grave, robô, eco, rádio AM e estádio — transforme qualquer narração ou trilha na hora.',
    tag: 'Áudio',
  },
  {
    icon: PictureInPicture2,
    title: 'Quadro no quadro',
    desc: '6 layouts PiP prontos — cantos, terço ou faixa — e arraste a janela direto no preview para posicionar.',
    tag: 'Editor',
    visual: PipDemo,
  },
  {
    icon: Shapes,
    title: 'Máscaras & recorte',
    desc: 'Recorte o clipe em círculo, estrela, coração, hexágono e mais — ou corte bordas com precisão, quadro a quadro.',
    tag: 'Efeitos',
    visual: MaskShapes,
  },
  {
    icon: Sticker,
    title: 'Stickers animados',
    desc: 'Emojis e widgets com movimento contínuo: girar, balançar, tremer, flutuar e pop com saída animada.',
    tag: 'Elementos',
  },
  {
    icon: Volume1,
    title: 'Ducking automático',
    desc: 'A trilha abaixa sozinha quando a narração fala e volta ao volume — mixagem de podcast sem esforço.',
    tag: 'Áudio',
    visual: DuckingDemo,
  },
  {
    icon: Eraser,
    title: 'Croma key (fundo verde)',
    desc: 'Remova fundo verde, azul ou magenta na hora — com similaridade, suavização de borda e supressão de reflexo.',
    tag: 'Efeitos',
  },
  {
    icon: Blend,
    title: 'Modos de mesclagem',
    desc: '9 modos — tela, multiplicar, sobrepor, luz suave e mais — misture clipes, textos e stickers com o que está por baixo.',
    tag: 'Efeitos',
  },
  {
    icon: Snowflake,
    title: 'Congelar quadro',
    desc: 'Trave o frame atual em um clipe de 2,5s para destacar, narrar por cima ou criar o efeito freeze viral.',
    tag: 'Editor',
  },
  {
    icon: Zap,
    title: 'Animações de entrada & saída',
    desc: '10 presets estilo CapCut — pop elástico, zoom, deslizar, giro — na entrada e na saída de qualquer clipe.',
    tag: 'Efeitos',
  },
  {
    icon: Gauge,
    title: 'Curva de velocidade & reverso',
    desc: 'Rampas estilo cinema — Herói, Montanha-russa, Bullet time — com pré-visualização da curva e reprodução de trás para frente.',
    tag: 'Editor',
    visual: SpeedCurve,
  },
  {
    icon: AudioLines,
    title: 'Extrair áudio & fundo desfocado',
    desc: 'Desanexe o som do vídeo para uma trilha própria e preencha as barras do 9:16 com blur cinematográfico.',
    tag: 'Áudio',
  },
]

function Features() {
  return (
    <section id="recursos" className="relative z-10 mx-auto max-w-6xl scroll-mt-24 px-4 py-16">
      <ReelHead
        reel="REEL 01"
        kicker="Recursos"
        parts={[['Um estúdio completo, '], ['turbinado com IA', true]]}
        sub="Cada recurso foi feito para produzir conteúdo de alta performance em minutos — com a IA própria cuidando da parte criativa."
      />

      {/* signature duo — precisão manual + direção por IA */}
      <div className="mt-10 grid gap-4 lg:grid-cols-2">
        <motion.div {...fadeUp}>
          <SpotCard className="flex h-full flex-col p-6">
            <div className="flex items-start justify-between">
              <span className="vc-chip">
                <Diamond size={20} />
              </span>
              <span className="vc-tag-hot">Novo ◆</span>
            </div>
            <h3 className="mt-4 text-lg font-bold">Keyframes de propriedades</h3>
            <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">
              Animação quadro a quadro estilo CapCut: marque ◆ no momento certo do playhead e
              anime escala, posição X/Y, rotação e opacidade — interpolados ao vivo no preview,
              compondo com câmera, Ken Burns e animações de entrada.
            </p>
            <div className="vc-kf-demo mt-4" aria-hidden>
              <div className="vc-kf-clip">
                <span className="vc-kf-d" style={{ left: '10%' }} />
                <span className="vc-kf-d" style={{ left: '52%' }} />
                <span className="vc-kf-d" style={{ left: '90%' }} />
              </div>
              <div className="mt-2.5 flex items-center justify-between text-[10px] font-semibold text-muted-foreground">
                <span>0.60×</span>
                <span className="font-bold text-foreground">2.20×</span>
                <span>1.00×</span>
              </div>
            </div>
            <div className="mt-3 flex flex-wrap gap-1.5">
              {['escala', 'posição X/Y', 'rotação', 'opacidade'].map(p => (
                <span
                  key={p}
                  className="rounded-md border border-[var(--vc-card-border)] bg-[var(--vc-card-bg)] px-2 py-1 text-[11px] font-medium text-muted-foreground"
                >
                  {p}
                </span>
              ))}
            </div>
          </SpotCard>
        </motion.div>
        <motion.div {...fadeUp} transition={{ ...fadeUp.transition, delay: 0.08 }}>
          <SpotCard className="flex h-full flex-col p-6">
            <div className="flex items-start justify-between">
              <span className="vc-chip">
                <Clapperboard size={20} />
              </span>
              <span className="rounded-full border border-[var(--vc-card-border)] px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-muted-foreground">
                IA
              </span>
            </div>
            <h3 className="mt-4 text-lg font-bold">Diretor de IA</h3>
            <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">
              Descreva o vídeo em uma frase: a IA escreve a direção cena por cena e monta a
              timeline completa — clipes, cortes, textos e trilha — enquanto você acompanha tudo
              acontecer.
            </p>
            <div className="vc-kf-demo mt-4" aria-hidden>
              <div className="flex items-center gap-2 rounded-lg border border-[var(--vc-card-border)] bg-black/20 px-3 py-2 dark:bg-black/30">
                <Wand2 size={13} className="shrink-0 text-violet-500 dark:text-violet-400" />
                <span className="truncate text-[11px] font-medium text-muted-foreground">
                  “trailer de 30s do meu jogo indie, estilo cinema”
                </span>
              </div>
              <div className="mt-2.5 flex gap-1">
                {[
                  { l: 'Cena 1', c: 'from-violet-500 to-indigo-500' },
                  { l: 'Cena 2', c: 'from-indigo-500 to-cyan-500' },
                  { l: 'Cena 3', c: 'from-cyan-500 to-sky-400' },
                  { l: 'CTA', c: 'from-sky-400 to-violet-500' },
                ].map((s, i) => (
                  <span
                    key={i}
                    className={`flex h-6 flex-1 items-center justify-center rounded-md bg-gradient-to-r ${s.c} text-[9px] font-bold text-white`}
                  >
                    {s.l}
                  </span>
                ))}
              </div>
            </div>
            <div className="mt-3 flex flex-wrap gap-1.5">
              {['cenas', 'cortes', 'textos', 'trilha'].map(p => (
                <span
                  key={p}
                  className="rounded-md border border-[var(--vc-card-border)] bg-[var(--vc-card-bg)] px-2 py-1 text-[11px] font-medium text-muted-foreground"
                >
                  {p}
                </span>
              ))}
            </div>
          </SpotCard>
        </motion.div>
      </div>

      {/* bento mosaic — cada card com o seu mini-demo */}
      <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {FEATURES.map((f, i) => {
          const Visual = f.visual
          const wide = f.wide
          return (
            <motion.div
              key={f.title}
              {...fadeUp}
              transition={{ ...fadeUp.transition, delay: (i % 3) * 0.06 }}
              className={wide ? 'sm:col-span-2 lg:col-span-1' : undefined}
            >
              <SpotCard className="h-full p-5">
                <div className="flex items-start justify-between">
                  <span className="vc-chip">
                    <f.icon size={20} />
                  </span>
                  <span className="flex items-center gap-2">
                    <span className="vc-idx">F.{String(i + 1).padStart(2, '0')}</span>
                    <span className="rounded-full border border-[var(--vc-card-border)] px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-muted-foreground">
                      {f.tag}
                    </span>
                  </span>
                </div>
                <h3 className="mt-4 text-base font-bold">{f.title}</h3>
                <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">{f.desc}</p>
                {Visual && <Visual />}
              </SpotCard>
            </motion.div>
          )
        })}
      </div>
    </section>
  )
}

/* ---------- AI section ---------- */
const AI_LIVE = [
  { icon: Bot, title: 'Copiloto de edição', desc: 'A IA lê sua timeline inteira e executa planos de até 10 ações encadeadas — corta, move, filtra, anima, gera imagens e narra — já estilizando o clipe recém-criado, com desfazer de um clique.' },
  { icon: Wand2, title: 'Texto → vídeo completo', desc: 'Um prompt vira roteiro, cenas, narração com voz IA, trilha e vídeo pronto na timeline.' },
  { icon: MessageSquareText, title: 'Legendas por transcrição', desc: 'Envie o áudio: a IA transcreve e cria legendas karaoke sincronizadas palavra a palavra.' },
  { icon: AudioWaveform, title: 'Narração com voz IA', desc: 'Sete vozes sintéticas naturais para locução, com controle de velocidade.' },
  { icon: Languages, title: 'Dublagem automática', desc: 'Transcreve, traduz e dubla seu vídeo para 9 idiomas com voz sintética — direto na timeline.' },
  { icon: ImageIcon, title: 'Imagens geradas por IA', desc: 'Cenas visuais únicas criadas na hora — inclusive recriando todas as cenas do seu projeto.' },
  { icon: Music, title: 'Música original sob medida', desc: 'A IA compõe BPM, tom e instrumentos do seu clima — e o navegador sintetiza a trilha exclusiva.' },
  { icon: Brush, title: 'Filtros artísticos', desc: 'Aquarela, óleo, cartoon e halftone aplicados a qualquer clipe com um clique.' },
  { icon: Clapperboard, title: 'Diretor IA', desc: 'Montagem automática da timeline com cenas, transições, textos e trilha.' },
  { icon: Scissors, title: 'Auto-corte inteligente', desc: 'Detecta os silêncios da sua narração e remove — o resto desliza para fechar os vãos.' },
  { icon: Crop, title: 'Reframe inteligente', desc: 'Refocaliza o projeto entre 16:9, 9:16, 1:1 e 4:5 com os clipes sempre centrados.' },
  { icon: Music, title: 'Cortes no ritmo', desc: 'Cada corte cai exatamente no BPM da trilha — edição que dança com a música.' },
  { icon: BrainCircuit, title: 'Roteiros & ganchos', desc: 'Roteiros de 30s, ganchos de atenção, títulos e hashtags por nicho.' },
  { icon: ScanLine, title: 'Análise do projeto', desc: 'A IA lê sua timeline e aponta melhorias de ritmo, cor e narrativa.' },
  { icon: Bookmark, title: 'Memória do assistente', desc: 'Fixe fatos e preferências — nicho, estilo, tom de voz — e a IA lembra em todas as conversas.' },
  { icon: ScanLine, title: 'Análise visual de frames', desc: 'A IA enxerga o frame atual do preview e critica composição, cor e legibilidade com sugestões aplicáveis.' },
  { icon: ImageIcon, title: 'Estúdio de imagem IA', desc: '14 estilos, formato cinema 21:9, qualidade Ultra e lote de variações — tudo com galeria salva automaticamente.' },
  { icon: Film, title: 'Storyboard IA → timeline', desc: 'Descreva o tema: a IA escreve os planos, gera um keyframe de cada cena e monta a sequência completa na timeline.' },
] as const

const AI_NEXT = [
  { icon: Users, title: 'Colaboração em tempo real', desc: 'Edite junto com seu time no mesmo projeto, de qualquer lugar.' },
] as const

function AISection() {
  return (
    <section id="ia" className="relative z-10 mx-auto max-w-6xl scroll-mt-24 px-4 py-16">
      <motion.div
        {...fadeUp}
        className="vc-ai-panel relative overflow-hidden rounded-3xl p-6 sm:p-10"
      >
        {/* ghost brand name — giant VORTEXAI shimmering behind the panel */}
        <span aria-hidden className="vc-ghost-name">VORTEXAI</span>
        <div className="relative text-center">
          <div className="flex items-center justify-center gap-3">
            <span className="vc-reel-chip">REEL 02</span>
            <span className="vc-reel-kicker">Inteligência Artificial</span>
          </div>
          <div className="mx-auto mt-3 flex w-fit items-center gap-2 rounded-full border border-[var(--vc-card-border-strong)] bg-[var(--vc-card-bg)] px-4 py-1.5">
            <Cpu size={14} className="text-violet-500 dark:text-violet-400" />
            <VortexWordmark name="VortexAI" className="text-xs" />
            <span className="text-xs font-bold tracking-wide">· raciocínio profundo</span>
          </div>
          <SplitReveal
            className="vc-display mt-4 text-3xl font-extrabold tracking-tight sm:text-4xl"
            parts={[['A IA que '], ['edita com você', true]]}
          />
          <p className="mx-auto mt-3 max-w-2xl text-muted-foreground">
            O motor VortexAI, treinado para edição de vídeo, conversa com o editor:
            entende seu projeto, decide a direção criativa e executa. Confira o que já está ativo e
            o que está chegando.
          </p>
        </div>

        {/* live */}
        <div className="relative mt-10">
          <div className="flex items-center gap-2">
            <span className="vc-chip-live rounded-full px-3 py-1 text-[11px] font-bold uppercase tracking-wide">
              Ativo agora
            </span>
            <span className="h-px flex-1 bg-[var(--vc-card-border)]" />
          </div>
          <div className="mt-5 grid gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
            {AI_LIVE.map((f, i) => (
              <motion.div
                key={f.title}
                {...fadeUp}
                transition={{ ...fadeUp.transition, delay: (i % 3) * 0.07 }}
              >
                <SpotCard className="h-full p-5">
                  <div className="flex items-center gap-3">
                    <span className="vc-chip !p-2.5">
                      <f.icon size={16} />
                    </span>
                    <h3 className="text-sm font-bold">{f.title}</h3>
                    <span className="vc-idx ml-auto shrink-0">AI.{String(i + 1).padStart(2, '0')}</span>
                  </div>
                  <p className="mt-2.5 text-[13px] leading-relaxed text-muted-foreground">{f.desc}</p>
                </SpotCard>
              </motion.div>
            ))}
          </div>
        </div>

        {/* roadmap */}
        <div className="relative mt-12">
          <div className="flex items-center gap-2">
            <span className="vc-chip-soon rounded-full px-3 py-1 text-[11px] font-bold uppercase tracking-wide">
              Em breve com essa IA
            </span>
            <span className="h-px flex-1 bg-[var(--vc-card-border)]" />
          </div>
          <div className="mt-5 grid gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
            {AI_NEXT.map((f, i) => (
              <motion.div
                key={f.title}
                {...fadeUp}
                transition={{ ...fadeUp.transition, delay: (i % 3) * 0.07 }}
              >
                <SpotCard className="h-full p-5 opacity-90">
                  <div className="flex items-center gap-3">
                    <span className="vc-chip !p-2.5">
                      <f.icon size={16} />
                    </span>
                    <h3 className="text-sm font-bold">{f.title}</h3>
                    <span className="vc-idx ml-auto shrink-0">SOON.{String(i + 1).padStart(2, '0')}</span>
                    <Clock size={13} className="shrink-0 text-muted-foreground" />
                  </div>
                  <p className="mt-2.5 text-[13px] leading-relaxed text-muted-foreground">{f.desc}</p>
                </SpotCard>
              </motion.div>
            ))}
          </div>
        </div>

        <p className="relative mt-8 text-center text-xs text-muted-foreground">
          IA inclusa para todos os usuários — chaves dedicadas do estúdio, uma por função, com
          failover automático, no navegador e na versão desktop. Os recursos “em breve” estão no
          roteiro do VortexCut Studio e serão liberados nas próximas versões.
        </p>
      </motion.div>
    </section>
  )
}

/* ---------- comparison (vs CapCut) ---------- */

/** One row of the comparison table: feature + our cell + CapCut cell. */
type CompRow = {
  feature: string
  hint: string
  vc: string
  cap: string
  capMark: 'pro' | 'partial' | 'yes'
}

const COMP_ROWS: CompRow[] = [
  {
    feature: 'Preço',
    hint: 'O que destrava cada editor',
    vc: 'Grátis para sempre — editor, IA e bancos inclusos',
    cap: 'Plano Pro pago destrava os recursos premium',
    capMark: 'pro',
  },
  {
    feature: 'Diretor de IA',
    hint: 'Montagem da timeline por prompt',
    vc: 'Monta a timeline inteira a partir de uma frase, para todos os usuários',
    cap: 'Ferramentas de IA avançadas ficam atrás da assinatura',
    capMark: 'pro',
  },
  {
    feature: "Marca d'água",
    hint: 'No vídeo exportado',
    vc: 'Nunca — em nenhuma exportação, nem GIF nem 4K',
    cap: 'Modelos e efeitos premium saem com marca no plano grátis',
    capMark: 'partial',
  },
  {
    feature: 'Keyframes ◆ de propriedades',
    hint: 'Escala, posição, rotação, opacidade',
    vc: 'Sim — com editor dedicado no Inspector e composição aditiva',
    cap: 'Sim — é o recurso-assinatura de lá',
    capMark: 'yes',
  },
  {
    feature: 'Bancos de mídia',
    hint: 'Material de apoio embutido',
    vc: 'Acervos abertos mundiais com licença livre — sem custo e sem chave',
    cap: 'Biblioteca própria — itens selecionados exigem Pro',
    capMark: 'pro',
  },
  {
    feature: 'Rodar no navegador',
    hint: 'Sem instalar nada',
    vc: 'Sim — abre e edita direto do navegador',
    cap: 'Sim — também existe no navegador',
    capMark: 'yes',
  },
  {
    feature: 'Offline / privacidade',
    hint: 'Onde seus arquivos vivem',
    vc: 'Versão desktop completa — seus vídeos ficam na sua máquina',
    cap: 'App desktop existe; a IA processa na nuvem',
    capMark: 'partial',
  },
]

function CompCellMark({ mark }: { mark: CompRow['capMark'] }) {
  if (mark === 'yes') {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full bg-foreground/5 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-muted-foreground">
        <CheckCircle2 size={12} className="text-emerald-500/80 dark:text-emerald-400/80" />
        Sim
      </span>
    )
  }
  const label = mark === 'pro' ? 'Pro' : 'Parcial'
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-500/10 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-amber-600 ring-1 ring-amber-500/30 dark:text-amber-400">
      <Minus size={12} />
      {label}
    </span>
  )
}

export function Comparison() {
  return (
    <section id="comparativo" className="relative z-10 mx-auto max-w-6xl scroll-mt-24 px-4 py-16">
      <ReelHead
        reel="REEL 03"
        kicker="Comparativo"
        parts={[['VortexCut Studio '], ['vs CapCut', true]]}
        sub={"Nada de tabela inventada: o comparativo marca como \u201cSim\u201d até onde o outro editor também vai — porque paridade honesta vale mais que marketing."}
      />

      <motion.div {...fadeUp} transition={{ ...fadeUp.transition, delay: 0.1 }} className="mt-10">
        <SpotCard className="overflow-hidden p-0">
          {/* header */}
          <div className="grid grid-cols-2 gap-x-4 border-b border-[var(--vc-card-border-strong)] bg-foreground/[0.03] px-4 py-3.5 sm:grid-cols-[1.2fr_1.25fr_1.05fr] sm:px-6">
            <span className="col-span-2 text-[11px] font-bold uppercase tracking-wide text-muted-foreground sm:col-span-1">
              Recurso
            </span>
            <span className="flex items-center gap-2 text-sm font-extrabold">
              <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-gradient-to-br from-violet-500 via-indigo-500 to-cyan-400 shadow-sm">
                <span className="ml-px block h-0 w-0 border-y-[4px] border-y-transparent border-l-[6px] border-l-white" />
              </span>
              VortexCut Studio
            </span>
            <span className="text-sm font-bold text-muted-foreground">CapCut</span>
          </div>

          {COMP_ROWS.map((r, i) => (
            <div
              key={r.feature}
              className={`grid grid-cols-2 gap-x-4 gap-y-2.5 px-4 py-4 sm:grid-cols-[1.2fr_1.25fr_1.05fr] sm:px-6 ${
                i !== COMP_ROWS.length - 1 ? 'border-b border-[var(--vc-card-border)]' : ''
              }`}
            >
              <div className="col-span-2 flex items-start gap-3 sm:col-span-1">
                <span className="vc-edl-idx">{String(i + 1).padStart(3, '0')}</span>
                <span className="min-w-0">
                  <p className="text-sm font-bold leading-snug">{r.feature}</p>
                  <p className="mt-0.5 text-[11px] text-muted-foreground">{r.hint}</p>
                </span>
              </div>
              <div className="flex items-start gap-2">
                <CheckCircle2
                  size={15}
                  className="mt-0.5 shrink-0 text-emerald-500 dark:text-emerald-400"
                />
                <span className="text-[13px] leading-snug text-foreground/90">{r.vc}</span>
              </div>
              <div className="flex items-start gap-2">
                <CompCellMark mark={r.capMark} />
                <span className="text-[13px] leading-snug text-muted-foreground">{r.cap}</span>
              </div>
            </div>
          ))}
        </SpotCard>
      </motion.div>

      <p className="mt-5 text-center text-[11px] text-muted-foreground/70">
        Comparativo informativo com base nos planos públicos do CapCut em novembro de 2026 —
        recursos e limites podem mudar de um mês para o outro.
      </p>

      <motion.p
        {...fadeUp}
        className="mt-6 text-center text-sm text-muted-foreground"
      >
        Prefere editar offline?{' '}
        <Link
          href="/desktop"
          className="font-bold text-[var(--vc-live)] underline decoration-dotted underline-offset-4 transition-colors hover:text-foreground"
        >
          Conheça a versão desktop do estúdio
        </Link>
      </motion.p>
    </section>
  )
}

/* ---------- testimonials (social proof) ---------- */
const TESTIMONIALS = [
  {
    name: 'Mariana Duarte',
    role: 'Criadora de conteúdo',
    niche: 'Reels & TikTok',
    quote:
      'Descrevi a ideia em uma frase e a IA montou a timeline inteira. Ajustei dois cortes, exportei em 9:16 e publiquei antes do almoço.',
    grad: 'from-violet-500 to-indigo-500',
  },
  {
    name: 'Rafael Lima',
    role: 'Podcaster',
    niche: 'Cortes de episódios',
    quote:
      'O auto-corte remove os silêncios e o ducking baixa a trilha sozinho. Faço os cortes do episódio em menos de uma hora.',
    grad: 'from-indigo-500 to-cyan-500',
  },
  {
    name: 'Camila Rocha',
    role: 'Professora',
    niche: 'Aulas em vídeo',
    quote:
      'Legendas karaoke palavra por palavra com transcrição automática — meus alunos finalmente assistem os vídeos até o fim.',
    grad: 'from-cyan-500 to-sky-400',
  },
  {
    name: 'Thiago Mendes',
    role: 'Game designer indie',
    niche: 'Trailers de jogo',
    quote:
      'O Diretor de IA criou um trailer de 30s com keyframes e curva de velocidade. Parece trabalho de editor sênior.',
    grad: 'from-fuchsia-500 to-violet-500',
  },
  {
    name: 'Júlia Ferreira',
    role: 'Loja online',
    niche: 'Anúncios de produto',
    quote:
      'Os bancos gratuitos salvaram meu fluxo: ícones, imagens e trilhas sem pagar licença. O reframe 16:9 → 9:16 é perfeito.',
    grad: 'from-sky-400 to-violet-500',
  },
  {
    name: 'Pedro Almeida',
    role: 'Consultor',
    niche: 'Canal no YouTube',
    quote:
      'A narração com voz IA e a dublagem em 9 idiomas colocaram meu canal em outros mercados sem contratar estúdio.',
    grad: 'from-indigo-500 to-violet-500',
  },
] as const

function Stars() {
  return (
    <div className="flex items-center gap-0.5" aria-label="5 de 5 estrelas">
      {Array.from({ length: 5 }, (_, i) => (
        <Star key={i} size={13} className="fill-amber-400 text-amber-400" />
      ))}
    </div>
  )
}

function Testimonials() {
  return (
    <section className="relative z-10 mx-auto max-w-6xl px-4 py-16">
      <ReelHead
        reel="REEL 04"
        kicker="Depoimentos"
        parts={[['Quem usa, '], ['publica mais', true]]}
        sub="Criadores, professores e negócios que trocaram horas de edição por minutos de direção — e nunca mais voltaram."
      />

      <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {TESTIMONIALS.map((t, i) => (
          <motion.figure
            key={t.name}
            {...fadeUp}
            transition={{ ...fadeUp.transition, delay: (i % 3) * 0.07 }}
          >
            <SpotCard className="flex h-full flex-col p-5">
              <div className="flex items-center justify-between">
                <Stars />
                <span className="flex items-center gap-2">
                  <span className="vc-idx">T.{String(i + 1).padStart(2, '0')}</span>
                  <Quote size={16} className="text-violet-400/60 dark:text-violet-400/40" />
                </span>
              </div>
              <blockquote className="mt-3 flex-1 text-sm leading-relaxed text-foreground/90">
                “{t.quote}”
              </blockquote>
              <figcaption className="mt-4 flex items-center gap-3 border-t border-[var(--vc-card-border)] pt-3.5">
                <span
                  className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-gradient-to-br ${t.grad} text-[13px] font-extrabold text-white shadow-md`}
                  aria-hidden
                >
                  {t.name.split(' ').map(w => w[0]).slice(0, 2).join('')}
                </span>
                <span className="min-w-0">
                  <span className="block truncate text-sm font-bold">{t.name}</span>
                  <span className="block truncate text-[11px] text-muted-foreground">
                    {t.role} · {t.niche}
                  </span>
                </span>
              </figcaption>
            </SpotCard>
          </motion.figure>
        ))}
      </div>

      <p className="mt-6 text-center text-[11px] text-muted-foreground/70">
        Depoimentos ilustrativos de personas que usam fluxos semelhantes aos do editor.
      </p>
    </section>
  )
}

/* ---------- free asset banks (keyless, integrated in the editor) ---------- */
const LIBRARIES = [
  { icon: Shapes, name: 'Iconify', desc: 'Mais de 200 mil ícones SVG de 150+ coleções livres — Lucide, Tabler, Material, Phosphor e mais.', tag: '200 mil+ ícones' },
  { icon: ImageIcon, name: 'Openverse', desc: 'Milhões de imagens com licença aberta agregadas de Flickr, Wikimedia e outros acervos — busca por palavra-chave.', tag: 'Imagens CC' },
  { icon: Film, name: 'Wikimedia Commons', desc: 'Vídeos WebM e imagens de domínio público e licença CC, com download direto para a timeline.', tag: '100 milhões+ arquivos' },
  { icon: Rocket, name: 'NASA Image Library', desc: 'Vídeos e fotos do espaço em alta resolução — nebulosas, lançamentos e a Terra vista da ISS.', tag: 'Espaço em 4K' },
  { icon: Music, name: 'Openverse Áudio', desc: 'Trilhas e efeitos sonoros com licença CC de Freesound e Jamendo para fechar a trilha do seu corte.', tag: 'Trilhas + SFX' },
  { icon: Sticker, name: 'Openmoji', desc: 'Stickers emoji em SVG colorido com licença aberta, prontos para animar em qualquer clipe.', tag: 'CC BY-SA 4.0' },
] as const

function LibrariesSection() {
  return (
    <section id="bancos" className="relative z-10 mx-auto max-w-6xl scroll-mt-24 px-4 py-16">
      <ReelHead
        reel="REEL 05"
        kicker="Bancos de recursos"
        parts={[['Bancos de mídia '], ['gratuitos integrados', true]]}
        sub="Ícones, imagens, vídeos, trilhas e stickers de acervos abertos mundiais — tudo buscável dentro do editor, sem chave de API e sem pagar nada. Importe com um clique: o arquivo cai direto na timeline, com créditos de autor e licença em cada card."
      />

      <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {LIBRARIES.map((b, i) => (
          <motion.div
            key={b.name}
            {...fadeUp}
            transition={{ ...fadeUp.transition, delay: (i % 3) * 0.07 }}
          >
            <SpotCard className="h-full p-5">
              <div className="flex items-start justify-between">
                <span className="vc-chip">
                  <b.icon size={20} />
                </span>
                <span className="flex items-center gap-2">
                  <span className="vc-idx">B.{String(i + 1).padStart(2, '0')}</span>
                  <span className="rounded-full border border-[var(--vc-card-border)] px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-muted-foreground">
                    {b.tag}
                  </span>
                </span>
              </div>
              <h3 className="mt-4 text-base font-bold">{b.name}</h3>
              <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">{b.desc}</p>
              <p className="mt-3 flex items-center gap-1.5 text-[11px] font-semibold text-[var(--vc-live)]">
                <CheckCircle2 size={12} /> 100% gratuito · sem chave de API
              </p>
            </SpotCard>
          </motion.div>
        ))}
      </div>
    </section>
  )
}

/* ---------- how it works ---------- */
function Steps() {
  const steps = [
    { icon: Wand2, n: '01', title: 'Descreva', desc: 'Escreva o tema, o estilo e a duração do vídeo — ou comece do zero com suas próprias mídias.' },
    { icon: Clapperboard, n: '02', title: 'A IA monta', desc: 'O Diretor de IA escolhe cenas, cortes, textos, filtros e trilha, e monta tudo na timeline na sua frente.' },
    { icon: Download, n: '03', title: 'Ajuste e exporte', desc: 'Refine cada detalhe — filtros, keyframes ◆, áudio — pré-visualize em tempo real e exporte em qualidade de estúdio.' },
  ]
  return (
    <section id="como" className="relative z-10 mx-auto max-w-6xl scroll-mt-24 px-4 py-16">
      <ReelHead
        reel="REEL 06"
        kicker="Como funciona"
        parts={[['Do prompt ao '], ['vídeo publicado', true]]}
      />
      <div className="relative mt-10">
        <span className="vc-steps-line hidden md:block" aria-hidden />
        <div className="grid gap-4 md:grid-cols-3">
          {steps.map((s, i) => (
            <motion.div key={s.n} {...fadeUp} transition={{ ...fadeUp.transition, delay: i * 0.1 }}>
              <SpotCard className="h-full p-6">
                <div className="flex items-center justify-between">
                  <span className="vc-chip">
                    <s.icon size={20} />
                  </span>
                  <span className="vc-step-num text-4xl font-extrabold">{s.n}</span>
                </div>
                <h3 className="mt-4 text-lg font-bold">{s.title}</h3>
                <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">{s.desc}</p>
              </SpotCard>
            </motion.div>
          ))}
        </div>
      </div>
    </section>
  )
}

/* ---------- FAQ ---------- */
const FAQS = [
  {
    q: 'O VortexCut Studio é realmente gratuito?',
    a: 'Sim. O editor completo, os bancos de mídia e a IA VortexAI estão inclusos para todos os usuários, sem cobrança — você abre o navegador, edita e exporta.',
  },
  {
    q: 'Preciso de chave de API própria para usar a IA?',
    a: 'Não. O estúdio fornece chaves dedicadas, uma por função, com failover automático — a IA funciona para todos, no navegador e na versão desktop.',
  },
  {
    q: 'A IA edita o vídeo sozinha?',
    a: 'O Diretor de IA monta a timeline completa — cenas, cortes, textos e trilha — a partir de uma frase sua. Você mantém controle total para ajustar cada detalhe antes de exportar.',
  },
  {
    q: 'Em quais formatos posso exportar?',
    a: 'Direto no navegador, em 9:16, 16:9, 1:1 ou 4:5, com qualidade de até 1080p — pronto para Reels, TikTok, Shorts, YouTube e feed.',
  },
  {
    q: 'Funciona no celular?',
    a: 'A experiência completa foi desenhada para desktop, mas o editor abre em qualquer navegador moderno. Para edições pesadas, vale usar uma tela maior.',
  },
  {
    q: 'Os bancos de mídia têm custo ou licença escondida?',
    a: 'Não. São acervos abertos mundiais — Iconify, Openverse, Wikimedia Commons, NASA e Openmoji — com licenças livres; o crédito do autor e a licença aparecem em cada card.',
  },
] as const

function FAQ() {
  const [open, setOpen] = useState<number>(0)
  return (
    <section id="faq" className="relative z-10 mx-auto max-w-3xl scroll-mt-24 px-4 py-16">
      <ReelHead
        reel="REEL 07"
        kicker="FAQ"
        parts={[['Perguntas '], ['frequentes', true]]}
        sub="Tudo o que você precisa saber antes de abrir o editor — sem letra miúda."
      />

      <div className="mt-10 space-y-3">
        {FAQS.map((f, i) => {
          const isOpen = open === i
          return (
            <motion.div
              key={i}
              {...fadeUp}
              transition={{ ...fadeUp.transition, delay: i * 0.05 }}
              className={`vc-faq rounded-2xl ${isOpen ? 'vc-faq-open' : ''}`}
            >
              <button
                type="button"
                onClick={() => setOpen(isOpen ? -1 : i)}
                aria-expanded={isOpen}
                className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left"
              >
                <span className="text-[15px] font-bold">{f.q}</span>
                <ChevronDown
                  size={17}
                  className={`shrink-0 text-muted-foreground transition-transform duration-300 ${isOpen ? 'rotate-180 text-violet-500 dark:text-violet-400' : ''}`}
                />
              </button>
              <motion.div
                initial={false}
                animate={{ height: isOpen ? 'auto' : 0, opacity: isOpen ? 1 : 0 }}
                transition={{ duration: 0.35, ease: [0.2, 0.8, 0.2, 1] }}
                className="overflow-hidden"
              >
                <p className="px-5 pb-5 text-sm leading-relaxed text-muted-foreground">{f.a}</p>
              </motion.div>
            </motion.div>
          )
        })}
      </div>
    </section>
  )
}

/* ---------- final CTA ---------- */
function CTA() {
  return (
    <section className="relative z-10 mx-auto max-w-6xl px-4 py-16">
      <motion.div
        {...fadeUp}
        className="vc-cta-screen relative overflow-hidden rounded-3xl border border-[var(--vc-card-border-strong)] px-6 py-16 text-center text-white sm:px-12"
      >
        <span className="vc-cta-beam" aria-hidden />
        <span className="vc-cta-letterbox tl" aria-hidden />
        <span className="vc-cta-letterbox bl" aria-hidden />
        <p className="vc-cta-reel relative">sessão de estreia · grátis · sem cartão</p>
        <SplitReveal
          className="vc-display relative mt-4 text-3xl font-extrabold tracking-tight text-white sm:text-4xl"
          parts={[['Pronto para criar seu próximo vídeo viral?']]}
        />
        <p className="relative mx-auto mt-3 max-w-xl text-white/85">
          Abra o estúdio, convide a IA para a mesa de edição e exporte seu primeiro vídeo em
          minutos — tudo grátis, direto no navegador.
        </p>
        <Link
          href="/editor"
          className="relative mt-7 inline-flex h-12 items-center gap-2 rounded-xl bg-white px-8 text-[15px] font-bold text-violet-700 shadow-xl transition-transform hover:scale-[1.03] hover:-translate-y-0.5"
        >
          <Rocket size={18} />
          Abrir Editor Agora
          <ArrowRight size={17} className="ml-1" />
        </Link>
        <div className="relative mt-7 flex flex-wrap items-center justify-center gap-2">
          {['Editor completo', 'IA VortexAI inclusa', 'Bancos de mídia grátis', 'Exportação até 1080p'].map(t => (
            <span
              key={t}
              className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3.5 py-1.5 text-xs font-semibold text-white backdrop-blur-sm ring-1 ring-white/25"
            >
              <CheckCircle2 size={13} />
              {t}
            </span>
          ))}
        </div>
      </motion.div>
    </section>
  )
}

/* ---------- footer ---------- */
function Footer() {
  return (
    <footer className="vc-footer relative z-10 mt-auto px-4 pb-8 pt-2">
      <div className="mx-auto max-w-6xl">
        <div className="vc-glass rounded-3xl px-6 py-8 sm:px-10">
          <p className="vc-credit-marker">— FIM · OBRIGADO POR ASSISTIR —</p>
          <div className="grid gap-8 md:grid-cols-[1.5fr_1fr_1fr]">
            <div>
              <div className="flex items-center gap-2.5">
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-violet-500 via-indigo-500 to-cyan-400 shadow-md">
                  <span className="ml-0.5 block h-0 w-0 border-y-[7px] border-y-transparent border-l-[11px] border-l-white" />
                </span>
                <VortexWordmark name="VortexCut Studio" className="text-[15px]" />
              </div>
              <p className="mt-3 max-w-sm text-sm leading-relaxed text-muted-foreground">
                O estúdio de edição com IA que roda no navegador: descreva a ideia, refine a
                timeline e publique em minutos — com bancos de mídia gratuitos integrados.
              </p>
              <p className="mt-3 flex items-center gap-1.5 text-[11px] font-semibold text-[var(--vc-live)]">
                <CheckCircle2 size={12} /> Grátis para todos · IA inclusa
              </p>
            </div>
            <nav aria-label="Produto">
              <p className="text-xs font-bold uppercase tracking-wide text-muted-foreground">Produto</p>
              <ul className="mt-3 space-y-2.5 text-sm">
                <li><a className="vc-footer-link" href="#recursos">Recursos</a></li>
                <li><a className="vc-footer-link" href="#ia">Inteligência Artificial</a></li>
                <li><a className="vc-footer-link" href="#comparativo">Comparativo com CapCut</a></li>
                <li><Link className="vc-footer-link" href="/desktop">Versão desktop <HardDrive size={12} className="inline text-muted-foreground" /></Link></li>
                <li><a className="vc-footer-link" href="#bancos">Bancos grátis</a></li>
              </ul>
            </nav>
            <nav aria-label="Comece agora">
              <p className="text-xs font-bold uppercase tracking-wide text-muted-foreground">Comece agora</p>
              <ul className="mt-3 space-y-2.5 text-sm">
                <li><Link className="vc-footer-link" href="/editor">Abrir o editor</Link></li>
                <li><a className="vc-footer-link" href="#como">Como funciona</a></li>
                <li><a className="vc-footer-link" href="#faq">Perguntas frequentes</a></li>
                <li>
                  <a className="vc-footer-link" href="#ia">Roadmap da IA <Clock size={12} className="inline text-muted-foreground" /></a>
                </li>
              </ul>
            </nav>
          </div>
          <div className="mt-8 flex flex-col items-center justify-between gap-3 border-t border-[var(--vc-card-border)] pt-5 text-xs text-muted-foreground sm:flex-row">
            <p>© 2026 VortexCut Studio · IA VortexAI</p>
            <p className="flex items-center gap-1.5">
              Feito para criadores <Sparkles size={12} className="text-violet-500 dark:text-violet-400" /> roda 100% no navegador
            </p>
          </div>
        </div>
      </div>
    </footer>
  )
}

/* ---------- page ---------- */
function useSplashSeen(): boolean {
  const subscribe = useCallback((cb: () => void) => {
    window.addEventListener('storage', cb)
    return () => window.removeEventListener('storage', cb)
  }, [])
  return useSyncExternalStore(
    subscribe,
    () => {
      try { return sessionStorage.getItem('vortexcut-splash-v1') === '1' } catch { return true }
    },
    () => false,
  )
}

export default function LandingPage() {
  const seen = useSplashSeen()
  const [exited, setExited] = useState(false)
  const showSplash = !seen && !exited
  const exitSplash = useCallback(() => {
    try { sessionStorage.setItem('vortexcut-splash-v1', '1') } catch { /* ignore */ }
    setExited(true)
  }, [])

  // smooth in-page scrolling while the landing is mounted (restored on unmount)
  useEffect(() => {
    const root = document.documentElement
    root.style.scrollBehavior = 'smooth'
    return () => { root.style.scrollBehavior = '' }
  }, [])

  return (
    <ThemeProvider>
      <ScrollProgress />
      <div className="vc-noise" aria-hidden />
      <TrailLayer />
      {showSplash && <StudioSplash variant="landing" ready onExited={exitSplash} />}
      <div className="vc-landing flex flex-col">
        <Nav />
        <main>
          <Hero />
          <Marquee />
          <Stats />
          <Features />
          <AISection />
          <Comparison />
          <Testimonials />
          <LibrariesSection />
          <Steps />
          <FAQ />
          <CTA />
        </main>
        <Footer />
      </div>
    </ThemeProvider>
  )
}
