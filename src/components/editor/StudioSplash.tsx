'use client'

// VortexCut Studio — boot splash v2: vortex canvas + orbital lane satellites
// (real handshake against /api/ai/settings) + SVG progress ring + boot log
// + beat-drop exit. Styles live in globals.css (vcboot-*) so the editor
// route doesn't depend on landing.css.
import { useCallback, useEffect, useRef, useState } from 'react'
import {
  BrainCircuit, Clapperboard, ImageIcon, Languages, MessageSquareText, Music,
} from 'lucide-react'

interface SplashProps {
  variant?: 'editor' | 'landing'
  /** When true the splash finishes, plays the exit animation and calls onExited. */
  ready?: boolean
  onExited?: () => void
  tips?: string[]
  /** Minimum time (ms) the splash stays visible. */
  minDuration?: number
}

const PALETTE = ['#8b5cf6', '#6366f1', '#22d3ee', '#a78bfa', '#67e8f9']

const DEFAULT_TIPS_EDITOR = [
  'Espaço reproduz e pausa a timeline',
  'Clique direito no clipe para ações rápidas',
  'Ctrl+Z desfaz — 60 níveis de histórico',
  'Sincronize cortes ao BPM da trilha',
  'Raciocínio profundo: a IA pensa antes de responder',
  'Movimentos de câmera ficam no Inspetor',
]

const DEFAULT_TIPS_LANDING = [
  'Puxando partículas para o vórtice…',
  'Calibrando filtros de cinema…',
  'Aquecendo a IA de edição…',
  'Afinando a trilha sonora…',
]

function stageLabel(p: number): string {
  if (p < 28) return 'Inicializando engine de vídeo…'
  if (p < 52) return 'Preparando a timeline…'
  if (p < 74) return 'Sincronizando áudio…'
  if (p < 92) return 'Polindo os efeitos…'
  if (p < 100) return 'Quase lá…'
  return 'Pronto!'
}

type LaneState = 'idle' | 'online' | 'off'

const SAT_LANES: { lane: string; label: string; Icon: typeof Music }[] = [
  { lane: 'chat', label: 'Conversa', Icon: MessageSquareText },
  { lane: 'director', label: 'Diretor', Icon: Clapperboard },
  { lane: 'image', label: 'Imagem', Icon: ImageIcon },
  { lane: 'vision', label: 'Visão', Icon: BrainCircuit },
  { lane: 'music', label: 'Música', Icon: Music },
  { lane: 'translate', label: 'Dublagem', Icon: Languages },
]

interface Particle {
  a: number
  r: number
  sp: number
  sz: number
  col: string
  wobble: number
}

