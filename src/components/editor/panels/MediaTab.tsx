'use client'

// Media library tab — stock + imported
import { Plus, Scissors } from 'lucide-react'
import { useEditor } from '@/lib/editor/store'
import { player } from '@/lib/editor/player'
import type { MediaAsset } from '@/lib/editor/types'

export default function MediaTab() {
  const assets = useEditor(s => s.assets)
  const addAssetClip = useEditor(s => s.addAssetClip)
  const importFiles = useEditor(s => s.importFiles)

  const list = Object.values(assets)
  const stockVideos = list.filter(a => a.kind === 'proc-video')
  const stockImages = list.filter(a => a.kind === 'proc-image')
  const imported = list.filter(a => a.kind === 'video' || a.kind === 'image' || a.kind === 'audio')

  /** Scene-detect: reuse the clip already on the timeline, or add one at the playhead first. */
  const detectScenesFor = async (assetId: string) => {
    const st = useEditor.getState()
    const existing = st.clips.find(c => c.assetId === assetId && c.kind === 'media')
    if (existing) { await st.splitByScenes(existing.id); return }
    st.addAssetClip(assetId, { at: player.time })
    const created = useEditor.getState().selectedClipId
    if (created) await useEditor.getState().splitByScenes(created)
  }

  return (
    <div className="space-y-5">
      <SectionTitle title="Biblioteca de mídia" hint="clique para adicionar no cursor" />

      <button
        onClick={() => {
          const input = document.createElement('input')
          input.type = 'file'
          input.accept = 'video/*,image/*,audio/*'
          input.multiple = true
          input.onchange = () => { if (input.files?.length) void importFiles(input.files) }
          input.click()
        }}
        className="w-full h-24 rounded-2xl border-2 border-dashed border-white/15 hover:border-violet-400/60 hover:bg-violet-500/[0.06] flex flex-col items-center justify-center gap-1.5 text-zinc-400 hover:text-violet-300 transition-all"
      >
        <Plus size={20} />
        <span className="text-xs font-medium">Importar vídeo, imagem ou áudio</span>
        <span className="text-[10px] text-zinc-600">MP4 · WebM · JPG · PNG · MP3 · WAV</span>
      </button>

      {imported.length > 0 && (
        <>
          <SectionTitle title="Seus arquivos" hint="✂ = detectar cenas" />
          <div className="grid grid-cols-2 gap-2.5">
            {imported.map(a => (
              <AssetCard
                key={a.id}
                asset={a}
                onAdd={() => addAssetClip(a.id, { at: player.time })}
                onScenes={a.kind === 'video' ? () => void detectScenesFor(a.id) : undefined}
              />
            ))}
          </div>
        </>
      )}

      <SectionTitle title="Vídeos de estoque" hint="animações geradas" />
      <div className="grid grid-cols-2 gap-2.5">
        {stockVideos.map(a => (
          <AssetCard key={a.id} asset={a} onAdd={() => addAssetClip(a.id, { at: player.time })} />
        ))}
      </div>

      <SectionTitle title="Fundos" />
      <div className="grid grid-cols-3 gap-2.5">
        {stockImages.map(a => (
          <AssetCard key={a.id} asset={a} onAdd={() => addAssetClip(a.id, { at: player.time })} />
        ))}
      </div>
    </div>
  )
}

export function AssetCard({ asset, onAdd, onScenes }: { asset: MediaAsset; onAdd: () => void; onScenes?: () => void }) {
  const isAudio = asset.kind === 'audio' || asset.kind === 'proc-audio'
  return (
    <button
      onClick={onAdd}
      className="group relative rounded-xl overflow-hidden bg-white/[0.03] border border-white/[0.07] hover:border-violet-400/50 transition-all text-left hover:-translate-y-0.5 hover:shadow-lg hover:shadow-violet-500/10 active:scale-[0.97]"
    >
      <div className="aspect-video relative overflow-hidden bg-black/40">
        {asset.thumbnail ? (
          <img src={asset.thumbnail} alt={asset.name} className="w-full h-full object-cover opacity-90 group-hover:opacity-100 group-hover:scale-105 transition-all duration-300" />
        ) : isAudio ? (
          <div className="w-full h-full flex items-center justify-center text-2xl">🎵</div>
        ) : null}
        <span className="absolute bottom-1 right-1 px-1.5 py-0.5 rounded-md bg-black/70 text-[9px] text-zinc-300 tabular-nums">
          {asset.kind === 'image' || asset.kind === 'proc-image' ? 'IMG' : `${asset.duration.toFixed(1)}s`}
        </span>
        <span className="absolute inset-0 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity bg-black/30">
          <span className="w-8 h-8 rounded-full bg-gradient-to-br from-violet-500 to-fuchsia-500 flex items-center justify-center shadow-lg">
            <Plus size={15} className="text-white" />
          </span>
        </span>
        {onScenes && (
          <button
            onClick={e => { e.stopPropagation(); onScenes() }}
            title="Detectar cenas e dividir a timeline automaticamente"
            className="absolute top-1 left-1 w-6 h-6 rounded-lg bg-black/75 border border-white/15 flex items-center justify-center text-zinc-300 hover:text-cyan-300 hover:border-cyan-400/50 transition-colors"
          >
            <Scissors size={12} />
          </button>
        )}
      </div>
      <div className="px-2 py-1.5">
        <p className="text-[11px] font-medium text-zinc-300 truncate">{asset.name}</p>
      </div>
    </button>
  )
}

export function SectionTitle({ title, hint }: { title: string; hint?: string }) {
  return (
    <div className="flex items-baseline justify-between">
      <h3 className="text-[11px] font-bold tracking-[0.14em] text-zinc-400 uppercase">{title}</h3>
      {hint && <span className="text-[10px] text-zinc-600">{hint}</span>}
    </div>
  )
}
