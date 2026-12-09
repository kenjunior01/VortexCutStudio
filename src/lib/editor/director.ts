'use client'

// VortexCut Studio — AI Director client: schema, validation and applier.
// Turns validated AI action lists into real timeline edits (with undo support).
import { useEditor } from './store'
import { player } from './player'
import { DEFAULT_FILTER, DEFAULT_TEXT, MASK_IDS, type Clip, type ClipEffect, type FilterState, type MaskShape, type MediaAsset, type TextAnimation, type TextState, type TransitionType } from './types'
import { defaultClip, makeTextClip } from './utils'
import { computeWaveform, getMusicBuffer, getSfxBuffer, musicDuration } from './procedural'

// ---------- schemas ----------
export type DirectorAction =
  | { type: 'set_project'; name?: string; aspect?: string; bgColor?: string; fps?: number }
  | { type: 'clear_clips' }
  | { type: 'add_scene'; asset: string; duration?: number; filter?: string; effects?: string[]; transition?: string; kenburns?: number; art?: string; flipH?: boolean; flipV?: boolean; mask?: string; temperature?: number; text?: string; textPreset?: string; textDuration?: number; textY?: number }
  | { type: 'add_text'; content: string; preset?: string; start?: number; duration?: number; y?: number; animation?: string; size?: number; color?: string }
  | { type: 'add_music'; id: string; volume?: number }
  | { type: 'add_sfx'; id: string; at: number }
  | { type: 'apply_filter_all'; filter: string }
  | { type: 'add_effect_all'; effect: string }
  | { type: 'apply_art_all'; art: string }
  | { type: 'set_transition'; sceneIndex?: number; transition: string }

export interface DirectorResult {
  title?: string
  description?: string
  narration?: string
  actions: DirectorAction[]
}

// ---------- catalogs (ids must match presets.ts) ----------
const STOCK_IDS = new Set(['v-orbs', 'v-neon', 'v-waves', 'v-sunset', 'v-particles', 'v-fire', 'v-bokeh', 'v-storm', 'img-gradient1', 'img-gradient2', 'img-gradient3', 'img-noise', 'img-spot', 'img-mesh'])
export const STOCK_NAMES: Record<string, string> = {
  'v-orbs': 'Orbs Mágicos', 'v-neon': 'Grid Neon', 'v-waves': 'Ondas Líquidas', 'v-sunset': 'Pôr do Sol',
  'v-particles': 'Partículas', 'v-fire': 'Brasa Fogo', 'v-bokeh': 'Bokeh Urbano', 'v-storm': 'Energia Storm',
  'img-gradient1': 'Aurora', 'img-gradient2': 'Coral', 'img-gradient3': 'Oceano', 'img-noise': 'Ruído', 'img-spot': 'Spot Luz', 'img-mesh': 'Mesh',
}
const MUSIC_IDS = new Set(['music-beat', 'music-lofi', 'music-epic', 'music-corporate', 'music-suspense', 'music-tropical'])
const SFX_IDS = new Set(['sfx-whoosh', 'sfx-riser', 'sfx-pop', 'sfx-ding', 'sfx-boom', 'sfx-tick'])
const FILTER_IDS = new Set(['none', 'cinema', 'vivid', 'vintage', 'bw', 'cold', 'warm', 'neon', 'dream', 'drama', 'retro', 'fade'])
const TRANSITION_IDS = new Set(['none', 'fade', 'slideLeft', 'slideRight', 'slideUp', 'zoom', 'glitch', 'spin', 'pixel', 'wipeRight', 'blurDissolve'])
const EFFECT_IDS = new Set(['vignette', 'grain', 'shake', 'zoomPulse', 'letterbox', 'lightLeak', 'flash', 'mirror'])
const ART_IDS = new Set(['none', 'watercolor', 'oil', 'cartoon', 'halftone'])
const TEXT_PRESET_IDS = new Set(['hook', 'neon', 'caption', 'minimal', 'quote', 'cta', 'count', 'bgcard'])
const TEXT_ANIM_IDS = new Set(['none', 'fadeIn', 'slideUp', 'slideDown', 'pop', 'typewriter', 'bounce', 'wipeIn', 'karaoke'])
const ASPECT_IDS = new Set(['16:9', '9:16', '1:1', '4:5'])

