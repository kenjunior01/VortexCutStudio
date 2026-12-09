// VortexCut Studio — Core types
export type TrackType = 'video' | 'overlay' | 'text' | 'audio'

export type AssetKind = 'proc-video' | 'proc-image' | 'video' | 'image' | 'audio' | 'proc-audio'

export interface AspectPreset {
  id: string
  label: string
  ratio: number // width / height
  width: number
  height: number
  hint: string
}

export interface ProceduralDraw {
  (ctx: CanvasRenderingContext2D, t: number, w: number, h: number): void
}

export interface MediaAsset {
  id: string
  kind: AssetKind
  name: string
  duration: number // seconds
  // for proc assets: draw function & thumbnail
  draw?: ProceduralDraw
  thumbnail?: string // dataURL
  // full image source (dataURL) — lets AI-generated images survive reloads
  dataUrl?: string
  // for imported assets
  el?: HTMLVideoElement | HTMLImageElement | HTMLCanvasElement | null
  audioBuffer?: AudioBuffer | null
  waveform?: number[] // peaks 0..1
  tags?: string[]
  category?: string
}

export interface FilterState {
  brightness: number // 0..2 (1 = normal)
  contrast: number // 0..2
  saturation: number // 0..2
  hue: number // -180..180
  blur: number // 0..20 px
  sepia: number // 0..1
  grayscale: number // 0..1
  temperature: number // -1..1 (negative = cool, positive = warm)
  tint: number // -1..1 (negative = green, positive = magenta)
}

export type TransitionType =
  | 'none' | 'fade' | 'slideLeft' | 'slideRight' | 'slideUp'
  | 'zoom' | 'glitch' | 'spin' | 'pixel' | 'wipeRight' | 'blurDissolve'
  | 'irisIn' | 'flipX'

export interface Transition {
  type: TransitionType
  duration: number // seconds
}

export type TextAnimation =
  | 'none' | 'fadeIn' | 'slideUp' | 'slideDown' | 'pop' | 'typewriter' | 'bounce' | 'wipeIn' | 'karaoke'
  // sticker motions (elements)
  | 'spin' | 'shakeLoop' | 'wiggle' | 'float' | 'popOut'

/** Animations available to sticker/element clips. */
export const ELEMENT_ANIMATIONS: { id: TextAnimation; label: string }[] = [
  { id: 'pop', label: 'Pop' },
  { id: 'fadeIn', label: 'Aparecer' },
  { id: 'bounce', label: 'Quicar' },
  { id: 'spin', label: 'Girar' },
  { id: 'wiggle', label: 'Balançar' },
  { id: 'shakeLoop', label: 'Tremer' },
  { id: 'float', label: 'Flutuar' },
  { id: 'popOut', label: 'Pop + Sumir' },
  { id: 'none', label: 'Parado' },
]

export type ClipEffect =
  | 'vignette' | 'grain' | 'shake' | 'zoomPulse' | 'letterbox' | 'lightLeak' | 'flash' | 'mirror'
  | 'rgbSplit' | 'glitch'
  | 'pixelate' | 'matrix' | 'bloom' | 'infrared'

/** Blend mode used when compositing a clip over what's behind it. */
export type BlendMode =
  | 'normal' | 'multiply' | 'screen' | 'overlay' | 'softLight'
  | 'hardLight' | 'lighten' | 'darken' | 'difference'

export const BLEND_MODES: { id: BlendMode; label: string }[] = [
  { id: 'normal', label: 'Normal' },
  { id: 'screen', label: 'Tela (claro)' },
  { id: 'multiply', label: 'Multiplicar (escuro)' },
  { id: 'overlay', label: 'Sobrepor' },
  { id: 'softLight', label: 'Luz suave' },
  { id: 'hardLight', label: 'Luz forte' },
  { id: 'lighten', label: 'Clarear' },
  { id: 'darken', label: 'Escurecer' },
  { id: 'difference', label: 'Diferença (psicodélico)' },
]

/** Chroma-key settings: removes pixels close to `color` (green/blue screen). */
export interface ChromaKey {
  color: string // hex key color, e.g. '#00B140'
  similarity: number // 0..1 how wide the match range is
  feather: number // 0..1 edge softness
  spill: boolean // suppress key-color tint on kept edges
}

