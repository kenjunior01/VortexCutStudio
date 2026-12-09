// VortexCut Studio — AI editing copilot bridge (CLIENT-SIDE).
// Serializes the editor state into a compact snapshot the AI can read, and
// executes the AI's action plan against the editor store. Every mutating plan
// is wrapped in a single undo checkpoint so "desfazer plano" restores the
// exact pre-plan state. Slow media jobs (video generation) are routed through
// the AI task queue (tasks.ts) instead of blocking the plan for minutes.
import type {
  CameraMove, Clip, ClipEffect, FilterState, KfProp, MediaAnim, TextAnimation,
  TransitionType, VoiceFxType, ArtEffect, MaskShape,
} from './types'
import { ASPECTS } from './types'
import { clamp, clipEnd, projectDuration, sortClips } from './utils'
import { player } from './player'
import { useEditor, type EditorStore } from './store'
import { useTasks } from './tasks'
import {
  CAMERA_MOVES, EFFECT_LIST, ELEMENT_PRESETS, FILTER_PRESETS, MUSIC_LIST,
  SFX_LIST, SPEED_CURVES, STOCK_IMAGE_LIST, STOCK_VIDEO_LIST, TEXT_PRESETS,
  TRANSITION_PRESETS, VOICE_FX_PRESETS,
} from './presets'
import { FILTER_CATALOG, matchFilterPreset } from './filterCatalog'

/* ------------------------------------------------------------------ */
/* valid id tables (mirror presets.ts)                                  */
/* ------------------------------------------------------------------ */

export const VALID: Record<string, string[]> = {
  // quick picks + the full desktop catalog (157 ids total, quick-pick ids win
  // on collisions since applyFilterPreset checks FILTER_PRESETS first)
  filters: [...FILTER_PRESETS.map(p => p.id), ...FILTER_CATALOG.map(p => p.id)],
  transitions: TRANSITION_PRESETS.map(p => p.id),
  cameras: CAMERA_MOVES.map(p => p.id),
  effects: EFFECT_LIST.map(p => p.id),
  mediaAnims: ['none', 'fade', 'zoomIn', 'zoomOut', 'slideLeft', 'slideRight', 'slideUp', 'slideDown', 'pop', 'spin'],
  textAnims: ['none', 'fadeIn', 'slideUp', 'slideDown', 'pop', 'typewriter', 'bounce', 'wipeIn', 'karaoke'],
  voiceFx: VOICE_FX_PRESETS.map(p => p.id),
  music: MUSIC_LIST.map(p => p.id),
  sfx: SFX_LIST.map(p => p.id),
  stockVideo: STOCK_VIDEO_LIST.map(p => p.id),
  stockImage: STOCK_IMAGE_LIST.map(p => p.id),
  textPresets: TEXT_PRESETS.map(p => p.id),
  elements: ELEMENT_PRESETS.map(p => p.id),
  speeds: SPEED_CURVES.map(p => p.id),
  aspects: ASPECTS.map(a => a.id),
  art: ['none', 'watercolor', 'oil', 'cartoon', 'halftone'],
  masks: ['none', 'circle', 'rounded', 'star', 'heart', 'hexagon', 'diamond'],
  blends: ['normal', 'multiply', 'screen', 'overlay', 'softLight', 'hardLight', 'lighten', 'darken', 'difference'],
  kfProps: ['scale', 'x', 'y', 'rotation', 'opacity'],
}

function inList(list: string[] | undefined, v: string | undefined): boolean {
  return !!list && !!v && list.includes(v)
}

/* ------------------------------------------------------------------ */
/* action schema                                                        */
/* ------------------------------------------------------------------ */

