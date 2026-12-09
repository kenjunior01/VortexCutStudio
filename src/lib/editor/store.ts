// VortexCut Studio — editor store (Zustand)
import { create } from 'zustand'
import {
  DEFAULT_FILTER, DEFAULT_TEXT, type Clip, type ClipEffect, type FilterState,
  type KeyframeSet, type KfProp, type Marker, type MediaAsset, type ProjectState, type TextState, type Track, type TransitionType,
} from './types'
import { clamp, clipEnd, defaultClip, makeTextClip, projectDuration, sortClips, sortKeyframes, uid } from './utils'
import { createStockAssets, getMusicBuffer, getSfxBuffer, musicDuration, computeWaveform, thumbnailForImported } from './procedural'
import { FILTER_PRESETS, TEXT_PRESETS, TEMPLATES, type TemplateDef } from './presets'
import { FILTER_CATALOG } from './filterCatalog'
import { detectSceneCuts } from './scene'
import { player } from './player'
import { saveAiMedia, loadAiMedia, clearAiMedia, bufferToDataUrl, type AiMediaEntry } from './aiMediaStore'

const LS_KEY = 'vortexcut-project-v1'
const MARKERS_KEY = 'vortexcut-markers-v1'
const MARKER_COLORS = ['#f472b6', '#22d3ee', '#a78bfa', '#facc15', '#34d399']

function loadMarkers(): Marker[] {
  if (typeof window === 'undefined') return []
  try {
    const raw = localStorage.getItem(MARKERS_KEY)
    const arr = raw ? (JSON.parse(raw) as Marker[]) : []
    return Array.isArray(arr) ? arr.filter(m => typeof m?.t === 'number') : []
  } catch { return [] }
}

function persistMarkers(markers: Marker[]) {
  try { localStorage.setItem(MARKERS_KEY, JSON.stringify(markers)) } catch { /* storage full */ }
}

interface HistorySnapshot {
  tracks: Track[]
  clips: Clip[]
  project: ProjectState
  /** serializable asset subset restored on load (AI images carry a dataUrl) */
  assets?: Record<string, MediaAsset>
  /** asset ids whose payloads live in the IndexedDB side-store (AI videos,
   *  narrations) — their clips survive init's orphan filter and are rebuilt
   *  right after by hydrateAiMedia */
  aiMediaIds?: string[]
}

export interface EditorStore {
  assets: Record<string, MediaAsset>
  tracks: Track[]
  clips: Clip[]
  project: ProjectState
  selectedClipId: string | null
  /** CapCut-style batch selection — always contains selectedClipId when set. */
  selectedIds: string[]
  leftTab: string
  exportOpen: boolean
  shortcutsOpen: boolean
  zoom: number // px per second
  snap: boolean
  toast: { id: string; msg: string } | null
  hydrated: boolean
  /** timeline markers (persisted outside undo history, CapCut-style) */
  markers: Marker[]
  addMarkerAt: (t: number) => void
  removeMarker: (id: string) => void
  clearMarkers: () => void

  // lifecycle
  init: () => void
  pushToast: (msg: string) => void
  saveNow: () => void

  // history
  undo: () => void
  redo: () => void
  canUndo: () => boolean
  canRedo: () => boolean
  _past: HistorySnapshot[]
  _future: HistorySnapshot[]
  snapshot: () => void

  // selection & ui
  select: (id: string | null) => void
  /** Ctrl/shift-click: toggle a clip into the multi-selection. */
  selectMulti: (id: string) => void
  /** Select every clip in the project (Ctrl+A). */
  selectAll: () => void
  /** Delete a clip and close the gap it leaves on its track (CapCut ripple). */
  rippleDelete: (id: string) => void
  setLeftTab: (tab: string) => void
  setExportOpen: (v: boolean) => void
  setShortcutsOpen: (v: boolean) => void
  setZoom: (z: number) => void
  toggleSnap: () => void

  // project
  setProject: (patch: Partial<ProjectState>) => void
  newProject: () => void

  // clips
  addAssetClip: (assetId: string, opts?: { at?: number; trackId?: string }) => void
  addTextAtPlayhead: (presetId?: string, overrides?: Partial<TextState>) => void
  addElementClip: (glyph: string, kind: string, color?: string) => void
  addMusic: (musicId: string) => Promise<void>
  addSfx: (sfxId: string) => Promise<void>
  addNarration: (buffer: ArrayBuffer, label?: string) => Promise<void>
  /** AI-generated image → asset + clip (video track, free slot) */
  addAIImage: (dataUrl: string, name: string, opts?: { at?: number; duration?: number }) => Promise<string | null>
  /** Swap a media clip's asset to an AI-generated image (keeps start/duration/effects) */
  replaceClipImage: (clipId: string, dataUrl: string, name?: string) => Promise<boolean>
  /** AI-generated video clip (data URL) → video asset + clip on the video track */
  addAIVideo: (dataUrl: string, name: string, opts?: { at?: number }) => Promise<string | null>
  /** AI-generated music (AudioBuffer) → audio clip starting at 0 */
  addCustomMusicTrack: (buffer: ArrayBuffer, label: string, volume?: number) => Promise<void>
  importFiles: (files: FileList) => Promise<void>
  splitAtPlayhead: () => void
  /** CapCut-parity: analyze an imported video clip and split it at scene changes. */
  splitByScenes: (clipId?: string) => Promise<void>
  deleteClip: (id: string) => void
  deleteSelected: () => void
  duplicateSelected: () => void
  moveClip: (id: string, newStart: number, newTrackId?: string) => void
  trimClip: (id: string, edge: 'left' | 'right', timelineTime: number) => void
  updateClip: (id: string, patch: Partial<Clip>) => void
  updateFilter: (id: string, patch: Partial<FilterState>) => void
  applyFilterPreset: (id: string, presetId: string) => void
  toggleEffect: (id: string, effect: ClipEffect) => void
  updateText: (id: string, patch: Partial<TextState>) => void
  setTransition: (id: string, type: TransitionType, duration?: number) => void
  /** ◆ Add (or replace, when one already sits at that moment) a keyframe.
   *  `atLocal` defaults to the playhead mapped into clip-local time. */
  addKeyframe: (id: string, prop: KfProp, value: number, atLocal?: number) => void
  /** Live-edit one diamond (slider drag — no history flood). */
  updateKeyframe: (id: string, prop: KfProp, index: number, patch: { t?: number; v?: number }) => void
  removeKeyframe: (id: string, prop: KfProp, index: number) => void
  clearKeyframes: (id: string, prop: KfProp) => void
  fitClipToProject: (id: string) => void
  /** Move a video clip's sound to an audio-track clip (original gets muted). */
  detachAudio: (id: string) => void

  // tracks
  addTrack: (type: Track['type']) => void
  removeTrack: (id: string) => void
  toggleTrackFlag: (id: string, flag: 'muted' | 'locked' | 'hidden') => void

  // templates
  loadTemplate: (tpl: TemplateDef) => Promise<void>
}

