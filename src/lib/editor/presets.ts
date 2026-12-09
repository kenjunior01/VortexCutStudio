import type { ArtEffect, CameraMove, ClipEffect, FilterState, TextAnimation, TransitionType, VoiceFxType } from './types'

// ---------- FILTER PRESETS ----------
export interface FilterPreset {
  id: string
  name: string
  filter: Partial<FilterState>
  swatch: string // css gradient for the card
}

export const FILTER_PRESETS: FilterPreset[] = [
  { id: 'none', name: 'Original', filter: {}, swatch: 'linear-gradient(135deg,#2a2a35,#3b3b4d)' },
  { id: 'cinema', name: 'Cinema', filter: { contrast: 1.25, saturation: 0.85, brightness: 0.95, hue: -8 }, swatch: 'linear-gradient(135deg,#0f2027,#2c5364)' },
  { id: 'vivid', name: 'Vívido', filter: { saturation: 1.6, contrast: 1.15, brightness: 1.05 }, swatch: 'linear-gradient(135deg,#f953c6,#b91d73)' },
  { id: 'vintage', name: 'Vintage', filter: { sepia: 0.45, contrast: 0.95, saturation: 0.8, brightness: 1.02 }, swatch: 'linear-gradient(135deg,#c79081,#dfa579)' },
  { id: 'bw', name: 'P&B', filter: { grayscale: 1, contrast: 1.2 }, swatch: 'linear-gradient(135deg,#e0e0e0,#3a3a3a)' },
  { id: 'cold', name: 'Frio', filter: { hue: -25, saturation: 1.1, brightness: 1.0 }, swatch: 'linear-gradient(135deg,#4facfe,#00f2fe)' },
  { id: 'warm', name: 'Quente', filter: { hue: 18, saturation: 1.25, brightness: 1.06 }, swatch: 'linear-gradient(135deg,#f6d365,#fda085)' },
  { id: 'neon', name: 'Neon', filter: { saturation: 1.9, contrast: 1.3, hue: 200 }, swatch: 'linear-gradient(135deg,#12c2e9,#f64f59)' },
  { id: 'dream', name: 'Sonho', filter: { brightness: 1.12, saturation: 1.15, blur: 1.5, contrast: 0.92 }, swatch: 'linear-gradient(135deg,#a18cd1,#fbc2eb)' },
  { id: 'drama', name: 'Dramático', filter: { contrast: 1.45, brightness: 0.9, saturation: 1.1 }, swatch: 'linear-gradient(135deg,#232526,#414345)' },
  { id: 'retro', name: 'Retrô 80s', filter: { saturation: 1.5, hue: -15, contrast: 1.1, sepia: 0.15 }, swatch: 'linear-gradient(135deg,#ff008c,#7b2ff7)' },
  { id: 'fade', name: 'Desbotado', filter: { saturation: 0.65, contrast: 0.88, brightness: 1.1 }, swatch: 'linear-gradient(135deg,#d4c5b0,#8f8477)' },
]

// ---------- TRANSITIONS ----------
export interface TransitionPreset {
  id: TransitionType
  name: string
  icon: string
}

export const TRANSITION_PRESETS: TransitionPreset[] = [
  { id: 'fade', name: 'Fade', icon: '◐' },
  { id: 'slideLeft', name: 'Desliza ←', icon: '◄' },
  { id: 'slideRight', name: 'Desliza →', icon: '►' },
  { id: 'slideUp', name: 'Sobe ↑', icon: '▲' },
  { id: 'zoom', name: 'Zoom', icon: '◎' },
  { id: 'glitch', name: 'Glitch', icon: '⌁' },
  { id: 'spin', name: 'Giro', icon: '↻' },
  { id: 'pixel', name: 'Pixel', icon: '▦' },
  { id: 'wipeRight', name: 'Cortina', icon: '▮' },
  { id: 'blurDissolve', name: 'Blur', icon: '≋' },
  { id: 'irisIn', name: 'Íris', icon: '◯' },
  { id: 'flipX', name: 'Flip X', icon: '⇔' },
]