export type CopilotAction =
  // composition
  | { type: 'addAsset'; assetId: string; at?: number; duration?: number }
  | { type: 'addText'; content: string; preset?: string; at?: number; duration?: number; y?: number; size?: number; color?: string; animation?: string; upper?: boolean }
  | { type: 'addElement'; elementId: string; at?: number }
  | { type: 'addMusic'; musicId: string }
  | { type: 'addSfx'; sfxId: string; at?: number }
  // AI media
  | { type: 'generateImage'; prompt: string; style?: string; at?: number; duration?: number; replaceClipId?: string }
  | { type: 'generateVideo'; prompt: string; style?: string; duration?: string; at?: number }
  | { type: 'narrate'; text: string; voice?: string; speed?: number }
  // timeline surgery
  | { type: 'moveClip'; clipId: string; start: number; trackId?: string }
  | { type: 'trimClip'; clipId: string; edge: 'left' | 'right'; time: number }
  | { type: 'setDuration'; clipId: string; duration: number }
  | { type: 'deleteClip'; clipId: string }
  | { type: 'duplicateClip'; clipId: string }
  | { type: 'splitAt'; time: number; clipId?: string }
  | { type: 'tightenGaps'; trackId?: string }
  // clip styling
  | { type: 'setSpeed'; clipId: string; speed: number }
  | { type: 'setFilter'; clipId: string; presetId: string }
  | { type: 'setColor'; clipId: string; brightness?: number; contrast?: number; saturation?: number; hue?: number; blur?: number; sepia?: number; grayscale?: number; temperature?: number; tint?: number }
  | { type: 'setEffects'; clipId: string; add?: string[]; remove?: string[] }
  | { type: 'setTransition'; clipId: string; transition: string; duration?: number }
  | { type: 'setCamera'; clipId: string; camera: string }
  | { type: 'setAnim'; clipId: string; animIn?: string; animOut?: string; animDur?: number }
  | { type: 'setArt'; clipId: string; art: string }
  | { type: 'setMask'; clipId: string; mask: string }
  | { type: 'setTransform'; clipId: string; scale?: number; x?: number; y?: number; rotation?: number; opacity?: number; kenburns?: number; fit?: string; backdrop?: string; flipH?: boolean }
  // text / audio / project
  | { type: 'setText'; clipId: string; content?: string; color?: string; size?: number; animation?: string; y?: number; upper?: boolean }
  | { type: 'setAudio'; clipId: string; volume?: number; fadeIn?: number; fadeOut?: number; muted?: boolean; voiceFx?: string }
  | { type: 'addKeyframe'; clipId: string; prop: string; value: number; atLocal?: number }
  | { type: 'setProject'; name?: string; aspectId?: string; bgColor?: string }
  | { type: 'addTrack'; trackType: string }
  // navigation / meta
  | { type: 'select'; clipId: string }
  | { type: 'seek'; time: number }
  | { type: 'message'; text: string }

export const ACTION_LABELS: Record<string, string> = {
  addAsset: 'mídia adicionada',
  addText: 'texto adicionado',
  addElement: 'elemento adicionado',
  addMusic: 'trilha adicionada',
  addSfx: 'efeito sonoro adicionado',
  generateImage: 'imagem IA gerada',
  generateVideo: 'vídeo IA na fila de tarefas',
  narrate: 'narração IA gravada',
  moveClip: 'clipe movido',
  trimClip: 'clipe aparado',
  setDuration: 'duração ajustada',
  deleteClip: 'clipe removido',
  duplicateClip: 'clipe duplicado',
  splitAt: 'clipe dividido',
  tightenGaps: 'vãos removidos',
  setSpeed: 'velocidade ajustada',
  setFilter: 'filtro aplicado',
  setColor: 'cor ajustada',
  setEffects: 'efeitos ajustados',
  setTransition: 'transição aplicada',
  setCamera: 'movimento de câmera aplicado',
  setAnim: 'animação aplicada',
  setArt: 'filtro artístico aplicado',
  setMask: 'máscara aplicada',
  setTransform: 'transformação aplicada',
  setText: 'texto editado',
  setAudio: 'áudio ajustado',
  addKeyframe: 'keyframe criado',
  setProject: 'projeto ajustado',
  addTrack: 'trilha criada',
  select: 'clipe selecionado',
  seek: 'cursor movido',
  message: 'nota',
}

/* ------------------------------------------------------------------ */
/* snapshot — what the AI sees of the project                           */
/* ------------------------------------------------------------------ */

function guessFilterPreset(f: FilterState): string {
  // recognizes quick picks AND the full desktop catalog
  return matchFilterPreset(f) ?? 'custom'
}

export interface CopilotSnapshot {
  project: { name: string; aspectId: string; fps: number; bgColor: string; duration: number }
  playhead: number
  selected: { id: string; name: string } | null
  tracks: { id: string; type: string; name: string; locked: boolean; muted: boolean; hidden: boolean }[]
  clips: {
    id: string; kind: string; name: string; trackId: string; start: number; duration: number
    assetId?: string; assetName?: string; assetKind?: string
    speed: number; muted: boolean; volume: number
    filter: string; effects: string[]; transition: { type: string; duration: number }
    camera?: string; animIn?: string; animOut?: string; art?: string; blend?: string; mask?: string
    keyframed: boolean
    text?: { content: string; size: number; color: string; animation: string; y: number }
    element?: string
  }[]
  library: {
    stockVideos: { id: string; name: string; duration: number }[]
    stockImages: { id: string; name: string }[]
    music: { id: string; name: string; bpm: number; mood: string }[]
    sfx: { id: string; name: string }[]
    textPresets: { id: string; name: string }[]
    elements: { id: string; name: string; kind: string }[]
    filters: string[]
    transitions: string[]
    cameras: string[]
    effects: string[]
    textAnims: string[]
    mediaAnims: string[]
    voiceFx: string[]
    speedCurves: { id: string; label: string }[]
  }
}

const MAX_SNAPSHOT_CLIPS = 60

