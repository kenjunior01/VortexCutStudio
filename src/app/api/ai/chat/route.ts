import { streamChat, IDENTITY_GUARD, type LLMMessage } from '@/lib/ai/engine'
import { memoryBlock } from '@/lib/ai/memory'

export const dynamic = 'force-dynamic'
export const maxDuration = 300

interface ChatBody {
  messages?: { role: string; content: string }[]
  thinking?: boolean
  system?: string
}

/** Client persona/prompt is honored only AFTER the identity guard, so the
 *  white-label rule can never be overridden from the client side. */
function sanitizeSystem(text: string): string {
  return Array.from(text).filter(ch => ch === '\n' || ch === '\t' || ch.charCodeAt(0) >= 32).join('').slice(0, 2000)
}

/** Streaming chat proxy: re-emits simplified SSE {r|c|e|done} events. */
export async function POST(req: Request) {
  let body: ChatBody
  try {
    body = await req.json()
  } catch {
    return new Response(JSON.stringify({ error: 'bad_request' }), { status: 400 })
  }

  const history = (body.messages ?? [])
    .filter(m => (m.role === 'user' || m.role === 'assistant' || m.role === 'system') && typeof m.content === 'string')
    .slice(-24)
    .map<LLMMessage>(m => ({ role: m.role as LLMMessage['role'], content: m.content.slice(0, 24000) }))
    .filter(m => m.role !== 'system')

  if (!history.length) {
    return new Response(JSON.stringify({ error: 'empty' }), { status: 400 })
  }

  // Server-side identity guard + user memory: both are composed here so the
  // model is always white-labeled and context-aware, regardless of what the
  // client sends. Client system messages in history are never honored.
  let system = IDENTITY_GUARD.trim()
  if (body.system) system += `\n\n${sanitizeSystem(body.system)}`
  system += await memoryBlock()
  const messages: LLMMessage[] = [
    { role: 'system', content: system },
    ...history,
  ]

  const encoder = new TextEncoder()
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const send = (obj: unknown) => {
        controller.enqueue(encoder.encode(`data: ${JSON.stringify(obj)}\n\n`))
      }
      try {
        for await (const ev of streamChat({
          messages,
          lane: 'chat',
          thinking: !!body.thinking,
          maxTokens: 12288,
        })) {
          if (ev.reasoning) send({ r: ev.reasoning })
          if (ev.content) send({ c: ev.content })
          if (ev.error) send({ e: ev.error })
          if (ev.done) send({ done: true })
        }
      } catch {
        send({ e: 'proxy_error' })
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
