'use client'

// Export modal — real WebM rendering via MediaRecorder
import { useEffect, useRef, useState } from 'react'
import { X, Download, Film, CheckCircle2, AlertTriangle, Loader2 } from 'lucide-react'
import { useEditor } from '@/lib/editor/store'
import { getAspect } from '@/lib/editor/types'
import { exporter, downloadBlob, type ExportHandle } from '@/lib/editor/exporter'

type Phase = 'setup' | 'rendering' | 'done' | 'error'

export default function ExportModal() {
  const open = useEditor(s => s.exportOpen)
  const setOpen = useEditor(s => s.setExportOpen)
  const tracks = useEditor(s => s.tracks)
  const clips = useEditor(s => s.clips)
  const assets = useEditor(s => s.assets)
  const project = useEditor(s => s.project)
  const pushToast = useEditor(s => s.pushToast)

  const [phase, setPhase] = useState<Phase>('setup')
  const [progress, setProgress] = useState(0)
  const [stage, setStage] = useState('')
  const [resScale, setResScale] = useState(1)
  const [fps, setFps] = useState(30)
  const [quality, setQuality] = useState(8)
  const [blob, setBlob] = useState<Blob | null>(null)
  const [elapsed, setElapsed] = useState(0)
  const handleRef = useRef<ExportHandle | null>(null)

  const aspect = getAspect(project.aspectId)
  const duration = clips.reduce((m, c) => Math.max(m, c.start + c.duration), 0)

  const close = () => {
    if (phase === 'rendering') return
    setOpen(false)
    setPhase('setup')
    setProgress(0)
    setBlob(null)
    setElapsed(0)
  }

  useEffect(() => {
    if (phase !== 'rendering') return
    const iv = setInterval(() => setElapsed(e => e + 0.1), 100)
    return () => clearInterval(iv)
  }, [phase])

  if (!open) return null

  const width = Math.round(aspect.width * resScale / 2) * 2
  const height = Math.round(aspect.height * resScale / 2) * 2

  const start = () => {
    if (duration <= 0.05) {
      pushToast('Adicione clipes à timeline antes de exportar')
      return
    }
    setPhase('rendering')
    setBlob(null)
    const handle = exporter.start({
      tracks, clips, assets, project: { ...project, fps },
      width, height, fps, bitrate: quality * 1_000_000,
      onProgress: (p, s) => { setProgress(p); setStage(s) },
    })
    handleRef.current = handle
    handle.promise.then(result => {
      if (result) {
        setBlob(result)
        setPhase('done')
      } else {
        setPhase('error')
        setStage('A gravação foi cancelada ou o navegador não suporta exportação')
      }
    }).catch(() => {
      setPhase('error')
      setStage('Falha ao renderizar. Tente uma resolução menor.')
    })
  }

  return (
    <div className="fixed inset-0 z-[80] flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/70 backdrop-blur-sm" onClick={close} />
      <div className="relative w-full max-w-md rounded-3xl bg-[#12121b] border border-white/10 shadow-2xl shadow-black/80 overflow-hidden animate-[popIn_.2s_ease]">
        {/* header */}
        <div className="h-16 px-5 flex items-center gap-3 bg-gradient-to-r from-violet-600/25 via-fuchsia-600/15 to-transparent border-b border-white/[0.07]">
          <span className="w-10 h-10 rounded-2xl bg-gradient-to-br from-violet-500 to-fuchsia-500 flex items-center justify-center shadow-lg shadow-fuchsia-500/30">
            <Film size={18} className="text-white" />
          </span>
          <div className="flex-1">
            <h2 className="font-bold text-white">Exportar vídeo</h2>
            <p className="text-[11px] text-zinc-400">{duration.toFixed(1)}s · {aspect.label} · gravação em tempo real</p>
          </div>
          {phase !== 'rendering' && (
            <button onClick={close} className="w-8 h-8 rounded-xl flex items-center justify-center text-zinc-500 hover:text-white hover:bg-white/10" aria-label="Fechar">
              <X size={16} />
            </button>
          )}
        </div>

        {phase === 'setup' && (
          <div className="p-5 space-y-4">
            <div>
              <p className="text-[11px] font-bold tracking-wider text-zinc-500 uppercase mb-2">Resolução</p>
              <div className="grid grid-cols-3 gap-2">
                {[
                  { v: 0.5, label: 'SD', hint: `${Math.round(aspect.width * 0.5)}p` },
                  { v: 1, label: 'HD', hint: `${aspect.width}p` },
                  { v: 1.5, label: 'Full HD+', hint: `${Math.round(aspect.width * 1.5)}p` },
                ].map(r => (
                  <button
                    key={r.label}
                    onClick={() => setResScale(r.v)}
                    className={`h-16 rounded-xl border flex flex-col items-center justify-center gap-0.5 transition-all ${
                      resScale === r.v ? 'bg-gradient-to-b from-violet-600/30 to-fuchsia-600/10 border-violet-400/60' : 'bg-white/[0.03] border-white/[0.08] hover:border-white/25'
                    }`}
                  >
                    <span className="text-sm font-bold">{r.label}</span>
                    <span className="text-[10px] text-zinc-500">{r.hint}</span>
                  </button>
                ))}
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <p className="text-[11px] font-bold tracking-wider text-zinc-500 uppercase mb-2">FPS</p>
                <div className="grid grid-cols-3 gap-1.5">
                  {[24, 30, 60].map(f => (
                    <button
                      key={f}
                      onClick={() => setFps(f)}
                      className={`h-9 rounded-lg border text-xs font-semibold transition-all ${fps === f ? 'bg-violet-600/30 border-violet-400/60' : 'bg-white/[0.03] border-white/[0.08] hover:border-white/25'}`}
                    >
                      {f}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <p className="text-[11px] font-bold tracking-wider text-zinc-500 uppercase mb-2">Qualidade</p>
                <div className="grid grid-cols-3 gap-1.5">
                  {[
                    { v: 4, l: 'Leve' }, { v: 8, l: 'Alta' }, { v: 16, l: 'Máx' },
                  ].map(q => (
                    <button
                      key={q.v}
                      onClick={() => setQuality(q.v)}
                      className={`h-9 rounded-lg border text-xs font-semibold transition-all ${quality === q.v ? 'bg-violet-600/30 border-violet-400/60' : 'bg-white/[0.03] border-white/[0.08] hover:border-white/25'}`}
                    >
                      {q.l}
                    </button>
                  ))}
                </div>
              </div>
            </div>
            <div className="rounded-xl bg-cyan-500/[0.07] border border-cyan-400/20 p-3 text-[11px] text-cyan-200/80 leading-relaxed flex gap-2">
              <AlertTriangle size={14} className="shrink-0 mt-0.5 text-cyan-300" />
              A exportação roda em tempo real ({duration.toFixed(0)}s) e grava o vídeo final com áudio em WebM — formato aceito por TikTok, Reels, Shorts e YouTube.
            </div>
            <button
              onClick={start}
              className="w-full h-12 rounded-2xl bg-gradient-to-r from-violet-600 to-fuchsia-600 hover:from-violet-500 hover:to-fuchsia-500 font-bold text-white flex items-center justify-center gap-2 shadow-lg shadow-fuchsia-600/30 active:scale-[0.98] transition-all"
            >
              <Download size={17} />
              Renderizar agora
            </button>
          </div>
        )}

        {phase === 'rendering' && (
          <div className="p-8 flex flex-col items-center gap-5">
            <div className="relative w-28 h-28">
              <svg className="w-28 h-28 -rotate-90" viewBox="0 0 100 100">
                <circle cx="50" cy="50" r="44" fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth="7" />
                <circle
                  cx="50" cy="50" r="44" fill="none" stroke="url(#grad)" strokeWidth="7" strokeLinecap="round"
                  strokeDasharray={`${2 * Math.PI * 44}`}
                  strokeDashoffset={`${2 * Math.PI * 44 * (1 - progress)}`}
                />
                <defs>
                  <linearGradient id="grad" x1="0%" y1="0%" x2="100%" y2="100%">
                    <stop offset="0%" stopColor="#8B5CF6" />
                    <stop offset="100%" stopColor="#EC4899" />
                  </linearGradient>
                </defs>
              </svg>
              <span className="absolute inset-0 flex items-center justify-center text-xl font-bold tabular-nums">{Math.round(progress * 100)}%</span>
            </div>
            <div className="text-center">
              <p className="text-sm font-semibold text-zinc-200 flex items-center gap-2 justify-center">
                <Loader2 size={14} className="animate-spin text-fuchsia-400" />
                {stage}
              </p>
              <p className="text-[11px] text-zinc-500 mt-1">
                {elapsed.toFixed(0)}s decorridos · mantenha esta aba aberta
              </p>
            </div>
            <div className="w-full h-1.5 rounded-full bg-white/[0.06] overflow-hidden">
              <div className="h-full bg-gradient-to-r from-violet-500 to-fuchsia-500 transition-[width] duration-150" style={{ width: `${progress * 100}%` }} />
            </div>
            <button
              onClick={() => { handleRef.current?.cancel(); setPhase('setup') }}
              className="text-xs text-zinc-500 hover:text-red-300 transition-colors"
            >
              Cancelar exportação
            </button>
          </div>
        )}

        {phase === 'done' && blob && (
          <div className="p-6 flex flex-col items-center gap-4 text-center">
            <span className="w-16 h-16 rounded-full bg-emerald-500/15 border border-emerald-400/30 flex items-center justify-center">
              <CheckCircle2 size={30} className="text-emerald-400" />
            </span>
            <div>
              <h3 className="font-bold text-white">Vídeo pronto! 🎉</h3>
              <p className="text-xs text-zinc-400 mt-1">
                {(blob.size / 1024 / 1024).toFixed(1)} MB · {width}×{height} · {fps}fps
              </p>
            </div>
            <video src={URL.createObjectURL(blob)} controls className="w-full rounded-xl border border-white/10 max-h-52 bg-black" />
            <button
              onClick={() => downloadBlob(blob, `${project.name.replace(/\s+/g, '-').toLowerCase()}-vortexcut.webm`)}
              className="w-full h-12 rounded-2xl bg-gradient-to-r from-emerald-600 to-cyan-600 hover:from-emerald-500 hover:to-cyan-500 font-bold text-white flex items-center justify-center gap-2 shadow-lg shadow-emerald-600/25 active:scale-[0.98] transition-all"
            >
              <Download size={17} />
              Baixar vídeo (WebM)
            </button>
          </div>
        )}

        {phase === 'error' && (
          <div className="p-6 flex flex-col items-center gap-4 text-center">
            <span className="w-16 h-16 rounded-full bg-red-500/15 border border-red-400/30 flex items-center justify-center">
              <AlertTriangle size={28} className="text-red-400" />
            </span>
            <p className="text-sm text-zinc-300">{stage}</p>
            <button onClick={() => setPhase('setup')} className="h-10 px-5 rounded-xl bg-white/[0.07] border border-white/10 text-sm font-medium hover:bg-white/[0.12]">
              Voltar
            </button>
          </div>
        )}
      </div>
    </div>
  )
}