export const CHROMA_PRESETS: { label: string; color: string }[] = [
  { label: 'Verde', color: '#00B140' },
  { label: 'Azul', color: '#0047BB' },
  { label: 'Magenta', color: '#FF00A0' },
  { label: 'Preto', color: '#0A0A0A' },
  { label: 'Branco', color: '#F5F5F5' },
]

/** Entrance/exit animation presets for media clips (CapCut-style). */
export type MediaAnim =
  | 'none' | 'fade' | 'zoomIn' | 'zoomOut' | 'slideLeft'
  | 'slideRight' | 'slideUp' | 'slideDown' | 'pop' | 'spin'

export const MEDIA_ANIMS: { id: MediaAnim; label: string }[] = [
  { id: 'none', label: 'Nenhuma' },
  { id: 'fade', label: 'Desvanecer' },
  { id: 'zoomIn', label: 'Zoom aproximar' },
  { id: 'zoomOut', label: 'Zoom afastar' },
  { id: 'slideLeft', label: 'Deslizar da direita' },
  { id: 'slideRight', label: 'Deslizar da esquerda' },
  { id: 'slideUp', label: 'Subir' },
  { id: 'slideDown', label: 'Descer' },
  { id: 'pop', label: 'Pop elástico' },
  { id: 'spin', label: 'Giro' },
]

/** Cinematic camera-move preset applied over the whole clip duration. */
export type CameraMove =
  | 'none' | 'zoomIn' | 'zoomOut' | 'panLeft' | 'panRight'
  | 'zoomPunch' | 'handheld' | 'orbit' | 'riseUp'

/** Voice/audio effect chain applied when scheduling the clip's audio. */
export type VoiceFxType =
  | 'none' | 'chipmunk' | 'deep' | 'robot' | 'echo' | 'radio' | 'stadium'

/** Artistic look applied to the clip frame (canvas/SVG post-process) */
export type ArtEffect = 'none' | 'watercolor' | 'oil' | 'cartoon' | 'halftone'

/** Shape mask cropped over the clip frame. */
export type MaskShape = 'none' | 'circle' | 'rounded' | 'star' | 'heart' | 'hexagon' | 'diamond'

export const MASK_IDS: MaskShape[] = ['none', 'circle', 'rounded', 'star', 'heart', 'hexagon', 'diamond']

export type ClipKind = 'media' | 'text' | 'element'

export interface TextState {
  content: string
  font: string
  size: number // relative to canvas height: px at 1080 baseline
  color: string
  bold: boolean
  italic: boolean
  align: 'left' | 'center' | 'right'
  strokeColor: string
  strokeWidth: number
  bgColor: string // 'transparent' or color
  bgPadding: number
  shadow: boolean
  animation: TextAnimation
  animDuration: number // seconds
  upper: boolean
}

export interface ElementState {
  glyph: string // emoji or text token like "BAR", "CTA-SUBSCRIBE"
  size: number
  color: string
  animation: TextAnimation
  animDuration: number
}

/** Blurred backdrop drawn behind a contain-fit clip (CapCut-style "Fundo"). */
export type BackdropMode = 'none' | 'blur'

// ---------- keyframes (CapCut-style ◆ property animation) ----------

/** Animated transform properties. Values live in KEYFRAME UNITS:
 *  scale/opacity are MULTIPLIERS over the clip's base value (1 = neutral),
 *  x/y are RELATIVE offsets in the same −1..1 space as clip.x/clip.y,
 *  rotation is ADDITIVE degrees — so keyframes compose with camera moves,
 *  Ken Burns and entrance/exit animations instead of fighting them. */
export type KfProp = 'scale' | 'x' | 'y' | 'rotation' | 'opacity'

/** One diamond: t is normalized time inside the clip (0..1, list kept sorted),
 *  v is the property value in keyframe units at that moment. */
export interface Keyframe {
  t: number
  v: number
}

