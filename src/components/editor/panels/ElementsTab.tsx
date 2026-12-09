'use client'

// Elements tab — stickers & marketing widgets
import { ELEMENT_PRESETS } from '@/lib/editor/presets'
import { useEditor } from '@/lib/editor/store'
import { SectionTitle } from './MediaTab'

export default function ElementsTab() {
  const addElementClip = useEditor(s => s.addElementClip)
  const categories = [...new Set(ELEMENT_PRESETS.map(e => e.category))]

  return (
    <div className="space-y-4">
      <SectionTitle title="Elementos" hint="clique para adicionar" />
      {categories.map(cat => (
        <div key={cat} className="space-y-2">
          <h4 className="text-[10px] font-bold tracking-[0.14em] text-zinc-500 uppercase">{cat}</h4>
          <div className="grid grid-cols-3 gap-2">
            {ELEMENT_PRESETS.filter(e => e.category === cat).map(e => (
              <button
                key={e.id}
                onClick={() => addElementClip(e.glyph, e.kind, e.color)}
                className="group h-[76px] rounded-xl border border-white/[0.07] bg-white/[0.03] hover:border-violet-400/50 hover:bg-violet-500/[0.07] flex flex-col items-center justify-center gap-1.5 transition-all active:scale-[0.95] overflow-hidden px-1"
              >
                {e.kind === 'emoji' ? (
                  <span className="text-2xl leading-none group-hover:scale-110 transition-transform">{e.glyph}</span>
                ) : (
                  <span
                    className="text-[8.5px] font-bold px-2 py-1 rounded-full text-white text-center leading-none max-w-full truncate"
                    style={{ background: e.color }}
                  >
                    {e.glyph === 'CTA-SUBSCRIBE' ? 'INSCREVA-SE' :
                      e.glyph === 'CTA-LIKE' ? 'CURTIR 👍' :
                      e.glyph === 'CTA-LINK' ? 'LINK NA BIO' :
                      e.glyph === 'WIDGET-BAR' ? 'PROGRESSO' :
                      e.glyph === 'WIDGET-PRICE' ? 'PREÇO' : 'AO VIVO'}
                  </span>
                )}
                <span className="text-[9.5px] text-zinc-500 truncate w-full text-center">{e.name}</span>
              </button>
            ))}
          </div>
        </div>
      ))}
    </div>
  )
}