const FILTER_VALUES: Record<string, Partial<FilterState>> = {
  none: {},
  cinema: { contrast: 1.25, saturation: 0.85, brightness: 0.95, hue: -8 },
  vivid: { saturation: 1.6, contrast: 1.15, brightness: 1.05 },
  vintage: { sepia: 0.45, contrast: 0.95, saturation: 0.8, brightness: 1.02 },
  bw: { grayscale: 1, contrast: 1.2 },
  cold: { hue: -25, saturation: 1.1 },
  warm: { hue: 18, saturation: 1.25, brightness: 1.06 },
  neon: { saturation: 1.9, contrast: 1.3, hue: 200 },
  dream: { brightness: 1.12, saturation: 1.15, blur: 1.5, contrast: 0.92 },
  drama: { contrast: 1.45, brightness: 0.9, saturation: 1.1 },
  retro: { saturation: 1.5, hue: -15, contrast: 1.1, sepia: 0.15 },
  fade: { saturation: 0.65, contrast: 0.88, brightness: 1.1 },
}

const TEXT_PRESET_PROPS: Record<string, Partial<TextState> & { y?: number }> = {
  hook: { size: 92, color: '#FACC15', strokeColor: '#000000', strokeWidth: 10, bold: true, animation: 'pop', upper: true, y: -0.32 },
  neon: { size: 80, color: '#22D3EE', strokeColor: '#0e7490', strokeWidth: 3, animation: 'fadeIn', upper: true },
  caption: { size: 58, strokeColor: '#000000', strokeWidth: 8, animation: 'karaoke', y: 0.36 },
  minimal: { size: 54, color: '#E7E5E4', bold: false, animation: 'slideUp', shadow: false },
  quote: { size: 60, color: '#FBCFE8', italic: true, font: 'Georgia', animation: 'typewriter' },
  cta: { size: 64, bgColor: '#7C3AED', bold: true, animation: 'bounce', upper: true, y: 0.4 },
  count: { size: 140, color: '#F87171', strokeColor: '#000', strokeWidth: 12, animation: 'pop', bold: true },
  bgcard: { size: 56, bgColor: '#18181B', bgPadding: 26, animation: 'wipeIn' },
}

// ---------- validation ----------
function str(v: unknown, max = 120): string {
  return typeof v === 'string' ? v.slice(0, max) : ''
}
function num(v: unknown, min: number, max: number, fallback: number): number {
  const n = typeof v === 'number' && isFinite(v) ? v : fallback
  return Math.min(max, Math.max(min, n))
}

