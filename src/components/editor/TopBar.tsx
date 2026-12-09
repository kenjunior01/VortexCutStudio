'use client'

// VortexCut Studio — top bar
import { useRef, useState, useEffect } from 'react'
import {
  Undo2, Redo2, Download, Keyboard, Sparkles, ChevronDown, Plus, Bot, Home,
} from 'lucide-react'
import { useRouter } from 'next/navigation'
import { useEditor } from '@/lib/editor/store'
import { ASPECTS } from '@/lib/editor/types'

export default function TopBar() {
  const router = useRouter()
  const projectName = useEditor(s => s.project.name)
  const aspectId = useEditor(s => s.project.aspectId)
  const setProject = useEditor(s => s.setProject)
  const undo = useEditor(s => s.undo)
  const redo = useEditor(s => s.redo)
  const canUndo = useEditor(s => s._past.length > 0)
  const canRedo = useEditor(s => s._future.length > 0)
  const setExportOpen = useEditor(s => s.setExportOpen)
  const setShortcutsOpen = useEditor(s => s.setShortcutsOpen)
  const setLeftTab = useEditor(s => s.setLeftTab)
  const newProject = useEditor(s => s.newProject)
  const clips = useEditor(s => s.clips)
  const [saved, setSaved] = useState(false)
  const [aspectOpen, setAspectOpen] = useState(false)
  const nameRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    const onSaved = () => {
      setSaved(true)
      setTimeout(() => setSaved(false), 1500)
    }
    window.addEventListener('vortexcut-saved', onSaved)
    return () => window.removeEventListener('vortexcut-saved', onSaved)
  }, [])

  const duration = clips.reduce((m, c) => Math.max(m, c.start + c.duration), 0)
  const aspect = ASPECTS.find(a => a.id === aspectId) ?? ASPECTS[0]

  return (
    <header className="h-14 flex items-center gap-3 px-4 border-b border-white/[0.06] bg-[#0b0b12]/90 backdrop-blur-xl z-40 shrink-0">
      {/* logo */}
      <button
        onClick={() => router.push('/')}
        title="Voltar para a página inicial"
        className="flex items-center gap-2.5 group shrink-0"
      >
        <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-violet-500 via-fuchsia-500 to-cyan-400 flex items-center justify-center shadow-lg shadow-fuchsia-500/25 transition-transform group-hover:scale-110 group-hover:rotate-6">
          <div className="w-0 h-0 border-y-[7px] border-y-transparent border-l-[11px] border-l-white ml-0.5" />
        </div>
        <div className="leading-tight">
          <div className="font-bold text-[15px] tracking-tight">
            Vortex<span className="bg-gradient-to-r from-violet-400 to-cyan-300 bg-clip-text text-transparent">Cut</span>
          </div>
          <div className="text-[9px] text-zinc-500 tracking-[0.22em] uppercase">Studio Pro</div>
        </div>
      </button>
      <button
        onClick={() => router.push('/')}
        title="Início"
        className="w-8 h-8 rounded-lg flex items-center justify-center text-zinc-500 hover:text-zinc-200 hover:bg-white/[0.06] transition-colors shrink-0"
      >
        <Home size={16} />
      </button>

      <div className="w-px h-6 bg-white/10" />

      {/* project name */}
      <input
        ref={nameRef}
        value={projectName}
        onChange={e => setProject({ name: e.target.value })}
        className="bg-transparent border border-transparent hover:border-white/10 focus:border-violet-500/50 rounded-lg px-2.5 py-1.5 text-sm font-medium outline-none w-52 transition-colors"
        aria-label="Nome do projeto"
      />

      <span className="text-[11px] text-zinc-500 tabular-nums hidden md:block">
        {clips.length} clipes · {duration.toFixed(1)}s
      </span>

      {saved && <span className="text-[11px] text-emerald-400/90 animate-pulse">✓ salvo</span>}

      <div className="flex-1" />

      {/* aspect selector */}
      <div className="relative">
        <button
          onClick={() => setAspectOpen(v => !v)}
          className="flex items-center gap-2 h-9 px-3 rounded-xl bg-white/[0.04] border border-white/[0.08] hover:bg-white/[0.08] text-xs font-medium transition-colors"
        >
          <span className="w-4 h-4 border-[1.5px] border-cyan-300/80 rounded-[3px]" style={{ aspectRatio: aspect.ratio }} />
          {aspect.label} <span className="text-zinc-500">· {aspect.hint}</span>
          <ChevronDown size={13} className={`text-zinc-500 transition-transform ${aspectOpen ? 'rotate-180' : ''}`} />
        </button>
        {aspectOpen && (
          <>
            <div className="fixed inset-0 z-40" onClick={() => setAspectOpen(false)} />
            <div className="absolute right-0 top-11 z-50 w-56 rounded-2xl bg-[#12121b] border border-white/10 shadow-2xl shadow-black/60 p-1.5 animate-[popIn_.15s_ease]">
              {ASPECTS.map(a => (
                <button
                  key={a.id}
                  onClick={() => { setProject({ aspectId: a.id }); setAspectOpen(false) }}
                  className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm transition-colors ${a.id === aspectId ? 'bg-violet-500/15 text-violet-300' : 'hover:bg-white/[0.06]'}`}
                >
                  <span className="w-5 h-5 border-[1.5px] border-current opacity-70 rounded-[3px]" style={{ aspectRatio: a.ratio }} />
                  <span className="font-medium">{a.label}</span>
                  <span className="text-xs text-zinc-500">{a.hint}</span>
                  {a.id === aspectId && <span className="ml-auto text-violet-400">✓</span>}
                </button>
              ))}
            </div>
          </>
        )}
      </div>

      {/* actions */}
      <div className="flex items-center gap-1.5">
        <button
          onClick={() => setLeftTab('ai')}
          title="Assistente IA — chat, gerador de vídeos e copiloto"
          className="relative h-9 px-3 rounded-xl bg-gradient-to-r from-fuchsia-600/90 to-violet-600/90 hover:from-fuchsia-500 hover:to-violet-500 text-white text-xs font-bold flex items-center gap-1.5 shadow-lg shadow-fuchsia-600/25 transition-all active:scale-[0.97]"
        >
          <Bot size={15} />
          IA
          <span className="absolute -top-1 -right-1 w-2.5 h-2.5 rounded-full bg-emerald-400 border-2 border-[#0b0b12] animate-pulse" />
        </button>
        <IconBtn disabled={!canUndo} onClick={undo} title="Desfazer (Ctrl+Z)"><Undo2 size={16} /></IconBtn>
        <IconBtn disabled={!canRedo} onClick={redo} title="Refazer (Ctrl+Y)"><Redo2 size={16} /></IconBtn>
        <IconBtn onClick={newProject} title="Novo projeto"><Plus size={16} /></IconBtn>
        <IconBtn onClick={() => setShortcutsOpen(true)} title="Atalhos de teclado"><Keyboard size={16} /></IconBtn>
      </div>

      <button
        onClick={() => setExportOpen(true)}
        className="relative h-9 pl-3 pr-4 rounded-xl bg-gradient-to-r from-violet-600 to-fuchsia-600 hover:from-violet-500 hover:to-fuchsia-500 text-white text-sm font-semibold flex items-center gap-2 shadow-lg shadow-fuchsia-600/25 transition-all hover:shadow-fuchsia-500/40 active:scale-[0.97]"
      >
        <Download size={15} />
        Exportar
        <span className="absolute -top-1.5 -right-1.5 w-4 h-4 rounded-full bg-gradient-to-br from-amber-300 to-orange-500 text-[8px] font-bold text-black flex items-center justify-center">
          <Sparkles size={9} />
        </span>
      </button>
    </header>
  )
}

function IconBtn({ children, onClick, disabled, title }: { children: React.ReactNode; onClick?: () => void; disabled?: boolean; title?: string }) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      title={title}
      className="w-9 h-9 rounded-xl flex items-center justify-center text-zinc-400 hover:text-white hover:bg-white/[0.08] disabled:opacity-30 disabled:hover:bg-transparent transition-colors"
    >
      {children}
    </button>
  )
}
