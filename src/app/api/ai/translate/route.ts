// VortexCut Studio — translation for auto-dubbing. The server-side AI engine
// translates the transcript while preserving natural, speakable phrasing for TTS.
import { NextRequest, NextResponse } from 'next/server'
import { collectChat, extractJson, IDENTITY_GUARD } from '@/lib/ai/engine'

export const dynamic = 'force-dynamic'
export const maxDuration = 300

const LANGS: Record<string, string> = {
  'en': 'inglês americano',
  'es': 'espanhol',
  'fr': 'francês',
  'de': 'alemão',
  'it': 'italiano',
  'ja': 'japonês',
  'ko': 'coreano',
  'zh': 'chinês mandarim',
  'pt': 'português do Brasil',
}

const SYSTEM = `Você é um tradutor profissional para dublagem de vídeos.
Traduza o TEXTO para o idioma pedido mantendo: ritmo natural de fala, frases curtas e faláveis, o tom/energia original (viral, sério, divertido) e nomes próprios.
NÃO simplifique nem resuma: traduza TODO o conteúdo, parágrafo por parágrafo, mantendo as quebras de linha.
Responda APENAS com JSON: {"translation": "texto traduzido completo"}` + IDENTITY_GUARD

export async function POST(req: NextRequest) {
  let body: { text?: string; target?: string; thinking?: boolean }
  try {
    body = await req.json()
  } catch {
    return NextResponse.json({ error: 'bad_request' }, { status: 400 })
  }

  const text = (body.text || '').trim().slice(0, 8000)
  const target = LANGS[body.target ?? ''] ?? 'inglês americano'
  if (!text) return NextResponse.json({ error: 'Nenhum texto para traduzir.' }, { status: 400 })

  const { content, error } = await collectChat({
    messages: [
      { role: 'system', content: SYSTEM },
      { role: 'user', content: `IDIOMA ALVO: ${target}\n\nTEXTO:\n${text}\n\nRetorne {"translation": "..."}.` },
    ],
    lane: 'translate',
    thinking: false,
    temperature: 0.3,
    maxTokens: 8192,
  })

  if (error && !content) return NextResponse.json({ error }, { status: 502 })
  const parsed = extractJson(content) as { translation?: unknown } | null
  const translation = typeof parsed?.translation === 'string' ? parsed.translation : content.trim()
  if (!translation) return NextResponse.json({ error: 'no_translation' }, { status: 502 })
  return NextResponse.json({ translation: translation.slice(0, 12000), target })
}
