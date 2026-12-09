// VortexCut Studio — AI editing copilot (SERVER-ONLY).
// The client sends a compact snapshot of the editor (project, tracks, clips,
// library ids) plus the user's request. The VortexAI chat engine returns a
// strict JSON plan of editing actions which the client executes against the
// editor store. This route only orchestrates: prompt + validation + clamps.
// Robustness: if the dedicated chat lane has no keys or fails, the built-in
// studio SDK chat engine takes over so the copilot works out of the box.
import { collectChat, extractJson, IDENTITY_GUARD } from '@/lib/ai/engine'

export const dynamic = 'force-dynamic'
export const maxDuration = 300

const MAX_ACTIONS = 24
const MAX_SNAPSHOT_CHARS = 60_000
const MAX_MESSAGE_CHARS = 2000

interface CopilotBody {
  message?: string
  snapshot?: unknown
  history?: { role: string; content: string }[]
  thinking?: boolean
}

const SYSTEM = `
Você é o VortexAI Copilot, o copiloto de edição de vídeo do VortexCut Studio. Você NÃO é um chatbot genérico: você enxerga o projeto aberto do usuário (snapshot JSON) e devolve UM PLANO de ações que o editor executa automaticamente.

FORMATO DE RESPOSTA (obrigatório, sem texto fora do JSON):
{"reply": "explicação curta em PT-BR do que você vai fazer (1-3 frases)",
 "actions": [ {"type": "...", ...}, ... ]}

REGRAS ABSOLUTAS
1. Use SOMENTE ids reais presentes no snapshot (clips[].id, library.*). Nunca invente ids.
2. Ações são executadas em ordem, de cima para baixo. Máximo ${'{'}MAX_ACTIONS${'}'} ações.
3. Para colocar mídias use addAsset (assetId de library.stockVideos/stockImages), addMusic, addSfx, addText, addElement.
4. Para gerar cenas novas use generateImage (prompt descritivo); para cenas EM MOVIMENTO use generateVideo (texto→vídeo, duração 4/5/8/10s). generateVideo entra numa fila de trabalho e o clipe cai automaticamente na timeline quando ficar pronto — então NUNCA use "__NOVO__" depois de um generateVideo (o clipe ainda não existe durante o plano), coloque-o por ÚLTIMO e no máximo 1-2 por plano. Para locução use narrate (texto em PT-BR).
5. Para editar clipes existentes referencie clips[].id em clipId: moveClip, trimClip, setDuration, deleteClip, duplicateClip, setSpeed, setFilter, setColor, setEffects, setTransition, setCamera, setAnim, setArt, setMask, setTransform, setText, setAudio, addKeyframe.
6. Utilitários: splitAt (time), tightenGaps, setProject, addTrack, select, seek, message (nota ao usuário).
7. Valorize o pedido do usuário: se ele pediu "mais cinematográfico", aplique filtros+letterbox+câmera+trilha coerentes; se pediu "viral", use hook+legendas+SFX+zoomPulse.
8. Durações: mantenha a timeline coerente (clipes contíguos sem buracos quando fizer sentido; tightenGaps fecha vãos). Respeite o aspect do projeto para gerar imagens.
9. Se o pedido for só uma pergunta/conselho, devolva reply caprichado e actions vazias (ou só message/seek/select).
10. Nunca execute ações destrutivas (deleteClip) sem que o usuário tenha pedido mudanças estruturais ou você tenha explicado no reply.
11. CONGRUÊNCIA reply↔ações: tudo que você anunciar no reply DEVE virar uma ação correspondente em actions. Prometeu texto hook? Inclua addText. Prometeu trilha? Inclua addMusic. Prometeu riser? Inclua addSfx. Nunca narre uma ação sem emiti-la.
12. Planos de composição (pedidos de "monte/crie/adicione") devem ser completos e aproveitar a biblioteca: cena de fundo (addAsset ou generateImage), trilha coerente (addMusic), sfx no impacto (addSfx), textos nos momentos certos (addText com preset e at explícitos) e tightenGaps no fim.

DICAS DE ESTILO (editor de verdade)
- Gancho: texto preset "hook" nos primeiros 0.2s + sfx-riser + filtro vivid/neon + zoomPulse.
- Cinema: filtro cinema/drama + letterbox + câmera zoomIn/handheld + trilha music-epic + transições fade/blurDissolve.
- Legenda: preset "caption" com y 0.36 por trecho narrado; narração com narrate em blocos de 1-2 frases.
- CTA final: preset "cta" + sfx-ding.
- Ritmo: clipes de 2-3s em Reels (9:16), 3-5s em 16:9; cortes em transições de 0.4-0.6s.

EXEMPLO DE PLANO COMPLETO (siga este nível de detalhe em pedidos de composição):
{"reply": "Vou montar o gancho de 8s: cena de brasa ao fundo com filtro vívido, trilha energética, riser na abertura, texto hook e legenda, fechando sem vãos.",
 "actions": [
   {"type": "addAsset", "assetId": "v-fire", "at": 0, "duration": 4},
   {"type": "setFilter", "clipId": "__NOVO__", "presetId": "vivid"},
   {"type": "setEffects", "clipId": "__NOVO__", "add": ["zoomPulse"]},
   {"type": "addText", "content": "O CAFÉ QUE MUDA TUDO", "preset": "hook", "at": 0.2, "duration": 2.4},
   {"type": "addText", "content": "torra artesanal · grãos selecionados", "preset": "caption", "at": 2.8, "duration": 3.4, "y": 0.36},
   {"type": "addMusic", "musicId": "music-beat"},
   {"type": "addSfx", "sfxId": "sfx-riser", "at": 0},
   {"type": "addSfx", "sfxId": "sfx-ding", "at": 6.6},
   {"type": "tightenGaps"},
   {"type": "seek", "time": 0}
 ]}
O token "clipId": "__NOVO__" refere-se ao clipe criado pela AÇÃO ANTERIOR (addAsset/addText/generateImage) — use-o para estilizar o que você acabou de criar. Para clipes que já existem no snapshot, use o id real de clips[].id. Nunca invente outros ids.
AÇÕES MÍNIMAS: em pedidos de composição ("monte", "crie", "adicione um vídeo de..."), emita NO MÍNIMO 5 ações cobrindo: mídia base (com filtro/efeito via __NOVO__), texto hook, trilha, sfx e ajuste final (tightenGaps/seek).`