// ---------- CAMERA MOVES ----------
export const CAMERA_MOVES: { id: CameraMove; name: string }[] = [
  { id: 'none', name: 'Estática' },
  { id: 'zoomIn', name: 'Zoom In suave' },
  { id: 'zoomOut', name: 'Zoom Out suave' },
  { id: 'panLeft', name: 'Pan p/ esquerda' },
  { id: 'panRight', name: 'Pan p/ direita' },
  { id: 'zoomPunch', name: 'Zoom Punch (beat)' },
  { id: 'handheld', name: 'Handheld (câmera na mão)' },
  { id: 'orbit', name: 'Órbita' },
  { id: 'riseUp', name: 'Grua sobe' },
]

// ---------- VOICE FX ----------
export const VOICE_FX_PRESETS: { id: VoiceFxType; name: string; emoji: string }[] = [
  { id: 'none', name: 'Natural', emoji: '🎙️' },
  { id: 'chipmunk', name: 'Esquilo', emoji: '🐿️' },
  { id: 'deep', name: 'Grave', emoji: '🐻' },
  { id: 'robot', name: 'Robô', emoji: '🤖' },
  { id: 'echo', name: 'Eco', emoji: '📣' },
  { id: 'radio', name: 'Rádio AM', emoji: '📻' },
  { id: 'stadium', name: 'Estádio', emoji: '🏟️' },
]

// ---------- SPEED RAMPS (curvas de velocidade estilo CapCut) ----------
// Absolute speed multipliers (source-sec per timeline-sec) evenly spaced over
// the clip; the renderer integrates the piecewise-linear curve. The clip's
// `speed` field is kept at the curve average so trimming math stays exact.
export const SPEED_CURVES: { id: string; label: string; points: number[] }[] = [
  { id: 'linear', label: 'Linear (desligado)', points: [] },
  { id: 'suave', label: 'Aceleração suave', points: [0.6, 1.6] },
  { id: 'heroi', label: 'Herói (lento → explosão)', points: [0.4, 3, 0.6] },
  { id: 'montanha', label: 'Montanha-russa', points: [1, 0.35, 2.6, 0.5] },
  { id: 'pulso', label: 'Pulso duplo', points: [1, 2, 1] },
  { id: 'bullet', label: 'Bullet time', points: [2.6, 0.3, 2.6] },
]

/**
 * Timeline-average speed of a ramp = the integral of the piecewise-linear
 * curve over [0,1] = Σ(segment averages) / n. NOT the arithmetic mean of the
 * points (segments are wider than they are tall). Kept in `clip.speed` so
 * trim/end-of-source math matches the ramp exactly.
 */
export function speedCurveAvg(points: number[]): number {
  if (points.length < 2) return 1
  let acc = 0
  for (let i = 0; i < points.length - 1; i++) acc += (points[i] + points[i + 1]) / 2
  const avg = acc / (points.length - 1)
  return Math.round(Math.min(4, Math.max(0.25, avg)) * 100) / 100
}

// ---------- PIP (picture-in-picture) LAYOUTS ----------
export interface PipPreset {
  id: string
  name: string
  scale: number
  x: number
  y: number
  hint: string // emoji grid icon (3x3), big = position
}

export const PIP_PRESETS: PipPreset[] = [
  { id: 'tl', name: 'Sup. esq.', scale: 0.42, x: -0.26, y: -0.28, hint: '◤' },
  { id: 'tr', name: 'Sup. dir.', scale: 0.42, x: 0.26, y: -0.28, hint: '◥' },
  { id: 'bl', name: 'Inf. esq.', scale: 0.42, x: -0.26, y: 0.3, hint: '◣' },
  { id: 'br', name: 'Inf. dir.', scale: 0.42, x: 0.26, y: 0.3, hint: '◢' },
  { id: 'r3', name: 'Terço dir.', scale: 0.5, x: 0.3, y: 0, hint: '▐' },
  { id: 'top', name: 'Faixa topo', scale: 0.55, x: 0, y: -0.3, hint: '▀' },
]

// ---------- TEXT ANIMATIONS ----------
export const TEXT_ANIMATIONS: { id: TextAnimation; name: string }[] = [
  { id: 'none', name: 'Nenhuma' },
  { id: 'fadeIn', name: 'Fade In' },
  { id: 'slideUp', name: 'Sobe' },
  { id: 'slideDown', name: 'Desce' },
  { id: 'pop', name: 'Pop' },
  { id: 'typewriter', name: 'Máquina de Escrever' },
  { id: 'bounce', name: 'Quicar' },
  { id: 'wipeIn', name: 'Entrada Lateral' },
  { id: 'karaoke', name: 'Destaque Pulso' },
]

