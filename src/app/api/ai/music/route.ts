// VortexCut Studio — custom music: the server-side AI engine turns a mood
// description into validated music parameters. The actual synthesis happens
// client-side (Web Audio), so this route only shapes creative direction.
import { NextRequest, NextResponse } from 'next/server'
import { collectChat, extractJson, IDENTITY_GUARD } from '@/lib/ai/engine'

export const dynamic = 'force-dynamic'
export const maxDuration = 300

interface MusicParams {
  title: string
  mood: string
  bpm: number
  rootMidi: number
  minor: boolean
  energy: number
  drums: boolean
  bass: boolean
  melody: boolean
  pads: boolean
  arp: boolean
  swing: number
  brightness: number
  intensityCurve: number
}

const SYSTEM = `Você é o compositor da trilha sonora do VortexCut Studio. Transforme a descrição do usuário em PARÂMETROS de música para um sintetizador procedural.
Responda APENAS com um objeto JSON válido:
{
  "title": "nome curto da trilha (pt-BR)",
  "mood": "clima em 2-4 palavras (pt-BR)",
  "bpm": 60-180,
  "rootMidi": 33-48 (nota fundamental grave; 36=C2, 38=D2, 40=E2, 41=F2, 43=G2, 45=A2, 47=B2),
  "minor": true|false,
  "energy": 0.0-1.0,
  "drums": true|false,
  "bass": true|false,
  "melody": true|false,
  "pads": true|false,
  "arp": true|false,
  "swing": 0.0-0.35,
  "brightness": 0.0-1.0 (timbre mais claro/agudo),
  "intensityCurve": 0=constante, 1=cresce até o clímax, 2=forte no início
}
DIREÇÃO: escolha BPM e energia fiéis ao pedido (ex: lofi ~75, eletrônica ~124, épico ~90, trap ~140). energies <0.35 desligam drums; >0.75 ligam arp. Trilhas para vídeos de redes sociais costumam ter drums+bass+melody ligados.` + IDENTITY_GUARD

function sanitize(raw: unknown, durationSec: number): MusicParams | null {
  if (!raw || typeof raw !== 'object') return null
  const o = raw as Record<string, unknown>
  const num = (v: unknown, min: number, max: number, dflt: number) => {
    const n = typeof v === 'number' && isFinite(v) ? v : dflt
    return Math.min(max, Math.max(min, n))
  }
  const bool = (v: unknown, dflt: boolean) => (typeof v === 'boolean' ? v : dflt)
  const bpm = num(o.bpm, 60, 180, 110)
  const energy = num(o.energy, 0, 1, 0.6)
  return {
    title: (typeof o.title === 'string' ? o.title : 'Trilha IA').slice(0, 40),
    mood: (typeof o.mood === 'string' ? o.mood : 'criativa').slice(0, 30),
    bpm: Math.round(bpm),
    rootMidi: Math.round(num(o.rootMidi, 33, 48, 36)),
    minor: bool(o.minor, true),
    energy,
    drums: bool(o.drums, energy >= 0.3),
    bass: bool(o.bass, true),
    melody: bool(o.melody, energy >= 0.4),
    pads: bool(o.pads, true),
    arp: bool(o.arp, energy >= 0.75),
    swing: num(o.swing, 0, 0.35, 0),
    brightness: num(o.brightness, 0, 1, 0.6),
    intensityCurve: Math.round(num(o.intensityCurve, 0, 2, 1)),
  }
}

export async function POST(req: NextRequest) {
  let body: { prompt?: string; durationSec?: number; thinking?: boolean }
  try {
    body = await req.json()
  } catch {
    return NextResponse.json({ error: 'bad_request' }, { status: 400 })
  }

  const prompt = (body.prompt || '').replace(/\s+/g, ' ').trim().slice(0, 600)
  const durationSec = Math.min(120, Math.max(8, Math.round(Number(body.durationSec) || 30)))
  if (!prompt) return NextResponse.json({ error: 'Descreva o clima da trilha.' }, { status: 400 })

  const { content, error } = await collectChat({
    messages: [
      { role: 'system', content: SYSTEM },
      {
        role: 'user',
        content: `CLIMA/PEDIDO: ${prompt}\nDURAÇÃO: ${durationSec}s\nGere o JSON de parâmetros.`,
      },
    ],
    lane: 'music',
    thinking: body.thinking !== false,
    temperature: 0.8,
    maxTokens: 2048,
  })

  if (error && !content) return NextResponse.json({ error }, { status: 502 })
  const parsed = extractJson(content)
  const params = sanitize(parsed, durationSec)
  if (!params) return NextResponse.json({ error: 'no_valid_json' }, { status: 502 })
  return NextResponse.json({ params, durationSec })
}