/** Per-property keyframe lists. Every property is independent and optional. */
export interface KeyframeSet {
  scale?: Keyframe[]
  x?: Keyframe[]
  y?: Keyframe[]
  rotation?: Keyframe[]
  opacity?: Keyframe[]
}

export interface Clip {
  id: string
  trackId: string
  kind: ClipKind
  assetId?: string
  name: string
  start: number // timeline seconds
  duration: number // timeline seconds (after speed)
  trimIn: number // source seconds
  // transform
  scale: number
  x: number // -1..1 relative offset
  y: number
  rotation: number // deg
  opacity: number // 0..1
  flipH?: boolean
  flipV?: boolean
  crop?: { l: number; r: number; t: number; b: number } // fraction trimmed from each side (0..0.45)
  mask?: MaskShape
  speed: number
  /** Speed ramp: absolute speed multipliers evenly spaced over the clip
   *  (piecewise-linear). `speed` holds the curve average so end-of-source
   *  math stays consistent. undefined = linear speed. */
  speedCurve?: number[]
  /** Play the source backwards (video/proc/image only — audio is skipped). */
  reverse?: boolean
  fit: 'cover' | 'contain'
  /** Fill for the bars left by fit:'contain' — project color or blurred copy. */
  backdrop?: BackdropMode
  kenburns: number // 0 = off, positive = zoom-in strength, negative = zoom-out
  camera?: CameraMove // cinematic camera preset ('none'/undefined = off)
  // color
  filter: FilterState
  effects: ClipEffect[]
  art?: ArtEffect
  // audio
  volume: number // 0..2
  fadeIn: number
  fadeOut: number
  muted: boolean
  voiceFx?: VoiceFxType // voice effect ('none'/undefined = dry)
  // transition applied at clip start (incoming)
  transition: Transition
  // text
  text?: TextState
  element?: ElementState
  color?: string // clip label color
  // compositing
  blend?: BlendMode // how the clip mixes with what's behind ('normal'/undefined = plain)
  chroma?: ChromaKey // green/blue screen removal (undefined = off)
  animIn?: MediaAnim // entrance animation (undefined/'none' = off)
  animOut?: MediaAnim // exit animation (undefined/'none' = off)
  animDur?: number // entrance/exit animation duration in seconds
  kf?: KeyframeSet // ◆ property keyframes (undefined = static transform)
}

export interface Track {
  id: string
  type: TrackType
  name: string
  muted: boolean
  locked: boolean
  hidden: boolean
}

export interface ProjectState {
  name: string
  aspectId: string
  fps: number
  bgColor: string
}

/** Timeline marker (CapCut-style flag). Lives outside undo history. */
export interface Marker {
  id: string
  t: number // timeline seconds
  label?: string
  color: string
}

export interface EditorData {
  tracks: Track[]
  clips: Clip[]
  project: ProjectState
}

export const DEFAULT_FILTER: FilterState = {
  brightness: 1, contrast: 1, saturation: 1, hue: 0, blur: 0, sepia: 0, grayscale: 0,
  temperature: 0, tint: 0,
}

export const DEFAULT_TEXT: TextState = {
  content: 'Seu texto aqui',
  font: 'Arial',
  size: 72,
  color: '#FFFFFF',
  bold: true,
  italic: false,
  align: 'center',
  strokeColor: '#000000',
  strokeWidth: 0,
  bgColor: 'transparent',
  bgPadding: 18,
  shadow: true,
  animation: 'fadeIn',
  animDuration: 0.5,
  upper: false,
}

export const ASPECTS: AspectPreset[] = [
  { id: '16:9', label: '16:9', ratio: 16 / 9, width: 1280, height: 720, hint: 'YouTube' },
  { id: '9:16', label: '9:16', ratio: 9 / 16, width: 720, height: 1280, hint: 'Reels/TikTok' },
  { id: '1:1', label: '1:1', ratio: 1, width: 1000, height: 1000, hint: 'Feed' },
  { id: '4:5', label: '4:5', ratio: 4 / 5, width: 864, height: 1080, hint: 'Instagram' },
]

export function getAspect(id: string): AspectPreset {
  return ASPECTS.find(a => a.id === id) ?? ASPECTS[0]
}