// ---------- EFFECTS ----------
export const EFFECT_LIST: { id: ClipEffect; name: string; icon: string }[] = [
  { id: 'vignette', name: 'Vinheta', icon: '◯' },
  { id: 'grain', name: 'Granulado', icon: '░' },
  { id: 'shake', name: 'Tremor', icon: '⩙' },
  { id: 'zoomPulse', name: 'Pulso Zoom', icon: '◎' },
  { id: 'letterbox', name: 'Cinema', icon: '▬' },
  { id: 'lightLeak', name: 'Light Leak', icon: '☀' },
  { id: 'flash', name: 'Flash', icon: '⚡' },
  { id: 'mirror', name: 'Espelho', icon: '◭' },
  { id: 'rgbSplit', name: 'RGB Split', icon: '⧉' },
  { id: 'glitch', name: 'Glitch', icon: '▚' },
  { id: 'pixelate', name: 'Pixelate', icon: '▦' },
  { id: 'matrix', name: 'Matrix', icon: '⌗' },
  { id: 'bloom', name: 'Bloom', icon: '❊' },
  { id: 'infrared', name: 'Infrared', icon: '♨' },
]

// ---------- ARTISTIC FILTERS ----------
export const ART_FILTERS: { id: ArtEffect; name: string; icon: string; hint: string }[] = [
  { id: 'none', name: 'Original', icon: '🚫', hint: 'Sem filtro artístico' },
  { id: 'watercolor', name: 'Aquarela', icon: '🖌️', hint: 'Pinceladas suaves com textura de papel' },
  { id: 'oil', name: 'Óleo', icon: '🎨', hint: 'Tinta pastosa com pinceladas marcadas' },
  { id: 'cartoon', name: 'Cartoon', icon: '💥', hint: 'Cores chapadas com contorno de tinta' },
  { id: 'halftone', name: 'Halftone', icon: '⚪', hint: 'Retícula de impressão estilo HQ' },
]

// ---------- FONTS ----------
export const FONT_LIST = [
  { id: 'Arial', name: 'Arial' },
  { id: 'Impact', name: 'Impact' },
  { id: 'Georgia', name: 'Georgia' },
  { id: 'Verdana', name: 'Verdana' },
  { id: 'Courier New', name: 'Courier' },
  { id: 'Trebuchet MS', name: 'Trebuchet' },
  { id: 'Times New Roman', name: 'Times' },
]

// ---------- TEXT PRESETS ----------
export interface TextPreset {
  id: string
  name: string
  preview: string
  sample: string
  props: {
    font?: string; size?: number; color?: string; bold?: boolean; italic?: boolean
    strokeColor?: string; strokeWidth?: number; bgColor?: string; bgPadding?: number; shadow?: boolean
    animation?: TextAnimation; upper?: boolean; y?: number
  }
}

export const TEXT_PRESETS: TextPreset[] = [
  { id: 'hook', name: 'Hook Viral', preview: '#FACC15', sample: 'ESPERA O FINAL!', props: { size: 92, color: '#FACC15', strokeColor: '#000000', strokeWidth: 10, bold: true, animation: 'pop', upper: true, y: -0.32 } },
  { id: 'neon', name: 'Título Neon', preview: '#22D3EE', sample: 'TÍTULO NEON', props: { size: 80, color: '#22D3EE', strokeColor: '#0e7490', strokeWidth: 3, shadow: true, animation: 'fadeIn', upper: true } },
  { id: 'caption', name: 'Legenda Bold', preview: '#FFFFFF', sample: 'legendas automáticas', props: { size: 58, color: '#FFFFFF', strokeColor: '#000000', strokeWidth: 8, animation: 'karaoke', y: 0.36 } },
  { id: 'minimal', name: 'Minimal', preview: '#E7E5E4', sample: 'Menos é mais', props: { size: 54, color: '#E7E5E4', bold: false, animation: 'slideUp', shadow: false } },
  { id: 'quote', name: 'Citação', preview: '#FBCFE8', sample: '"crie. publique. repita."', props: { size: 60, color: '#FBCFE8', italic: true, font: 'Georgia', animation: 'typewriter' } },
  { id: 'cta', name: 'CTA Follow', preview: '#A78BFA', sample: 'SEGUE PARA MAIS →', props: { size: 64, color: '#FFFFFF', bgColor: '#7C3AED', bold: true, animation: 'bounce', upper: true, y: 0.4 } },
  { id: 'count', name: 'Contagem', preview: '#F87171', sample: '3.. 2.. 1..', props: { size: 140, color: '#F87171', strokeColor: '#000', strokeWidth: 12, animation: 'pop', bold: true } },
  { id: 'bgcard', name: 'Cartão', preview: '#111', sample: 'Destaque do dia', props: { size: 56, color: '#FFFFFF', bgColor: '#18181B', bgPadding: 26, animation: 'wipeIn' } },
]