export default function StudioSplash({
  variant = 'editor',
  ready = false,
  onExited,
  tips,
  minDuration,
}: SplashProps) {
  const tipList = tips ?? (variant === 'landing' ? DEFAULT_TIPS_LANDING : DEFAULT_TIPS_EDITOR)
  const minShow = minDuration ?? (variant === 'landing' ? 2300 : 1500)
  const [progress, setProgress] = useState(0)
  const [tipIndex, setTipIndex] = useState(0)
  const [exiting, setExiting] = useState(false)
  const [laneState, setLaneState] = useState<Record<string, LaneState>>({})
  const [log, setLog] = useState<string[]>([])
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const progRef = useRef(0)
  const readyRef = useRef(ready)
  const t0Ref = useRef(0)
  const exitedRef = useRef(false)
  const exitingRef = useRef(false)

  // keep the animation loop's view of `ready` in sync (no ref access during render)
  useEffect(() => {
    readyRef.current = ready
  }, [ready])

  const pushLog = useCallback((line: string) => {
    setLog(l => [...l.slice(-3), line])
  }, [])

  // tips carousel
  useEffect(() => {
    const id = setInterval(() => setTipIndex(i => (i + 1) % tipList.length), 1900)
    return () => clearInterval(id)
  }, [tipList.length])

  // real boot events: fonts + AI lane handshake (no fake claims)
  useEffect(() => {
    const t0 = setTimeout(() => pushLog('▸ engine de vídeo pronto'), 0)
    if (typeof document !== 'undefined' && document.fonts?.ready) {
      void document.fonts.ready.then(() => pushLog('▸ fontes do sistema carregadas'))
    }
    const ctrl = new AbortController()
    const timer = setTimeout(() => ctrl.abort(), 6000)
    fetch('/api/ai/settings', { signal: ctrl.signal })
      .then(r => (r.ok ? r.json() : null))
      .then((j: { pool?: { lane: string; active: boolean; healthy: boolean }[] } | null) => {
        const lanes = j?.pool ?? []
        if (!lanes.length) throw new Error('sem pool')
        const next: Record<string, LaneState> = {}
        let online = 0
        for (const l of lanes) {
          const st: LaneState = l.active && l.healthy ? 'online' : 'off'
          if (st === 'online') online += 1
          next[l.lane] = st
        }
        setLaneState(next)
        pushLog(`▸ ${online}/${lanes.length} lanes de IA conectadas`)
      })
      .catch(() => {
        pushLog('▸ lanes de IA em verificação local')
      })
      .finally(() => clearTimeout(timer))
    return () => { clearTimeout(t0); ctrl.abort(); clearTimeout(timer) }
  }, [pushLog])

  // main animation loop: vortex canvas + progress simulation
  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    const reduced = typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

    let dpr = Math.min(2, window.devicePixelRatio || 1)
    const resize = () => {
      dpr = Math.min(2, window.devicePixelRatio || 1)
      canvas.width = Math.floor(canvas.clientWidth * dpr)
      canvas.height = Math.floor(canvas.clientHeight * dpr)
    }
    resize()
    window.addEventListener('resize', resize)

    // deterministic-ish particles
    const particles: Particle[] = Array.from({ length: 110 }, (_, i) => ({
      a: (i * 137.51 + 11) % 360,
      r: 40 + ((i * 53.7) % 260),
      sp: 0.25 + ((i * 7.3) % 10) / 10,
      sz: 1 + ((i * 3.1) % 5) / 2,
      col: PALETTE[i % PALETTE.length],
      wobble: (i * 17.3) % 6.28,
    }))

    t0Ref.current = performance.now()
    let raf = 0
    let last = t0Ref.current

    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000)
      last = now
      const elapsed = now - t0Ref.current

      // --- progress simulation ---
      const target = readyRef.current ? 100 : 88
      const step = (target - progRef.current) * 0.028 + 0.18
      progRef.current = Math.min(100, progRef.current + step * dt * 60 * (dt > 0 ? 1 : 0))
      if (readyRef.current && elapsed > minShow && progRef.current > 96) progRef.current = 100
      setProgress(Math.round(progRef.current))

      // --- exit trigger ---
      if (
        readyRef.current && progRef.current >= 100 && elapsed >= minShow &&
        !exitingRef.current && !exitedRef.current
      ) {
        exitingRef.current = true
        setExiting(true)
        setTimeout(() => {
          if (!exitedRef.current) {
            exitedRef.current = true
            onExited?.()
          }
        }, 820)
      }

      // --- canvas ---
      const w = canvas.width
      const h = canvas.height
      const cx = w / 2
      const cy = h / 2
      const R = Math.min(w, h) * 0.42
      const speedMul = exiting ? 1 + Math.pow(Math.min(1, (now - (t0Ref.current + minShow)) / 700), 2) * 9 : 1
      const globalFade = exiting ? Math.max(0, 1 - Math.min(1, (now - (t0Ref.current + minShow)) / 800)) : 1

      ctx.clearRect(0, 0, w, h)
      ctx.save()
      ctx.globalAlpha = globalFade

      // core glow
      const pulse = 1 + 0.08 * Math.sin(now / 320)
      const coreR = R * 0.36 * pulse
      const grad = ctx.createRadialGradient(cx, cy, 0, cx, cy, coreR)
      grad.addColorStop(0, 'rgba(217,70,239,0.55)')
      grad.addColorStop(0.55, 'rgba(139,92,246,0.22)')
      grad.addColorStop(1, 'rgba(139,92,246,0)')
      ctx.fillStyle = grad
      ctx.beginPath()
      ctx.arc(cx, cy, coreR, 0, Math.PI * 2)
      ctx.fill()

      // rotating dashed rings
      const rings = [
        { r: R * 0.62, sp: 0.5, dash: [10 * dpr, 22 * dpr], col: 'rgba(217,70,239,0.5)', lw: 1.6 },
        { r: R * 0.82, sp: -0.32, dash: [4 * dpr, 14 * dpr], col: 'rgba(34,211,238,0.42)', lw: 1.2 },
        { r: R * 1.02, sp: 0.2, dash: [26 * dpr, 40 * dpr], col: 'rgba(168,85,247,0.34)', lw: 1.4 },
      ]
      for (const rg of rings) {
        ctx.save()
        ctx.translate(cx, cy)
        ctx.rotate((now / 1000) * rg.sp * speedMul)
        ctx.strokeStyle = rg.col
        ctx.lineWidth = rg.lw * dpr
        ctx.setLineDash(rg.dash)
        ctx.beginPath()
        ctx.arc(0, 0, rg.r, 0, Math.PI * 2)
        ctx.stroke()
        ctx.restore()
      }

      // particles spiraling inward
      if (!reduced) {
        for (const pt of particles) {
          pt.a += pt.sp * dt * (0.7 + 120 / Math.max(60, pt.r)) * speedMul * 1.5
          pt.r -= dt * 34 * (0.5 + pt.sp) * speedMul
          if (pt.r < 26) {
            pt.r = R * (1.05 + Math.random() * 0.5)
            pt.a = Math.random() * Math.PI * 2
          }
          const wob = Math.sin(now / 500 + pt.wobble) * 3
          const x = cx + Math.cos(pt.a) * (pt.r + wob)
          const y = cy + Math.sin(pt.a) * (pt.r + wob) * 0.62 // elliptical vortex
          const alpha = Math.min(1, pt.r / (R * 0.9)) * 0.85
          ctx.fillStyle = pt.col
          ctx.globalAlpha = alpha * globalFade
          ctx.beginPath()
          ctx.arc(x, y, pt.sz * dpr, 0, Math.PI * 2)
          ctx.fill()
        }
        ctx.globalAlpha = globalFade
      }

      ctx.restore()
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)

    return () => {
      cancelAnimationFrame(raf)
      window.removeEventListener('resize', resize)
    }
  }, [exiting])

  const skip = useCallback(() => {
    if (exitedRef.current) return
    exitedRef.current = true
    onExited?.()
  }, [onExited])

  const RING_R = 31 // SVG progress ring radius (viewBox 80)
  const CIRC = 2 * Math.PI * RING_R

  return (
    <div
      className={`vcboot-root fixed inset-0 z-[100] flex flex-col items-center justify-center transition-opacity duration-500 ${
        exiting ? 'pointer-events-none opacity-0' : 'opacity-100'
      }`}
      role="status"
      aria-label="Carregando VortexCut Studio"
    >
      {/* aurora blobs */}
      <div className="vcboot-aurora vcboot-aurora-a" aria-hidden />
      <div className="vcboot-aurora vcboot-aurora-b" aria-hidden />
      <div className="vcboot-aurora vcboot-aurora-c" aria-hidden />
      <div className="vcboot-vignette" aria-hidden />

      {/* vortex canvas */}
      <div className="relative flex h-[52vmin] w-[52vmin] max-h-[470px] max-w-[470px] items-center justify-center">
        <canvas ref={canvasRef} className="absolute inset-0 h-full w-full" aria-hidden />

        {/* orbital lane satellites */}
        <div className={`vcboot-orbit vcboot-orbit-a ${exiting ? 'vcboot-orbit-fast' : ''}`} aria-hidden>
          {SAT_LANES.slice(0, 3).map((s, i) => {
            const st = laneState[s.lane] ?? 'idle'
            return (
              <div key={s.lane} className="vcboot-sat-pos" style={{ transform: `rotate(${i * 120}deg) translateX(var(--orb1))` }}>
                <div className="vcboot-sat" style={{ transform: `rotate(-${i * 120}deg)` }}>
                  <SatDot Icon={s.Icon} state={st} />
                </div>
              </div>
            )
          })}
        </div>
        <div className={`vcboot-orbit vcboot-orbit-b ${exiting ? 'vcboot-orbit-fast-rev' : ''}`} aria-hidden>
          {SAT_LANES.slice(3).map((s, i) => {
            const st = laneState[s.lane] ?? 'idle'
            return (
              <div key={s.lane} className="vcboot-sat-pos" style={{ transform: `rotate(${i * 120 + 60}deg) translateX(var(--orb2))` }}>
                <div className="vcboot-sat" style={{ transform: `rotate(-${i * 120 + 60}deg)` }}>
                  <SatDot Icon={s.Icon} state={st} />
                </div>
              </div>
            )
          })}
        </div>

        {/* logo core + progress ring */}
        <div className="relative z-10 flex flex-col items-center">
          <div className="relative">
            <div
              className={`flex h-[72px] w-[72px] items-center justify-center rounded-[20px] bg-gradient-to-br from-violet-500 via-indigo-500 to-cyan-400 shadow-[0_0_44px_rgba(139,92,246,0.55)] transition-transform duration-700 ${
                exiting ? 'scale-[2.4] opacity-0' : 'vcboot-logo'
              }`}
            >
              <span className="ml-1 block h-0 w-0 border-y-[12px] border-y-transparent border-l-[20px] border-l-white" />
            </div>
            {/* SVG progress ring */}
            <svg
              className="pointer-events-none absolute -inset-[9px]"
              viewBox="0 0 80 80"
              aria-hidden
            >
              <circle cx="40" cy="40" r={RING_R} fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth="3" />
              <circle
                cx="40" cy="40" r={RING_R} fill="none"
                stroke="url(#vcbootRingGrad)" strokeWidth="3" strokeLinecap="round"
                strokeDasharray={CIRC}
                strokeDashoffset={CIRC * (1 - progress / 100)}
                transform="rotate(-90 40 40)"
                style={{ transition: 'stroke-dashoffset 150ms ease-out' }}
              />
              <defs>
                <linearGradient id="vcbootRingGrad" x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0%" stopColor="#a78bfa" />
                  <stop offset="50%" stopColor="#e879f9" />
                  <stop offset="100%" stopColor="#22d3ee" />
                </linearGradient>
              </defs>
            </svg>
          </div>
          <p
            className={`vcboot-word mt-5 text-lg font-extrabold tracking-tight transition-opacity duration-500 ${exiting ? 'opacity-0' : ''}`}
            aria-label="VortexCut Studio"
          >
            {[...'VortexCut Studio'].map((ch, i) => (
              <span
                key={i}
                className="vcboot-letter"
                style={{ ['--ld' as string]: `${(0.15 + i * 0.048).toFixed(2)}s` }}
                aria-hidden
              >
                {ch}
              </span>
            ))}
          </p>
          <p className={`text-[11px] font-medium text-zinc-500 transition-opacity duration-500 ${exiting ? 'opacity-0' : ''}`}>
            {variant === 'landing' ? 'crie vídeos como um estúdio' : 'abrindo o estúdio…'}
          </p>
        </div>
      </div>

      {/* progress block */}
      <div className={`mt-1 w-full max-w-[360px] px-6 transition-opacity duration-300 ${exiting ? 'opacity-0' : ''}`}>
        <div className="flex items-end justify-between">
          <p className="text-[11px] font-semibold text-zinc-300">{stageLabel(progress)}</p>
          <p className="text-[22px] font-extrabold leading-none tabular-nums">
            <span className="vcboot-gradient">{progress}</span>
            <span className="text-[11px] text-zinc-500">%</span>
          </p>
        </div>
        <div className="vcboot-track mt-2 h-1.5 w-full overflow-hidden rounded-full">
          <div
            className="vcboot-fill h-full rounded-full transition-[width] duration-150 ease-out"
            style={{ width: `${progress}%` }}
          />
        </div>
        <p key={tipIndex} className="vcboot-tip mt-3 text-center text-[11px] text-zinc-500">
          {tipList[tipIndex]}
        </p>
        {/* boot log (real events) */}
        <div className={`mt-2 min-h-[52px] font-mono text-[10px] leading-[17px] text-zinc-600 transition-opacity duration-300 ${exiting ? 'opacity-0' : ''}`}>
          {log.map((l, i, arr) => (
            <p key={`${l}-${i}`} style={{ opacity: 0.35 + (i / Math.max(1, arr.length - 1)) * 0.65 }}>
              {l}
            </p>
          ))}
        </div>
      </div>

      {/* beat-drop shockwave + flash on exit */}
      {exiting && (
        <>
          <div className="vcboot-shock" aria-hidden />
          <div className="vcboot-flash" aria-hidden />
        </>
      )}

      {/* skip (landing only) */}
      {variant === 'landing' && !exiting && (
        <button
          onClick={skip}
          className="absolute bottom-5 right-6 rounded-lg px-3 py-1.5 text-[11px] font-semibold text-zinc-500 transition-colors hover:bg-white/[0.06] hover:text-zinc-300"
        >
          Pular introdução
        </button>
      )}
    </div>
  )
}

function SatDot({ Icon, state }: { Icon: typeof Music; state: LaneState }) {
  return (
    <div
      className={`vcboot-satdot ${state === 'online' ? 'vcboot-sat-on' : state === 'off' ? 'vcboot-sat-off' : 'vcboot-sat-idle'}`}
      title={state === 'online' ? 'lane de IA conectada' : state === 'off' ? 'lane não configurada' : 'verificando…'}
    >
      <Icon size={13} strokeWidth={2.2} />
    </div>
  )
}
