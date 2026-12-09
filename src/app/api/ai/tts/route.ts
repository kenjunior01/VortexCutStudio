// VortexCut Studio — AI narration (TTS). Server-only: generates a WAV voice
// track from text. The SDK never reaches the client.
import { NextRequest, NextResponse } from 'next/server'

export const dynamic = 'force-dynamic'
export const maxDuration = 120

const VOICES = new Set(['tongtong', 'chuichui', 'xiaochen', 'jam', 'kazi', 'douji', 'luodo'])
const MAX_CHARS = 1000

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as { text?: string; voice?: string; speed?: number }
    const text = (body.text ?? '').replace(/\s+/g, ' ').trim()
    const voice = VOICES.has(body.voice ?? '') ? (body.voice as string) : 'tongtong'
    const speed = Math.min(2, Math.max(0.5, Number(body.speed) || 1))

    if (!text) {
      return NextResponse.json({ error: 'Escreva o texto da narração.' }, { status: 400 })
    }
    if (text.length > MAX_CHARS) {
      return NextResponse.json(
        { error: `Texto muito longo (máx. ${MAX_CHARS} caracteres por narração).` },
        { status: 400 }
      )
    }

    const ZAI = (await import('z-ai-web-dev-sdk')).default
    const zai = await ZAI.create()
    const response = await zai.audio.tts.create({
      input: text,
      voice,
      speed,
      response_format: 'wav',
      stream: false,
    })
    const arrayBuffer = await response.arrayBuffer()
    const buffer = Buffer.from(new Uint8Array(arrayBuffer))
    if (buffer.length < 100) {
      return NextResponse.json({ error: 'A geração de voz falhou. Tente novamente.' }, { status: 502 })
    }

    return new NextResponse(new Uint8Array(buffer), {
      status: 200,
      headers: {
        'Content-Type': 'audio/wav',
        'Content-Length': buffer.length.toString(),
        'Cache-Control': 'no-cache',
      },
    })
  } catch (error) {
    console.error('TTS route error:', error instanceof Error ? error.message : error)
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Falha ao gerar a narração.' },
      { status: 500 }
    )
  }
}