function clampNum(v: unknown, min: number, max: number, fallback?: number): number | undefined {
  if (typeof v !== 'number' || !Number.isFinite(v)) return fallback
  return Math.min(max, Math.max(min, v))
}

function cleanStr(v: unknown, max: number): string | undefined {
  if (typeof v !== 'string') return undefined
  const s = v.replace(/[\u0000-\u001f]+/g, ' ').trim()
  return s ? s.slice(0, max) : undefined
}

function strArr(v: unknown, max: number): string[] | undefined {
  if (!Array.isArray(v)) return undefined
  const out = v.filter(x => typeof x === 'string' && x.length <= 40).map(x => (x as string).slice(0, 40)).slice(0, 8)
  return out.length ? out : undefined
}

/** Normalize one raw action from the model into a safe, typed action. */
function normalizeAction(raw: unknown): Record<string, unknown> | null {
  if (typeof raw !== 'object' || raw === null) return null
  const r = raw as Record<string, unknown>
  const type = typeof r.type === 'string' ? r.type.slice(0, 24) : ''
  const known = new Set([
    'addAsset', 'addText', 'addElement', 'addMusic', 'addSfx', 'generateImage', 'generateVideo', 'narrate',
    'moveClip', 'trimClip', 'setDuration', 'deleteClip', 'duplicateClip', 'splitAt', 'tightenGaps',
    'setSpeed', 'setFilter', 'setColor', 'setEffects', 'setTransition', 'setCamera', 'setAnim',
    'setArt', 'setMask', 'setTransform', 'setText', 'setAudio', 'addKeyframe', 'setProject',
    'addTrack', 'select', 'seek', 'message',
  ])
  if (!known.has(type)) return null
  const out: Record<string, unknown> = { type }
  const s = (k: string, max = 200) => {
    const v = cleanStr(r[k], max)
    if (v !== undefined) out[k] = v
  }
  const n = (k: string, min: number, max: number) => {
    const v = clampNum(r[k], min, max)
    if (v !== undefined) out[k] = v
  }
  const b = (k: string) => {
    if (typeof r[k] === 'boolean') out[k] = r[k]
  }
  switch (type) {
    case 'addAsset': s('assetId', 80); n('at', 0, 3600); n('duration', 0.2, 60); break
    case 'addText':
      s('content', 120)
      s('preset', 24); n('at', 0, 3600); n('duration', 0.4, 60); n('y', -1, 1); n('size', 16, 220)
      s('color', 24); s('animation', 24); b('upper')
      if (!out.content) return null
      break
    case 'addElement': s('elementId', 40); n('at', 0, 3600); if (!out.elementId) return null; break
    case 'addMusic': s('musicId', 40); if (!out.musicId) return null; break
    case 'addSfx': s('sfxId', 40); n('at', 0, 3600); if (!out.sfxId) return null; break
    case 'generateImage':
      s('prompt', 400); s('style', 12); n('at', 0, 3600); n('duration', 1, 20); s('replaceClipId', 80)
      if (!out.prompt) return null
      break
    case 'generateVideo':
      s('prompt', 400); s('style', 12); n('at', 0, 3600)
      {
        const d = String(r.duration ?? '5')
        if (d === '4' || d === '5' || d === '8' || d === '10') out.duration = d
      }
      if (!out.prompt) return null
      break
    case 'narrate':
      s('text', 900); s('voice', 20); n('speed', 0.5, 2)
      if (!out.text) return null
      break
    case 'moveClip': s('clipId', 80); s('trackId', 80); n('start', 0, 3600); if (!out.clipId || out.start === undefined) return null; break
    case 'trimClip':
      s('clipId', 80); n('time', 0, 3600)
      if (r.edge === 'left' || r.edge === 'right') out.edge = r.edge
      if (!out.clipId || !out.edge || out.time === undefined) return null
      break
    case 'setDuration': s('clipId', 80); n('duration', 0.2, 60); if (!out.clipId || out.duration === undefined) return null; break
    case 'deleteClip': case 'duplicateClip': case 'select': s('clipId', 80); if (!out.clipId) return null; break
    case 'splitAt': n('time', 0, 3600); s('clipId', 80); if (out.time === undefined) return null; break
    case 'tightenGaps': s('trackId', 80); break
    case 'setSpeed': s('clipId', 80); n('speed', 0.25, 4); if (!out.clipId || out.speed === undefined) return null; break
    case 'setFilter': s('clipId', 80); s('presetId', 40); if (!out.clipId || !out.presetId) return null; break
    case 'setColor':
      s('clipId', 80)
      n('brightness', 0, 2); n('contrast', 0, 2); n('saturation', 0, 2); n('hue', -180, 180)
      n('blur', 0, 20); n('sepia', 0, 1); n('grayscale', 0, 1); n('temperature', -1, 1); n('tint', -1, 1)
      if (!out.clipId) return null
      break
    case 'setEffects':
      s('clipId', 80)
      {
        const add = strArr(r.add, 8)
        if (add) out.add = add
        const rem = strArr(r.remove, 8)
        if (rem) out.remove = rem
      }
      if (!out.clipId || (!out.add && !out.remove)) return null
      break
    case 'setTransition': s('clipId', 80); s('transition', 24); n('duration', 0.2, 2); if (!out.clipId || !out.transition) return null; break
    case 'setCamera': s('clipId', 80); s('camera', 24); if (!out.clipId || !out.camera) return null; break
    case 'setAnim': s('clipId', 80); s('animIn', 24); s('animOut', 24); n('animDur', 0.15, 2); if (!out.clipId) return null; break
    case 'setArt': case 'setMask': s('clipId', 80); s(type === 'setArt' ? 'art' : 'mask', 24); if (!out.clipId) return null; break
    case 'setTransform':
      s('clipId', 80)
      n('scale', 0.05, 4); n('x', -1, 1); n('y', -1, 1); n('rotation', -180, 180); n('opacity', 0, 1)
      n('kenburns', -1, 1); b('flipH')
      if (r.fit === 'cover' || r.fit === 'contain') out.fit = r.fit
      if (r.backdrop === 'none' || r.backdrop === 'blur') out.backdrop = r.backdrop
      if (!out.clipId) return null
      break
    case 'setText':
      s('clipId', 80); s('content', 120); s('color', 24); s('animation', 24); b('upper')
      n('size', 16, 220); n('y', -1, 1)
      if (!out.clipId) return null
      break
    case 'setAudio':
      s('clipId', 80); n('volume', 0, 2); n('fadeIn', 0, 5); n('fadeOut', 0, 5)
      b('muted'); s('voiceFx', 24)
      if (!out.clipId) return null
      break
    case 'addKeyframe': s('clipId', 80); s('prop', 24); n('value', -4, 4); n('atLocal', 0, 999); if (!out.clipId || !out.prop || out.value === undefined) return null; break
    case 'setProject': s('name', 60); s('aspectId', 8); s('bgColor', 20); break
    case 'addTrack':
      if (r.trackType === 'video' || r.trackType === 'overlay' || r.trackType === 'text' || r.trackType === 'audio') out.trackType = r.trackType
      if (!out.trackType) return null
      break
    case 'seek': n('time', 0, 3600); if (out.time === undefined) return null; break
    case 'message': s('text', 240); if (!out.text) return null; break
  }
  return out
}