export function buildCopilotSnapshot(): CopilotSnapshot {
  const st = useEditor.getState()
  const clips = sortClips(st.clips).slice(0, MAX_SNAPSHOT_CLIPS).map(c => {
    const a = c.assetId ? st.assets[c.assetId] : undefined
    return {
      id: c.id,
      kind: c.kind,
      name: c.name,
      trackId: c.trackId,
      start: round2(c.start),
      duration: round2(c.duration),
      assetId: a?.id,
      assetName: a?.name,
      assetKind: a?.kind,
      speed: c.speed,
      muted: c.muted,
      volume: c.volume,
      filter: guessFilterPreset(c.filter),
      effects: c.effects,
      transition: { type: c.transition.type, duration: c.transition.duration },
      camera: c.camera,
      animIn: c.animIn,
      animOut: c.animOut,
      art: c.art,
      blend: c.blend,
      mask: c.mask,
      keyframed: !!c.kf && Object.values(c.kf).some(l => l?.length),
      text: c.text ? { content: c.text.content, size: c.text.size, color: c.text.color, animation: c.text.animation, y: c.y } : undefined,
      element: c.element?.glyph,
    }
  })
  const sel = st.clips.find(c => c.id === st.selectedClipId)
  return {
    project: {
      name: st.project.name,
      aspectId: st.project.aspectId,
      fps: st.project.fps,
      bgColor: st.project.bgColor,
      duration: round2(projectDuration(st.clips)),
    },
    playhead: round2(player.time),
    selected: sel ? { id: sel.id, name: sel.name } : null,
    tracks: st.tracks.map(t => ({ id: t.id, type: t.type, name: t.name, locked: t.locked, muted: t.muted, hidden: t.hidden })),
    clips,
    library: {
      stockVideos: STOCK_VIDEO_LIST.map(v => ({ id: v.id, name: v.name, duration: v.duration })),
      stockImages: STOCK_IMAGE_LIST.map(v => ({ id: v.id, name: v.name })),
      music: MUSIC_LIST.map(m => ({ id: m.id, name: m.name, bpm: m.bpm, mood: m.mood })),
      sfx: SFX_LIST.map(s => ({ id: s.id, name: s.name })),
      textPresets: TEXT_PRESETS.map(p => ({ id: p.id, name: p.name })),
      elements: ELEMENT_PRESETS.map(e => ({ id: e.id, name: e.name, kind: e.kind })),
      filters: [...VALID.filters],
      transitions: [...VALID.transitions],
      cameras: [...VALID.cameras],
      effects: [...VALID.effects],
      textAnims: [...VALID.textAnims],
      mediaAnims: [...VALID.mediaAnims],
      voiceFx: [...VALID.voiceFx],
      speedCurves: SPEED_CURVES.map(s => ({ id: s.id, label: s.label })),
    },
  }
}

function round2(v: number): number {
  return Math.round(v * 100) / 100
}

/* ------------------------------------------------------------------ */
/* executor                                                             */
/* ------------------------------------------------------------------ */

export interface AppliedAction {
  type: string
  label: string
  ok: boolean
  info: string
}

function fail(msg: string): never {
  throw new Error(msg)
}

function needClip(store: EditorStore, rawId: string): Clip {
  const id = resolveClipId(store, rawId)
  const c = store.clips.find(x => x.id === id)
  if (!c) fail(`clipe ${rawId} não existe na timeline`)
  return c
}

/**
 * Tokens "__NOVO__"/"__LAST__" apontam para o clipe recém-criado pela ação
 * anterior (addAsset/addText/generateImage/duplicateClip deixam o
 * selectedClipId nele) — permite planos encadeados sem inventar ids.
 */
function resolveClipId(store: EditorStore, raw: string): string {
  if (raw === '__NOVO__' || raw === '__LAST__') {
    const sel = store.selectedClipId
    if (!sel) fail('"__NOVO__" exige que uma ação anterior tenha criado ou selecionado um clipe')
    return sel
  }
  return raw
}

function needTrackId(store: EditorStore, type: string): string {
  const t = store.tracks.find(x => x.type === type)
  if (!t) fail(`nenhuma trilha do tipo ${type}`)
  return t.id
}

function maxSourceDuration(store: EditorStore, clipId: string): number | null {
  const c = needClip(store, clipId)
  const a = c.assetId ? store.assets[c.assetId] : undefined
  if (a && (a.kind === 'video' || a.kind === 'proc-video' || a.kind === 'audio' || a.kind === 'proc-audio')) {
    return Math.max(0.2, (a.duration - c.trimIn) / Math.max(0.05, c.speed))
  }
  return null
}

async function ttsBuffer(text: string, voice: string, speed: number): Promise<ArrayBuffer> {
  const res = await fetch('/api/ai/tts', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ text, voice, speed }),
  })
  if (!res.ok) {
    let msg = `erro ${res.status}`
    try { msg = (await res.json()).error ?? msg } catch { /* keep status */ }
    fail(`narração falhou: ${msg}`)
  }
  return res.arrayBuffer()
}