function baseTracks(): Track[] {
  return [
    { id: 'v2', type: 'overlay', name: 'Sobreposição', muted: false, locked: false, hidden: false },
    { id: 'v1', type: 'video', name: 'Vídeo Principal', muted: false, locked: false, hidden: false },
    { id: 't1', type: 'text', name: 'Texto', muted: false, locked: false, hidden: false },
    { id: 'a1', type: 'audio', name: 'Áudio 1', muted: false, locked: false, hidden: false },
    { id: 'a2', type: 'audio', name: 'Áudio 2', muted: false, locked: false, hidden: false },
  ]
}

function cloneClip(c: Clip): Clip {
  return { ...c, filter: { ...c.filter }, effects: [...c.effects], transition: { ...c.transition }, text: c.text ? { ...c.text } : undefined, element: c.element ? { ...c.element } : undefined, kf: cloneKf(c.kf) }
}

/** Deep copy of a keyframe set (undo/redo snapshots must never share arrays). */
function cloneKf(kf: KeyframeSet | undefined): KeyframeSet | undefined {
  if (!kf) return undefined
  const out: KeyframeSet = {}
  for (const key of ['scale', 'x', 'y', 'rotation', 'opacity'] as const) {
    const list = kf[key]
    if (list?.length) out[key] = list.map(k => ({ ...k }))
  }
  return Object.keys(out).length ? out : undefined
}

/** Drop empty property lists; undefined when nothing is left. */
function pruneKf(kf: KeyframeSet | undefined): KeyframeSet | undefined {
  if (!kf) return undefined
  const out: KeyframeSet = {}
  for (const key of ['scale', 'x', 'y', 'rotation', 'opacity'] as const) {
    const list = kf[key]
    if (list?.length) out[key] = list
  }
  return Object.keys(out).length ? out : undefined
}

function deepSnapshot(tracks: Track[], clips: Clip[], project: ProjectState): HistorySnapshot {
  return { tracks: tracks.map(t => ({ ...t })), clips: clips.map(cloneClip), project: { ...project } }
}

function computeDuration(clips: Clip[]): number {
  return Math.max(projectDuration(clips), 0.001)
}

function allowedTrackTypes(kind: Clip['kind']): Track['type'][] {
  switch (kind) {
    case 'media': return ['video', 'overlay']
    case 'text': return ['text', 'overlay']
    case 'element': return ['overlay', 'text']
  }
}

function findFreeStart(clips: Clip[], trackId: string, desired: number, duration: number): number {
  const onTrack = sortClips(clips.filter(c => c.trackId === trackId))
  let start = Math.max(0, desired)
  for (const c of onTrack) {
    if (start < clipEnd(c) && start + duration > c.start) {
      start = clipEnd(c)
    }
  }
  return Math.round(start * 100) / 100
}

function filterAssetClipsForSave(clips: Clip[], assets: Record<string, MediaAsset>): Clip[] {
  return clips.filter(c => {
    if (c.kind !== 'media') return true
    const a = c.assetId ? assets[c.assetId] : undefined
    if (!a) return false
    // AI images persist inline (dataUrl inside localStorage); AI videos and
    // narrations persist through the IndexedDB side-store — their clips stay
    // in the save, while the heavy payloads never touch localStorage.
    if (a.kind === 'image') return !!a.dataUrl
    if (a.kind === 'video') return !!a.dataUrl
    if (a.kind === 'audio') return !!a.tags?.includes('voice')
    return false
  })
}

/** Serializable subset of assets referenced by the surviving clips (images with dataUrl). */
function persistableAssets(clips: Clip[], assets: Record<string, MediaAsset>): Record<string, MediaAsset> {
  const out: Record<string, MediaAsset> = {}
  for (const c of clips) {
    if (c.kind !== 'media' || !c.assetId) continue
    const a = assets[c.assetId]
    if (a && a.kind === 'image' && a.dataUrl) {
      out[a.id] = { id: a.id, kind: 'image', name: a.name, duration: a.duration, thumbnail: a.thumbnail, dataUrl: a.dataUrl, tags: a.tags, category: a.category }
    }
  }
  return out
}

/**
 * Rebuild AI video/narration assets from the IndexedDB side-store after a
 * reload and re-attach their clips. Runs after `init` restored the base
 * project; every step is guarded so a broken entry (or no IndexedDB at all)
 * just means the old memory-only behavior. Unreferenced entries are ignored
 * (they age out through the MAX_ENTRIES cap).
 */
async function hydrateAiMedia(): Promise<void> {
  try {
    const entries = await loadAiMedia()
    if (!Object.keys(entries).length) return
    const st = useEditor.getState()
    const restored: Record<string, MediaAsset> = {}
    for (const e of Object.values(entries as Record<string, AiMediaEntry>)) {
      // only entries the restored project actually references matter
      if (!st.clips.some(c => c.assetId === e.id)) continue
      try {
        if (e.kind === 'video') {
          const el = document.createElement('video')
          el.src = e.dataUrl
          el.muted = true
          el.playsInline = true
          el.preload = 'auto'
          await new Promise<void>(res => {
            el.onloadedmetadata = () => res()
            el.onerror = () => res()
            setTimeout(res, 8000)
          })
          if (!el.videoWidth) continue
          restored[e.id] = { id: e.id, kind: 'video', name: e.name, duration: e.duration, el, thumbnail: thumbnailForImported(el), dataUrl: e.dataUrl }
        } else {
          const { getAudioContext } = await import('./procedural')
          const buf = await (await fetch(e.dataUrl)).arrayBuffer()
          const audio = await getAudioContext().decodeAudioData(buf)
          restored[e.id] = { id: e.id, kind: 'audio', name: e.name, duration: e.duration, audioBuffer: audio, waveform: computeWaveform(audio), tags: ['voice'] }
        }
      } catch { /* skip broken entry */ }
    }
    if (!Object.keys(restored).length) return
    const merged = { ...useEditor.getState().assets, ...restored }
    useEditor.setState({ assets: merged }) // re-attach now that assets exist
    player.setDuration(computeDuration(useEditor.getState().clips))
    const n = Object.keys(restored).length
    useEditor.getState().pushToast(n === 1
      ? 'Mídia IA restaurada (vídeo/narração sobreviveu ao reload)'
      : `${n} mídias IA restauradas (vídeos/narrações sobreviveram ao reload)`)
  } catch { /* IndexedDB unavailable — memory-only behavior */ }
}

