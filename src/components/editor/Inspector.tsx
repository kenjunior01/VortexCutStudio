'use client'

// Inspector — context-sensitive properties panel
import { useEffect, useState } from 'react'
import { Trash2, Copy, Volume2, VolumeX, Type, Image as ImageIcon, Music2, Sparkles, Clapperboard, AudioLines, PictureInPicture2, FlipHorizontal2, FlipVertical2, RotateCcw, RotateCw, Crop, Snowflake, Palette, Layers, Rewind, Gauge, Diamond } from 'lucide-react'
import { useEditor } from '@/lib/editor/store'
import { FONT_LIST, TEXT_ANIMATIONS, CAMERA_MOVES, VOICE_FX_PRESETS, PIP_PRESETS, SPEED_CURVES, speedCurveAvg } from '@/lib/editor/presets'
import { ELEMENT_ANIMATIONS, MASK_IDS, BLEND_MODES, CHROMA_PRESETS, MEDIA_ANIMS, type Clip, type KfProp, type MaskShape } from '@/lib/editor/types'
import { freezeFrame } from '@/lib/editor/smart'
import { clamp, evalKeyframes, formatTime } from '@/lib/editor/utils'
import { player } from '@/lib/editor/player'

const MASK_LABELS: Record<MaskShape, string> = {
  none: 'Nenhuma', circle: 'Círculo', rounded: 'Cantos suaves', star: 'Estrela', heart: 'Coração', hexagon: 'Hexágono', diamond: 'Losango',
}