/** Execute one action against the live editor. Throws with a PT-BR reason. */
export async function applyCopilotAction(action: CopilotAction): Promise<string> {
  const st = useEditor.getState()
  switch (action.type) {
    case 'addAsset': {
      if (!st.assets[action.assetId] && !inList(VALID.stockVideo, action.assetId) && !inList(VALID.stockImage, action.assetId))
        fail(`asset "${action.assetId}" não está na biblioteca`)
      st.addAssetClip(action.assetId, { at: clamp(action.at ?? player.time, 0, 3600) })
      const id = useEditor.getState().selectedClipId
      if (id && action.duration) {
        const cap = maxSourceDuration(useEditor.getState(), id)
        const dur = clamp(action.duration, 0.2, cap ?? 60)
        useEditor.getState().updateClip(id, { duration: round2(dur) })
      }
      return id ? `em ${round2(useEditor.getState().clips.find(c => c.id === id)?.start ?? 0)}s` : 'adicionado'
    }
    case 'addText': {
      if (!action.content?.trim()) fail('conteúdo do texto vazio')
      const preset = inList(VALID.textPresets, action.preset) ? action.preset : undefined
      const at = clamp(action.at ?? player.time, 0, 3600)
      player.seek(at)
      const overrides: Record<string, unknown> = { content: action.content.slice(0, 120) }
      if (action.size) overrides.size = clamp(action.size, 16, 220)
      if (action.color) overrides.color = String(action.color).slice(0, 24)
      if (inList(VALID.textAnims, action.animation)) overrides.animation = action.animation
      if (action.upper !== undefined) overrides.upper = !!action.upper
      st.addTextAtPlayhead(preset, overrides as never)
      const id = useEditor.getState().selectedClipId
      if (!id) fail('não foi possível criar o texto')
      const patch: Record<string, unknown> = {}
      if (action.y !== undefined) patch.y = clamp(action.y, -1, 1)
      if (action.duration) patch.duration = clamp(action.duration, 0.4, 60)
      if (Object.keys(patch).length) useEditor.getState().updateClip(id, patch as never)
      return `"${action.content.slice(0, 26)}" em ${round2(at)}s`
    }
    case 'addElement': {
      const el = ELEMENT_PRESETS.find(e => e.id === action.elementId)
      if (!el) fail(`elemento "${action.elementId}" não existe`)
      player.seek(clamp(action.at ?? player.time, 0, 3600))
      st.addElementClip(el.glyph, el.kind, el.color)
      return `${el.name} em ${round2(player.time)}s`
    }
    case 'addMusic': {
      if (!inList(VALID.music, action.musicId)) fail(`trilha "${action.musicId}" não existe`)
      await st.addMusic(action.musicId)
      return action.musicId
    }
    case 'addSfx': {
      if (!inList(VALID.sfx, action.sfxId)) fail(`SFX "${action.sfxId}" não existe`)
      if (action.at !== undefined) player.seek(clamp(action.at, 0, 3600))
      await st.addSfx(action.sfxId)
      return action.sfxId
    }
    case 'generateImage': {
      const prompt = (action.prompt ?? '').trim()
      if (prompt.length < 3) fail('prompt da imagem muito curto')
      const aspect = inList(VALID.aspects, st.project.aspectId) ? st.project.aspectId : '9:16'
      const style = action.style && /^[a-z0-9]{1,12}$/.test(action.style) ? action.style : 'none'
      // robustness: one automatic retry on first failure (fast engine is
      // usually fine, upstream hiccups shouldn't kill the whole plan)
      let j: { image?: string } | null = null
      let lastMsg = ''
      for (let attempt = 0; attempt < 2 && !j; attempt++) {
        try {
          const res = await fetch('/api/ai/image', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ prompt: prompt.slice(0, 400), aspect, style, steps: 'fast' }),
            signal: AbortSignal.timeout(120_000),
          })
          if (!res.ok) {
            let msg = `erro ${res.status}`
            try { msg = (await res.json()).error ?? msg } catch { /* keep status */ }
            lastMsg = msg
            continue
          }
          const parsed = (await res.json()) as { image?: string }
          if (parsed.image?.startsWith('data:')) j = parsed
        } catch (e) {
          lastMsg = e instanceof Error && e.name === 'TimeoutError' ? 'timeout do motor de imagem' : 'falha de rede'
        }
      }
      if (!j?.image) fail(`geração de imagem falhou: ${lastMsg || 'motor indisponível'}`)
      if (action.replaceClipId) {
        const ok = await st.replaceClipImage(action.replaceClipId, j.image, 'Cena IA (copiloto)')
        if (!ok) fail(`clipe ${action.replaceClipId} não existe para substituir`)
        return `clipe ${action.replaceClipId} recriado`
      }
      const id = await st.addAIImage(j.image, 'Cena IA (copiloto)', {
        at: clamp(action.at ?? player.time, 0, 3600),
        duration: action.duration ? clamp(action.duration, 1, 20) : undefined,
      })
      if (!id) fail('não foi possível colocar a imagem na timeline')
      return `cena gerada em ${round2(useEditor.getState().clips.find(c => c.id === id)?.start ?? 0)}s`
    }
    case 'generateVideo': {
      // minutes-long job → the AI task queue owns it from here: the plan
      // returns immediately and the clip lands on the timeline when ready
      const prompt = (action.prompt ?? '').trim()
      if (prompt.length < 3) fail('prompt do vídeo muito curto')
      const style = action.style && /^[a-z0-9]{1,12}$/.test(action.style) ? action.style : 'none'
      const duration = ['4', '5', '8', '10'].includes(action.duration ?? '') ? action.duration! : '5'
      const queue = useTasks.getState()
      queue.enqueue({
        kind: 'video',
        label: prompt.slice(0, 28),
        prompt: prompt.slice(0, 400),
        style,
        duration,
        at: clamp(action.at ?? player.time, 0, 3600),
      })
      const pending = useTasks.getState().tasks.filter(t => t.status === 'queued' || t.status === 'running').length
      return `fila de trabalho · ${pending} na fila`
    }
    case 'narrate': {
      const text = (action.text ?? '').trim()
      if (!text) fail('texto da narração vazio')
      const voice = VALID.voiceFx.length && (action.voice ?? '') ? action.voice! : 'tongtong'
      const speed = clamp(action.speed ?? 1, 0.5, 2)
      const buf = await ttsBuffer(text.slice(0, 900), voice, speed)
      await st.addNarration(buf, text.slice(0, 22))
      return `"${text.slice(0, 26)}"`
    }
    case 'moveClip': {
      const cid = resolveClipId(st, action.clipId)
      if (!st.clips.some(c => c.id === cid)) fail(`clipe ${action.clipId} não existe na timeline`)
      if (action.trackId && !st.tracks.some(t => t.id === action.trackId)) fail(`trilha ${action.trackId} não existe`)
      st.moveClip(cid, clamp(action.start, 0, 3600), action.trackId)
      return `→ ${round2(action.start)}s`
    }
    case 'trimClip': {
      const cid = resolveClipId(st, action.clipId)
      needClip(st, action.clipId)
      st.trimClip(cid, action.edge === 'left' ? 'left' : 'right', clamp(action.time, 0, 3600))
      return `${action.edge} → ${round2(action.time)}s`
    }
    case 'setDuration': {
      const cid = resolveClipId(st, action.clipId)
      const cap = maxSourceDuration(st, cid)
      const dur = clamp(action.duration, 0.2, cap ?? 60)
      st.updateClip(cid, { duration: round2(dur) })
      return `${round2(dur)}s`
    }
    case 'deleteClip': {
      const cid = resolveClipId(st, action.clipId)
      needClip(st, action.clipId)
      st.deleteClip(cid)
      return cid
    }
    case 'duplicateClip': {
      const cid = resolveClipId(st, action.clipId)
      needClip(st, action.clipId)
      st.select(cid)
      useEditor.getState().duplicateSelected()
      return cid
    }
    case 'splitAt': {
      const t = clamp(action.time, 0, 3600)
      const cid = action.clipId ? resolveClipId(st, action.clipId) : null
      if (cid) needClip(st, action.clipId!)
      player.seek(t)
      st.select(cid)
      const before = useEditor.getState().clips.length
      useEditor.getState().splitAtPlayhead()
      const after = useEditor.getState().clips.length
      if (after <= before) fail('nada para dividir nesse ponto')
      return `em ${round2(t)}s`
    }
    case 'tightenGaps': {
      const targets = action.trackId
        ? st.clips.filter(c => c.trackId === action.trackId)
        : st.clips.filter(c => {
          const t = st.tracks.find(tr => tr.id === c.trackId)
          return t && t.type !== 'audio'
        })
      if (!targets.length) fail('nenhum clipe para compactar')
      const byTrack = new Map<string, Clip[]>()
      for (const c of targets) {
        const list = byTrack.get(c.trackId) ?? []
        list.push(c)
        byTrack.set(c.trackId, list)
      }
      let moved = 0
      let cursorMax = 0
      for (const [, list] of byTrack) {
        let cursor = 0
        for (const c of sortClips(list)) {
          if (Math.abs(c.start - cursor) > 0.02) {
            useEditor.getState().moveClip(c.id, round2(cursor))
            moved += 1
          }
          cursor = clipEnd(c)
          cursorMax = Math.max(cursorMax, cursor)
        }
      }
      return moved ? `${moved} clipe(s) realinhados` : 'timeline já estava compacta'
    }
    case 'setSpeed': {
      const cid = resolveClipId(st, action.clipId)
      needClip(st, action.clipId)
      const spd = clamp(action.speed, 0.25, 4)
      st.updateClip(cid, { speed: spd })
      return `${round2(spd)}x`
    }
    case 'setFilter': {
      const cid = resolveClipId(st, action.clipId)
      needClip(st, action.clipId)
      if (!inList(VALID.filters, action.presetId)) fail(`filtro "${action.presetId}" não existe`)
      st.applyFilterPreset(cid, action.presetId)
      return action.presetId
    }
    case 'setColor': {
      const cid = resolveClipId(st, action.clipId)
      needClip(st, action.clipId)
      const patch: Partial<FilterState> = {}
      if (action.brightness !== undefined) patch.brightness = clamp(action.brightness, 0, 2)
      if (action.contrast !== undefined) patch.contrast = clamp(action.contrast, 0, 2)
      if (action.saturation !== undefined) patch.saturation = clamp(action.saturation, 0, 2)
      if (action.hue !== undefined) patch.hue = clamp(action.hue, -180, 180)
      if (action.blur !== undefined) patch.blur = clamp(action.blur, 0, 20)
      if (action.sepia !== undefined) patch.sepia = clamp(action.sepia, 0, 1)
      if (action.grayscale !== undefined) patch.grayscale = clamp(action.grayscale, 0, 1)
      if (action.temperature !== undefined) patch.temperature = clamp(action.temperature, -1, 1)
      if (action.tint !== undefined) patch.tint = clamp(action.tint, -1, 1)
      if (!Object.keys(patch).length) fail('nenhum parâmetro de cor válido')
      st.updateFilter(cid, patch)
      return 'cor aplicada'
    }
    case 'setEffects': {
      const cid = resolveClipId(st, action.clipId)
      const c = needClip(st, action.clipId)
      const add = (action.add ?? []).filter(e => inList(VALID.effects, e))
      const remove = (action.remove ?? []).filter(e => inList(VALID.effects, e))
      let n = 0
      for (const e of add) if (!c.effects.includes(e as ClipEffect)) { st.toggleEffect(cid, e as ClipEffect); n += 1 }
      for (const e of remove) if (c.effects.includes(e as ClipEffect)) { st.toggleEffect(cid, e as ClipEffect); n += 1 }
      if (!n) return 'efeitos já estavam assim'
      return `${n} efeito(s)`
    }
    case 'setTransition': {
      const cid = resolveClipId(st, action.clipId)
      needClip(st, action.clipId)
      if (!inList(VALID.transitions, action.transition)) fail(`transição "${action.transition}" não existe`)
      st.setTransition(cid, action.transition as TransitionType, action.duration ? clamp(action.duration, 0.2, 2) : undefined)
      return action.transition
    }
    case 'setCamera': {
      const cid = resolveClipId(st, action.clipId)
      needClip(st, action.clipId)
      if (!inList(VALID.cameras, action.camera)) fail(`câmera "${action.camera}" não existe`)
      st.updateClip(cid, { camera: action.camera as CameraMove })
      return action.camera
    }
    case 'setAnim': {
      const cid = resolveClipId(st, action.clipId)
      needClip(st, action.clipId)
      const patch: { animIn?: MediaAnim; animOut?: MediaAnim; animDur?: number } = {}
      if (action.animIn !== undefined) {
        if (!inList(VALID.mediaAnims, action.animIn)) fail(`animação de entrada "${action.animIn}" não existe`)
        patch.animIn = action.animIn as MediaAnim
      }
      if (action.animOut !== undefined) {
        if (!inList(VALID.mediaAnims, action.animOut)) fail(`animação de saída "${action.animOut}" não existe`)
        patch.animOut = action.animOut as MediaAnim
      }
      if (action.animDur !== undefined) patch.animDur = clamp(action.animDur, 0.15, 2)
      if (!Object.keys(patch).length) fail('nenhuma animação válida')
      st.updateClip(cid, patch)
      return `${action.animIn ?? action.animOut ?? 'duração'}`
    }
    case 'setArt': {
      const cid = resolveClipId(st, action.clipId)
      needClip(st, action.clipId)
      if (!inList(VALID.art, action.art)) fail(`filtro artístico "${action.art}" não existe`)
      st.updateClip(cid, { art: action.art as ArtEffect })
      return action.art
    }
    case 'setMask': {
      const cid = resolveClipId(st, action.clipId)
      needClip(st, action.clipId)
      if (!inList(VALID.masks, action.mask)) fail(`máscara "${action.mask}" não existe`)
      st.updateClip(cid, { mask: action.mask as MaskShape })
      return action.mask
    }
    case 'setTransform': {
      const cid = resolveClipId(st, action.clipId)
      needClip(st, action.clipId)
      const patch: Record<string, unknown> = {}
      if (action.scale !== undefined) patch.scale = clamp(action.scale, 0.05, 4)
      if (action.x !== undefined) patch.x = clamp(action.x, -1, 1)
      if (action.y !== undefined) patch.y = clamp(action.y, -1, 1)
      if (action.rotation !== undefined) patch.rotation = clamp(action.rotation, -180, 180)
      if (action.opacity !== undefined) patch.opacity = clamp(action.opacity, 0, 1)
      if (action.kenburns !== undefined) patch.kenburns = clamp(action.kenburns, -1, 1)
      if (action.fit === 'cover' || action.fit === 'contain') patch.fit = action.fit
      if (action.backdrop === 'none' || action.backdrop === 'blur') patch.backdrop = action.backdrop
      if (action.flipH !== undefined) patch.flipH = !!action.flipH
      if (!Object.keys(patch).length) fail('nenhum parâmetro de transformação válido')
      st.updateClip(cid, patch as never)
      return 'transformação aplicada'
    }
    case 'setText': {
      const cid = resolveClipId(st, action.clipId)
      const c = needClip(st, action.clipId)
      if (!c.text) fail(`${action.clipId} não é um clipe de texto`)
      const patch: Record<string, unknown> = {}
      if (action.content !== undefined) patch.content = String(action.content).slice(0, 120)
      if (action.color !== undefined) patch.color = String(action.color).slice(0, 24)
      if (action.size !== undefined) patch.size = clamp(action.size, 16, 220)
      if (action.animation !== undefined) {
        if (!inList(VALID.textAnims, action.animation)) fail(`animação de texto "${action.animation}" não existe`)
        patch.animation = action.animation as TextAnimation
      }
      if (action.y !== undefined) patch.y = clamp(action.y, -1, 1)
      if (action.upper !== undefined) patch.upper = !!action.upper
      if (!Object.keys(patch).length) fail('nada para mudar no texto')
      if (action.y !== undefined) useEditor.getState().updateClip(cid, { y: clamp(action.y, -1, 1) })
      const { y: _ignore, ...textPatch } = patch
      void _ignore
      if (Object.keys(textPatch).length) st.updateText(cid, textPatch as never)
      return 'texto atualizado'
    }
    case 'setAudio': {
      const cid = resolveClipId(st, action.clipId)
      needClip(st, action.clipId)
      const patch: Record<string, unknown> = {}
      if (action.volume !== undefined) patch.volume = clamp(action.volume, 0, 2)
      if (action.fadeIn !== undefined) patch.fadeIn = clamp(action.fadeIn, 0, 5)
      if (action.fadeOut !== undefined) patch.fadeOut = clamp(action.fadeOut, 0, 5)
      if (action.muted !== undefined) patch.muted = !!action.muted
      if (action.voiceFx !== undefined) {
        if (!inList(VALID.voiceFx, action.voiceFx)) fail(`efeito de voz "${action.voiceFx}" não existe`)
        patch.voiceFx = action.voiceFx as VoiceFxType
      }
      if (!Object.keys(patch).length) fail('nenhum parâmetro de áudio válido')
      st.updateClip(cid, patch as never)
      return 'áudio ajustado'
    }
    case 'addKeyframe': {
      const cid = resolveClipId(st, action.clipId)
      needClip(st, action.clipId)
      if (!inList(VALID.kfProps, action.prop)) fail(`propriedade "${action.prop}" não animável`)
      st.addKeyframe(cid, action.prop as KfProp, clamp(action.value, -4, 4), action.atLocal !== undefined ? clamp(action.atLocal, 0, 999) : undefined)
      return `${action.prop} = ${round2(action.value)}`
    }
    case 'setProject': {
      const patch: Record<string, string> = {}
      if (action.name) patch.name = String(action.name).slice(0, 60)
      if (action.aspectId) {
        if (!inList(VALID.aspects, action.aspectId)) fail(`formato "${action.aspectId}" não existe`)
        patch.aspectId = action.aspectId
      }
      if (action.bgColor) patch.bgColor = String(action.bgColor).slice(0, 20)
      if (!Object.keys(patch).length) fail('nada para mudar no projeto')
      st.setProject(patch)
      return 'projeto atualizado'
    }
    case 'addTrack': {
      const t = action.trackType
      if (t !== 'video' && t !== 'overlay' && t !== 'text' && t !== 'audio') fail(`tipo de trilha "${t}" inválido`)
      st.addTrack(t)
      return t
    }
    case 'select': {
      const cid = resolveClipId(st, action.clipId)
      needClip(st, action.clipId)
      st.select(cid)
      return cid
    }
    case 'seek': {
      player.seek(clamp(action.time, 0, 3600))
      return `${round2(action.time)}s`
    }
    case 'message': {
      return String(action.text ?? '').slice(0, 200)
    }
    default:
      fail('ação desconhecida')
  }
}