/** Normalize + validate an AI action list against known catalogs. */
export function validateActions(actions: unknown[]): DirectorAction[] {
  const out: DirectorAction[] = []
  for (const raw of actions) {
    if (!raw || typeof raw !== 'object') continue
    const a = raw as Record<string, unknown>
    switch (a.type) {
      case 'set_project': {
        const act: DirectorAction = { type: 'set_project' }
        const name = str(a.name, 60)
        if (name) act.name = name
        if (typeof a.aspect === 'string' && ASPECT_IDS.has(a.aspect)) act.aspect = a.aspect
        if (typeof a.bgColor === 'string' && /^#[0-9a-fA-F]{3,8}$/.test(a.bgColor)) act.bgColor = a.bgColor
        if (typeof a.fps === 'number' && [24, 25, 30, 60].includes(a.fps)) act.fps = a.fps
        if (Object.keys(act).length > 1) out.push(act)
        break
      }
      case 'clear_clips':
        out.push({ type: 'clear_clips' })
        break
      case 'add_scene': {
        const asset = str(a.asset, 40)
        if (!STOCK_IDS.has(asset)) break
        const act: DirectorAction = {
          type: 'add_scene',
          asset,
          duration: num(a.duration, 1, 10, asset.startsWith('img-') ? 4 : 3.5),
        }
        const filter = str(a.filter, 20)
        if (filter && FILTER_IDS.has(filter)) act.filter = filter
        const effects = Array.isArray(a.effects)
          ? a.effects.filter(e => typeof e === 'string' && EFFECT_IDS.has(e as string)).slice(0, 3) as string[]
          : []
        if (effects.length) act.effects = effects
        const transition = str(a.transition, 20)
        if (transition && TRANSITION_IDS.has(transition)) act.transition = transition
        if (typeof a.kenburns === 'number' && a.kenburns !== 0) act.kenburns = num(a.kenburns, -0.9, 0.9, 0.4)
        const art = str(a.art, 20)
        if (art && ART_IDS.has(art)) act.art = art
        if (a.flipH === true) act.flipH = true
        if (a.flipV === true) act.flipV = true
        const mask = str(a.mask, 12)
        if (mask && MASK_IDS.includes(mask as MaskShape)) act.mask = mask
        if (typeof a.temperature === 'number') act.temperature = num(a.temperature, -1, 1, 0)
        const text = str(a.text, 90)
        if (text) {
          act.text = text
          const tp = str(a.textPreset, 20)
          if (tp && TEXT_PRESET_IDS.has(tp)) act.textPreset = tp
          if (typeof a.textDuration === 'number') act.textDuration = num(a.textDuration, 0.8, 10, Math.min(act.duration ?? 3, 2.8))
          if (typeof a.textY === 'number') act.textY = num(a.textY, -0.48, 0.48, -0.32)
        }
        out.push(act)
        break
      }
      case 'add_text': {
        const content = str(a.content, 120)
        if (!content) break
        const act: DirectorAction = { type: 'add_text', content, start: num(a.start, 0, 600, 0), duration: num(a.duration, 0.6, 20, 2.8) }
        const preset = str(a.preset, 20)
        if (preset && TEXT_PRESET_IDS.has(preset)) act.preset = preset
        if (typeof a.y === 'number') act.y = num(a.y, -0.48, 0.48, 0.36)
        const anim = str(a.animation, 20)
        if (anim && TEXT_ANIM_IDS.has(anim)) act.animation = anim
        if (typeof a.size === 'number') act.size = num(a.size, 16, 220, 58)
        const color = str(a.color, 12)
        if (color && /^#[0-9a-fA-F]{3,8}$/.test(color)) act.color = color
        out.push(act)
        break
      }
      case 'add_music': {
        const id = str(a.id, 30)
        if (!MUSIC_IDS.has(id)) break
        out.push({ type: 'add_music', id, volume: num(a.volume, 0, 1.5, 0.7) })
        break
      }
      case 'add_sfx': {
        const id = str(a.id, 30)
        if (!SFX_IDS.has(id)) break
        out.push({ type: 'add_sfx', id, at: num(a.at, 0, 600, 0) })
        break
      }
      case 'apply_filter_all': {
        const filter = str(a.filter, 20)
        if (FILTER_IDS.has(filter)) out.push({ type: 'apply_filter_all', filter })
        break
      }
      case 'add_effect_all': {
        const effect = str(a.effect, 20)
        if (EFFECT_IDS.has(effect)) out.push({ type: 'add_effect_all', effect })
        break
      }
      case 'apply_art_all': {
        const art = str(a.art, 20)
        if (ART_IDS.has(art)) out.push({ type: 'apply_art_all', art })
        break
      }
      case 'set_transition': {
        const transition = str(a.transition, 20)
        if (!TRANSITION_IDS.has(transition)) break
        const act: DirectorAction = { type: 'set_transition', transition }
        if (typeof a.sceneIndex === 'number') act.sceneIndex = Math.max(1, Math.round(a.sceneIndex))
        out.push(act)
        break
      }
    }
  }
  return out
}

// ---------- project context (for chat/copilot) ----------
export function projectSummary(): string {
  const st = useEditor.getState()
  const scenes = st.clips
    .filter(c => c.kind === 'media' && (c.trackId === 'v1' || c.trackId.startsWith('trk')))
    .sort((a, b) => a.start - b.start)
  const texts = st.clips.filter(c => c.kind === 'text')
  const dur = st.clips.reduce((m, c) => Math.max(m, c.start + c.duration), 0)
  const lines: string[] = []
  lines.push(`nome=${st.project.name}; formato=${st.project.aspectId}; duração=${dur.toFixed(1)}s; clipes=${st.clips.length}`)
  lines.push(`cenas vídeo: ${scenes.map(c => `${(st.assets[c.assetId ?? '']?.name ?? '?')} ${c.start.toFixed(1)}-${(c.start + c.duration).toFixed(1)}s filtro=${Object.entries(c.filter).filter(([k, v]) => v !== (DEFAULT_FILTER as FilterState)[k as keyof FilterState]).map(([k]) => k).join(',') || 'none'} fx=${c.effects.join('+') || '-'} trans=${c.transition.type}`).join(' | ') || '(vazio)'}`)
  lines.push(`textos: ${texts.map(t => `"${t.text?.content?.slice(0, 30)}" ${t.start.toFixed(1)}s anim=${t.text?.animation}`).join(' | ') || '(nenhum)'}`)
  const audio = st.clips.filter(c => c.trackId.startsWith('a') || st.tracks.find(t => t.id === c.trackId)?.type === 'audio')
  lines.push(`áudio: ${audio.map(a => `${st.assets[a.assetId ?? '']?.name ?? '?'} ${a.start.toFixed(1)}s`).join(' | ') || '(nenhum)'}`)
  return lines.join('\n')
}

// ---------- applier ----------
export interface ApplyReport {
  scenes: number
  texts: number
  music: string | null
  sfx: number
  warnings: string[]
}

/** Apply validated actions to the editor. One undo snapshot for the whole batch. */
export async function applyDirectorActions(actions: DirectorAction[]): Promise<ApplyReport> {
  const report: ApplyReport = { scenes: 0, texts: 0, music: null, sfx: 0, warnings: [] }
  const st = useEditor.getState()
  st.snapshot()
  useEditor.setState({ selectedClipId: null })

  let sceneCount = 0
  // in enhance mode (no clear_clips) new scenes append after the current content
  let sceneCursor = st.clips.reduce((m, c) => Math.max(m, c.start + c.duration), 0)
  let videoTrackId = st.tracks.find(t => t.type === 'video')?.id
  const textTrackId = st.tracks.find(t => t.type === 'text')?.id
  const overlayTrackId = st.tracks.find(t => t.type === 'overlay')?.id

  const assets = { ...useEditor.getState().assets }

  const registerAudioAsset = (id: string, buffer: AudioBuffer | null, prefix: string, fallbackDur: number): MediaAsset => {
    const existing = assets[id]
    if (existing) return existing
    const asset: MediaAsset = {
      id, kind: 'proc-audio', name: id.replace(/^\w+-/, `${prefix}: `), duration: buffer?.duration ?? fallbackDur,
      audioBuffer: buffer, waveform: buffer ? computeWaveform(buffer) : [],
    }
    assets[id] = asset
    return asset
  }

  for (const act of actions) {
    const state = useEditor.getState()
    switch (act.type) {
      case 'set_project': {
        const patch: Partial<{ name: string; aspectId: string; bgColor: string; fps: number }> = {}
        if (act.name) patch.name = act.name
        if (act.aspect) patch.aspectId = act.aspect
        if (act.bgColor) patch.bgColor = act.bgColor
        if (act.fps) patch.fps = act.fps
        if (Object.keys(patch).length) useEditor.setState(s => ({ project: { ...s.project, ...patch } }))
        break
      }
      case 'clear_clips': {
        useEditor.setState({ clips: [] })
        sceneCursor = 0
        player.seek(0)
        break
      }
      case 'add_scene': {
        if (!videoTrackId) videoTrackId = state.tracks.find(t => t.type === 'video')?.id
        if (!videoTrackId) break
        const asset = assets[act.asset]
        if (!asset) {
          report.warnings.push(`asset ausente: ${act.asset}`)
          break
        }
        const dur = act.duration ?? 3.5
        const clip = defaultClip({
          trackId: videoTrackId, kind: 'media', assetId: act.asset,
          name: STOCK_NAMES[act.asset] ?? act.asset,
          start: Math.round(sceneCursor * 100) / 100,
          duration: Math.round(dur * 100) / 100,
          filter: {
            ...DEFAULT_FILTER,
            ...(act.filter ? FILTER_VALUES[act.filter] ?? {} : {}),
            ...(act.temperature !== undefined ? { temperature: act.temperature } : {}),
          },
          effects: (act.effects ?? []) as ClipEffect[],
          transition: { type: (act.transition as TransitionType) || 'fade', duration: 0.6 },
          kenburns: act.kenburns ?? (act.asset.startsWith('img-') ? 0.45 : 0),
          art: (act.art && ART_IDS.has(act.art) ? act.art : undefined) as Clip['art'],
          flipH: act.flipH || undefined,
          flipV: act.flipV || undefined,
          mask: (act.mask && MASK_IDS.includes(act.mask as MaskShape) ? act.mask : undefined) as Clip['mask'],
        })
        useEditor.setState(s => ({ clips: [...s.clips, clip] }))
        sceneCount++
        if (act.text && textTrackId) {
          const preset = act.textPreset ? TEXT_PRESET_PROPS[act.textPreset] : undefined
          const { y: presetY, ...textProps } = preset ?? {}
          const text: TextState = { ...DEFAULT_TEXT, ...textProps, content: act.text }
          const tClip = makeTextClip(textTrackId, clip.start, text, act.textDuration ?? Math.min(dur, 2.8))
          if (act.textY !== undefined) tClip.y = act.textY
          else if (presetY !== undefined) tClip.y = presetY
          useEditor.setState(s => ({ clips: [...s.clips, tClip] }))
          report.texts++
        }
        sceneCursor += dur
        break
      }
      case 'add_text': {
        const track = textTrackId ?? overlayTrackId
        if (!track) break
        const preset = act.preset ? TEXT_PRESET_PROPS[act.preset] : {}
        const { y: presetY, ...textProps } = preset
        const text: TextState = { ...DEFAULT_TEXT, ...textProps, content: act.content }
        if (act.animation && TEXT_ANIM_IDS.has(act.animation)) text.animation = act.animation as TextAnimation
        if (act.size !== undefined) text.size = act.size
        if (act.color) text.color = act.color
        const start = act.start !== undefined && act.start > 0 ? act.start : Math.max(0, player.time)
        const tClip = makeTextClip(track, start, text, act.duration ?? 2.8)
        if (act.y !== undefined) tClip.y = act.y
        else if (presetY !== undefined) tClip.y = presetY
        useEditor.setState(s => ({ clips: [...s.clips, tClip] }))
        report.texts++
        break
      }
      case 'add_music': {
        const audioTrack = state.tracks.find(t => t.type === 'audio')?.id
        if (!audioTrack) break
        const dur = musicDuration(act.id)
        const buffer = await getMusicBuffer(act.id)
        const asset = registerAudioAsset(act.id, buffer, 'Trilha', dur)
        const clip = defaultClip({
          trackId: audioTrack, kind: 'media', assetId: act.id, name: asset.name,
          start: 0, duration: dur, volume: act.volume ?? 0.7, fadeIn: 0.6, fadeOut: 1.8,
        })
        useEditor.setState(s => ({ assets: { ...s.assets, [act.id]: asset }, clips: [...s.clips, clip] }))
        report.music = act.id
        break
      }
      case 'add_sfx': {
        const buffer = await getSfxBuffer(act.id)
        if (!buffer) break
        const audioTracks = state.tracks.filter(t => t.type === 'audio')
        const track = audioTracks.slice(-1)[0]?.id ?? audioTracks[0]?.id
        if (!track) break
        const asset = registerAudioAsset(act.id, buffer, 'SFX', 1)
        const dur = Math.max(0.4, buffer.duration)
        const clip = defaultClip({
          trackId: track, kind: 'media', assetId: act.id, name: asset.name,
          start: act.at, duration: dur, volume: 0.9,
        })
        useEditor.setState(s => ({ assets: { ...s.assets, [act.id]: asset }, clips: [...s.clips, clip] }))
        report.sfx++
        break
      }
      case 'apply_filter_all': {
        const vals = FILTER_VALUES[act.filter] ?? {}
        useEditor.setState(s => ({
          clips: s.clips.map(c => c.kind === 'media' ? { ...c, filter: { ...DEFAULT_FILTER, ...vals } } : c),
        }))
        break
      }
      case 'add_effect_all': {
        useEditor.setState(s => ({
          clips: s.clips.map(c => c.kind === 'media' && !c.effects.includes(act.effect as ClipEffect)
            ? { ...c, effects: [...c.effects, act.effect as ClipEffect] }
            : c),
        }))
        break
      }
      case 'apply_art_all': {
        useEditor.setState(s => ({
          clips: s.clips.map(c => c.kind === 'media'
            ? { ...c, art: (act.art === 'none' ? undefined : (act.art as Clip['art'])) }
            : c),
        }))
        break
      }
      case 'set_transition': {
        useEditor.setState(s => {
          const scenes = s.clips
            .filter(c => c.kind === 'media' && c.trackId === (videoTrackId ?? 'v1'))
            .sort((a, b) => a.start - b.start)
          const idx = (act.sceneIndex ?? scenes.length) - 1
          const target = scenes[idx]
          if (!target) return s
          return {
            clips: s.clips.map(c => c.id === target.id
              ? { ...c, transition: { type: act.transition as TransitionType, duration: c.transition.duration || 0.6 } }
              : c),
          }
        })
        break
      }
    }
  }

  // finalize: merge locally registered audio assets and persist
  useEditor.setState({ assets: { ...useEditor.getState().assets, ...assets } })
  const dur = useEditor.getState().clips.reduce((m, c) => Math.max(m, c.start + c.duration), 0)
  player.setDuration(Math.max(dur, 0.001))
  player.seek(0)
  useEditor.getState().saveNow()
  return report
}

/** Human-readable preview of the plan for the UI */
export function describeActions(actions: DirectorAction[]): { icon: string; label: string }[] {
  return actions.map(a => {
    switch (a.type) {
      case 'set_project': return { icon: '⚙️', label: `Projeto: ${a.name ?? ''} ${a.aspect ? `(${a.aspect})` : ''}` }
      case 'clear_clips': return { icon: '🧹', label: 'Limpar timeline' }
      case 'add_scene': return { icon: '🎬', label: `Cena: ${STOCK_NAMES[a.asset] ?? a.asset} · ${a.duration?.toFixed(1) ?? '3.5'}s${a.filter ? ` · ${a.filter}` : ''}${a.text ? ` · "${a.text.slice(0, 28)}"` : ''}` }
      case 'add_text': return { icon: '📝', label: `Texto: "${a.content.slice(0, 36)}" @${a.start?.toFixed(1) ?? '0'}s` }
      case 'add_music': return { icon: '🎵', label: `Trilha: ${a.id}` }
      case 'add_sfx': return { icon: '💥', label: `SFX: ${a.id} @${a.at.toFixed(1)}s` }
      case 'apply_filter_all': return { icon: '🎨', label: `Filtro em tudo: ${a.filter}` }
      case 'add_effect_all': return { icon: '✨', label: `Efeito em tudo: ${a.effect}` }
      case 'apply_art_all': return { icon: '🖼️', label: `Filtro artístico em tudo: ${a.art}` }
      case 'set_transition': return { icon: '🔀', label: `Transição ${a.sceneIndex ?? ''}: ${a.transition}` }
      default: return { icon: '❓', label: 'Ação desconhecida' }
    }
  })
}