export default function Inspector() {
  const selectedId = useEditor(s => s.selectedClipId)
  const clips = useEditor(s => s.clips)
  const tracks = useEditor(s => s.tracks)
  const assets = useEditor(s => s.assets)
  const updateClip = useEditor(s => s.updateClip)
  const updateText = useEditor(s => s.updateText)
  const updateFilter = useEditor(s => s.updateFilter)
  const deleteClip = useEditor(s => s.deleteClip)
  const duplicateSelected = useEditor(s => s.duplicateSelected)
  const detachAudio = useEditor(s => s.detachAudio)
  const project = useEditor(s => s.project)
  const setProject = useEditor(s => s.setProject)

  const clip = clips.find(c => c.id === selectedId)
  const asset = clip?.assetId ? assets[clip.assetId] : undefined
  const track = clip ? tracks.find(t => t.id === clip.trackId) : undefined
  const isAudioAsset = !!asset && (asset.kind === 'audio' || asset.kind === 'proc-audio')

  // speed-ramp state (empty array = linear)
  const curvePoints = clip?.kind === 'media' && clip.speedCurve && clip.speedCurve.length >= 2 ? clip.speedCurve : []
  const curveId = (() => {
    if (!curvePoints.length) return 'linear'
    const match = SPEED_CURVES.find(sc => sc.points.length === curvePoints.length && sc.points.every((v, i) => v === curvePoints[i]))
    return match?.id ?? 'custom'
  })()

  return (
    <aside className="w-[280px] shrink-0 border-l border-white/[0.06] bg-[#0b0b12]/80 backdrop-blur-xl overflow-y-auto vc-scroll" aria-label="Propriedades">
      {!clip ? (
        <ProjectPanel project={project} setProject={setProject} />
      ) : (
        <div className="p-3.5 space-y-4">
          <header className="flex items-center gap-2.5">
            <span className="w-9 h-9 rounded-xl bg-gradient-to-br from-violet-600/30 to-fuchsia-600/20 border border-white/10 flex items-center justify-center">
              {clip.kind === 'text' ? <Type size={16} className="text-amber-300" />
                : clip.kind === 'element' ? <Sparkles size={16} className="text-cyan-300" />
                : asset && (asset.kind === 'audio' || asset.kind === 'proc-audio') ? <Music2 size={16} className="text-emerald-300" />
                : <ImageIcon size={16} className="text-violet-300" />}
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold truncate">{clip.name || 'Clipe'}</p>
              <p className="text-[10px] text-zinc-500 tabular-nums">
                {formatTime(clip.start)} → {formatTime(clip.start + clip.duration)} · {clip.duration.toFixed(1)}s
              </p>
            </div>
          </header>

          <div className="flex gap-2">
            <button onClick={duplicateSelected} className="flex-1 h-9 rounded-xl bg-white/[0.05] border border-white/[0.08] text-xs font-medium hover:bg-white/[0.09] flex items-center justify-center gap-1.5 transition-colors">
              <Copy size={13} /> Duplicar
            </button>
            <button onClick={() => deleteClip(clip.id)} className="flex-1 h-9 rounded-xl bg-red-500/10 border border-red-500/25 text-red-300 text-xs font-medium hover:bg-red-500/20 flex items-center justify-center gap-1.5 transition-colors">
              <Trash2 size={13} /> Excluir
            </button>
          </div>

          {/* timing */}
          <Group title="Tempo">
            <Slider label="Início" value={clip.start} min={0} max={Math.max(30, clip.start + 20)} step={0.05} onChange={v => updateClip(clip.id, { start: v })} format={v => `${v.toFixed(2)}s`} />
            <Slider label="Duração" value={clip.duration} min={0.2} max={Math.max(30, clip.duration + 20)} step={0.05} onChange={v => updateClip(clip.id, { duration: v })} format={v => `${v.toFixed(2)}s`} />
          </Group>

          {/* TEXT */}
          {clip.kind === 'text' && clip.text && (
            <>
              <Group title="Conteúdo">
                <textarea
                  value={clip.text.content}
                  onChange={e => updateText(clip.id, { content: e.target.value })}
                  rows={3}
                  className="w-full px-3 py-2 rounded-xl bg-white/[0.05] border border-white/[0.09] text-sm outline-none focus:border-violet-400/60 resize-none"
                  placeholder="Digite o texto..."
                />
                <label className="flex items-center justify-between text-[11px] text-zinc-400">
                  MAIÚSCULAS
                  <input type="checkbox" checked={clip.text.upper} onChange={e => updateText(clip.id, { upper: e.target.checked })} className="vc-check" />
                </label>
              </Group>
              <Group title="Estilo">
                <div className="grid grid-cols-2 gap-2">
                  <Select label="Fonte" value={clip.text.font} onChange={v => updateText(clip.id, { font: v })} options={FONT_LIST.map(f => ({ value: f.id, label: f.name }))} />
                  <Select label="Animação" value={clip.text.animation} onChange={v => updateText(clip.id, { animation: v as never })} options={TEXT_ANIMATIONS.map(a => ({ value: a.id, label: a.name }))} />
                </div>
                <Slider label="Tamanho" value={clip.text.size} min={24} max={220} step={1} onChange={v => updateText(clip.id, { size: v })} format={v => `${Math.round(v)}`} />
                <ColorRow label="Cor" value={clip.text.color} onChange={v => updateText(clip.id, { color: v })} />
                <ColorRow label="Contorno" value={clip.text.strokeColor} onChange={v => updateText(clip.id, { strokeColor: v })} />
                <Slider label="Espessura contorno" value={clip.text.strokeWidth} min={0} max={20} step={0.5} onChange={v => updateText(clip.id, { strokeWidth: v })} format={v => `${v}`} />
                <ColorRow label="Fundo" value={clip.text.bgColor} onChange={v => updateText(clip.id, { bgColor: v })} allowTransparent />
              </Group>
            </>
          )}

          {/* ELEMENT */}
          {clip.kind === 'element' && clip.element && (
            <Group title="Elemento">
              <Slider label="Tamanho" value={clip.element.size} min={30} max={320} step={1} onChange={v => updateClip(clip.id, { element: { ...clip.element!, size: v } })} format={v => `${Math.round(v)}`} />
              {clip.element.glyph.startsWith('CTA-') || clip.element.glyph.startsWith('WIDGET-') ? (
                <ColorRow label="Cor" value={clip.element.color} onChange={v => updateClip(clip.id, { element: { ...clip.element!, color: v } })} />
              ) : null}
              <Select label="Animação" value={clip.element.animation} onChange={v => updateClip(clip.id, { element: { ...clip.element!, animation: v as never } })} options={ELEMENT_ANIMATIONS.map(a => ({ value: a.id, label: a.label }))} />
            </Group>
          )}

          {/* MEDIA VISUAL */}
          {clip.kind === 'media' && asset && asset.kind !== 'audio' && asset.kind !== 'proc-audio' && (
            <>
              <Group title="Transformação">
                {track?.type === 'overlay' && (
                  <div>
                    <p className="text-[11px] text-zinc-400 flex items-center gap-1.5 mb-1.5">
                      <PictureInPicture2 size={12} className="text-cyan-300" /> Quadro no quadro (PiP)
                    </p>
                    <div className="grid grid-cols-3 gap-1.5">
                      {PIP_PRESETS.map(p => (
                        <button
                          key={p.id}
                          onClick={() => updateClip(clip.id, { scale: p.scale, x: p.x, y: p.y })}
                          title={`${p.name} — ${Math.round(p.scale * 100)}%`}
                          className="h-8 rounded-lg bg-white/[0.05] border border-white/[0.09] hover:bg-cyan-500/20 hover:border-cyan-400/40 text-[10px] font-semibold text-zinc-300 flex items-center justify-center gap-1 transition-colors"
                        >
                          <span className="text-cyan-300 text-[12px] leading-none">{p.hint}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}
                <Slider label="Escala" value={clip.scale} min={0.2} max={3} step={0.01} onChange={v => updateClip(clip.id, { scale: v })} format={v => `${Math.round(v * 100)}%`} />
                <Slider label="Posição X" value={clip.x} min={-0.8} max={0.8} step={0.01} onChange={v => updateClip(clip.id, { x: v })} format={v => `${Math.round(v * 100)}`} />
                <Slider label="Posição Y" value={clip.y} min={-0.8} max={0.8} step={0.01} onChange={v => updateClip(clip.id, { y: v })} format={v => `${Math.round(v * 100)}`} />
                <Slider label="Rotação" value={clip.rotation} min={-180} max={180} step={1} onChange={v => updateClip(clip.id, { rotation: v })} format={v => `${Math.round(v)}°`} />
                <div className="flex gap-1.5">
                  <button
                    onClick={() => updateClip(clip.id, { flipH: !clip.flipH })}
                    title="Inverter horizontalmente"
                    className={`flex-1 h-8 rounded-lg border text-[10px] font-semibold flex items-center justify-center gap-1 transition-colors ${clip.flipH ? 'bg-violet-500/25 border-violet-400/40 text-violet-200' : 'bg-white/[0.05] border-white/[0.09] text-zinc-300 hover:bg-white/10'}`}
                  >
                    <FlipHorizontal2 size={12} /> Inverter H
                  </button>
                  <button
                    onClick={() => updateClip(clip.id, { flipV: !clip.flipV })}
                    title="Inverter verticalmente"
                    className={`flex-1 h-8 rounded-lg border text-[10px] font-semibold flex items-center justify-center gap-1 transition-colors ${clip.flipV ? 'bg-violet-500/25 border-violet-400/40 text-violet-200' : 'bg-white/[0.05] border-white/[0.09] text-zinc-300 hover:bg-white/10'}`}
                  >
                    <FlipVertical2 size={12} /> Inverter V
                  </button>
                  <button
                    onClick={() => updateClip(clip.id, { rotation: ((Math.round(clip.rotation / 90) * 90 + 90 + 180) % 360) - 180 })}
                    title="Girar 90° à direita"
                    className="h-8 w-9 rounded-lg bg-white/[0.05] border border-white/[0.09] text-zinc-300 hover:bg-white/10 flex items-center justify-center transition-colors"
                  >
                    <RotateCw size={12} />
                  </button>
                  <button
                    onClick={() => updateClip(clip.id, { rotation: ((Math.round(clip.rotation / 90) * 90 - 90 + 540) % 360) - 180 })}
                    title="Girar 90° à esquerda"
                    className="h-8 w-9 rounded-lg bg-white/[0.05] border border-white/[0.09] text-zinc-300 hover:bg-white/10 flex items-center justify-center transition-colors"
                  >
                    <RotateCcw size={12} />
                  </button>
                </div>
                <Slider label="Opacidade" value={clip.opacity} min={0} max={1} step={0.01} onChange={v => updateClip(clip.id, { opacity: v })} format={v => `${Math.round(v * 100)}%`} />
              </Group>
              <Group title="Movimento & Velocidade">
                <button
                  onClick={() => void freezeFrame(clip.id)}
                  title="Congelar o quadro atual em um clipe de imagem de 2,5s"
                  className="h-8 rounded-lg bg-cyan-500/15 border border-cyan-400/30 text-[10px] font-semibold text-cyan-200 hover:bg-cyan-500/25 flex items-center justify-center gap-1.5 transition-colors"
                >
                  <Snowflake size={12} /> Congelar quadro atual (2,5s)
                </button>
                <div>
                  <p className="text-[11px] text-zinc-400 flex items-center gap-1.5 mb-1.5">
                    <Clapperboard size={12} className="text-violet-300" /> Movimento de câmera
                  </p>
                  <Select label="Presets de câmera" value={clip.camera ?? 'none'} onChange={v => updateClip(clip.id, { camera: v as never })} options={CAMERA_MOVES.map(c => ({ value: c.id, label: c.name }))} />
                </div>
                <Slider label="Velocidade" value={clip.speed} min={0.25} max={4} step={0.05} onChange={v => {
                  const oldDur = clip.duration
                  const newDur = Math.max(0.2, oldDur * (clip.speed / v))
                  updateClip(clip.id, { speed: v, duration: newDur, speedCurve: undefined })
                }} format={v => `${v.toFixed(2)}×`} />
                <div>
                  <p className="text-[11px] text-zinc-400 flex items-center gap-1.5 mb-1.5">
                    <Gauge size={12} className="text-fuchsia-300" /> Curva de velocidade (rampa)
                  </p>
                  <Select
                    label="Ritmo ao longo do clipe"
                    value={curveId}
                    onChange={v => {
                      const sc = SPEED_CURVES.find(s => s.id === v)
                      if (!sc) return
                      updateClip(clip.id, sc.points.length >= 2
                        ? { speedCurve: sc.points, speed: speedCurveAvg(sc.points) }
                        : { speedCurve: undefined })
                    }}
                    options={curveId === 'custom'
                      ? [...SPEED_CURVES.map(s => ({ value: s.id, label: s.label })), { value: 'custom', label: 'Personalizado' }]
                      : SPEED_CURVES.map(s => ({ value: s.id, label: s.label }))}
                  />
                  {curvePoints.length >= 2 && <CurveSpark points={curvePoints} />}
                  {curvePoints.length >= 2 && (
                    <p className="text-[10px] text-zinc-500 -mt-0.5">A duração na timeline se mantém — o vídeo acelera e freia conforme a curva.</p>
                  )}
                </div>
                <button
                  onClick={() => updateClip(clip.id, { reverse: !clip.reverse })}
                  title="Reproduzir o clipe de trás para frente"
                  className={`h-8 rounded-lg border text-[10px] font-semibold flex items-center justify-center gap-1.5 transition-colors ${clip.reverse ? 'bg-fuchsia-500/25 border-fuchsia-400/40 text-fuchsia-200' : 'bg-white/[0.05] border-white/[0.09] text-zinc-300 hover:bg-white/10'}`}
                >
                  <Rewind size={12} /> Reproduzir reverso
                </button>
                <Slider label="Ken Burns (zoom)" value={clip.kenburns} min={-0.6} max={0.6} step={0.02} onChange={v => updateClip(clip.id, { kenburns: v })} format={v => v === 0 ? 'off' : `${v > 0 ? 'in' : 'out'} ${Math.abs(Math.round(v * 100))}%`} />
                <Select label="Enquadramento" value={clip.fit} onChange={v => updateClip(clip.id, { fit: v as never })} options={[{ value: 'cover', label: 'Preencher' }, { value: 'contain', label: 'Caber' }]} />
                {clip.fit === 'contain' && (
                  <Select
                    label="Fundo das barras"
                    value={clip.backdrop ?? 'none'}
                    onChange={v => updateClip(clip.id, { backdrop: v as never })}
                    options={[{ value: 'none', label: 'Cor do projeto' }, { value: 'blur', label: 'Desfocado (blur do próprio vídeo)' }]}
                  />
                )}
                <Slider label="Brilho" value={clip.filter.brightness} min={0.3} max={2} step={0.01} onChange={v => updateFilter(clip.id, { brightness: v })} format={v => `${Math.round(v * 100)}%`} />
                <Slider label="Saturação" value={clip.filter.saturation} min={0} max={2.5} step={0.01} onChange={v => updateFilter(clip.id, { saturation: v })} format={v => `${Math.round(v * 100)}%`} />
                <Slider label="Temperatura" value={clip.filter.temperature ?? 0} min={-1} max={1} step={0.01} onChange={v => updateFilter(clip.id, { temperature: v })} format={v => v === 0 ? 'neutro' : v > 0 ? `quente ${Math.round(v * 100)}%` : `frio ${Math.round(-v * 100)}%`} />
                <Slider label="Matiz verde/magenta" value={clip.filter.tint ?? 0} min={-1} max={1} step={0.01} onChange={v => updateFilter(clip.id, { tint: v })} format={v => v === 0 ? 'neutro' : v > 0 ? `magenta ${Math.round(v * 100)}%` : `verde ${Math.round(-v * 100)}%`} />
              </Group>
              <Group title="Animação de entrada & saída">
                <Select
                  label="Animação de entrada"
                  value={clip.animIn ?? 'none'}
                  onChange={v => updateClip(clip.id, { animIn: v as never })}
                  options={MEDIA_ANIMS.map(a => ({ value: a.id, label: a.label }))}
                />
                <Select
                  label="Animação de saída"
                  value={clip.animOut ?? 'none'}
                  onChange={v => updateClip(clip.id, { animOut: v as never })}
                  options={MEDIA_ANIMS.map(a => ({ value: a.id, label: a.label }))}
                />
                <Slider
                  label="Duração da animação"
                  value={clip.animDur ?? 0.5}
                  min={0.15} max={1.5} step={0.05}
                  onChange={v => updateClip(clip.id, { animDur: v })}
                  format={v => `${v.toFixed(2)}s`}
                />
              </Group>
              <Group title="Corte & Máscara">
                <p className="text-[10px] text-zinc-500 flex items-center gap-1.5 -mt-0.5">
                  <Crop size={11} className="text-cyan-300" /> Corta bordas do vídeo sem mexer no enquadramento
                </p>
                {(['l', 'r', 't', 'b'] as const).map(side => (
                  <Slider
                    key={side}
                    label={side === 'l' ? 'Cortar esquerda' : side === 'r' ? 'Cortar direita' : side === 't' ? 'Cortar topo' : 'Cortar base'}
                    value={clip.crop?.[side] ?? 0}
                    min={0} max={0.45} step={0.01}
                    onChange={v => updateClip(clip.id, { crop: { l: clip.crop?.l ?? 0, r: clip.crop?.r ?? 0, t: clip.crop?.t ?? 0, b: clip.crop?.b ?? 0, [side]: v } })}
                    format={v => v === 0 ? '0%' : `${Math.round(v * 100)}%`}
                  />
                ))}
                <button
                  onClick={() => updateClip(clip.id, { crop: undefined })}
                  disabled={!clip.crop}
                  className="h-7 rounded-lg bg-white/[0.05] border border-white/[0.09] text-[10px] font-semibold text-zinc-300 hover:bg-white/10 disabled:opacity-40 transition-colors"
                >
                  Redefinir corte
                </button>
                <Select
                  label="Máscara de formato"
                  value={clip.mask ?? 'none'}
                  onChange={v => updateClip(clip.id, { mask: v as MaskShape })}
                  options={MASK_IDS.map(m => ({ value: m, label: MASK_LABELS[m] }))}
                />
              </Group>
              <Group title="Croma & Mesclagem">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] text-zinc-400 flex items-center gap-1.5">
                    <Palette size={12} className={clip.chroma ? 'text-emerald-300' : 'text-zinc-500'} /> Croma key (fundo verde)
                  </span>
                  <button
                    onClick={() => updateClip(clip.id, {
                      chroma: clip.chroma ? undefined : { color: '#00B140', similarity: 0.35, feather: 0.25, spill: true },
                    })}
                    className={`h-7 px-2.5 rounded-lg text-[10px] font-semibold transition-colors ${clip.chroma ? 'bg-emerald-500/20 text-emerald-300' : 'bg-white/[0.06] text-zinc-300 hover:bg-white/10'}`}
                  >
                    {clip.chroma ? 'Ativo' : 'Ativar'}
                  </button>
                </div>
                {clip.chroma && (
                  <>
                    <div className="flex gap-1.5">
                      {CHROMA_PRESETS.map(p => (
                        <button
                          key={p.color}
                          onClick={() => updateClip(clip.id, { chroma: { ...clip.chroma!, color: p.color } })}
                          title={p.label}
                          className={`flex-1 h-7 rounded-lg border text-[9px] font-bold flex items-end justify-center pb-0.5 transition-all ${clip.chroma?.color === p.color ? 'ring-2 ring-cyan-400/70 border-cyan-300/50' : 'border-white/[0.12] hover:border-white/30'}`}
                          style={{ backgroundColor: p.color, color: p.label === 'Branco' || p.label === 'Verde' ? '#111' : '#fff' }}
                        >
                          {p.label}
                        </button>
                      ))}
                    </div>
                    <Slider label="Similaridade" value={clip.chroma.similarity} min={0.05} max={1} step={0.01} onChange={v => updateClip(clip.id, { chroma: { ...clip.chroma!, similarity: v } })} format={v => `${Math.round(v * 100)}%`} />
                    <Slider label="Suavização da borda" value={clip.chroma.feather} min={0.02} max={1} step={0.01} onChange={v => updateClip(clip.id, { chroma: { ...clip.chroma!, feather: v } })} format={v => `${Math.round(v * 100)}%`} />
                    <button
                      onClick={() => updateClip(clip.id, { chroma: { ...clip.chroma!, spill: !clip.chroma!.spill } })}
                      className={`h-7 w-full rounded-lg border text-[10px] font-semibold transition-colors ${clip.chroma.spill ? 'bg-violet-500/25 border-violet-400/40 text-violet-200' : 'bg-white/[0.05] border-white/[0.09] text-zinc-300 hover:bg-white/10'}`}
                    >
                      Supressão de reflexo do fundo: {clip.chroma.spill ? 'ligada' : 'desligada'}
                    </button>
                  </>
                )}
                <div>
                  <p className="text-[11px] text-zinc-400 flex items-center gap-1.5 mb-1.5">
                    <Layers size={12} className="text-amber-300" /> Modo de mesclagem (blend)
                  </p>
                  <Select
                    label="Mistura com o que está atrás"
                    value={clip.blend ?? 'normal'}
                    onChange={v => updateClip(clip.id, { blend: v as never })}
                    options={BLEND_MODES.map(b => ({ value: b.id, label: b.label }))}
                  />
                </div>
              </Group>
            </>
          )}

          {/* AUDIO */}
          {clip.kind === 'media' && (
            <Group title="Áudio">
              <div className="flex items-center justify-between">
                <span className="text-[11px] text-zinc-400 flex items-center gap-1.5">
                  {clip.muted ? <VolumeX size={13} className="text-red-400" /> : <Volume2 size={13} className="text-emerald-400" />}
                  {clip.muted ? 'Silenciado' : 'Ativo'}
                </span>
                <button
                  onClick={() => updateClip(clip.id, { muted: !clip.muted })}
                  className={`h-7 px-2.5 rounded-lg text-[10px] font-semibold transition-colors ${clip.muted ? 'bg-red-500/15 text-red-300' : 'bg-white/[0.06] text-zinc-300 hover:bg-white/10'}`}
                >
                  {clip.muted ? 'Ativar' : 'Silenciar'}
                </button>
              </div>
              <Slider label="Volume" value={clip.volume} min={0} max={2} step={0.01} onChange={v => updateClip(clip.id, { volume: v })} format={v => `${Math.round(v * 100)}%`} />
              <Slider label="Fade in" value={clip.fadeIn} min={0} max={5} step={0.1} onChange={v => updateClip(clip.id, { fadeIn: v })} format={v => `${v.toFixed(1)}s`} />
              <Slider label="Fade out" value={clip.fadeOut} min={0} max={5} step={0.1} onChange={v => updateClip(clip.id, { fadeOut: v })} format={v => `${v.toFixed(1)}s`} />
              {track?.type !== 'audio' && asset?.audioBuffer && (
                <button
                  onClick={() => detachAudio(clip.id)}
                  title="Move o som para a trilha de áudio (o vídeo fica mudo)"
                  className="h-8 rounded-lg bg-emerald-500/15 border border-emerald-400/30 text-[10px] font-semibold text-emerald-200 hover:bg-emerald-500/25 flex items-center justify-center gap-1.5 transition-colors"
                >
                  <AudioLines size={12} /> Extrair áudio para trilha
                </button>
              )}
              {isAudioAsset && (
                <div>
                  <p className="text-[11px] text-zinc-400 flex items-center gap-1.5 mb-1.5">
                    <AudioLines size={12} className="text-fuchsia-300" /> Efeito de voz
                  </p>
                  <Select label="Transformar áudio" value={clip.voiceFx ?? 'none'} onChange={v => updateClip(clip.id, { voiceFx: v as never })} options={VOICE_FX_PRESETS.map(f => ({ value: f.id, label: `${f.emoji} ${f.name}` }))} />
                </div>
              )}
            </Group>
          )}

          {/* KEYFRAMES ◆ — every clip with a visual presence */}
          {!(clip.kind === 'media' && (asset?.kind === 'audio' || asset?.kind === 'proc-audio')) && (
            <KeyframesGroup clip={clip} />
          )}

          <p className="text-[10px] text-zinc-600 text-center pt-1">
            Dica: clique direito no clipe para mais ações
          </p>
        </div>
      )}
    </aside>
  )
}

/** Tiny inline preview of a speed-ramp curve (dots = control points). */
function CurveSpark({ points }: { points: number[] }) {
  const w = 220
  const h = 40
  const max = Math.max(4, ...points)
  const n = points.length - 1
  const px = (i: number) => (i / n) * (w - 8) + 4
  const py = (v: number) => h - 4 - (v / max) * (h - 10)
  const path = points.map((v, i) => `${px(i).toFixed(1)},${py(v).toFixed(1)}`).join(' ')
  return (
    <svg width={w} height={h} className="mt-1 rounded-lg bg-black/30 border border-white/[0.06]" aria-hidden="true">
      <line x1="4" y1={h - 4} x2={w - 4} y2={h - 4} stroke="rgba(255,255,255,0.12)" strokeWidth="1" />
      <polyline points={path} fill="none" stroke="#e879f9" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      {points.map((v, i) => <circle key={i} cx={px(i)} cy={py(v)} r="2.5" fill="#22d3ee" />)}
    </svg>
  )
}

function ProjectPanel({ project, setProject }: {
  project: { name: string; aspectId: string; fps: number; bgColor: string }
  setProject: (p: Partial<{ name: string; aspectId: string; fps: number; bgColor: string }>) => void
}) {
  return (
    <div className="p-4 space-y-4">
      <div className="rounded-2xl bg-gradient-to-br from-violet-600/15 to-cyan-500/10 border border-white/[0.08] p-4">
        <p className="text-sm font-bold text-zinc-100 mb-1">Nada selecionado</p>
        <p className="text-[11px] text-zinc-400 leading-relaxed">
          Selecione um clipe na timeline para editar suas propriedades — ou adicione mídia, texto e efeitos pelo painel esquerdo.
        </p>
      </div>

      <div className="space-y-3">
        <h4 className="text-[10px] font-bold tracking-[0.16em] text-zinc-500 uppercase flex items-center gap-2">
          Projeto <span className="flex-1 h-px bg-white/[0.06]" />
        </h4>
        <label className="block">
          <span className="block text-[11px] text-zinc-400 mb-1">Formato</span>
          <select
            value={project.aspectId}
            onChange={e => setProject({ aspectId: e.target.value })}
            className="w-full h-9 px-2 rounded-lg bg-white/[0.05] border border-white/[0.09] text-xs outline-none focus:border-violet-400/60 [&>option]:bg-zinc-900"
          >
            <option value="9:16">9:16 — Reels / TikTok / Shorts</option>
            <option value="16:9">16:9 — YouTube</option>
            <option value="1:1">1:1 — Feed quadrado</option>
            <option value="4:5">4:5 — Instagram</option>
          </select>
        </label>
        <label className="block">
          <span className="block text-[11px] text-zinc-400 mb-1">FPS de exportação</span>
          <select
            value={project.fps}
            onChange={e => setProject({ fps: parseInt(e.target.value) })}
            className="w-full h-9 px-2 rounded-lg bg-white/[0.05] border border-white/[0.09] text-xs outline-none focus:border-violet-400/60 [&>option]:bg-zinc-900"
          >
            <option value="24">24 fps — cinema</option>
            <option value="30">30 fps — padrão</option>
            <option value="60">60 fps — ultra fluido</option>
          </select>
        </label>
        <div className="flex items-center justify-between">
          <span className="text-[11px] text-zinc-400">Cor de fundo</span>
          <input
            type="color" value={project.bgColor}
            onChange={e => setProject({ bgColor: e.target.value })}
            className="w-8 h-8 rounded-lg bg-transparent cursor-pointer border border-white/10"
            aria-label="Cor de fundo"
          />
        </div>
      </div>

      <div className="space-y-2.5">
        {[
          ['⌨️', 'Espaço reproduz · S divide · Del apaga'],
          ['🖱️', 'Arraste clipes e alças para mover/cortar'],
          ['🎨', 'Texto e elementos: arraste no preview'],
          ['💾', 'Salvamento automático a cada mudança'],
          ['⚡', 'Modelos virais prontos na aba Modelos'],
        ].map(([icon, text]) => (
          <div key={text} className="flex items-start gap-2.5 text-[11px] text-zinc-400 bg-white/[0.03] border border-white/[0.06] rounded-xl px-3 py-2.5">
            <span>{icon}</span>
            <span>{text}</span>
          </div>
        ))}
      </div>
    </div>
  )
}

function Group({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="space-y-2.5">
      <h4 className="text-[10px] font-bold tracking-[0.16em] text-zinc-500 uppercase flex items-center gap-2">
        {title}
        <span className="flex-1 h-px bg-white/[0.06]" />
      </h4>
      {children}
    </div>
  )
}

function Slider({ label, value, min, max, step, onChange, format }: {
  label: string; value: number; min: number; max: number; step: number; onChange: (v: number) => void; format?: (v: number) => string
}) {
  return (
    <div>
      <div className="flex justify-between text-[11px] mb-1">
        <span className="text-zinc-400">{label}</span>
        <span className="text-zinc-300 tabular-nums font-medium">{format ? format(value) : value.toFixed(2)}</span>
      </div>
      <input type="range" min={min} max={max} step={step} value={value} onChange={e => onChange(parseFloat(e.target.value))} className="vc-range w-full" aria-label={label} />
    </div>
  )
}

function Select({ label, value, onChange, options }: {
  label: string; value: string; onChange: (v: string) => void; options: { value: string; label: string }[]
}) {
  return (
    <label className="block">
      <span className="block text-[11px] text-zinc-400 mb-1">{label}</span>
      <select
        value={value}
        onChange={e => onChange(e.target.value)}
        className="w-full h-9 px-2 rounded-lg bg-white/[0.05] border border-white/[0.09] text-xs outline-none focus:border-violet-400/60 [&>option]:bg-zinc-900"
      >
        {options.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
    </label>
  )
}

function ColorRow({ label, value, onChange, allowTransparent }: { label: string; value: string; onChange: (v: string) => void; allowTransparent?: boolean }) {
  return (
    <div className="flex items-center justify-between">
      <span className="text-[11px] text-zinc-400">{label}</span>
      <div className="flex items-center gap-1.5">
        {allowTransparent && (
          <button
            onClick={() => onChange('transparent')}
            className={`h-7 px-2 rounded-lg text-[9px] font-semibold ${value === 'transparent' ? 'bg-violet-500/25 text-violet-200' : 'bg-white/[0.06] text-zinc-400'}`}
          >
            none
          </button>
        )}
        <input
          type="color"
          value={value === 'transparent' ? '#000000' : value}
          onChange={e => onChange(e.target.value)}
          className="w-8 h-8 rounded-lg bg-transparent cursor-pointer border border-white/10"
          aria-label={label}
        />
      </div>
    </div>
  )
}

// ---------- keyframes ◆ ----------

const KF_PROPS: { id: KfProp; label: string; min: number; max: number; step: number; neutral: number; fmt: (v: number) => string }[] = [
  { id: 'scale', label: 'Escala', min: 0.05, max: 3, step: 0.01, neutral: 1, fmt: v => `${v.toFixed(2)}×` },
  { id: 'x', label: 'Posição X', min: -1, max: 1, step: 0.01, neutral: 0, fmt: v => `${v >= 0 ? '+' : ''}${v.toFixed(2)}` },
  { id: 'y', label: 'Posição Y', min: -1, max: 1, step: 0.01, neutral: 0, fmt: v => `${v >= 0 ? '+' : ''}${v.toFixed(2)}` },
  { id: 'rotation', label: 'Rotação', min: -180, max: 180, step: 1, neutral: 0, fmt: v => `${v > 0 ? '+' : ''}${Math.round(v)}°` },
  { id: 'opacity', label: 'Opacidade', min: 0, max: 1, step: 0.01, neutral: 1, fmt: v => `${Math.round(v * 100)}%` },
]

/** Playhead time for readouts: clock events on seek + light rAF while playing. */
function usePlayheadTime(): number {
  const [t, setT] = useState(player.time)
  useEffect(() => {
    let raf = 0
    let last = player.time
    const unsub = player.subscribe(() => { last = player.time; setT(player.time) })
    const loop = () => {
      if (Math.abs(player.time - last) > 0.02) { last = player.time; setT(player.time) }
      raf = requestAnimationFrame(loop)
    }
    raf = requestAnimationFrame(loop)
    return () => { cancelAnimationFrame(raf); unsub() }
  }, [])
  return t
}

/**
 * CapCut-style keyframe editor: per property — value slider + ◆ button that
 * commits the value at the playhead, chips for existing diamonds (click =
 * seek, ✕ = remove). When the playhead sits on a diamond, the slider edits
 * that diamond live. Values are in KEYFRAME UNITS (see KfProp docs).
 */
function KeyframesGroup({ clip }: { clip: Clip }) {
  const addKeyframe = useEditor(s => s.addKeyframe)
  const updateKeyframe = useEditor(s => s.updateKeyframe)
  const removeKeyframe = useEditor(s => s.removeKeyframe)
  const clearKeyframes = useEditor(s => s.clearKeyframes)
  const time = usePlayheadTime()
  const [draft, setDraft] = useState<Partial<Record<KfProp, number>>>({})

  const inClip = time >= clip.start - 1e-6 && time <= clip.start + clip.duration + 1e-6
  const p = clamp((time - clip.start) / Math.max(0.001, clip.duration), 0, 1)
  const hasAny = !!(clip.kf && (['scale', 'x', 'y', 'rotation', 'opacity'] as const).some(k => clip.kf?.[k]?.length))

  return (
    <Group title={`Keyframes ◆${hasAny ? ' · animado' : ''}`}>
      <p className="text-[10px] text-zinc-500 leading-relaxed -mt-0.5">
        Mova o playhead, ajuste o valor e toque no ◆ para marcar o momento — o VortexCut anima entre os pontos.
      </p>
      {KF_PROPS.map(prop => {
        const list = clip.kf?.[prop.id] ?? []
        const active = inClip ? list.findIndex(k => Math.abs(k.t - p) < 0.008) : -1
        const sliderVal = active >= 0 ? list[active].v : (draft[prop.id] ?? prop.neutral)
        const live = inClip ? evalKeyframes(list, p) : null
        return (
          <div key={prop.id} className="rounded-xl bg-white/[0.03] border border-white/[0.06] p-2 space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="text-[11px] text-zinc-300 font-medium flex items-center gap-1.5">
                <Diamond size={11} className={list.length ? 'text-cyan-300 fill-cyan-300/40' : 'text-zinc-600'} />
                {prop.label}
              </span>
              <span className={`text-[10px] tabular-nums ${live !== null ? 'text-cyan-200' : 'text-zinc-500'}`}>
                {live !== null ? `agora ${prop.fmt(live)}` : 'estático'}
              </span>
            </div>
            <div className="flex items-center gap-1.5">
              <input
                type="range" min={prop.min} max={prop.max} step={prop.step} value={sliderVal}
                onChange={e => {
                  const v = parseFloat(e.target.value)
                  if (active >= 0) updateKeyframe(clip.id, prop.id, active, { v })
                  else setDraft(d => ({ ...d, [prop.id]: v }))
                }}
                className="vc-range flex-1"
                aria-label={`Keyframe ${prop.label}`}
              />
              <button
                onClick={() => addKeyframe(clip.id, prop.id, sliderVal)}
                disabled={!inClip}
                title="Marcar ◆ neste momento com o valor do slider"
                className={`w-7 h-7 shrink-0 rounded-lg border flex items-center justify-center transition-colors disabled:opacity-30 ${
                  active >= 0
                    ? 'bg-cyan-500/25 border-cyan-400/50 text-cyan-200'
                    : 'bg-white/[0.06] border-white/[0.1] text-zinc-300 hover:bg-white/[0.12]'
                }`}
                aria-label={`Adicionar keyframe de ${prop.label} no playhead`}
              >
                <Diamond size={12} />
              </button>
            </div>
            {list.length > 0 && (
              <div className="flex flex-wrap gap-1 pt-0.5">
                {list.map((k, i) => (
                  <span
                    key={i}
                    role="button"
                    tabIndex={0}
                    onClick={() => player.seek(clip.start + k.t * clip.duration)}
                    onKeyDown={e => { if (e.key === 'Enter') player.seek(clip.start + k.t * clip.duration) }}
                    title={`Ir para ${Math.round(k.t * 100)}% do clipe`}
                    className={`inline-flex items-center gap-1 h-6 px-1.5 rounded-md text-[9px] tabular-nums cursor-pointer border transition-colors ${
                      i === active ? 'bg-cyan-500/20 border-cyan-400/40 text-cyan-100' : 'bg-white/[0.05] border-white/[0.09] text-zinc-400 hover:bg-white/10'
                    }`}
                  >
                    ◆ {Math.round(k.t * 100)}% · {prop.fmt(k.v)}
                    <button
                      onClick={e => { e.stopPropagation(); removeKeyframe(clip.id, prop.id, i) }}
                      className="text-zinc-500 hover:text-red-300"
                      aria-label={`Remover keyframe ${Math.round(k.t * 100)}% de ${prop.label}`}
                    >
                      ✕
                    </button>
                  </span>
                ))}
                <button
                  onClick={() => clearKeyframes(clip.id, prop.id)}
                  className="inline-flex items-center gap-1 h-6 px-1.5 rounded-md text-[9px] font-semibold bg-white/[0.05] border border-white/[0.09] text-zinc-400 hover:bg-red-500/15 hover:text-red-300 transition-colors"
                >
                  <Trash2 size={9} /> limpar
                </button>
              </div>
            )}
          </div>
        )
      })}
    </Group>
  )
}
