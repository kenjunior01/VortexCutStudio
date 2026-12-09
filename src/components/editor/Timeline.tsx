'use client'

// VortexCut Studio — multi-track timeline with drag, trim, split, snap, context menu
import { useEffect, useLayoutEffect, useRef, useState, useCallback } from 'react'
import {
  Scissors, Trash2, Copy, ZoomIn, ZoomOut, Magnet, Plus, Eye, EyeOff,
  Volume2, VolumeX, Lock, Unlock, Music2, Type, Film, Layers, Sparkles, Bookmark, Flag, CheckSquare,
} from 'lucide-react'
import { useEditor } from '@/lib/editor/store'
import { player } from '@/lib/editor/player'
import { TRACK_COLORS, clipEnd, formatTime } from '@/lib/editor/utils'
import type { Clip, Track } from '@/lib/editor/types'

const TRACK_H = { video: 62, overlay: 54, text: 44, audio: 48 } as Record<string, number>

export default function Timeline() {
  const tracks = useEditor(s => s.tracks)
  const clips = useEditor(s => s.clips)
  const assets = useEditor(s => s.assets)
  const zoom = useEditor(s => s.zoom)
  const setZoom = useEditor(s => s.setZoom)
  const snap = useEditor(s => s.snap)
  const toggleSnap = useEditor(s => s.toggleSnap)
  const selectedClipId = useEditor(s => s.selectedClipId)
  const selectedIds = useEditor(s => s.selectedIds)
  const select = useEditor(s => s.select)
  const selectMulti = useEditor(s => s.selectMulti)
  const selectAll = useEditor(s => s.selectAll)
  const rippleDelete = useEditor(s => s.rippleDelete)
  const splitAtPlayhead = useEditor(s => s.splitAtPlayhead)
  const splitByScenes = useEditor(s => s.splitByScenes)
  const markers = useEditor(s => s.markers)
  const addMarkerAt = useEditor(s => s.addMarkerAt)
  const removeMarker = useEditor(s => s.removeMarker)
  const clearMarkers = useEditor(s => s.clearMarkers)
  const deleteSelected = useEditor(s => s.deleteSelected)
  const duplicateSelected = useEditor(s => s.duplicateSelected)
  const addTrack = useEditor(s => s.addTrack)
  const toggleTrackFlag = useEditor(s => s.toggleTrackFlag)
  const moveClip = useEditor(s => s.moveClip)
  const trimClip = useEditor(s => s.trimClip)
  const snapshot = useEditor(s => s.snapshot)
  const updateClip = useEditor(s => s.updateClip)

  const scrollRef = useRef<HTMLDivElement>(null)
  const lanesRef = useRef<HTMLDivElement>(null)
  const [menu, setMenu] = useState<{ x: number; y: number; clipId: string } | null>(null)

  // ctrl/cmd + wheel zoom anchored on the cursor (CapCut-style)
  const anchor = useRef<{ t: number; x: number } | null>(null)
  useEffect(() => {
    const el = scrollRef.current
    if (!el) return
    const onWheel = (e: WheelEvent) => {
      if (!e.ctrlKey && !e.metaKey) return
      e.preventDefault()
      const lanes = lanesRef.current
      if (!lanes) return
      const st = useEditor.getState()
      const laneLeft = lanes.getBoundingClientRect().left
      anchor.current = { t: Math.max(0, (e.clientX - laneLeft) / st.zoom), x: e.clientX - el.getBoundingClientRect().left }
      st.setZoom(st.zoom * (e.deltaY < 0 ? 1.18 : 1 / 1.18))
    }
    el.addEventListener('wheel', onWheel, { passive: false })
    return () => el.removeEventListener('wheel', onWheel)
  }, [])
  useLayoutEffect(() => {
    if (!anchor.current) return
    const { t, x } = anchor.current
    anchor.current = null
    if (scrollRef.current) scrollRef.current.scrollLeft = Math.max(0, t * zoom - x)
  }, [zoom])

  const duration = clips.reduce((m, c) => Math.max(m, c.start + c.duration), 0)
  const contentW = Math.max((duration + 12) * zoom, 600)

  // close context menu on outside click
  useEffect(() => {
    const close = () => setMenu(null)
    window.addEventListener('pointerdown', close)
    return () => window.removeEventListener('pointerdown', close)
  }, [])

  // ---- playhead (rAF loop for 60fps smoothness) ----
  const playheadRef = useRef<HTMLDivElement>(null)
  const rulerHeadRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    let raf = 0
    const update = () => {
      raf = requestAnimationFrame(update)
      const x = player.time * zoom
      if (playheadRef.current) playheadRef.current.style.left = `${x}px`
      if (rulerHeadRef.current) rulerHeadRef.current.style.left = `${x}px`
    }
    raf = requestAnimationFrame(update)
    return () => cancelAnimationFrame(raf)
  }, [zoom])

  const timeFromClientX = useCallback((clientX: number): number => {
    const rect = lanesRef.current?.getBoundingClientRect()
    if (!rect) return 0
    return Math.max(0, (clientX - rect.left) / zoom)
  }, [zoom])

  const snapTime = useCallback((t: number, ignoreClipId?: string): number => {
    if (!snap) return Math.max(0, Math.round(t * 100) / 100)
    const threshold = 10 / zoom // 10px
    const candidates: number[] = [0, player.time, Math.round(t)]
    for (const c of clips) {
      if (c.id === ignoreClipId) continue
      candidates.push(c.start, clipEnd(c))
    }
    let best = t
    let bestD = threshold
    for (const c of candidates) {
      const d = Math.abs(c - t)
      if (d < bestD) { bestD = d; best = c }
    }
    return Math.max(0, Math.round(best * 100) / 100)
  }, [snap, clips, zoom])

  // ---- ruler seeking ----
  const rulerDragging = useRef(false)
  const onRulerDown = (e: React.PointerEvent) => {
    rulerDragging.current = true
    // capture can throw for synthetic/inactive pointers — dragging still works
    // because pointermove lands on the ruler (or moves under it)
    try { (e.target as HTMLElement).setPointerCapture(e.pointerId) } catch { /* noop */ }
    player.seek(timeFromClientX(e.clientX))
  }
  const onRulerMove = (e: React.PointerEvent) => {
    if (rulerDragging.current) player.seek(timeFromClientX(e.clientX))
  }
  const onRulerUp = () => { rulerDragging.current = false }

  // tick step
  const tickStep = zoom > 180 ? 0.5 : zoom > 90 ? 1 : zoom > 45 ? 2 : zoom > 22 ? 5 : zoom > 11 ? 10 : 30

  return (
    <section className="h-[292px] shrink-0 border-t border-white/[0.06] bg-[#0b0b12]/95 backdrop-blur-xl flex flex-col" aria-label="Timeline">
      {/* toolbar */}
      <div className="h-11 shrink-0 flex items-center gap-1.5 px-3 border-b border-white/[0.05]">
        <ToolBtn onClick={splitAtPlayhead} title="Dividir no cursor (S)"><Scissors size={15} /></ToolBtn>
        <ToolBtn onClick={() => addMarkerAt(player.time)} title="Marcador no cursor (M)"><Bookmark size={15} /></ToolBtn>
        {markers.length > 0 && (
          <ToolBtn onClick={clearMarkers} title="Limpar marcadores" danger><Flag size={15} /></ToolBtn>
        )}
        <ToolBtn onClick={duplicateSelected} title="Duplicar seleção (Ctrl+D)" disabled={!selectedIds.length}><Copy size={15} /></ToolBtn>
        <ToolBtn onClick={deleteSelected} title={selectedIds.length > 1 ? `Excluir ${selectedIds.length} clipes (Del)` : 'Excluir (Del)'} disabled={!selectedIds.length} danger><Trash2 size={15} /></ToolBtn>
        {selectedIds.length > 1 && (
          <span className="h-6 px-2 rounded-full bg-fuchsia-500/15 border border-fuchsia-400/30 text-[10px] font-bold text-fuchsia-300 flex items-center gap-1 tabular-nums">
            <CheckSquare size={11} /> {selectedIds.length}
          </span>
        )}
        <div className="w-px h-5 bg-white/10 mx-1.5" />
        <ToolBtn onClick={toggleSnap} title="Snap magnético" active={snap}><Magnet size={15} /></ToolBtn>
        <div className="w-px h-5 bg-white/10 mx-1.5" />
        <ToolBtn onClick={() => setZoom(zoom / 1.3)} title="Menos zoom"><ZoomOut size={15} /></ToolBtn>
        <span className="text-[10px] text-zinc-500 tabular-nums w-10 text-center">{Math.round(zoom)}px/s</span>
        <ToolBtn onClick={() => setZoom(zoom * 1.3)} title="Mais zoom"><ZoomIn size={15} /></ToolBtn>
        <div className="flex-1" />
        <button onClick={() => addTrack('video')} className="h-7 px-2.5 rounded-lg text-[10.5px] font-medium text-zinc-400 hover:text-white hover:bg-white/[0.07] flex items-center gap-1 transition-colors">
          <Film size={12} /> trilha vídeo
        </button>
        <button onClick={() => addTrack('audio')} className="h-7 px-2.5 rounded-lg text-[10.5px] font-medium text-zinc-400 hover:text-white hover:bg-white/[0.07] flex items-center gap-1 transition-colors">
          <Music2 size={12} /> trilha áudio
        </button>
      </div>

      {/* body */}
      <div className="flex-1 flex min-h-0">
        {/* headers */}
        <div className="w-[148px] shrink-0 border-r border-white/[0.06] flex flex-col bg-[#0d0d15]">
          <div className="h-7 shrink-0 border-b border-white/[0.05] flex items-center px-2.5">
            <span className="text-[9px] font-bold tracking-[0.14em] text-zinc-600 uppercase">Trilhas</span>
          </div>
          <div className="flex-1 overflow-hidden">
            {tracks.map(track => (
              <TrackHeader
                key={track.id}
                track={track}
                height={TRACK_H[track.type] ?? 48}
                onToggle={flag => toggleTrackFlag(track.id, flag)}
              />
            ))}
          </div>
        </div>

        {/* scrollable lanes */}
        <div ref={scrollRef} className="flex-1 overflow-x-auto overflow-y-hidden vc-scroll-thin relative">
          <div className="relative min-w-full">
            {/* ruler */}
            <div
              className="h-7 sticky top-0 z-20 bg-[#0d0d15]/95 backdrop-blur border-b border-white/[0.05] cursor-ew-resize select-none"
              style={{ width: contentW, minWidth: '100%' }}
              onPointerDown={onRulerDown}
              onPointerMove={onRulerMove}
              onPointerUp={onRulerUp}
            >
              <div ref={rulerHeadRef} className="absolute top-0 bottom-0 w-[2px] bg-gradient-to-b from-violet-400 to-fuchsia-500 z-10 pointer-events-none" style={{ left: 0 }} />
              <div className="absolute inset-y-0 left-0 right-0">
                {Array.from({ length: Math.ceil(contentW / (tickStep * zoom)) + 1 }).map((_, i) => {
                  const t = i * tickStep
                  return (
                    <div key={i} className="absolute top-0 bottom-0 border-l border-white/[0.07] flex items-start" style={{ left: t * zoom }}>
                      <span className="text-[9px] text-zinc-500 tabular-nums ml-1 mt-0.5">{formatTime(t).replace('.', ':')}</span>
                    </div>
                  )
                })}
              </div>
              {/* markers (CapCut-style flags): click = seek, double-click = remove */}
              {markers.map(m => (
                <button
                  key={m.id}
                  title={`Marcador ${formatTime(m.t).replace('.', ':')} — duplo clique remove`}
                  className="absolute top-0 z-20 -translate-x-1/2"
                  style={{ left: m.t * zoom }}
                  onClick={e => { e.stopPropagation(); player.seek(m.t) }}
                  onDoubleClick={e => { e.stopPropagation(); removeMarker(m.id) }}
                  onPointerDown={e => e.stopPropagation()}
                >
                  <svg width="14" height="20" viewBox="0 0 14 20" aria-hidden>
                    <line x1="7" y1="8" x2="7" y2="20" stroke={m.color} strokeWidth="1.6" />
                    <path d="M1 1 H13 L10.5 7.5 H3.5 Z" fill={m.color} />
                  </svg>
                </button>
              ))}
            </div>

            {/* lanes */}
            <div ref={lanesRef} className="relative vc-lanes" style={{ width: contentW, minWidth: '100%' }}>
              {/* playhead over lanes */}
              <div
                ref={playheadRef}
                className="absolute top-0 bottom-0 w-[2px] bg-gradient-to-b from-violet-400 via-fuchsia-500 to-fuchsia-400 z-30 pointer-events-none"
                style={{ left: 0, boxShadow: '0 0 8px rgba(217,70,239,0.6)' }}
              >
                <div className="absolute -top-0 -left-[5px] w-3 h-3 rotate-45 bg-fuchsia-500 rounded-[2px]" />
              </div>

              {tracks.map(track => (
                <TrackLane
                  key={track.id}
                  track={track}
                  height={TRACK_H[track.type] ?? 48}
                  zoom={zoom}
                  width={contentW}
                  selectedClipId={selectedClipId}
                  selectedIds={selectedIds}
                  select={select}
                  selectMulti={selectMulti}
                  snapshot={snapshot}
                  moveClip={moveClip}
                  trimClip={trimClip}
                  snapTime={snapTime}
                  updateClip={updateClip}
                  timeFromClientX={timeFromClientX}
                  onContext={(x, y, clipId) => setMenu({ x, y, clipId })}
                />
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* context menu */}
      {menu && <ContextMenu {...menu} onClose={() => setMenu(null)} />}
    </section>
  )
}

// ---------------- Track header ----------------
function TrackHeader({ track, height, onToggle }: { track: Track; height: number; onToggle: (f: 'muted' | 'locked' | 'hidden') => void }) {
  const icon = track.type === 'video' ? <Film size={12} />
    : track.type === 'overlay' ? <Layers size={12} />
    : track.type === 'text' ? <Type size={12} />
    : <Music2 size={12} />
  const color = TRACK_COLORS[track.type]
  return (
    <div className="flex items-center gap-2 px-2.5 border-b border-white/[0.04] bg-[#0d0d15]" style={{ height }}>
      <span className="w-6 h-6 rounded-lg flex items-center justify-center shrink-0" style={{ background: `${color}1f`, color }}>
        {icon}
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-[11px] font-semibold text-zinc-300 truncate">{track.name}</p>
      </div>
      <div className="flex flex-col gap-[3px]">
        {track.type !== 'audio' && (
          <button onClick={() => onToggle('hidden')} className="text-zinc-600 hover:text-white transition-colors" title="Ocultar/Mostrar">
            {track.hidden ? <EyeOff size={11} /> : <Eye size={11} className="text-zinc-400" />}
          </button>
        )}
        <button onClick={() => onToggle('muted')} className="text-zinc-600 hover:text-white transition-colors" title="Mudo">
          {track.muted ? <VolumeX size={11} className="text-red-400" /> : <Volume2 size={11} className="text-zinc-400" />}
        </button>
        <button onClick={() => onToggle('locked')} className="text-zinc-600 hover:text-white transition-colors" title="Bloquear">
          {track.locked ? <Lock size={11} className="text-amber-400" /> : <Unlock size={11} className="text-zinc-400" />}
        </button>
      </div>
    </div>
  )
}

// ---------------- Track lane ----------------
interface LaneProps {
  track: Track
  height: number
  zoom: number
  width: number
  selectedClipId: string | null
  selectedIds: string[]
  select: (id: string | null) => void
  selectMulti: (id: string) => void
  snapshot: () => void
  moveClip: (id: string, start: number, trackId?: string) => void
  trimClip: (id: string, edge: 'left' | 'right', time: number) => void
  snapTime: (t: number, ignore?: string) => number
  updateClip: (id: string, patch: Partial<Clip>) => void
  timeFromClientX: (x: number) => number
  onContext: (x: number, y: number, clipId: string) => void
}

function TrackLane(p: LaneProps) {
  const { track, height, zoom, width } = p
  const laneClips = useEditor(s => s.clips).filter(c => c.trackId === track.id)
  const bg =
    track.type === 'video' ? 'bg-violet-950/20' :
    track.type === 'overlay' ? 'bg-cyan-950/15' :
    track.type === 'text' ? 'bg-amber-950/15' : 'bg-emerald-950/15'

  return (
    <div
      data-lane={track.id}
      className={`relative border-b border-white/[0.04] ${bg} ${track.locked ? 'opacity-60' : ''}`}
      style={{ height }}
    >
      {laneClips.map(clip => (
        <TimelineClip key={clip.id} clip={clip} laneHeight={height} {...p} />
      ))}
      {/* grid lines */}
      {Array.from({ length: Math.floor(width / (zoom * 5)) + 1 }).map((_, i) => (
        <div key={i} className="absolute top-0 bottom-0 w-px bg-white/[0.03] pointer-events-none" style={{ left: i * zoom * 5 }} />
      ))}
      {laneClips.length === 0 && (
        <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
          <span className="text-[9.5px] text-zinc-700">{track.type === 'audio' ? 'arraste uma trilha musical aqui' : ''}</span>
        </div>
      )}
    </div>
  )
}

// ---------------- Clip ----------------
function TimelineClip({ clip, laneHeight, zoom, selectedClipId, selectedIds, select, selectMulti, snapshot, moveClip, trimClip, snapTime, onContext, track }: { clip: Clip } & LaneProps & { laneHeight: number }) {
  const assets = useEditor(s => s.assets)
  const asset = clip.assetId ? assets[clip.assetId] : undefined
  const isPrimary = selectedClipId === clip.id
  const isMember = selectedIds.includes(clip.id)
  const color = TRACK_COLORS[track.type]
  const drag = useRef<{
    mode: 'move' | 'trimL' | 'trimR'; startX: number; origStart: number; origDur: number; moved: boolean; origTrackId: string
    /** batch move: original start of every selected clip (CapCut group drag) */
    group: { id: string; start: number }[]
  } | null>(null)
  const laneRef = useRef<HTMLDivElement>(null)

  const widthPx = Math.max(10, clip.duration * zoom)

  const onPointerDown = (e: React.PointerEvent, mode: 'move' | 'trimL' | 'trimR') => {
    e.stopPropagation()
    if (track.locked) return
    if (mode === 'move' && (e.shiftKey || e.ctrlKey || e.metaKey)) {
      selectMulti(clip.id)
      if (!useEditor.getState().selectedIds.includes(clip.id)) return // toggled OFF — nothing to drag
    } else if (!selectedIds.includes(clip.id)) {
      select(clip.id)
    }
    snapshot()
    const group = mode === 'move'
      ? useEditor.getState().selectedIds
        .map(id => useEditor.getState().clips.find(c => c.id === id))
        .filter((c): c is Clip => !!c && !useEditor.getState().tracks.find(t => t.id === c.trackId)?.locked)
        .map(c => ({ id: c.id, start: c.start }))
      : []
    drag.current = { mode, startX: e.clientX, origStart: clip.start, origDur: clip.duration, moved: false, origTrackId: track.id, group }
    try { (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId) } catch { /* synthetic/inactive pointer — drag still tracks via move on the clip */ }
  }

  const onPointerMove = (e: React.PointerEvent) => {
    const d = drag.current
    if (!d) return
    const dt = (e.clientX - d.startX) / zoom
    if (Math.abs(e.clientX - d.startX) > 3) d.moved = true
    if (d.mode === 'move') {
      const newStart = snapTime(d.origStart + dt, clip.id)
      // determine target track by pointer Y
      const lane = laneRef.current?.closest('.vc-lanes') as HTMLElement | null
      let targetTrackId: string | undefined
      const rows = lane?.querySelectorAll('[data-lane]') as NodeListOf<HTMLElement> | undefined
      if (rows) {
        for (const row of Array.from(rows)) {
          const r = row.getBoundingClientRect()
          if (e.clientY >= r.top && e.clientY <= r.bottom) {
            targetTrackId = row.getAttribute('data-lane') ?? undefined
            break
          }
        }
      }
      // snapped delta keeps the whole selection rigid as one block
      const delta = newStart - d.origStart
      for (const g of d.group) {
        if (g.id === clip.id) moveClip(g.id, newStart, targetTrackId)
        else moveClip(g.id, Math.max(0, Math.round((g.start + delta) * 100) / 100))
      }
    } else if (d.mode === 'trimL') {
      const t = snapTime(d.origStart + dt, clip.id)
      trimClip(clip.id, 'left', t)
    } else {
      const t = snapTime(d.origStart + d.origDur + dt, clip.id)
      trimClip(clip.id, 'right', t)
    }
  }

  const onPointerUp = () => { drag.current = null }

  const isAudioClip = asset && (asset.kind === 'audio' || asset.kind === 'proc-audio')

  return (
    <div
      ref={laneRef}
      onPointerDown={e => onPointerDown(e, 'move')}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onContextMenu={e => {
        e.preventDefault()
        if (!selectedIds.includes(clip.id)) select(clip.id) // keep a multi-selection intact on right-click
        onContext(e.clientX, e.clientY, clip.id)
      }}
      className={`group absolute top-[3px] bottom-[3px] rounded-lg overflow-hidden cursor-grab active:cursor-grabbing transition-shadow ${
        isPrimary
          ? 'ring-2 ring-fuchsia-400 z-20 shadow-lg shadow-fuchsia-500/20'
          : isMember
            ? 'ring-2 ring-violet-400/70 z-20 shadow-md shadow-violet-500/20'
            : 'ring-1 ring-white/[0.09] hover:ring-white/25 z-10'
      }`}
      style={{
        left: clip.start * zoom,
        width: widthPx,
        background: isAudioClip
          ? 'linear-gradient(180deg, rgba(16,185,129,0.32), rgba(6,90,60,0.42))'
          : clip.kind === 'text'
            ? 'linear-gradient(180deg, rgba(245,158,11,0.34), rgba(180,83,9,0.42))'
            : clip.kind === 'element'
              ? 'linear-gradient(180deg, rgba(34,211,238,0.3), rgba(14,116,144,0.4))'
              : 'linear-gradient(180deg, rgba(139,92,246,0.38), rgba(91,33,182,0.5))',
      }}
    >
      {/* thumbnail strip for media */}
      {clip.kind === 'media' && !isAudioClip && asset?.thumbnail && widthPx > 46 && (
        <div className="absolute inset-y-0 left-0 right-0 opacity-60 group-hover:opacity-80 transition-opacity"
          style={{ backgroundImage: `url(${asset.thumbnail})`, backgroundSize: 'auto 100%', backgroundRepeat: 'repeat-x' }}
        />
      )}
      {clip.kind === 'media' && !isAudioClip && !asset?.thumbnail && widthPx > 46 && (
        <div className="absolute inset-0 opacity-20" style={{ background: `repeating-linear-gradient(90deg, ${color}44 0 12px, transparent 12px 24px)` }} />
      )}

      {/* audio waveform */}
      {isAudioClip && asset?.waveform && widthPx > 24 && (
        <Waveform peaks={asset.waveform} color="#34d399" width={widthPx} height={laneHeight - 6} duration={clip.duration} clipDur={clip.duration} />
      )}

      {/* label */}
      <div className="absolute inset-x-0 top-0 px-1.5 py-1 flex items-center gap-1 bg-gradient-to-b from-black/55 to-transparent pointer-events-none">
        {clip.kind === 'text' && <Type size={9} className="text-amber-300 shrink-0" />}
        {clip.kind === 'element' && <Sparkles size={9} className="text-cyan-300 shrink-0" />}
        {isAudioClip && <Music2 size={9} className="text-emerald-300 shrink-0" />}
        <span className="text-[9.5px] font-semibold text-white/90 truncate drop-shadow">{clip.name}</span>
        {Object.values(clip.kf ?? {}).some(l => l?.length) && (
          <span className="ml-auto flex items-center shrink-0 text-[9px] text-cyan-200 bg-black/55 rounded px-1 leading-[14px]" title="Possui keyframes ◆ (animação de propriedades)">◆</span>
        )}
        {clip.muted && <VolumeX size={9} className="text-red-400 shrink-0 ml-auto" />}
      </div>

      {/* transition badge */}
      {clip.transition.type !== 'none' && (
        <div className="absolute top-1 left-1 w-5 h-5 rounded-md bg-black/60 backdrop-blur flex items-center justify-center pointer-events-none" title={`Transição: ${clip.transition.type}`}>
          <span className="text-[8px] text-fuchsia-300">⇋</span>
        </div>
      )}

      {/* trim handles */}
      <div
        onPointerDown={e => onPointerDown(e, 'trimL')}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        className="absolute left-0 inset-y-0 w-[7px] cursor-w-resize bg-white/0 hover:bg-white/25 transition-colors z-10"
      />
      <div
        onPointerDown={e => onPointerDown(e, 'trimR')}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        className="absolute right-0 inset-y-0 w-[7px] cursor-e-resize bg-white/0 hover:bg-white/25 transition-colors z-10"
      />
    </div>
  )
}

function Waveform({ peaks, color, width, height, duration }: { peaks: number[]; color: string; width: number; height: number; duration: number; clipDur: number }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const c = ref.current
    if (!c) return
    c.width = Math.max(2, Math.floor(width))
    c.height = Math.max(2, Math.floor(height))
    const ctx = c.getContext('2d')
    if (!ctx) return
    ctx.clearRect(0, 0, c.width, c.height)
    ctx.fillStyle = color
    const n = Math.min(peaks.length, Math.floor(width / 2.5))
    for (let i = 0; i < n; i++) {
      const p = peaks[Math.floor((i / n) * peaks.length)] ?? 0
      const x = (i / n) * c.width
      const h = Math.max(2, p * c.height * 0.82)
      ctx.fillRect(x, (c.height - h) / 2, 1.6, h)
    }
  }, [peaks, color, width, height, duration])
  return <canvas ref={ref} className="absolute inset-x-0 bottom-0 top-4 w-full h-[calc(100%-16px)] pointer-events-none opacity-80" />
}