// ---------- ELEMENTS ----------
export interface ElementPreset {
  id: string
  name: string
  glyph: string
  kind: 'emoji' | 'widget'
  color?: string
  category: string
}

export const ELEMENT_PRESETS: ElementPreset[] = [
  { id: 'e-fire', name: 'Fogo', glyph: '🔥', kind: 'emoji', category: 'Reação' },
  { id: 'e-heart', name: 'Curtir', glyph: '❤️', kind: 'emoji', category: 'Reação' },
  { id: 'e-laugh', name: 'Riso', glyph: '😂', kind: 'emoji', category: 'Reação' },
  { id: 'e-shock', name: 'Choque', glyph: '😱', kind: 'emoji', category: 'Reação' },
  { id: 'e-rocket', name: 'Foguete', glyph: '🚀', kind: 'emoji', category: 'Viral' },
  { id: 'e-trend', name: 'Alta', glyph: '📈', kind: 'emoji', category: 'Viral' },
  { id: 'e-money', name: 'Dinheiro', glyph: '💰', kind: 'emoji', category: 'Viral' },
  { id: 'e-star', name: 'Estrela', glyph: '⭐', kind: 'emoji', category: 'Viral' },
  { id: 'e-100', name: 'Cem', glyph: '💯', kind: 'emoji', category: 'Viral' },
  { id: 'e-point', name: 'Apontar', glyph: '👉', kind: 'emoji', category: 'Setas' },
  { id: 'e-down', name: 'Para Baixo', glyph: '👇', kind: 'emoji', category: 'Setas' },
  { id: 'e-arrow', name: 'Seta', glyph: '➡️', kind: 'emoji', category: 'Setas' },
  { id: 'w-sub', name: 'Botão Seguir', glyph: 'CTA-SUBSCRIBE', kind: 'widget', color: '#EF4444', category: 'Marketing' },
  { id: 'w-like', name: 'Botão Like', glyph: 'CTA-LIKE', kind: 'widget', color: '#8B5CF6', category: 'Marketing' },
  { id: 'w-link', name: 'Link na Bio', glyph: 'CTA-LINK', kind: 'widget', color: '#0EA5E9', category: 'Marketing' },
  { id: 'w-bar', name: 'Barra Progresso', glyph: 'WIDGET-BAR', kind: 'widget', color: '#22D3EE', category: 'Marketing' },
  { id: 'w-price', name: 'Etiqueta Preço', glyph: 'WIDGET-PRICE', kind: 'widget', color: '#10B981', category: 'Marketing' },
  { id: 'w-live', name: 'Ao Vivo', glyph: 'WIDGET-LIVE', kind: 'widget', color: '#EF4444', category: 'Marketing' },
]

// ---------- SFX ----------
export const SFX_LIST = [
  { id: 'sfx-whoosh', name: 'Whoosh', emoji: '🌬️' },
  { id: 'sfx-riser', name: 'Riser', emoji: '📈' },
  { id: 'sfx-pop', name: 'Pop', emoji: '💥' },
  { id: 'sfx-ding', name: 'Ding', emoji: '🔔' },
  { id: 'sfx-boom', name: 'Impacto', emoji: '💣' },
  { id: 'sfx-tick', name: 'Tick', emoji: '⏱️' },
]

// ---------- MUSIC LIBRARY ----------
export const MUSIC_LIST = [
  { id: 'music-beat', name: 'Beat Viral', bpm: 120, mood: 'Energético', color: '#8B5CF6' },
  { id: 'music-lofi', name: 'Lo-Fi Chill', bpm: 85, mood: 'Relaxado', color: '#10B981' },
  { id: 'music-epic', name: 'Épico Cinematic', bpm: 100, mood: 'Intenso', color: '#F59E0B' },
  { id: 'music-corporate', name: 'Corporate Up', bpm: 110, mood: 'Motivacional', color: '#22D3EE' },
  { id: 'music-suspense', name: 'Suspense', bpm: 95, mood: 'Tensão', color: '#EF4444' },
  { id: 'music-tropical', name: 'Tropical Pop', bpm: 128, mood: 'Verão', color: '#F472B6' },
]

