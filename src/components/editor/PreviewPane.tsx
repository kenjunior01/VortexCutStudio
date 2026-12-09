'use client'

// Preview pane — canvas compositor view + transport controls + direct drag of text/elements
import { useEffect, useRef, useState } from 'react'
import {
  Play, Pause, SkipBack, SkipForward, Repeat, Maximize2, Minimize2, Crop,
} from 'lucide-react'
import { useEditor } from '@/lib/editor/store'
import { player } from '@/lib/editor/player'
import { renderFrame } from '@/lib/editor/renderer'
import { getAspect } from '@/lib/editor/types'
import { formatTime } from '@/lib/editor/utils'
import { togglePlay } from './EditorShell'

export default function PreviewPane() {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const timeRef = useRef<HTMLSpanElement>(null)
  const durRef = useRef<HTMLSpanElement>(null)
  const barRef = useRef<HTMLDivElement>(null)
  const [fullscreen, setFullscreen] = useState(false)
  const [safeMargins, setSafeMargins] = useState(false)
  const [loop, setLoop] = useState(false)

  const tracks = useEditor(s => s.tracks)
  const clips = useEditor(s => s.clips)
  const assets = useEditor(s => s.assets)
  const project = useEditor(s => s.project)
  const updateClip = useEditor(s => s.updateClip)
  const select = useEditor(s => s.select)
  const snapshot = useEditor(s => s.snapshot)

  const sceneRef = useRef({ tracks, clips, assets, project })
  useEffect(() => {
    sceneRef.current = { tracks, clips, assets, project }
  }, [tracks, clips, assets, project])

  const aspect = getAspect(project.aspectId)

  // ---- continuous render loop ----
  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d') as CanvasRenderingContext2D
    let raf = 0
    const loopFn = () => {
      raf = requestAnimationFrame(loopFn)
      const sc = sceneRef.current
      const W = getAspect(sc.project.aspectId).width
      const H = getAspect(sc.project.aspectId).height
      if (canvas.width !== W || canvas.height !== H) {
        canvas.width = W
        canvas.height = H
      }
      renderFrame(ctx, sc, player.time, W, H)
      // HUD updates (cheap DOM writes)
      if (timeRef.current) timeRef.current.textContent = formatTime(player.time, true, sc.project.fps)
      if (barRef.current) {
        const pct = player.duration > 0 ? Math.min(100, (player.time / player.duration) * 100) : 0
        barRef.current.style.width = `${pct}%`
      }
    }
    raf = requestAnimationFrame(loopFn)
    return () => cancelAnimationFrame(raf)
  }, [])

  // duration display sync
  useEffect(() => {
    const dur = clips.reduce((m, c) => Math.max(m, c.start + c.duration), 0)
    if (durRef.current) durRef.current.textContent = formatTime(dur, true, project.fps)
    player.setDuration(dur)
  }, [clips, project.fps])

  useEffect(() => { player.loopPlayback = loop }, [loop])

  // ---- drag text/elements directly on preview ----
  const dragRef = useRef<{ clipId: string; startX: number; startY: number; origX: number; origY: number; moved: boolean } | null>(null)

  const canvasPoint = (e: React.PointerEvent): { nx: number; ny: number } | null => {
    const canvas = canvasRef.current
    if (!canvas) return null
    const rect = canvas.getBoundingClientRect()
    const nx = ((e.clientX - rect.left) / rect.width - 0.5)
    const ny = ((e.clientY - rect.top) / rect.height - 0.5)
    return { nx, ny }
  }

  const hitTest = (nx: number, ny: number): string | null => {
    const sc = sceneRef.current
    const t = player.time
    const order: Record<string, number> = { video: 0, overlay: 1, text: 2 }
    // only clips actually rendered at this time (one per visual track), text/elements + PiP overlays
    const candidates = sc.clips.filter(c => {
      if (t < c.start || t >= c.start + c.duration) return false
      const track = sc.tracks.find(tr => tr.id === c.trackId)
      if (!track || track.type === 'audio' || track.hidden) return false
      if (c.kind === 'text' || c.kind === 'element') return true
      // overlay media = draggable PiP window
      return c.kind === 'media' && track.type === 'overlay'
    }).sort((a, b) => {
      const ta = order[sc.tracks.find(tr => tr.id === a.trackId)?.type ?? 'video']
      const tb = order[sc.tracks.find(tr => tr.id === b.trackId)?.type ?? 'video']
      return ta - tb
    })
    for (let i = candidates.length - 1; i >= 0; i--) {
      const c = candidates[i]
      const dx = Math.abs(nx - c.x)
      const dy = Math.abs(ny - c.y)
      if (c.kind === 'media') {
        // PiP window: extent follows its scale
        const half = 0.34 * Math.max(0.4, c.scale)
        if (dx < half && dy < half) return c.id
      } else if (dx < 0.42 && dy < 0.24) {
        return c.id
      }
    }
    return null
  }

  const onPointerDown = (e: React.PointerEvent) => {
    const p = canvasPoint(e)
    if (!p) return
    const id = hitTest(p.nx, p.ny)
    if (!id) return
    const clip = clips.find(c => c.id === id)
    if (!clip) return
    select(id)
    snapshot()
    dragRef.current = { clipId: id, startX: p.nx, startY: p.ny, origX: clip.x, origY: clip.y, moved: false }
    try { (e.target as HTMLElement).setPointerCapture(e.pointerId) } catch { /* synthetic/inactive pointer — drag still tracks via move on the pane */ }
  }

  const onPointerMove = (e: React.PointerEvent) => {
    const d = dragRef.current
    if (!d) return
    const p = canvasPoint(e)
    if (!p) return
    const nx = d.origX + (p.nx - d.startX)
    const ny = d.origY + (p.ny - d.startY)
    d.moved = true
    updateClip(d.clipId, { x: Math.max(-0.75, Math.min(0.75, nx)), y: Math.max(-0.75, Math.min(0.75, ny)) })
  }

  const onPointerUp = () => { dragRef.current = null }

  const seekFromBar = (e: React.MouseEvent) => {
    const rect = (e.currentTarget as HTMLElement).getBoundingClientRect()
    const pct = (e.clientX - rect.left) / rect.width
    player.seek(pct * player.duration)
  }

  const enterFs = () => {
    const el = document.getElementById('preview-stage')
    if (el?.requestFullscreen) void el.requestFullscreen()
    setFullscreen(true)
  }
  const exitFs = () => {
    if (document.fullscreenElement) void document.exitFullscreen()
    setFullscreen(false)
  }
  useEffect(() => {
    const onFs = () => setFullscreen(!!document.fullscreenElement)
    document.addEventListener('fullscreenchange', onFs)
    return () => document.removeEventListener('fullscreenchange', onFs)
  }, [])

  return (
    <section className="flex-1 min-w-0 flex flex-col bg-[#060609] relative" aria-label="Pré-visualização">
      {/* stage */}
      <div
        id="preview-stage"
        className="flex-1 min-h-0 flex items-center justify-center p-4 relative overflow-hidden"
        style={{ background: 'radial-gradient(ellipse at 50% 40%, rgba(139,92,246,0.05), transparent 60%)' }}
      >
        <div
          className="relative max-w-full max-h-full rounded-xl overflow-hidden shadow-2xl shadow-black/70 ring-1 ring-white/[0.08]"
          style={{ aspectRatio: `${aspect.width}/${aspect.height}`, width: '100%', maxWidth: `min(100%, calc((100vh - 420px) * ${aspect.ratio}))` }}
        >
          <canvas
            ref={canvasRef}
            className="w-full h-full block cursor-grab active:cursor-grabbing"
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
          />
          {safeMargins && (
            <div className="absolute inset-0 pointer-events-none">
              <div className="absolute inset-x-0 top-[12%] border-t border-dashed border-red-400/40" />
              <div className="absolute inset-x-0 bottom-[14%] border-b border-dashed border-red-400/40" />
              <div className="absolute inset-y-0 left-[6%] border-l border-dashed border-cyan-400/30" />
              <div className="absolute inset-y-0 right-[6%] border-r border-dashed border-cyan-400/30" />
            </div>
          )}
        </div>

        {/* stage tools */}
        <div className="absolute top-3 right-3 flex gap-1.5">
          <StageBtn active={safeMargins} onClick={() => setSafeMargins(v => !v)} title="Áreas seguras de redes sociais">
            <Crop size={14} />
          </StageBtn>
          <StageBtn onClick={fullscreen ? exitFs : enterFs} title="Tela cheia">
            {fullscreen ? <Minimize2 size={14} /> : <Maximize2 size={14} />}
          </StageBtn>
        </div>
      </div>

      {/* transport */}
      <div className="h-[68px] shrink-0 border-t border-white/[0.06] bg-[#0b0b12]/90 px-4 flex flex-col justify-center gap-2 backdrop-blur-xl">
        {/* progress */}
        <div
          className="group h-2 rounded-full bg-white/[0.06] cursor-pointer relative"
          onClick={seekFromBar}
          role="slider"
          aria-label="Posição do vídeo"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={0}
        >
          <div ref={barRef} className="absolute inset-y-0 left-0 rounded-full bg-gradient-to-r from-violet-500 to-fuchsia-500" style={{ width: '0%' }} />
          <div className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-3.5 h-3.5 rounded-full bg-white shadow opacity-0 group-hover:opacity-100 transition-opacity" style={{ left: '0%' }} />
        </div>
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-1.5">
            <TBtn onClick={() => player.seek(0)} title="Início (Home)"><SkipBack size={15} /></TBtn>
            <button
              onClick={togglePlay}
              className="w-11 h-11 rounded-full bg-gradient-to-br from-violet-500 to-fuchsia-500 hover:from-violet-400 hover:to-fuchsia-400 flex items-center justify-center text-white shadow-lg shadow-fuchsia-500/30 active:scale-90 transition-all"
              aria-label={player.playing ? 'Pausar' : 'Reproduzir'}
            >
              {player.playing ? <Pause size={19} fill="white" /> : <Play size={19} fill="white" className="ml-0.5" />}
            </button>
            <TBtn onClick={() => player.seek(player.duration)} title="Fim (End)"><SkipForward size={15} /></TBtn>
            <TBtn active={loop} onClick={() => setLoop(v => !v)} title="Repetir"><Repeat size={14} /></TBtn>
            <span className="ml-2 text-xs tabular-nums text-zinc-400">
              <span ref={timeRef} className="text-zinc-100 font-semibold">00:00:00</span>
              <span className="mx-1 text-zinc-600">/</span>
              <span ref={durRef}>00:00:00</span>
            </span>
          </div>
          <div className="flex items-center gap-3 text-[10px] text-zinc-500">
            <span className="hidden lg:flex items-center gap-1">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
              preview em tempo real · {project.fps}fps
            </span>
            <span>{aspect.label} · arraste textos no preview</span>
          </div>
        </div>
      </div>
    </section>
  )
}

function TBtn({ children, onClick, title, active }: { children: React.ReactNode; onClick: () => void; title?: string; active?: boolean }) {
  return (
    <button
      onClick={onClick}
      title={title}
      className={`w-8 h-8 rounded-lg flex items-center justify-center transition-colors ${active ? 'text-violet-300 bg-violet-500/15' : 'text-zinc-400 hover:text-white hover:bg-white/[0.07]'}`}
    >
      {children}
    </button>
  )
}

function StageBtn({ children, onClick, title, active }: { children: React.ReactNode; onClick: () => void; title?: string; active?: boolean }) {
  return (
    <button
      onClick={onClick}
      title={title}
      className={`w-8 h-8 rounded-lg bg-black/50 backdrop-blur border flex items-center justify-center transition-colors ${active ? 'text-violet-300 border-violet-400/50' : 'text-zinc-400 border-white/10 hover:text-white'}`}
    >
      {children}
    </button>
  )
}