// ---------------- Context menu ----------------
function ContextMenu({ x, y, clipId, onClose }: { x: number; y: number; clipId: string; onClose: () => void }) {
  const splitAtPlayhead = useEditor(s => s.splitAtPlayhead)
  const splitByScenes = useEditor(s => s.splitByScenes)
  const deleteClip = useEditor(s => s.deleteClip)
  const rippleDelete = useEditor(s => s.rippleDelete)
  const duplicateSelected = useEditor(s => s.duplicateSelected)
  const updateClip = useEditor(s => s.updateClip)
  const setTransition = useEditor(s => s.setTransition)
  const fitClipToProject = useEditor(s => s.fitClipToProject)
  const detachAudio = useEditor(s => s.detachAudio)
  const select = useEditor(s => s.select)
  const selectAll = useEditor(s => s.selectAll)
  const selectedIds = useEditor(s => s.selectedIds)
  const ctxClip = useEditor(s => s.clips.find(c => c.id === clipId))
  const batch = selectedIds.includes(clipId) && selectedIds.length > 1

  const items: { label: string; icon?: React.ReactNode; action: () => void; danger?: boolean }[] = [
    { label: 'Dividir no cursor', icon: <Scissors size={13} />, action: () => { select(clipId); setTimeout(splitAtPlayhead, 0) } },
    ...(ctxClip && ctxClip.kind === 'media' ? [{ label: 'Dividir por cenas ✨', icon: <Scissors size={13} />, action: () => { select(clipId); setTimeout(() => void splitByScenes(clipId), 0) } }] : []),
    { label: batch ? `Duplicar ${selectedIds.length} selecionados` : 'Duplicar', icon: <Copy size={13} />, action: () => { if (!batch) select(clipId); setTimeout(duplicateSelected, 0) } },
    { label: 'Ajustar ao projeto', action: () => fitClipToProject(clipId) },
    ...(ctxClip && ctxClip.kind === 'media' ? [{ label: ctxClip.reverse ? 'Remover reverso' : 'Reproduzir reverso', action: () => updateClip(clipId, { reverse: !ctxClip.reverse }) }] : []),
    ...(ctxClip && ctxClip.kind === 'media' ? [{ label: 'Extrair áudio', action: () => detachAudio(clipId) }] : []),
    { label: 'Fade in 0.5s', action: () => updateClip(clipId, { fadeIn: 0.5 }) },
    { label: 'Fade out 1s', action: () => updateClip(clipId, { fadeOut: 1 }) },
    { label: 'Transição: Fade', action: () => setTransition(clipId, 'fade', 0.5) },
    { label: 'Transição: Zoom', action: () => setTransition(clipId, 'zoom', 0.5) },
    { label: 'Transição: Glitch', action: () => setTransition(clipId, 'glitch', 0.4) },
    { label: 'Remover transição', action: () => setTransition(clipId, 'none', 0.5) },
    { label: 'Selecionar tudo', icon: <CheckSquare size={13} />, action: () => selectAll() },
    { label: 'Excluir e fechar vão', icon: <Scissors size={13} className="rotate-180" />, action: () => rippleDelete(clipId) },
    { label: batch ? `Excluir ${selectedIds.length} selecionados` : 'Excluir clipe', icon: <Trash2 size={13} />, action: () => { if (batch) { useEditor.getState().deleteSelected() } else deleteClip(clipId) }, danger: true },
  ]

  const top = Math.min(y, window.innerHeight - 440)
  const left = Math.min(x, window.innerWidth - 220)

  return (
    <div
      className="fixed z-[90] w-52 rounded-2xl bg-[#14141d] border border-white/10 shadow-2xl shadow-black/70 p-1.5 animate-[popIn_.12s_ease]"
      style={{ top, left }}
      onPointerDown={e => e.stopPropagation()}
    >
      {items.map((item, i) => (
        <button
          key={i}
          onClick={() => { item.action(); onClose() }}
          className={`w-full text-left px-3 py-2 rounded-xl text-xs font-medium flex items-center gap-2.5 transition-colors ${
            item.danger ? 'text-red-300 hover:bg-red-500/15' : 'text-zinc-300 hover:bg-white/[0.07] hover:text-white'
          }`}
        >
          {item.icon}
          {item.label}
        </button>
      ))}
    </div>
  )
}

function ToolBtn({ children, onClick, title, active, disabled, danger }: {
  children: React.ReactNode; onClick?: () => void; title?: string; active?: boolean; disabled?: boolean; danger?: boolean
}) {
  return (
    <button
      onClick={onClick}
      title={title}
      disabled={disabled}
      className={`w-8 h-8 rounded-lg flex items-center justify-center transition-colors disabled:opacity-30 disabled:cursor-not-allowed ${
        active ? 'bg-violet-500/20 text-violet-300' : danger ? 'text-zinc-400 hover:text-red-300 hover:bg-red-500/10' : 'text-zinc-400 hover:text-white hover:bg-white/[0.07]'
      }`}
    >
      {children}
    </button>
  )
}
