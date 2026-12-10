'use client'

// Text tab — presets + quick custom text
import { useState } from 'react'
import { Plus } from 'lucide-react'
import { TEXT_PRESETS } from '@/lib/editor/presets'
import { useEditor } from '@/lib/editor/store'
import { SectionTitle } from './MediaTab'

export default function TextTab() {
  const addTextAtPlayhead = useEditor(s => s.addTextAtPlayhead)
  const [custom, setCustom] = useState('')

  return (
    <div className="space-y-4">
      <SectionTitle title="Adicionar texto" />
      <div className="flex gap-2">
        <input
          value={custom}
          onChange={e => setCustom(e.target.value)}
          onKeyDown={e => {
            if (e.key === 'Enter' && custom.trim()) {
              addTextAtPlayhead(undefined, { content: custom.trim() })
              setCustom('')
            }
          }}
          placeholder="Digite o texto..."
          className="flex-1 h-10 px-3 rounded-xl bg-white/[0.05] border border-white/[0.09] text-sm outline-none focus:border-violet-400/60 placeholder:text-zinc-600"
        />
        <button
          onClick={() => {
            if (custom.trim()) addTextAtPlayhead(undefined, { content: custom.trim() })
            else addTextAtPlayhead()
            setCustom('')
          }}
          className="w-10 h-10 rounded-xl bg-gradient-to-br from-violet-600 to-fuchsia-600 flex items-center justify-center hover:opacity-90 active:scale-95 transition-all shadow-lg shadow-fuchsia-600/20"
          aria-label="Adicionar texto"
        >
          <Plus size={17} className="text-white" />
        </button>
      </div>

      <SectionTitle title="Estilos prontos" hint="otimizados p/ viral" />
      <div className="grid grid-cols-2 gap-2.5">
        {TEXT_PRESETS.map(p => (
          <button
            key={p.id}
            onClick={() => addTextAtPlayhead(p.id)}
            className="group rounded-xl overflow-hidden border border-white/[0.08] hover:border-violet-400/50 bg-white/[0.03] transition-all hover:-translate-y-0.5 active:scale-[0.97]"
          >
            <div className="h-16 flex items-center justify-center bg-gradient-to-br from-zinc-900 to-black px-2">
              <span
                className="text-center leading-tight truncate w-full"
                style={{
                  color: p.preview, fontSize: p.props.size && p.props.size > 90 ? 15 : 12,
                  fontWeight: p.props.bold ? 800 : 500,
                  fontStyle: p.props.italic ? 'italic' : 'normal',
                  WebkitTextStroke: p.props.strokeWidth ? `0.8px #000` : undefined,
                  textShadow: p.props.shadow ? '0 2px 6px rgba(0,0,0,.7)' : undefined,
                }}
              >
                {p.sample}
              </span>
            </div>
            <div className="py-1.5 text-center text-[11px] font-medium text-zinc-400 group-hover:text-zinc-200">{p.name}</div>
          </button>
        ))}
      </div>
    </div>
  )
}
