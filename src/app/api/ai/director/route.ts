import { streamChat, extractJson, IDENTITY_GUARD } from '@/lib/ai/engine'

export const dynamic = 'force-dynamic'
export const maxDuration = 300

interface DirectorBody {
  mode?: 'generate' | 'enhance' | 'captions'
  prompt?: string
  style?: string
  aspect?: string
  duration?: number
  music?: boolean
  narration?: boolean
  context?: string
  model?: string
  thinking?: boolean
}

const SYSTEM = `Você é o Diretor de IA do VortexCut Studio, um editor de vídeo web profissional em português do Brasil.
Sua função é transformar pedidos em um PLANO DE EDIÇÃO executável: uma lista de ações JSON que o editor aplica automaticamente na timeline.

## FORMATO OBRIGATÓRIO
Responda APENAS com um objeto JSON válido (sem markdown, sem comentários):
{
  "title": "nome curto do vídeo/projeto",
  "description": "1-2 frases sobre a abordagem criativa",
  "narration": "roteiro de locução (ver regras abaixo)",
  "actions": [ ... ]
}

## AÇÕES DISPONÍVEIS
1. {"type":"set_project","name":"Nome","aspect":"9:16"}          — aspect: 16:9 | 9:16 | 1:1 | 4:5
2. {"type":"clear_clips"}                                        — limpa a timeline (use no modo generate)
3. {"type":"add_scene","asset":"v-orbs","duration":3.5,"filter":"cinema","effects":["letterbox"],"transition":"fade","kenburns":0.4,"art":"cartoon","flipH":false,"mask":"none","temperature":0.2,"text":"texto","textPreset":"hook","textDuration":2.5,"textY":-0.3}
4. {"type":"add_text","content":"...","preset":"caption","start":2,"duration":2.5,"y":0.36,"animation":"karaoke"}
5. {"type":"add_music","id":"music-beat","volume":0.7}
6. {"type":"add_sfx","id":"sfx-boom","at":5}
7. {"type":"apply_filter_all","filter":"cinema"}
8. {"type":"add_effect_all","effect":"vignette"}
9. {"type":"apply_art_all","art":"watercolor"} — filtro artístico em todas as cenas
10. {"type":"set_transition","sceneIndex":2,"transition":"glitch"} — sceneIndex é 1-based (ordem dos add_scene)

## CATÁLOGOS (use SOMENTE estes ids)
- Vídeos procedurais (8s, loop): v-orbs "Orbs Mágicos" | v-neon "Grid Neon" | v-waves "Ondas Líquidas" | v-sunset "Pôr do Sol" | v-particles "Partículas" | v-fire "Brasa Fogo" | v-bokeh "Bokeh Urbano" | v-storm "Energia Storm"
- Imagens procedurais: img-gradient1 "Aurora" | img-gradient2 "Coral" | img-gradient3 "Oceano" | img-noise "Ruído" | img-spot "Spot Luz" | img-mesh "Mesh Moderno"
- Trilhas: music-beat "energético/viral" | music-lofi "relaxado" | music-epic "cinemático" | music-corporate "motivacional" | music-suspense "tensão" | music-tropical "verão"
- SFX: sfx-whoosh | sfx-riser | sfx-pop | sfx-ding | sfx-boom | sfx-tick
- Filtros: none | cinema | vivid | vintage | bw | cold | warm | neon | dream | drama | retro | fade
- Transições: none | fade | slideLeft | slideRight | slideUp | zoom | glitch | spin | pixel | wipeRight | blurDissolve
- Efeitos de clipe: vignette | grain | shake | zoomPulse | letterbox | lightLeak | flash | mirror
- Filtros artísticos (campo "art" em add_scene ou apply_art_all): none | watercolor | oil | cartoon | halftone
- Máscaras de formato (campo "mask" em add_scene): none | circle | rounded | star | heart | hexagon | diamond — recorta o vídeo naquele formato
- Campos extras em add_scene: "flipH"/"flipV" (true = espelha o vídeo), "temperature" (-1 frio .. 1 quente) para ajuste de cor
- Presets de texto: hook (título viral amarelo) | neon (título neon) | caption (legenda bold karaoke) | minimal (elegante) | quote (citação) | cta (botão seguir) | count (contagem gigante) | bgcard (cartão)
- Animações de texto: none | fadeIn | slideUp | slideDown | pop | typewriter | bounce | wipeIn | karaoke

## NARRAÇÃO (campo "narration")
- Roteiro de locução em português do Brasil que SERÁ LIDO por uma voz sintética ao longo do vídeo.
- Sem títulos, sem markdown, sem indicações de cena (ex: [CENA 1]) — apenas o texto falado.
- Um parágrafo por cena (quebras de linha \n), ritmo natural de ~2,5 palavras/segundo cobrindo a duração alvo.
- Comece com o gancho; finalize com CTA quando fizer sentido. Frases curtas e faláveis.
- No modo captions, narration pode ser omitido.

## REGRAS DE DIREÇÃO
- Cenas: duração 2–6s cada; total próximo da duração pedida; 4–12 cenas normalmente.
- Sempre comece com um gancho forte (primeiros 2s decidem tudo).
- Textos curtos (máx 60 caracteres), em português do Brasil, com energia de social media.
- Em imagens use sempre kenburns (0.3–0.8) para movimento.
- Transições variadas por cena; sfx-riser/whoosh em entradas, sfx-boom/ding em ganchos e CTA.
- Modo generate: comece com clear_clips e use set_project.
- Modo enhance (edição de projeto existente): NUNCA use clear_clips; preserve os clipes existentes e adicione/modifique com add_text, apply_filter_all, add_effect_all, set_transition, add_sfx ou no máximo alguns add_scene no fim para fechar o vídeo.
- Retorne texto dos add_scene SEM quebras de linha.
- Se o pedido for legendas (captions), gere add_text com preset "caption", animation "karaoke", y 0.36, cobrindo o vídeo em blocos de 2–4s.
- Nunca invente ids fora do catálogo. Nunca explique fora do JSON.` + IDENTITY_GUARD