export const useEditor = create<EditorStore>((set, get) => ({
  assets: {},
  tracks: baseTracks(),
  clips: [],
  project: { name: 'Projeto sem título', aspectId: '9:16', fps: 30, bgColor: '#000000' },
  selectedClipId: null,
  selectedIds: [],
  leftTab: 'media',
  exportOpen: false,
  shortcutsOpen: false,
  zoom: 60,
  snap: true,
  toast: null,
  hydrated: false,
  markers: loadMarkers(),

  _past: [],
  _future: [],

  init: () => {
    const assets = createStockAssets()
    const assetMap: Record<string, MediaAsset> = {}
    assets.forEach(a => { assetMap[a.id] = a })
    // try load autosave
    try {
      const raw = localStorage.getItem(LS_KEY)
      if (raw) {
        const saved = JSON.parse(raw) as HistorySnapshot
        if (saved && saved.tracks && saved.clips && saved.project) {
          // restore serializable assets (AI images) and rebuild their <img> elements
          const savedAssets = saved.assets ?? {}
          for (const a of Object.values(savedAssets)) {
            if (a.kind === 'image' && a.dataUrl && !a.el) {
              const el = new Image()
              el.src = a.dataUrl
              a.el = el
            }
            assetMap[a.id] = a
          }
          // clips backed by IndexedDB media (AI videos/narrations) stay here
          // even though their assets aren't in the save — hydrateAiMedia
          // rebuilds them right after; everything else orphaned is dropped
          const idbIds = new Set(saved.aiMediaIds ?? [])
          const clips = saved.clips.filter(c => c.kind !== 'media'
            || (c.assetId ? !!assetMap[c.assetId] || idbIds.has(c.assetId) : false))
          set({
            assets: assetMap,
            tracks: saved.tracks,
            clips,
            project: saved.project,
            hydrated: true,
          })
          player.setDuration(computeDuration(get().clips))
          get().pushToast('Projeto restaurado do salvamento automático')
          void hydrateAiMedia()
          return
        }
      }
    } catch { /* corrupted save — ignore */ }
    set({ assets: assetMap, hydrated: true })
    player.setDuration(computeDuration(get().clips))
  },

  pushToast: (msg: string) => {
    set({ toast: { id: uid('toast'), msg } })
    setTimeout(() => {
      if (get().toast?.msg === msg) set({ toast: null })
    }, 2600)
  },

  saveNow: () => {
    const { tracks, clips, project, assets } = get()
    try {
      localStorage.setItem(LS_KEY, JSON.stringify(buildSavePayload(tracks, clips, project, assets)))
      window.dispatchEvent(new CustomEvent('vortexcut-saved'))
    } catch { /* storage full */ }
  },

  snapshot: () => {
    const { tracks, clips, project, _past } = get()
    const past = [..._past, deepSnapshot(tracks, clips, project)]
    if (past.length > 60) past.shift()
    set({ _past: past, _future: [] })
    scheduleAutosave(get, set)
  },

  undo: () => {
    const { _past, _future, tracks, clips, project } = get()
    if (!_past.length) return
    const prev = _past[_past.length - 1]
    set({
      _past: _past.slice(0, -1),
      _future: [..._future, deepSnapshot(tracks, clips, project)],
      tracks: prev.tracks,
      clips: prev.clips,
      project: prev.project,
      selectedClipId: null,
      selectedIds: [],
    })
    player.setDuration(computeDuration(get().clips))
    scheduleAutosave(get, set)
  },

  redo: () => {
    const { _past, _future, tracks, clips, project } = get()
    if (!_future.length) return
    const next = _future[_future.length - 1]
    set({
      _future: _future.slice(0, -1),
      _past: [..._past, deepSnapshot(tracks, clips, project)],
      tracks: next.tracks,
      clips: next.clips,
      project: next.project,
      selectedClipId: null,
      selectedIds: [],
    })
    player.setDuration(computeDuration(get().clips))
    scheduleAutosave(get, set)
  },

  canUndo: () => get()._past.length > 0,
  canRedo: () => get()._future.length > 0,

  select: id => set({ selectedClipId: id, selectedIds: id ? [id] : [] }),

  selectMulti: id => set(s => {
    if (s.selectedIds.includes(id)) {
      const ids = s.selectedIds.filter(x => x !== id)
      return { selectedIds: ids, selectedClipId: s.selectedClipId === id ? ids[ids.length - 1] ?? null : s.selectedClipId }
    }
    return { selectedIds: [...s.selectedIds, id], selectedClipId: id }
  }),

  selectAll: () => set(s => ({
    selectedIds: s.clips.map(c => c.id),
    selectedClipId: s.selectedClipId ?? s.clips[s.clips.length - 1]?.id ?? null,
  })),

  rippleDelete: id => {
    const st = get()
    const c = st.clips.find(x => x.id === id)
    if (!c) return
    st.snapshot()
    set(s => ({
      clips: s.clips
        .filter(x => x.id !== id)
        .map(x => x.trackId === c.trackId && x.start >= c.start
          ? { ...x, start: Math.max(0, Math.round((x.start - c.duration) * 100) / 100) }
          : x),
      selectedClipId: null,
      selectedIds: [],
    }))
    player.setDuration(computeDuration(get().clips))
    get().pushToast('Clipe excluído — vão fechado')
  },

  setLeftTab: tab => set({ leftTab: tab }),
  setExportOpen: v => set({ exportOpen: v }),
  setShortcutsOpen: v => set({ shortcutsOpen: v }),
  setZoom: z => set({ zoom: clamp(z, 10, 400) }),
  toggleSnap: () => set(s => ({ snap: !s.snap })),

  setProject: patch => {
    get().snapshot()
    set(s => ({ project: { ...s.project, ...patch } }))
  },

  newProject: () => {
    get().snapshot()
    set({ tracks: baseTracks(), clips: [], selectedClipId: null, selectedIds: [], project: { name: 'Projeto sem título', aspectId: '9:16', fps: 30, bgColor: '#000000' } })
    player.seek(0)
    player.setDuration(0.001)
    scheduleAutosave(get, set)
    void clearAiMedia()
    get().pushToast('Novo projeto criado')
  },

  addAssetClip: (assetId, opts) => {
    const st = get()
    const asset = st.assets[assetId]
    if (!asset) return
    st.snapshot()
    const at = opts?.at ?? player.time
    let trackId = opts?.trackId
    if (!trackId) {
      if (asset.kind === 'audio' || asset.kind === 'proc-audio') {
        trackId = st.tracks.find(t => t.type === 'audio')?.id
      } else {
        // prefer the main video track, fall back to overlay
        trackId = st.tracks.find(t => t.type === 'video')?.id ?? st.tracks.find(t => t.type === 'overlay')?.id
      }
    }
    if (!trackId) return
    const duration = asset.kind === 'proc-image' ? 4 : asset.duration
    const start = findFreeStart(st.clips, trackId, at, duration)
    const clip = defaultClip({
      trackId, kind: 'media', assetId, name: asset.name, start, duration,
      fadeIn: asset.kind === 'audio' || asset.kind === 'proc-audio' ? 0.5 : 0,
      fadeOut: asset.kind === 'audio' || asset.kind === 'proc-audio' ? 1 : 0,
      volume: 0.85,
    })
    set(s => ({ clips: [...s.clips, clip], selectedClipId: clip.id, selectedIds: [clip.id] }))
    player.setDuration(computeDuration(get().clips))
  },

  addTextAtPlayhead: (presetId, overrides) => {
    const st = get()
    st.snapshot()
    const preset = presetId ? TEXT_PRESETS.find(p => p.id === presetId) : undefined
    const { y: presetY, ...presetProps } = preset?.props ?? {}
    const text: TextState = { ...DEFAULT_TEXT, ...presetProps, ...(overrides ?? {}) }
    if (preset) text.content = preset.sample
    if (overrides?.content !== undefined) text.content = overrides.content
    const trackId = st.tracks.find(t => t.type === 'text')?.id ?? st.tracks.find(t => t.type === 'overlay')?.id
    if (!trackId) return
    const start = Math.max(0, player.time)
    const clip = makeTextClip(trackId, start, text, 3)
    clip.y = presetY ?? clip.y
    set(s => ({ clips: [...s.clips, clip], selectedClipId: clip.id, selectedIds: [clip.id] }))
    player.setDuration(computeDuration(get().clips))
  },

  addElementClip: (glyph, kind, color) => {
    const st = get()
    st.snapshot()
    const trackId = st.tracks.find(t => t.type === 'overlay')?.id
    if (!trackId) return
    const start = Math.max(0, player.time)
    const isWidget = kind === 'widget'
    const clip = defaultClip({
      trackId, kind: 'element', name: glyph.startsWith('CTA') || glyph.startsWith('WIDGET') ? glyph : 'Elemento',
      start, duration: 3,
      y: isWidget ? 0.4 : -0.1,
      element: { glyph, size: isWidget ? 56 : 110, color: color ?? '#FFFFFF', animation: 'pop', animDuration: 0.5 },
    })
    set(s => ({ clips: [...s.clips, clip], selectedClipId: clip.id, selectedIds: [clip.id] }))
    player.setDuration(computeDuration(get().clips))
  },

  addMusic: async musicId => {
    const st = get()
    st.snapshot()
    const trackId = st.tracks.find(t => t.type === 'audio')?.id
    if (!trackId) return
    const dur = musicDuration(musicId)
    let buffer = await getMusicBuffer(musicId)
    if (buffer && !buffer.getChannelData) buffer = null
    const asset: MediaAsset = {
      id: musicId, kind: 'proc-audio', name: musicId.replace('music-', 'Trilha: '), duration: dur,
      audioBuffer: buffer, waveform: buffer ? computeWaveform(buffer) : [],
    }
    const start = 0
    const clip = defaultClip({
      trackId, kind: 'media', assetId: musicId, name: asset.name, start, duration: dur,
      volume: 0.7, fadeIn: 0.6, fadeOut: 1.8, trimIn: 0,
    })
    set(s => ({ assets: { ...s.assets, [musicId]: asset }, clips: [...s.clips, clip], selectedClipId: clip.id, selectedIds: [clip.id] }))
    player.setDuration(computeDuration(get().clips))
    get().pushToast('Trilha adicionada — ajuste volume no inspetor')
  },

  addSfx: async sfxId => {
    const st = get()
    const buffer = await getSfxBuffer(sfxId)
    if (!buffer) return
    st.snapshot()
    const track = [...st.tracks].reverse().find(t => t.type === 'audio')?.id ?? 'a2'
    const dur = Math.max(0.4, buffer.duration)
    const clip = defaultClip({
      trackId: track, kind: 'media', assetId: sfxId, name: sfxId.replace('sfx-', 'SFX: '),
      start: Math.max(0, player.time), duration: dur, volume: 0.9,
    })
    const asset: MediaAsset = { id: sfxId, kind: 'proc-audio', name: clip.name, duration: dur, audioBuffer: buffer, waveform: computeWaveform(buffer) }
    set(s => ({ assets: { ...s.assets, [sfxId]: asset }, clips: [...s.clips, clip], selectedClipId: clip.id, selectedIds: [clip.id] }))
    player.setDuration(computeDuration(get().clips))
  },

  // AI image generation → register image asset + clip
  addAIImage: async (dataUrl, name, opts) => {
    const st = get()
    const videoTrack = st.tracks.find(t => t.type === 'video')
    if (!videoTrack) return null
    st.snapshot()
    const el = new Image()
    el.src = dataUrl
    await new Promise<void>(res => {
      el.onload = () => res()
      el.onerror = () => res()
      setTimeout(res, 5000)
    })
    if (!el.naturalWidth) {
      get().pushToast('Imagem IA inválida — tente novamente')
      return null
    }
    const { thumbnailForImported } = await import('./procedural')
    const id = uid('aiimg')
    const duration = Math.max(1, Math.min(20, opts?.duration ?? 4))
    const asset: MediaAsset = { id, kind: 'image', name: name.slice(0, 28), duration, el, thumbnail: thumbnailForImported(el), dataUrl }
    const start = findFreeStart(st.clips, videoTrack.id, opts?.at ?? player.time, duration)
    const clip = defaultClip({ trackId: videoTrack.id, kind: 'media', assetId: id, name: asset.name, start, duration, kenburns: 0.35 })
    set(s => ({ assets: { ...s.assets, [id]: asset }, clips: [...s.clips, clip], selectedClipId: clip.id, selectedIds: [clip.id] }))
    player.setDuration(computeDuration(get().clips))
    return clip.id
  },

  replaceClipImage: async (clipId, dataUrl, name) => {
    const st = get()
    const target = st.clips.find(c => c.id === clipId && c.kind === 'media')
    if (!target) return false
    st.snapshot()
    const el = new Image()
    el.src = dataUrl
    await new Promise<void>(res => {
      el.onload = () => res()
      el.onerror = () => res()
      setTimeout(res, 5000)
    })
    if (!el.naturalWidth) return false
    const { thumbnailForImported } = await import('./procedural')
    const id = uid('aiimg')
    const asset: MediaAsset = { id, kind: 'image', name: (name ?? 'Cena IA').slice(0, 28), duration: Math.max(target.duration, 1), el, thumbnail: thumbnailForImported(el), dataUrl }
    set(s => ({
      assets: { ...s.assets, [id]: asset },
      clips: s.clips.map(c => c.id === clipId ? { ...c, assetId: id, name: asset.name, trimIn: 0, speed: 1 } : c),
      selectedClipId: clipId,
      selectedIds: [clipId],
    }))
    return true
  },

  // AI video generation → register video asset + clip (like importFiles, but
  // from a data URL produced by the studio's video engine)
  addAIVideo: async (dataUrl, name, opts) => {
    const st = get()
    const videoTrack = st.tracks.find(t => t.type === 'video')
    if (!videoTrack) return null
    const el = document.createElement('video')
    el.src = dataUrl
    el.muted = true
    el.playsInline = true
    el.preload = 'auto'
    await new Promise<void>(res => {
      el.onloadedmetadata = () => res()
      el.onerror = () => res()
      setTimeout(res, 8000)
    })
    if (!el.videoWidth) {
      get().pushToast('Vídeo IA inválido — tente novamente')
      return null
    }
    st.snapshot()
    const { thumbnailForImported, computeWaveform } = await import('./procedural')
    const id = uid('aivid')
    const duration = Math.max(1, Math.min(30, el.duration || 5))
    const asset: MediaAsset = {
      id, kind: 'video', name: name.slice(0, 28), duration, el,
      thumbnail: thumbnailForImported(el), dataUrl,
    }
    // AI clips are typically silent — try to decode audio, ignore if none
    try {
      const { getAudioContext } = await import('./procedural')
      const buf = await (await fetch(dataUrl)).arrayBuffer()
      const audio = await getAudioContext().decodeAudioData(buf)
      asset.audioBuffer = audio
      asset.waveform = computeWaveform(audio)
    } catch { /* silent clip */ }
    const start = findFreeStart(st.clips, videoTrack.id, opts?.at ?? player.time, duration)
    const clip = defaultClip({ trackId: videoTrack.id, kind: 'media', assetId: id, name: asset.name, start, duration })
    set(s => ({ assets: { ...s.assets, [id]: asset }, clips: [...s.clips, clip], selectedClipId: clip.id, selectedIds: [clip.id] }))
    player.setDuration(computeDuration(get().clips))
    // minutes of rendering must survive a reload — payload goes to IndexedDB
    void saveAiMedia({ id, kind: 'video', name: asset.name, duration, dataUrl, createdAt: Date.now() })
    return clip.id
  },

  addCustomMusicTrack: async (buffer, label, volume = 0.7) => {
    const st = get()
    const trackId = st.tracks.find(t => t.type === 'audio')?.id
    if (!trackId) {
      get().pushToast('Nenhuma trilha de áudio encontrada')
      return
    }
    st.snapshot()
    const { getAudioContext } = await import('./procedural')
    const audio = await getAudioContext().decodeAudioData(buffer.slice(0))
    const id = uid('aimus')
    const asset: MediaAsset = {
      id, kind: 'audio', name: label.slice(0, 28), duration: audio.duration,
      audioBuffer: audio, waveform: computeWaveform(audio), tags: ['music'],
    }
    const clip = defaultClip({
      trackId, kind: 'media', assetId: id, name: asset.name,
      start: 0, duration: audio.duration, volume, fadeIn: 0.6, fadeOut: 1.8,
    })
    set(s => ({ assets: { ...s.assets, [id]: asset }, clips: [...s.clips, clip], selectedClipId: clip.id, selectedIds: [clip.id] }))
    player.setDuration(computeDuration(get().clips))
    get().pushToast('Trilha IA adicionada — dê play para ouvir')
  },

  importFiles: async files => {
    const st = get()
    st.snapshot()
    const newAssets: Record<string, MediaAsset> = {}
    const newClips: Clip[] = []
    for (const file of Array.from(files)) {
      const url = URL.createObjectURL(file)
      const id = uid('imp')
      if (file.type.startsWith('video')) {
        const el = document.createElement('video')
        el.src = url
        el.muted = false
        el.playsInline = true
        el.preload = 'auto'
        await new Promise<void>(res => {
          el.onloadedmetadata = () => res()
          el.onerror = () => res()
          setTimeout(res, 4000)
        })
        const asset: MediaAsset = {
          id, kind: 'video', name: file.name.slice(0, 28), duration: el.duration || 10, el,
          thumbnail: thumbnailForImported(el),
        }
        // best-effort: decode the video's audio track so "extrair áudio" works
        // and detached clips export with real sound
        try {
          const { getAudioContext } = await import('./procedural')
          const audio = await getAudioContext().decodeAudioData(await file.arrayBuffer())
          asset.audioBuffer = audio
          asset.waveform = computeWaveform(audio)
        } catch { /* video without a decodable audio track */ }
        newAssets[id] = asset
        const trackId = st.tracks.find(t => t.type === 'video')?.id
        if (trackId) {
          const start = findFreeStart([...st.clips, ...newClips], trackId, player.time, asset.duration)
          newClips.push(defaultClip({ trackId, kind: 'media', assetId: id, name: asset.name, start, duration: asset.duration }))
        }
      } else if (file.type.startsWith('image')) {
        const el = new Image()
        el.src = url
        await new Promise<void>(res => {
          el.onload = () => res()
          el.onerror = () => res()
          setTimeout(res, 3000)
        })
        const asset: MediaAsset = { id, kind: 'image', name: file.name.slice(0, 28), duration: 4, el, thumbnail: thumbnailForImported(el) }
        newAssets[id] = asset
        const trackId = st.tracks.find(t => t.type === 'video')?.id
        if (trackId) {
          const start = findFreeStart([...st.clips, ...newClips], trackId, player.time, 4)
          newClips.push(defaultClip({ trackId, kind: 'media', assetId: id, name: asset.name, start, duration: 4 }))
        }
      } else if (file.type.startsWith('audio')) {
        const arr = await file.arrayBuffer()
        const { getAudioContext } = await import('./procedural')
        const buffer = await getAudioContext().decodeAudioData(arr)
        const asset: MediaAsset = { id, kind: 'audio', name: file.name.slice(0, 28), duration: buffer.duration, audioBuffer: buffer, waveform: computeWaveform(buffer) }
        newAssets[id] = asset
        const trackId = st.tracks.find(t => t.type === 'audio')?.id
        if (trackId) {
          const start = findFreeStart([...st.clips, ...newClips], trackId, player.time, buffer.duration)
          newClips.push(defaultClip({ trackId, kind: 'media', assetId: id, name: asset.name, start, duration: buffer.duration, volume: 0.9 }))
        }
      }
    }
    if (Object.keys(newAssets).length) {
      set(s => ({ assets: { ...s.assets, ...newAssets }, clips: [...s.clips, ...newClips] }))
      player.setDuration(computeDuration(get().clips))
      get().pushToast(`${Object.keys(newAssets).length} arquivo(s) importado(s)`)
    } else {
      get().pushToast('Formato não suportado')
    }
  },

  // AI narration (TTS) → audio clip at playhead
  addNarration: async (buffer, label = 'Narração IA') => {
    const st = get()
    st.snapshot()
    const trackId = st.tracks.find(t => t.type === 'audio')?.id
    if (!trackId) {
      get().pushToast('Nenhuma trilha de áudio encontrada')
      return
    }
    const { getAudioContext } = await import('./procedural')
    const audio = await getAudioContext().decodeAudioData(buffer.slice(0))
    const id = uid('tts')
    const asset: MediaAsset = {
      id, kind: 'audio', name: label.slice(0, 28), duration: audio.duration,
      audioBuffer: audio, waveform: computeWaveform(audio), tags: ['voice'],
    }
    const start = findFreeStart(st.clips, trackId, player.time, audio.duration)
    const clip = defaultClip({ trackId, kind: 'media', assetId: id, name: label.slice(0, 28), start, duration: audio.duration, volume: 1 })
    set(s => ({ assets: { ...s.assets, [id]: asset }, clips: [...s.clips, clip], selectedClipId: clip.id, selectedIds: [clip.id] }))
    player.setDuration(computeDuration(get().clips))
    // narration survives reloads too (payload in IndexedDB — the TTS buffer
    // is already a wav; `buffer` itself is untouched by decodeAudioData)
    void saveAiMedia({ id, kind: 'audio', name: label.slice(0, 28), duration: audio.duration, dataUrl: bufferToDataUrl(buffer, 'audio/wav'), createdAt: Date.now() })
    get().pushToast('Narração adicionada à timeline — dê play para ouvir')
  },

  splitAtPlayhead: () => {
    const st = get()
    const t = player.time
    const targets = st.clips.filter(c => {
      if (st.selectedIds.length) return st.selectedIds.includes(c.id)
      return t > c.start + 0.05 && t < clipEnd(c) - 0.05
    }).filter(c => {
      const track = st.tracks.find(tr => tr.id === c.trackId)
      return track && !track.locked
    }).filter(c => t > c.start + 0.05 && t < clipEnd(c) - 0.05)
    if (!targets.length) {
      st.pushToast('Posicione o cursor sobre um clipe para dividir')
      return
    }
    st.snapshot()
    const additions: Clip[] = []
    const replaced = new Set(targets.map(c => c.id))
    targets.forEach(c => {
      const offset = t - c.start
      const right = cloneClip(c)
      right.id = uid('clip')
      right.start = t
      right.duration = c.duration - offset
      right.trimIn = c.trimIn + offset * c.speed
      right.transition = { type: 'none', duration: 0.5 }
      const left = cloneClip(c)
      left.duration = offset
      additions.push(left, right)
    })
    set(s => ({
      clips: [...s.clips.filter(c => !replaced.has(c.id)), ...additions],
      selectedClipId: additions[0]?.id ?? null,
      selectedIds: additions[0] ? [additions[0].id] : [],
    }))
    get().pushToast(targets.length > 1 ? `${targets.length} clipes divididos` : 'Clipe dividido')
  },

  splitByScenes: async clipId => {
    const st = get()
    const target = st.clips.find(c => c.id === (clipId ?? st.selectedClipId))
    if (!target || target.kind !== 'media') {
      st.pushToast('Selecione um clipe de vídeo para detectar cenas')
      return
    }
    const asset = st.assets[target.assetId ?? '']
    if (!asset || asset.kind !== 'video') {
      st.pushToast('Detecção de cenas funciona em vídeos importados')
      return
    }
    st.pushToast('Analisando as cenas do vídeo…')
    const cuts = await detectSceneCuts(asset)
    // source-time cuts → timeline times inside this clip
    const times = cuts
      .map(sc => target.start + (sc - target.trimIn) / target.speed)
      .filter(t => t > target.start + 0.2 && t < target.start + target.duration - 0.2)
      .sort((a, b) => a - b)
    if (!times.length) {
      st.pushToast('Nenhuma mudança de cena clara — nada dividido')
      return
    }
    st.snapshot()
    const segs: Clip[] = []
    let cur = cloneClip(target)
    for (const t of times) {
      const off = t - cur.start
      if (off < 0.15 || cur.duration - off < 0.15) continue
      const right = cloneClip(cur)
      right.id = uid('clip')
      right.start = t
      right.duration = cur.duration - off
      right.trimIn = cur.trimIn + off * cur.speed
      right.transition = { type: 'none', duration: 0.5 }
      cur.duration = off
      segs.push(cur)
      cur = right
    }
    segs.push(cur)
    set(s => ({ clips: [...s.clips.filter(c => c.id !== target.id), ...segs], selectedClipId: segs[0]?.id ?? null }))
    player.setDuration(computeDuration(get().clips))
    get().pushToast(`Cenas detectadas: ${segs.length - 1} cortes aplicados`)
  },

  addMarkerAt: t => {
    const m: Marker = {
      id: uid('mk'),
      t: Math.max(0, Math.round(t * 100) / 100),
      color: MARKER_COLORS[get().markers.length % MARKER_COLORS.length],
    }
    set(s => ({ markers: [...s.markers, m].sort((a, b) => a.t - b.t) }))
    persistMarkers(get().markers)
    get().pushToast('Marcador no cursor — clique na bandeirinha para voltar')
  },

  removeMarker: id => {
    set(s => ({ markers: s.markers.filter(m => m.id !== id) }))
    persistMarkers(get().markers)
  },

  clearMarkers: () => {
    set({ markers: [] })
    persistMarkers([])
    get().pushToast('Marcadores limpos')
  },

  deleteClip: id => {
    get().snapshot()
    set(s => ({
      clips: s.clips.filter(c => c.id !== id),
      selectedClipId: s.selectedClipId === id ? null : s.selectedClipId,
      selectedIds: s.selectedIds.filter(x => x !== id),
    }))
    player.setDuration(computeDuration(get().clips))
  },

  deleteSelected: () => {
    const st = get()
    const ids = st.selectedIds
    if (!ids.length) return
    st.snapshot()
    const idSet = new Set(ids)
    set({ clips: st.clips.filter(c => !idSet.has(c.id)), selectedClipId: null, selectedIds: [] })
    player.setDuration(computeDuration(get().clips))
    st.pushToast(ids.length > 1 ? `${ids.length} clipes excluídos` : 'Clipe excluído')
  },

  duplicateSelected: () => {
    const st = get()
    const sel = st.clips.filter(x => st.selectedIds.includes(x.id))
    if (!sel.length) return
    st.snapshot()
    const dups: Clip[] = []
    const pool = [...st.clips]
    for (const c of sel) {
      const dup = cloneClip(c)
      dup.id = uid('clip')
      dup.start = findFreeStart(pool, c.trackId, clipEnd(c), c.duration)
      pool.push(dup)
      dups.push(dup)
    }
    set(s => ({
      clips: [...s.clips, ...dups],
      selectedClipId: dups[dups.length - 1]?.id ?? null,
      selectedIds: dups.map(d => d.id),
    }))
    player.setDuration(computeDuration(get().clips))
    st.pushToast(dups.length > 1 ? `${dups.length} clipes duplicados` : 'Clipe duplicado')
  },

  moveClip: (id, newStart, newTrackId) => {
    const st = get()
    const c = st.clips.find(x => x.id === id)
    if (!c) return
    const track = st.tracks.find(t => t.id === (newTrackId ?? c.trackId))
    if (!track || track.locked) return
    const allowed = allowedTrackTypes(c.kind)
    if (!allowed.includes(track.type)) return
    set(s => ({
      clips: s.clips.map(x => x.id === id ? { ...x, start: Math.max(0, Math.round(newStart * 100) / 100), trackId: newTrackId ?? x.trackId } : x),
    }))
    player.setDuration(computeDuration(get().clips))
  },

  trimClip: (id, edge, timelineTime) => {
    const st = get()
    const c = st.clips.find(x => x.id === id)
    if (!c) return
    const track = st.tracks.find(t => t.id === c.trackId)
    if (!track || track.locked) return
    set(s => ({
      clips: s.clips.map(x => {
        if (x.id !== id) return x
        if (edge === 'left') {
          const maxDelta = x.duration - 0.2
          const delta = clamp(timelineTime - x.start, -x.trimIn / (x.speed || 1), maxDelta)
          const nc = { ...x, start: Math.round((x.start + delta) * 100) / 100, duration: Math.round((x.duration - delta) * 100) / 100, trimIn: Math.max(0, x.trimIn + delta * (x.speed || 1)) }
          return nc
        }
        const end = clamp(timelineTime, x.start + 0.2, Infinity)
        const asset = x.assetId ? st.assets[x.assetId] : undefined
        let maxEnd = Infinity
        if (asset && (asset.kind === 'video' || asset.kind === 'proc-video' || asset.kind === 'audio' || asset.kind === 'proc-audio')) {
          maxEnd = x.start + (asset.duration - x.trimIn) / (x.speed || 1)
        }
        return { ...x, duration: Math.round((Math.min(end, maxEnd) - x.start) * 100) / 100 }
      }),
    }))
    player.setDuration(computeDuration(get().clips))
  },

  updateClip: (id, patch) => {
    set(s => ({ clips: s.clips.map(c => c.id === id ? { ...c, ...patch } : c) }))
    player.setDuration(computeDuration(get().clips))
    scheduleAutosave(get, set)
  },

  updateFilter: (id, patch) => {
    set(s => ({ clips: s.clips.map(c => c.id === id ? { ...c, filter: { ...c.filter, ...patch } } : c) }))
    scheduleAutosave(get, set)
  },

  applyFilterPreset: (id, presetId) => {
    // quick picks first, then the full catalog ported from the desktop library
    const preset = FILTER_PRESETS.find(p => p.id === presetId) ?? FILTER_CATALOG.find(p => p.id === presetId)
    if (!preset) return
    set(s => ({ clips: s.clips.map(c => c.id === id ? { ...c, filter: { ...DEFAULT_FILTER, ...preset.filter } } : c) }))
    scheduleAutosave(get, set)
  },

  toggleEffect: (id, effect) => {
    set(s => ({
      clips: s.clips.map(c => {
        if (c.id !== id) return c
        const has = c.effects.includes(effect)
        return { ...c, effects: has ? c.effects.filter(e => e !== effect) : [...c.effects, effect] }
      }),
    }))
    scheduleAutosave(get, set)
  },

  updateText: (id, patch) => {
    set(s => ({
      clips: s.clips.map(c => c.id === id && c.text ? { ...c, name: patch.content?.slice(0, 24) ?? c.name, text: { ...c.text, ...patch } } : c),
    }))
    scheduleAutosave(get, set)
  },

  setTransition: (id, type, duration) => {
    set(s => ({
      clips: s.clips.map(c => c.id === id ? { ...c, transition: { type, duration: duration ?? (c.transition.duration || 0.5) } } : c),
    }))
    scheduleAutosave(get, set)
  },

  addKeyframe: (id, prop, value, atLocal) => {
    const st = get()
    const c = st.clips.find(x => x.id === id)
    if (!c || c.duration <= 0) return
    st.snapshot()
    const local = atLocal ?? clamp(player.time - c.start, 0, c.duration)
    const t = clamp(local / Math.max(0.001, c.duration), 0, 1)
    const kept = (c.kf?.[prop] ?? []).filter(k => Math.abs(k.t - t) > 0.004)
    const kf = pruneKf({ ...c.kf, [prop]: sortKeyframes([...kept, { t, v: value }]) } as KeyframeSet)
    set(s => ({ clips: s.clips.map(x => x.id === id ? { ...x, kf } : x) }))
    scheduleAutosave(get, set)
  },

  updateKeyframe: (id, prop, index, patch) => {
    set(s => ({
      clips: s.clips.map(c => {
        if (c.id !== id) return c
        const list = c.kf?.[prop]
        if (!list || index < 0 || index >= list.length) return c
        const next = list.map((k, i) => i === index
          ? { t: patch.t !== undefined ? clamp(patch.t, 0, 1) : k.t, v: patch.v !== undefined ? patch.v : k.v }
          : k)
        return { ...c, kf: { ...c.kf, [prop]: patch.t !== undefined ? sortKeyframes(next) : next } }
      }),
    }))
    scheduleAutosave(get, set)
  },

  removeKeyframe: (id, prop, index) => {
    const st = get()
    const c = st.clips.find(x => x.id === id)
    const list = c?.kf?.[prop]
    if (!c || !list || index < 0 || index >= list.length) return
    st.snapshot()
    const kf = pruneKf({ ...c.kf, [prop]: list.filter((_, i) => i !== index) })
    set(s => ({ clips: s.clips.map(x => x.id === id ? { ...x, kf } : x) }))
    scheduleAutosave(get, set)
  },

  clearKeyframes: (id, prop) => {
    const st = get()
    const c = st.clips.find(x => x.id === id)
    if (!c?.kf?.[prop]?.length) return
    st.snapshot()
    const kf = pruneKf({ ...c.kf, [prop]: [] })
    set(s => ({ clips: s.clips.map(x => x.id === id ? { ...x, kf } : x) }))
    scheduleAutosave(get, set)
  },

  fitClipToProject: id => {
    const st = get()
    const c = st.clips.find(x => x.id === id)
    if (!c) return
    st.snapshot()
    const dur = projectDuration(st.clips.filter(x => x.id !== id))
    set(s => ({ clips: s.clips.map(x => x.id === id ? { ...x, start: 0, duration: Math.max(dur, x.duration) } : x) }))
    player.setDuration(computeDuration(get().clips))
  },

  detachAudio: id => {
    const st = get()
    const clip = st.clips.find(x => x.id === id)
    if (!clip || clip.kind !== 'media') return
    const asset = clip.assetId ? st.assets[clip.assetId] : undefined
    if (!asset?.audioBuffer) {
      st.pushToast('Este clipe não tem áudio para extrair')
      return
    }
    const srcTrack = st.tracks.find(t => t.id === clip.trackId)
    if (srcTrack?.type === 'audio') return
    const audioTrack = st.tracks.find(t => t.type === 'audio' && !t.locked)
      ?? st.tracks.find(t => t.type === 'audio')
    if (!audioTrack) { st.pushToast('Crie uma trilha de áudio primeiro'); return }
    st.snapshot()
    const audioClip = defaultClip({
      trackId: audioTrack.id,
      kind: 'media',
      assetId: asset.id,
      name: `${clip.name} · áudio`,
      start: findFreeStart(st.clips, audioTrack.id, clip.start, clip.duration),
      duration: clip.duration,
      trimIn: clip.trimIn,
      speed: clip.speed,
      volume: clip.volume,
      fadeIn: clip.fadeIn,
      fadeOut: clip.fadeOut,
    })
    set(s => ({
      clips: [...s.clips.map(x => x.id === id ? { ...x, muted: true } : x), audioClip],
    }))
    player.setDuration(computeDuration(get().clips))
    st.pushToast('Áudio extraído para a trilha — o clipe original ficou mudo')
  },

  addTrack: type => {
    get().snapshot()
    const count = get().tracks.filter(t => t.type === type).length + 1
    const names: Record<string, string> = { video: 'Vídeo', overlay: 'Sobreposição', text: 'Texto', audio: 'Áudio' }
    const id = uid('trk')
    set(s => {
      let tracks = [...s.tracks, { id, type, name: `${names[type]} ${count}`, muted: false, locked: false, hidden: false }]
      // keep ordering: overlays+video, text, audio
      tracks = [...tracks].sort((a, b) => {
        const order: Record<string, number> = { overlay: 0, video: 1, text: 2, audio: 3 }
        return order[a.type] - order[b.type]
      })
      return { tracks }
    })
  },

  removeTrack: id => {
    const st = get()
    if (['v1', 't1', 'a1', 'v2', 'a2'].includes(id)) {
      st.pushToast('Trilhas padrão não podem ser removidas')
      return
    }
    st.snapshot()
    set(s => ({ tracks: s.tracks.filter(t => t.id !== id), clips: s.clips.filter(c => c.trackId !== id) }))
    player.setDuration(computeDuration(get().clips))
  },

  toggleTrackFlag: (id, flag) => {
    set(s => ({ tracks: s.tracks.map(t => t.id === id ? { ...t, [flag]: !t[flag] } : t) }))
  },

  loadTemplate: async tpl => {
    get().snapshot()
    const spec = tpl.build()
    const st = get()
    const clips: Clip[] = []
    const videoTrack = st.tracks.find(t => t.type === 'video')?.id
    const textTrack = st.tracks.find(t => t.type === 'text')?.id
    const audioTrack = st.tracks.find(t => t.type === 'audio')?.id

    // target duration = music length (if any) so video always covers the soundtrack
    const musicDur = spec.music ? musicDuration(spec.music) : 0
    const videoSpecs = spec.videoClips
    if (videoTrack && videoSpecs.length) {
      const targetDur = musicDur > 0 ? musicDur : videoSpecs.reduce((m, v) => Math.max(m, v.start + v.duration), 0)
      let cursor = 0
      let i = 0
      while (cursor < targetDur - 0.05) {
        const vc = videoSpecs[i % videoSpecs.length]
        const asset = st.assets[vc.assetId]
        const preset = vc.filter ? FILTER_PRESETS.find(f => f.id === vc.filter) : undefined
        const dur = Math.min(vc.duration, targetDur - cursor)
        clips.push(defaultClip({
          trackId: videoTrack, kind: 'media', assetId: vc.assetId,
          name: asset?.name ?? 'clipe', start: Math.round(cursor * 100) / 100, duration: Math.round(dur * 100) / 100,
          filter: { ...DEFAULT_FILTER, ...(preset?.filter ?? {}) },
          effects: vc.effects ?? [],
          transition: { type: i === 0 ? 'none' : (vc.transition ?? 'fade'), duration: 0.6 },
        }))
        cursor += dur
        i++
      }
    }
    if (textTrack) {
      for (const tx of spec.texts) {
        const preset = TEXT_PRESETS.find(p => p.id === tx.preset)
        const { y: presetY, ...presetProps } = preset?.props ?? {}
        const text: TextState = { ...DEFAULT_TEXT, ...presetProps, content: tx.content }
        const clip = makeTextClip(textTrack, tx.start, text, tx.duration)
        clip.y = tx.y ?? presetY ?? clip.y
        clips.push(clip)
      }
    }
    if (audioTrack && spec.music) {
      const dur = musicDuration(spec.music)
      const buffer = await getMusicBuffer(spec.music)
      const asset: MediaAsset = {
        id: spec.music, kind: 'proc-audio', name: spec.music.replace('music-', 'Trilha: '),
        duration: dur, audioBuffer: buffer, waveform: buffer ? computeWaveform(buffer) : [],
      }
      clips.push(defaultClip({
        trackId: audioTrack, kind: 'media', assetId: spec.music, name: asset.name,
        start: 0, duration: dur, volume: 0.7, fadeIn: 0.6, fadeOut: 1.8,
      }))
      set(s => ({ assets: { ...s.assets, [spec.music as string]: asset } }))
    }
    if (audioTrack && spec.sfx) {
      const sfxTrack = st.tracks.filter(t => t.type === 'audio').slice(-1)[0]?.id ?? audioTrack
      for (const s of spec.sfx) {
        const buffer = await getSfxBuffer(s.id)
        if (!buffer) continue
        const asset: MediaAsset = { id: s.id, kind: 'proc-audio', name: s.id.replace('sfx-', 'SFX: '), duration: Math.max(0.4, buffer.duration), audioBuffer: buffer, waveform: computeWaveform(buffer) }
        clips.push(defaultClip({
          trackId: sfxTrack, kind: 'media', assetId: s.id, name: asset.name,
          start: s.at, duration: Math.max(0.4, buffer.duration), volume: 0.9,
        }))
        set(s2 => ({ assets: { ...s2.assets, [s.id]: asset } }))
      }
    }
    set({ clips, project: { ...st.project, aspectId: spec.aspect, name: tpl.name }, selectedClipId: null, selectedIds: [] })
    player.seek(0)
    player.setDuration(computeDuration(get().clips))
    scheduleAutosave(get, set)
    get().pushToast(`Modelo "${tpl.name}" carregado`)
  },
}))