export async function POST(req: Request) {
  let body: CopilotBody
  try {
    body = await req.json()
  } catch {
    return new Response(JSON.stringify({ error: 'bad_request' }), { status: 400 })
  }

  const message = (body.message ?? '').replace(/[\u0000-\u001f]+/g, ' ').trim().slice(0, MAX_MESSAGE_CHARS)
  if (!message) {
    return new Response(JSON.stringify({ error: 'empty' }), { status: 400 })
  }

  let snapshotJson = '{}'
  try {
    snapshotJson = JSON.stringify(body.snapshot ?? {})
  } catch {
    snapshotJson = '{}'
  }
  if (snapshotJson.length > MAX_SNAPSHOT_CHARS) snapshotJson = snapshotJson.slice(0, MAX_SNAPSHOT_CHARS)

  const history = (Array.isArray(body.history) ? body.history : [])
    .filter(m => (m?.role === 'user' || m?.role === 'assistant') && typeof m?.content === 'string')
    .slice(-6)
    .map(m => ({
      role: m.role as 'user' | 'assistant',
      content: m.content.slice(0, 1500),
    }))

  const userTurn = (reminder: string) =>
    `ESTADO ATUAL DO PROJETO (snapshot):\n${'{'}snapshotJson${'}'}\n\nPEDIDO DO USUÁRIO: ${'{'}message${'}'}\n\nResponda APENAS com o JSON {"reply": "...", "actions": [...]}.${'{'}reminder${'}'}`

  const planMessages = (reminder: string) => [
    { role: 'system' as const, content: IDENTITY_GUARD.trim() + SYSTEM },
    ...history,
    { role: 'user' as const, content: userTurn(reminder) },
  ]

  /** Built-in studio SDK chat engine (no key required) — copilot fallback. */
  const sdkChat = async (reminder: string): Promise<string> => {
    const ZAI = (await import('z-ai-web-dev-sdk')).default
    const zai = await ZAI.create()
    const completion = await zai.chat.completions.create({
      messages: planMessages(reminder),
      thinking: { type: 'disabled' },
    })
    return (completion?.choices?.[0]?.message?.content as string) ?? ''
  }

  const askEngine = async (reminder: string) => {
    // dedicated lane first (NVIDIA pool with failover)…
    let r = await collectChat({
      messages: planMessages(reminder),
      lane: 'chat',
      temperature: 0.35,
      maxTokens: 8192,
      thinking: !!body.thinking,
    })
    // …then the built-in engine answers even with zero keys configured
    if (!r.content) {
      try {
        const content = await sdkChat(reminder)
        if (content) r = { reasoning: '', content, error: undefined }
      } catch { /* keep the lane result */ }
    }
    return r
  }

  // Robustness: if the model's first answer isn't valid plan JSON, retry once
  // with a stricter reminder before giving up (failover between engine keys
  // already happens inside collectChat — this guards against format drift).
  let { reasoning, content, error } = await askEngine('')
  let parsed = extractJson(content) as { reply?: unknown; actions?: unknown; plan?: unknown } | null
  if (!parsed && content) {
    const retry = await askEngine(' ATENÇÃO: sua resposta anterior não foi JSON válido. Devolva SOMENTE o objeto JSON, sem texto fora dele.')
    if (retry.content && extractJson(retry.content)) {
      reasoning = retry.reasoning
      content = retry.content
      error = retry.error
      parsed = extractJson(content) as { reply?: unknown; actions?: unknown; plan?: unknown } | null
    }
  }

  if (error && !content) {
    return new Response(JSON.stringify({ error: 'engine_error' }), { status: 502 })
  }

  const rawActions = Array.isArray(parsed?.actions) ? parsed.actions : Array.isArray(parsed?.plan) ? parsed.plan : []
  const actions: Record<string, unknown>[] = []
  for (const raw of rawActions.slice(0, MAX_ACTIONS)) {
    const a = normalizeAction(raw)
    if (a) actions.push(a)
  }
  const reply = cleanStr(parsed?.reply, 800) ?? 'Plano recebido — executando as ações no seu projeto.'

  return new Response(JSON.stringify({ reply, reasoning, actions, count: actions.length }), {
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
  })
}
