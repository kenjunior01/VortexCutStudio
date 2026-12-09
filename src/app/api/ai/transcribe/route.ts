// VortexCut Studio — speech-to-text (ASR). Server-only: accepts a base64 WAV
// (16 kHz mono recommended) produced by the browser and returns the transcript.
// Audio payloads are processed in memory and never logged or persisted.
import { NextRequest, NextResponse } from 'next/server'

export const dynamic = 'force-dynamic'
export const maxDuration = 120

const MAX_BASE64 = 14_000_000 // ~10.5 MB of WAV ≈ 5.5 min at 16 kHz mono 16-bit

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as { audio?: string }
    const audio = (body.audio ?? '').trim()
    if (audio.length < 200) {
      return NextResponse.json({ error: 'Nenhum áudio recebido para transcrever.' }, { status: 400 })
    }
    if (audio.length > MAX_BASE64) {
      return NextResponse.json(
        { error: 'Áudio muito longo. Use trechos de até ~5 minutos.' },
        { status: 413 }
      )
    }

    const ZAI = (await import('z-ai-web-dev-sdk')).default
    const zai = await ZAI.create()
    const response = await zai.audio.asr.create({ file_base64: audio })
    const text = (response?.text ?? '').replace(/\s+/g, ' ').trim()

    if (!text) {
      return NextResponse.json(
        { error: 'A transcrição voltou vazia — verifique se o áudio contém fala clara.' },
        { status: 502 }
      )
    }

    return NextResponse.json({ text: text.slice(0, 20000) })
  } catch (error) {
    console.error('ASR route error:', error instanceof Error ? error.message : error)
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Falha ao transcrever o áudio.' },
      { status: 500 }
    )
  }
}