// ---------- STOCK VIDEO (procedural) ----------
export const STOCK_VIDEO_LIST = [
  { id: 'v-orbs', name: 'Orbs Mágicos', duration: 8, color: '#8B5CF6' },
  { id: 'v-neon', name: 'Grid Neon', duration: 8, color: '#22D3EE' },
  { id: 'v-waves', name: 'Ondas Líquidas', duration: 8, color: '#0EA5E9' },
  { id: 'v-sunset', name: 'Pôr do Sol', duration: 8, color: '#F59E0B' },
  { id: 'v-particles', name: 'Partículas', duration: 8, color: '#A78BFA' },
  { id: 'v-fire', name: 'Brasa Fogo', duration: 8, color: '#EF4444' },
  { id: 'v-bokeh', name: 'Bokeh Urbano', duration: 8, color: '#F472B6' },
  { id: 'v-storm', name: 'Energia Storm', duration: 8, color: '#10B981' },
]

export const STOCK_IMAGE_LIST = [
  { id: 'img-gradient1', name: 'Gradiente Aurora', color: '#8B5CF6' },
  { id: 'img-gradient2', name: 'Gradiente Coral', color: '#F472B6' },
  { id: 'img-gradient3', name: 'Gradiente Oceano', color: '#0EA5E9' },
  { id: 'img-noise', name: 'Textura Ruído', color: '#71717A' },
  { id: 'img-spot', name: 'Spot Luz', color: '#FACC15' },
  { id: 'img-mesh', name: 'Mesh Moderno', color: '#10B981' },
]

// ---------- TEMPLATES (viral/marketing) ----------
export interface TemplateDef {
  id: string
  name: string
  desc: string
  badge: string
  gradient: string
  aspect: string
  music?: string
  build: () => {
    aspect: string
    music?: string
    videoClips: { assetId: string; start: number; duration: number; transition?: TransitionType; filter?: string; effects?: ClipEffect[] }[]
    texts: { preset: string; content: string; start: number; duration: number; y?: number }[]
    sfx?: { id: string; at: number }[]
  }
}