/* ------------------------------------------------------------------ */
/* intent guard — deterministic safety net for explicit media requests  */
/* ------------------------------------------------------------------ */

/**
 * Small models (and the no-key SDK fallback) sometimes describe the media in
 * the reply text but forget the generateVideo/generateImage action in the
 * plan — the user asked for a video and got only texts/SFX. This guard reads
 * the user's message directly: if it carries an explicit generation intent
 * and the plan lacks the matching action, the action is appended with a
 * prompt derived from the message. Deterministic, zero-dependency, and it
 * never removes or rewrites anything the model did plan.
 */
const GEN_VERB = String.raw`(?:por\s+favor,?\s*)?(?:pode(?:rias)?\s+|poderia\s+)?(?:me\s+|pra\s+mim\s+|para\s+mim\s+)?(?:gera|gerar|cria|criar|fa[çc]a|faz|fazer|quero|make|generate|create|draw|desenha|desenhar)`
const TRAILING_CMD = String.raw`\s*(?:e|and)?\s*(?:depois\s*)?(?:adiciona|adicione|coloca|coloque|p[õo]e|botar|colocar|adicionar|joga|junte|juntar)\s*(?:na|no|em|to|in)?\s*(?:a\s+|o\s+|minha\s+)?(?:timeline|trilha|projeto|lista)\s*[.!]?$`