// ---------- autosave ----------
let autosaveTimer: ReturnType<typeof setTimeout> | null = null

/** Serializable save payload — images inline in localStorage, AI video/
 *  narration payloads referenced by id (they live in the IndexedDB store). */
function buildSavePayload(
  tracks: Track[], clips: Clip[], project: ProjectState, assets: Record<string, MediaAsset>,
): HistorySnapshot {
  const kept = filterAssetClipsForSave(clips, assets)
  const aiMediaIds = kept
    .filter(c => c.kind === 'media' && c.assetId && (() => {
      const a = assets[c.assetId]
      return a && (a.kind === 'video' || a.kind === 'audio')
    })())
    .map(c => c.assetId as string)
  return { ...deepSnapshot(tracks, kept, project), assets: persistableAssets(kept, assets), aiMediaIds }
}

function scheduleAutosave(get: () => EditorStore, set: (partial: Partial<EditorStore>) => void) {
  if (autosaveTimer) clearTimeout(autosaveTimer)
  autosaveTimer = setTimeout(() => {
    const { tracks, clips, project, assets } = get()
    try {
      localStorage.setItem(LS_KEY, JSON.stringify(buildSavePayload(tracks, clips, project, assets)))
      set({ toast: null })
      window.dispatchEvent(new CustomEvent('vortexcut-saved'))
    } catch { /* storage full */ }
  }, 900)
}

// template access helper (used by UI)
export { TEMPLATES }

// dev-only console handle for E2E tests / debugging (never in production)
if (process.env.NODE_ENV !== 'production' && typeof window !== 'undefined') {
  (window as unknown as { __vortexEditor?: typeof useEditor }).__vortexEditor = useEditor
}
