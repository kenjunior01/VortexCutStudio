'use client'

// Effects tab — color filter presets (quick picks + full desktop catalog,
// grouped by category) + manual adjustments + clip effects + artistic filters
import { useState } from 'react'
import { FILTER_PRESETS, EFFECT_LIST, ART_FILTERS } from '@/lib/editor/presets'
import { FILTER_CATS, FILTER_CATALOG, swatchFor, matchFilterPreset } from '@/lib/editor/filterCatalog'
import { useEditor } from '@/lib/editor/store'
import { SectionTitle } from './MediaTab'
import { EFFECT_LABELS } from '@/lib/editor/utils'
import type { ArtEffect, ClipEffect } from '@/lib/editor/types'

export default function EffectsTab() {
  const selectedId = useEditor(s => s.selectedClipId)
  const clips = useEditor(s => s.clips)
  const applyFilterPreset = useEditor(s => s.applyFilterPreset)
  const updateFilter = useEditor(s => s.updateFilter)
  const toggleEffect = useEditor(s => s.toggleEffect)
  const updateClip = useEditor(s => s.updateClip)

  // active filter category: 'pop' = quick picks, otherwise a catalog category
  const [cat, setCat] = useState<string>('pop')

  const clip = clips.find(c => c.id === selectedId)
  const canColorize = clip && clip.kind === 'media'

  if (!clip) return <Empty />
  if (!canColorize) return <Empty text="Selecione um clipe de vídeo ou imagem" />

  const f = clip.filter
  const activeId = matchFilterPreset(f)

  const catItems = cat === 'pop'
    ? FILTER_PRESETS.map(p => ({ id: p.id, name: p.name, filter: p.filter, swatch: p.swatch }))
    : FILTER_CATALOG.filter(p => p.cat === cat).map(p => ({ id: p.id, name: p.name, filter: p.filter, swatch: swatchFor(p.filter) }))

  return (
    <div className="space-y-5">
      <SectionTitle title="Filtros de cor" hint={`${FILTER_PRESETS.length + FILTER_CATALOG.length} filtros · clique para aplicar`} />

      {/* category chips — quick picks + the 13 desktop categories */}
      <div className="flex flex-wrap gap-1.5">
        {[{ id: 'pop', name: 'Populares' }, ...FILTER_CATS].map(c => (
          <button
            key={c.id}
            onClick={() => setCat(c.id)}
            className={`px-2.5 h-7 rounded-full text-[10.5px] font-medium border transition-all active:scale-[0.95] ${
              cat === c.id
                ? 'bg-violet-600/30 border-violet-400/70 text-violet-100'
                : 'bg-white/[0.03] border-white/[0.07] text-zinc-400 hover:text-zinc-200 hover:border-white/20'
            }`}
          >
            {c.name}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-3 gap-2.5">
        {catItems.map(p => {
          const active = activeId === p.id
          return (
            <button
              key={p.id}
              onClick={() => applyFilterPreset(clip.id, p.id)}
              className={`group rounded-xl overflow-hidden border transition-all active:scale-[0.95] ${active ? 'border-violet-400 ring-1 ring-violet-400/50' : 'border-white/[0.08] hover:border-white/25'}`}
            >
              <div className="aspect-square" style={{ background: p.swatch }} />
              <div className="py-1 text-[10px] font-medium text-zinc-400 group-hover:text-zinc-200 bg-black/30 truncate px-1">{p.name}</div>
            </button>
          )
        })}
      </div>

      <SectionTitle title="Ajustes manuais" />
      <div className="space-y-3 rounded-2xl bg-white/[0.03] border border-white/[0.07] p-3.5">
        <Slider label="Brilho" value={f.brightness} min={0.2} max={2} onChange={v => updateFilter(clip.id, { brightness: v })} format={v => `${Math.round(v * 100)}%`} />
        <Slider label="Contraste" value={f.contrast} min={0.2} max={2} onChange={v => updateFilter(clip.id, { contrast: v })} format={v => `${Math.round(v * 100)}%`} />
        <Slider label="Saturação" value={f.saturation} min={0} max={2.5} onChange={v => updateFilter(clip.id, { saturation: v })} format={v => `${Math.round(v * 100)}%`} />
        <Slider label="Matiz" value={f.hue} min={-180} max={180} onChange={v => updateFilter(clip.id, { hue: v })} format={v => `${Math.round(v)}°`} />
        <Slider label="Desfoque" value={f.blur} min={0} max={16} onChange={v => updateFilter(clip.id, { blur: v })} format={v => `${v.toFixed(1)}px`} />
        <Slider label="Sépia" value={f.sepia} min={0} max={1} onChange={v => updateFilter(clip.id, { sepia: v })} format={v => `${Math.round(v * 100)}%`} />
        <Slider label="P&B" value={f.grayscale} min={0} max={1} onChange={v => updateFilter(clip.id, { grayscale: v })} format={v => `${Math.round(v * 100)}%`} />
      </div>

      <SectionTitle title="Filtros artísticos" hint="pincel e tinta no seu vídeo" />
      <div className="grid grid-cols-5 gap-2">
        {ART_FILTERS.map(a => {
          const active = (clip.art ?? 'none') === a.id
          return (
            <button
              key={a.id}
              title={a.hint}
              onClick={() => updateClip(clip.id, { art: (a.id === 'none' ? undefined : a.id) as ArtEffect | undefined })}
              className={`rounded-xl border py-2 flex flex-col items-center gap-1 transition-all active:scale-[0.95] ${
                active ? 'border-fuchsia-400 ring-1 ring-fuchsia-400/50 bg-fuchsia-500/10' : 'border-white/[0.08] hover:border-white/25 bg-black/30'
              }`}
            >
              <span className="text-lg leading-none">{a.icon}</span>
              <span className={`text-[9.5px] font-medium ${active ? 'text-fuchsia-200' : 'text-zinc-400'}`}>{a.name}</span>
            </button>
          )
        })}
      </div>

      <SectionTitle title="Efeitos visuais" />
      <div className="grid grid-cols-2 gap-2">
        {EFFECT_LIST.map(e => {
          const on = clip.effects.includes(e.id)
          return (
            <button
              key={e.id}
              onClick={() => toggleEffect(clip.id, e.id as ClipEffect)}
              className={`flex items-center gap-2.5 h-11 px-3 rounded-xl border text-xs font-medium transition-all active:scale-[0.97] ${
                on ? 'bg-gradient-to-r from-violet-600/30 to-fuchsia-600/20 border-violet-400/60 text-white' : 'bg-white/[0.03] border-white/[0.07] text-zinc-400 hover:text-zinc-200 hover:border-white/20'
              }`}
            >
              <span className={`text-base ${on ? 'text-fuchsia-300' : 'text-zinc-600'}`}>{e.icon}</span>
              {EFFECT_LABELS[e.id]}
              {on && <span className="ml-auto w-1.5 h-1.5 rounded-full bg-emerald-400" />}
            </button>
          )
        })}
      </div>
    </div>
  )
}

function Slider({ label, value, min, max, onChange, format }: {
  label: string; value: number; min: number; max: number; onChange: (v: number) => void; format?: (v: number) => string
}) {
  return (
    <div>
      <div className="flex justify-between text-[11px] mb-1">
        <span className="text-zinc-400">{label}</span>
        <span className="text-zinc-300 tabular-nums font-medium">{format ? format(value) : value.toFixed(2)}</span>
      </div>
      <input
        type="range" min={min} max={max} step={(max - min) / 200} value={value}
        onChange={e => onChange(parseFloat(e.target.value))}
        className="vc-range w-full"
        aria-label={label}
      />
    </div>
  )
}

function Empty({ text }: { text?: string }) {
  return (
    <div className="h-full min-h-[300px] flex flex-col items-center justify-center text-center gap-2 text-zinc-500">
      <span className="text-3xl opacity-40">🎨</span>
      <p className="text-xs max-w-[180px]">{text ?? 'Selecione um clipe na timeline para aplicar efeitos'}</p>
    </div>
  )
}