const VIDEO_INTENT = new RegExp(
  `${GEN_VERB}[^.!?\\n]{0,70}(?:v[ií]deo|video|filme(?:\\s+animado)?|clipe\\s+animado)`, 'i',
)
const IMAGE_INTENT = new RegExp(
  `${GEN_VERB}[^.!?\\n]{0,70}(?:imagem|imagen|image|foto|p[ôo]ster|poster|miniatura|thumbnail|capa)`, 'i',
)
const DURATION_HINT = /(\d{1,2})\s*(?:s\b|seg\b|segundos|seconds)/i
const ALLOWED_DURATIONS = ['4', '5', '8', '10']

/** Strip command scaffolding ("gera um vídeo curto de…", "e adiciona na
 *  timeline") leaving the actual content for the engine prompt. */
function derivePrompt(message: string, kind: 'video' | 'image'): string {
  let p = message.trim()
  p = p.replace(new RegExp(`${TRAILING_CMD}`, 'i'), '')
  const noun = kind === 'video'
    ? String.raw`(?:v[ií]deo|video|filme(?:\s+animado)?|clipe\s+animado)`
    : String.raw`(?:imagem|imagen|image|foto|p[ôo]ster|poster|miniatura|thumbnail|capa)`
  p = p.replace(new RegExp(
    `^${GEN_VERB}\\s*(?:um|uma|uns|umas|o|a|os|as|meu|minha)?\\s*(?:v[áa]rias?|algums?|\\d+)?\\s*(?:de\\s+)?${noun}`
    + String.raw`(?:\s+(?:curto|curta|r[áa]pido|r[áa]pida|longo|longa|animado|animada|horizonta[l]|vertica[l]|de\s+ia|com\s+ia|em\s+ia))?`
    + String.raw`(?:\s+(?:de|sobre|com|mostrando|demonstrando|apresentando|d[oe]))?\s*`, 'i',
  ), '')
  // "anima essa imagem de X" → keep the content after the media word
  if (p.length < 3) {
    p = message.replace(new RegExp(TRAILING_CMD, 'i'), '')
      .replace(new RegExp(`^[^.!?\\n]*${noun}\\s*(?:de|sobre|com|mostrando)?\\s*`, 'i'), '')
  }
  // leftover connector/article after the noun strip ("de um astronauta…", "um astronauta…")
  p = p.replace(/^(?:(?:d[oe]|de)\s+)?(?:um|uma|uns|umas|o|a|os|as|meu|minha)\s+/i, '')
  return p.replace(/\s+/g, ' ').trim().slice(0, 400)
}

