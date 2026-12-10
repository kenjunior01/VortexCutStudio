'use client'

// Templates tab — viral & marketing ready projects
import { TEMPLATES } from '@/lib/editor/presets'
import { useEditor } from '@/lib/editor/store'
import { SectionTitle } from './MediaTab'

export default function TemplatesTab() {
  const loadTemplate = useEditor(s => s.loadTemplate)

  return (
    <div className="space-y-4">
      <SectionTitle title="Modelos prontos" hint="um clique" />
      <p className="text-[11px] text-zinc-500 leading-relaxed -mt-1">
        Projetos completos com clipes, textos animados, trilha e transições — otimizados para Reels, TikTok, Shorts e anúncios.
      </p>
      {TEMPLATES.map(tpl => (
        <button
          key={tpl.id}
          onClick={() => void loadTemplate(tpl)}
          className="group w-full rounded-2xl overflow-hidden border border-white/[0.08] hover:border-violet-400/50 bg-white/[0.03] hover:bg-white/[0.05] transition-all text-left hover:-translate-y-0.5 hover:shadow-xl hover:shadow-violet-500/10 active:scale-[0.98]"
        >
          <div className="h-20 relative flex items-end p-3" style={{ background: tpl.gradient }}>
            <div className="absolute inset-0 bg-gradient-to-t from-black/50 to-transparent" />
            <span className="relative px-2 py-0.5 rounded-md bg-black/45 backdrop-blur text-[9px] font-bold tracking-[0.18em] text-white/90">
              {tpl.badge}
            </span>
            <span className="relative ml-auto text-white/90 text-[10px] font-medium opacity-0 group-hover:opacity-100 transition-opacity">
              {tpl.aspect}
            </span>
          </div>
          <div className="p-3">
            <p className="text-sm font-semibold text-zinc-100">{tpl.name}</p>
            <p className="text-[11px] text-zinc-500 mt-0.5 leading-snug">{tpl.desc}</p>
          </div>
        </button>
      ))}
    </div>
  )
}
