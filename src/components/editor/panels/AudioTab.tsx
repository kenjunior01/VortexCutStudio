'use client'

// Audio tab — music library + SFX
import { useEffect, useState } from 'react'
import { Play, Square } from 'lucide-react'
import { MUSIC_LIST, SFX_LIST } from '@/lib/editor/presets'
import { useEditor } from '@/lib/editor/store'
import { getMusicBuffer, getSfxBuffer } from '@/lib/editor/procedural'
import { audioEngine } from '@/lib/editor/audio'
import { SectionTitle } from './MediaTab'

export default function AudioTab() {
  const addMusic = useEditor(s => s.addMusic)
  const addSfx = useEditor(s => s.addSfx)
  const [previewing, setPreviewing] = useState<string | null>(null)
  const [loadingId, setLoadingId] = useState<string | null>(null)
  const [buffers, setBuffers] = useState<Record<string, AudioBuffer>>({})

  // lazily render music buffers for preview
  useEffect(() => {
    let alive = true
    MUSIC_LIST.forEach(async m => {
      if (!buffers[m.id]) {
        const buf = await getMusicBuffer(m.id)
        if (alive && buf) setBuffers(prev => ({ ...prev, [m.id]: buf }))
      }
    })
    return () => { alive = false }
  }, [])

  const preview = async (id: string, kind: 'music' | 'sfx') => {
    if (previewing === id) {
      audioEngine.stopAll()
      setPreviewing(null)
      return
    }
    audioEngine.stopAll()
    setPreviewing(id)
    let buf: AudioBuffer | undefined = buffers[id]
    if (!buf) {
      setLoadingId(id)
      buf = (kind === 'music' ? await getMusicBuffer(id) : await getSfxBuffer(id)) ?? undefined
      if (buf) setBuffers(prev => ({ ...prev, [id]: buf as AudioBuffer }))
      setLoadingId(null)
    }
    if (buf) {
      audioEngine.preview(buf, 0.85)
      if (kind === 'sfx') setTimeout(() => setPreviewing(null), 1500)
      else setTimeout(() => setPreviewing(p => (p === id ? null : p)), (buf.duration * 1000) | 0)
    }
  }

  return (
    <div className="space-y-4">
      <SectionTitle title="Trilhas sonoras" hint="sintetizadas aqui" />
      <div className="space-y-2">
        {MUSIC_LIST.map(m => (
          <div key={m.id} className="group flex items-center gap-3 p-2.5 rounded-xl bg-white/[0.03] border border-white/[0.07] hover:border-white/20 transition-colors">
            <button
              onClick={() => void preview(m.id, 'music')}
              className="w-9 h-9 rounded-lg flex items-center justify-center shrink-0 transition-transform active:scale-90"
              style={{ background: `${m.color}22`, color: m.color }}
              aria-label={`Ouvir ${m.name}`}
            >
              {loadingId === m.id ? (
                <span className="w-3.5 h-3.5 border-2 border-current border-t-transparent rounded-full animate-spin" />
              ) : previewing === m.id ? <Square size={14} /> : <Play size={14} />}
            </button>
            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold text-zinc-200 truncate">{m.name}</p>
              <p className="text-[10px] text-zinc-500">{m.mood} · {m.bpm} BPM</p>
            </div>
            <button
              onClick={() => void addMusic(m.id)}
              className="h-8 px-3 rounded-lg bg-gradient-to-r from-violet-600/80 to-fuchsia-600/80 text-[11px] font-semibold text-white hover:from-violet-500 hover:to-fuchsia-500 active:scale-95 transition-all"
            >
              + Usar
            </button>
          </div>
        ))}
      </div>

      <SectionTitle title="Efeitos sonoros" />
      <div className="grid grid-cols-3 gap-2">
        {SFX_LIST.map(s => (
          <button
            key={s.id}
            onClick={() => void addSfx(s.id)}
            onContextMenu={e => { e.preventDefault(); void preview(s.id, 'sfx') }}
            className="h-[68px] rounded-xl border border-white/[0.07] bg-white/[0.03] hover:border-violet-400/50 hover:bg-violet-500/[0.07] flex flex-col items-center justify-center gap-1 transition-all active:scale-[0.95]"
            title="Clique para adicionar · clique direito para ouvir"
          >
            <span className="text-xl leading-none">{s.emoji}</span>
            <span className="text-[10px] font-medium text-zinc-400">{s.name}</span>
          </button>
        ))}
      </div>
      <p className="text-[10px] text-zinc-600 text-center">Clique adiciona no cursor · clique direito ouve o efeito</p>
    </div>
  )
}