/** Nearest allowed duration option (or undefined when nothing hints it). */
function deriveDuration(message: string): string | undefined {
  const m = DURATION_HINT.exec(message)
  if (!m) return undefined
  const n = Number(m[1])
  if (!Number.isFinite(n) || n <= 0) return undefined
  return ALLOWED_DURATIONS.reduce((best, d) =>
    Math.abs(Number(d) - n) < Math.abs(Number(best) - n) ? d : best, '5')
}

export function ensureExplicitGenerations(
  message: string,
  actions: CopilotAction[],
): { actions: CopilotAction[]; added: string[] } {
  const added: string[] = []
  const out = [...actions]
  const has = (t: 'generateVideo' | 'generateImage') => out.some(a => a.type === t)

  if (VIDEO_INTENT.test(message) && !has('generateVideo')) {
    const prompt = derivePrompt(message, 'video')
    if (prompt.length >= 3) {
      out.push({
        type: 'generateVideo',
        prompt,
        duration: deriveDuration(message) ?? '5',
      })
      added.push('vídeo IA')
    }
  }
  if (IMAGE_INTENT.test(message) && !has('generateImage')) {
    const prompt = derivePrompt(message, 'image')
    if (prompt.length >= 3) {
      out.push({ type: 'generateImage', prompt })
      added.push('imagem IA')
    }
  }
  return { actions: out, added }
}