export const TEMPLATES: TemplateDef[] = [
  {
    id: 'tpl-reels-hook',
    name: 'Reels Hook Viral',
    desc: 'Gancho forte + ritmo acelerado para prender nos 3 primeiros segundos',
    badge: 'VIRAL',
    gradient: 'linear-gradient(135deg,#8B5CF6,#EC4899)',
    aspect: '9:16',
    music: 'music-beat',
    build: () => ({
      aspect: '9:16',
      music: 'music-beat',
      videoClips: [
        { assetId: 'v-orbs', start: 0, duration: 2.5, transition: 'zoom', filter: 'vivid', effects: ['zoomPulse'] },
        { assetId: 'v-neon', start: 2.5, duration: 2.5, transition: 'slideLeft', filter: 'neon' },
        { assetId: 'v-fire', start: 5, duration: 3, transition: 'glitch', filter: 'drama', effects: ['shake'] },
      ],
      texts: [
        { preset: 'hook', content: 'PARE! ISSO MUDA TUDO', start: 0.2, duration: 2.2, y: -0.3 },
        { preset: 'caption', content: 'salva esse vídeo agora', start: 2.6, duration: 2.2, y: 0.36 },
        { preset: 'cta', content: 'SEGUE PARA MAIS →', start: 5.2, duration: 2.6, y: 0.4 },
      ],
      sfx: [{ id: 'sfx-riser', at: 0 }, { id: 'sfx-boom', at: 5 }],
    }),
  },
  {
    id: 'tpl-promo',
    name: 'Promo de Produto',
    desc: 'Anúncio direto ao ponto com preço e chamada para ação',
    badge: 'MARKETING',
    gradient: 'linear-gradient(135deg,#22D3EE,#8B5CF6)',
    aspect: '1:1',
    music: 'music-corporate',
    build: () => ({
      aspect: '1:1',
      music: 'music-corporate',
      videoClips: [
        { assetId: 'img-mesh', start: 0, duration: 2, transition: 'fade', filter: 'warm' },
        { assetId: 'v-bokeh', start: 2, duration: 3, transition: 'slideUp', filter: 'vivid' },
        { assetId: 'img-spot', start: 5, duration: 3, transition: 'zoom', filter: 'warm', effects: ['lightLeak'] },
      ],
      texts: [
        { preset: 'neon', content: 'LANÇAMENTO', start: 0.2, duration: 1.8 },
        { preset: 'bgcard', content: 'Solução que vende por você', start: 2.2, duration: 2.6 },
        { preset: 'count', content: '-50% HOJE', start: 5.1, duration: 2.8 },
      ],
      sfx: [{ id: 'sfx-ding', at: 0.2 }, { id: 'sfx-pop', at: 5.1 }],
    }),
  },
  {
    id: 'tpl-vlog',
    name: 'Vlog Viagem',
    desc: 'Estética cinematográfica com letterbox e trilha épica',
    badge: 'CINEMA',
    gradient: 'linear-gradient(135deg,#F59E0B,#EF4444)',
    aspect: '16:9',
    music: 'music-epic',
    build: () => ({
      aspect: '16:9',
      music: 'music-epic',
      videoClips: [
        { assetId: 'v-sunset', start: 0, duration: 4, transition: 'fade', filter: 'warm', effects: ['letterbox'] },
        { assetId: 'v-waves', start: 4, duration: 4, transition: 'blurDissolve', filter: 'cinema', effects: ['letterbox'] },
        { assetId: 'v-particles', start: 8, duration: 4, transition: 'wipeRight', filter: 'dream', effects: ['letterbox', 'lightLeak'] },
      ],
      texts: [
        { preset: 'minimal', content: 'capítulo 01 — partida', start: 0.5, duration: 3, y: 0.4 },
        { preset: 'quote', content: '"o caminho importa mais que o destino"', start: 8.3, duration: 3.4 },
      ],
    }),
  },
  {
    id: 'tpl-podcast',
    name: 'Corte de Podcast',
    desc: 'Clips verticais com legenda karaoke pronta para TikTok',
    badge: 'TRECHO',
    gradient: 'linear-gradient(135deg,#10B981,#22D3EE)',
    aspect: '9:16',
    music: 'music-lofi',
    build: () => ({
      aspect: '9:16',
      music: 'music-lofi',
      videoClips: [
        { assetId: 'v-storm', start: 0, duration: 4, transition: 'fade', filter: 'fade', effects: ['vignette'] },
        { assetId: 'v-orbs', start: 4, duration: 4, transition: 'slideRight', filter: 'cold', effects: ['vignette'] },
      ],
      texts: [
        { preset: 'caption', content: 'ninguém te conta isso...', start: 0.3, duration: 3.4, y: 0.36 },
        { preset: 'caption', content: 'e é por isso que você trava', start: 4.3, duration: 3.4, y: 0.36 },
        { preset: 'hook', content: 'PARTE 1 🔥', start: 0.2, duration: 2, y: -0.34 },
      ],
    }),
  },
  {
    id: 'tpl-flash',
    name: 'Anúncio Flash 10s',
    desc: 'Oferta relâmpago com contagem e urgência',
    badge: 'OFERTA',
    gradient: 'linear-gradient(135deg,#EF4444,#F59E0B)',
    aspect: '4:5',
    music: 'music-tropical',
    build: () => ({
      aspect: '4:5',
      music: 'music-tropical',
      videoClips: [
        { assetId: 'v-fire', start: 0, duration: 3.3, transition: 'zoom', filter: 'retro', effects: ['shake'] },
        { assetId: 'v-neon', start: 3.3, duration: 3.3, transition: 'glitch', filter: 'neon' },
        { assetId: 'img-spot', start: 6.6, duration: 3.4, transition: 'pixel', filter: 'vivid' },
      ],
      texts: [
        { preset: 'count', content: 'SÓ HOJE!', start: 0.2, duration: 3 },
        { preset: 'hook', content: 'ÚLTIMAS UNIDADES', start: 3.5, duration: 3 },
        { preset: 'cta', content: 'ARRASTA PRA CIMA 🛒', start: 6.8, duration: 3, y: 0.4 },
      ],
      sfx: [{ id: 'sfx-tick', at: 0 }, { id: 'sfx-ding', at: 6.8 }],
    }),
  },
]
