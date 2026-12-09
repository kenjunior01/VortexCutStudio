// VortexCut Studio — visual analysis of video frames. Server-only: the client
// sends one preview frame (JPEG data URL) and the studio's dedicated vision
// engine answers with concrete, editor-actionable feedback. Frames are
// processed in memory and never logged or persisted.
import { NextRequest, NextResponse } from 'next/server'
import { collectChat, IDENTITY_GUARD, type LLMContentPart } from '@/lib/ai/engine'

export const dynamic = 'force-dynamic'
export const maxDuration = 120

const MAX_IMAGE_B64 = 6_000_000 // ~4.5 MB JPEG

const SYSTEM = `Você é o analista visual do VortexCut Studio, especialista em composição de vídeo para redes sociais.
Analise o frame enviado com olho de diretor criativo e responda SEMPRE em português do Brasil.
Estruture a resposta em blocos curtos:
1) Impressão geral (1 frase);
2) Composição e enquadramento (o que funciona, o que ajustar — regra dos terços, espaço de respiro, área segura para legendas);
3) Cor e luz (paleta dominante, contraste, mood, filtro sugerido entre: cinema, quente, frio, vívido, vintage, aquarela);
4) Legibilidade de texto/legendas sobre a imagem (se houver texto);
5) 3 melhorias concretas que o criador pode aplicar agora na timeline do VortexCut.
Seja específico sobre o que realmente aparece na imagem; nunca invente elementos que não existem.`

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as { image?: string; question?: string; context?: string }
    const image = (body.image ?? '').trim()
    if (image.length < 500) {
      return NextResponse.json({ error: 'Nenhum frame capturado. Dê play no preview e tente de novo.' }, { status: 400 })
    }
    if (image.length > MAX_IMAGE_B64) {
      return NextResponse.json({ error: 'Frame grande demais para análise.' }, { status: 413 })
    }
    const dataUrl = image.startsWith('data:image/') ? image : `data:image/jpeg;base64,${image}`
    const question = (body.question ?? '').replace(/\s+/g, ' ').trim().slice(0, 800)
      || 'Analise este frame do meu vídeo e me diga o que melhorar.'
    const context = (body.context ?? '').replace(/\s+/g, ' ').trim().slice(0, 1200)

    const parts: LLMContentPart[] = [
      { type: 'text', text: context ? `${question}\n\n[CONTEXTO DO PROJETO]\n${context}` : question },
      { type: 'image_url', image_url: { url: dataUrl } },
    ]

    const { content, error } = await collectChat({
      messages: [
        { role: 'system', content: SYSTEM + IDENTITY_GUARD },
        { role: 'user', content: parts },
      ],
      lane: 'vision',
      // Dedicated vision engine params (omni multimodal): reasoning is bounded
      // by reasoning_budget (added by the engine for this model), not by the
      // generic thinking toggle. 64k tokens headroom for long analyses.
      thinking: false,
      temperature: 0.6,
      maxTokens: 65536,
    })

    if (error && !content) return NextResponse.json({ error }, { status: 502 })
    const analysis = content.trim()
    if (!analysis) return NextResponse.json({ error: 'no_analysis' }, { status: 502 })
    return NextResponse.json({ analysis: analysis.slice(0, 12000) })
  } catch {
    return NextResponse.json({ error: 'vision_failed' }, { status: 500 })
  }
}