/**
 * Execute a whole plan inside one undo checkpoint. Returns the per-action log
 * plus an `undoAll` closure that restores the exact pre-plan state (each
 * mutating step pushed its own history entry — we pop exactly that many).
 */
export async function executeCopilotPlan(
  actions: CopilotAction[],
  onStep?: (log: AppliedAction[]) => void,
): Promise<{ log: AppliedAction[]; undoAll: () => void }> {
  const preLen = useEditor.getState()._past.length
  useEditor.getState().snapshot() // single restore point for the whole plan
  const log: AppliedAction[] = []
  for (const a of actions.slice(0, 24)) {
    let entry: AppliedAction
    try {
      const info = await applyCopilotAction(a)
      entry = { type: a.type, label: ACTION_LABELS[a.type] ?? a.type, ok: true, info }
    } catch (e) {
      entry = { type: a.type, label: ACTION_LABELS[a.type] ?? a.type, ok: false, info: e instanceof Error ? e.message : 'falhou' }
    }
    log.push(entry)
    onStep?.([...log])
  }
  const pushed = Math.max(0, useEditor.getState()._past.length - preLen)
  const undoAll = () => {
    for (let i = 0; i < pushed; i += 1) {
      if (useEditor.getState()._past.length === 0) break
      useEditor.getState().undo()
    }
  }
  return { log, undoAll }
}
