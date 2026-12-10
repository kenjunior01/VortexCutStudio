'use client'

// Transitions tab
import { TRANSITION_PRESETS } from '@/lib/editor/presets'
import { useEditor } from '@/lib/editor/store'
import { SectionTitle } from './MediaTab'
import { player } from '@/lib/editor/player'

export default function TransitionsTab() {
  const selectedId = useEditor(s => s.selectedClipId)
  const clips = useEditor(s => s.clips)
  const setTransition = useEditor(s => s.setTransition)
  const select = useEditor(s => s.select)
  const pushToast = useEditor(s => s.pushToast)

  const clip = clips.find(c => c.id === selectedId)

  return (
    <div className="space-y-4">
      <SectionTitle title="Transições" hint="entrada do clipe" />
      <p className="text-[11px] text-zinc-500 leading-relaxed -mt-1">
        A transição acontece no início do clipe selecionado, misturando com o clipe anterior.
      </p>
      <div className="grid grid-cols-2 gap-2">
        {TRANSITION_PRESETS.map(tr => {
          const active = clip?.transition.type === tr.id
          return (
            <button
              key={tr.id}
              onClick={() => {
                if (clip) {
                  setTransition(clip.id, tr.id === 'none' ? 'none' : tr.id, Math.max(0.3, clip.transition.duration || 0.5))
                } else {
                  // apply to clip under playhead on main video track
                  const v1 = clips.find(c => c.trackId === 'v1' && player.time >= c.start && player.time < c.start + c.duration)
                  if (v1) {
                    select(v1.id)
                    setTransition(v1.id, tr.id === 'none' ? 'none' : tr.id, Math.max(0.3, v1.transition.duration || 0.5))
                  } else {
                    pushToast('Selecione um clipe na timeline')
                  }
                }
              }}
              className={`h-[74px] rounded-xl border flex flex-col items-center justify-center gap-1.5 transition-all active:scale-[0.96] ${
                active ? 'bg-gradient-to-b from-violet-600/30 to-fuchsia-600/15 border-violet-400/60 text-white' : 'bg-white/[0.03] border-white/[0.07] text-zinc-400 hover:text-zinc-100 hover:border-white/25'
              }`}
            >
              <span className="text-xl leading-none">{tr.icon}</span>
              <span className="text-[11px] font-medium">{tr.name}</span>
            </button>
          )
        })}
      </div>

      {clip && (
        <div className="rounded-2xl bg-white/[0.03] border border-white/[0.07] p-3.5 space-y-2">
          <div className="flex justify-between text-[11px]">
            <span className="text-zinc-400">Duração da transição</span>
            <span className="text-zinc-200 font-medium tabular-nums">{clip.transition.duration.toFixed(1)}s</span>
          </div>
          <input
            type="range" min={0.2} max={2} step={0.1} value={clip.transition.duration}
            onChange={e => setTransition(clip.id, clip.transition.type, parseFloat(e.target.value))}
            className="vc-range w-full"
            aria-label="Duração da transição"
          />
        </div>
      )}
    </div>
  )
}