interface ActionRaw {
  type?: string
  [k: string]: unknown
}

function sanitizeActions(raw: unknown): { actions: unknown[]; title: string; description: string; narration: string } | null {
  if (!raw || typeof raw !== 'object') return null
  const obj = raw as { actions?: unknown; title?: unknown; description?: unknown; narration?: unknown }
  if (!Array.isArray(obj.actions)) return null
  const actions = obj.actions
    .filter(a => a && typeof a === 'object' && typeof (a as ActionRaw).type === 'string')
    .slice(0, 80)
  if (!actions.length) return null
  return {
    title: typeof obj.title === 'string' ? obj.title.slice(0, 80) : '',
    description: typeof obj.description === 'string' ? obj.description.slice(0, 300) : '',
    narration: typeof obj.narration === 'string' ? obj.narration.slice(0, 6000) : '',
    actions,
  }
}

export async function POST(req: Request) {
  let body: DirectorBody
  try {
    body = await req.json()
  } catch {
    return new Response(JSON.stringify({ error: 'bad_request' }), { status: 400 })
  }

  const mode = body.mode === 'enhance' ? 'enhance' : body.mode === 'captions' ? 'captions' : 'generate'
  const prompt = (body.prompt || '').slice(0, 6000)
  const style = (body.style || '').slice(0, 60)
  const aspect = ['16:9', '9:16', '1:1', '4:5'].includes(body.aspect ?? '') ? body.aspect : '9:16'
  const duration = Math.min(120, Math.max(5, Number(body.duration) || 15))
  const music = !!body.music
  const wantNarration = body.narration !== false

  const userParts: string[] = []
  if (mode === 'generate') {
    userParts.push(`PEDIDO: ${prompt || 'vídeo criativo para redes sociais'}`)
    userParts.push(`ESTILO: ${style || 'viral'}`)
    userParts.push(`FORMATO: ${aspect}`)
    userParts.push(`DURAÇÃO ALVO: ${duration}s`)
    userParts.push(`TRILHA SONORA: ${music ? 'sim, escolha a melhor do catálogo' : 'sem música'}`)
    userParts.push(`NARRAÇÃO: ${wantNarration ? 'sim — preencha o campo "narration" com o roteiro de locução' : 'não inclua narration'}`)
    userParts.push('Gere o plano completo (clear_clips + set_project + cenas + textos + música + sfx + narration).')
  } else if (mode === 'enhance') {
    userParts.push(`COMANDO: ${prompt}`)
    userParts.push(`PROJETO ATUAL (resumo):\n${(body.context || '').slice(0, 6000)}`)
    userParts.push('Aplique melhorias sem destruir o trabalho existente (NUNCA clear_clips).')
  } else {
    userParts.push(`GERE LEGENDAS para o vídeo. TEMA/TRANSCRIÇÃO BASE: ${prompt || (body.context || '').slice(0, 2000)}`)
    if (body.context) userParts.push(`PROJETO ATUAL (resumo):\n${body.context.slice(0, 4000)}`)
    userParts.push('Use add_text com preset "caption", animation "karaoke", y 0.36, blocos de 2–4s cobrindo toda a duração.')
  }

  const messages = [
    { role: 'system' as const, content: SYSTEM },
    { role: 'user' as const, content: userParts.join('\n') },
  ]

  const encoder = new TextEncoder()
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const send = (obj: unknown) => {
        controller.enqueue(encoder.encode(`data: ${JSON.stringify(obj)}\n\n`))
      }
      let content = ''
      let hadError: string | null = null
      try {
        for await (const ev of streamChat({
          messages,
          lane: 'director',
          thinking: body.thinking !== false,
          temperature: 0.85,
          maxTokens: 8192,
        })) {
          if (ev.reasoning) send({ r: ev.reasoning })
          if (ev.content) content += ev.content
          if (ev.error) { hadError = ev.error; send({ e: ev.error }) }
        }
        const parsed = extractJson(content)
        const result = sanitizeActions(parsed)
        if (result) {
          send({ result })
        } else if (!hadError) {
          send({ e: 'no_valid_json' })
        }
        send({ text: content.slice(0, 12000) })
        send({ done: true })
      } catch {
        send({ e: 'proxy_error', done: true })
      } finally {
        controller.close()
      }
    },
  })

  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      'Connection': 'keep-alive',
      'X-Accel-Buffering': 'no',
    },
  })
}
