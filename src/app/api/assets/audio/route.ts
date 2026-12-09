import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'
import { fetchJsonCached, mapOpenverseAudio, type AssetItem } from '@/lib/assets/types'

/**
 * Free audio bank — Openverse Audio (keyless): CC music loops and SFX
 * aggregated from Freesound and Jamendo. Download flows through the proxy.
 */
interface OvRes { results?: Array<Record<string, unknown>> }

export async function GET(req: NextRequest) {
  const sp = new URL(req.url).searchParams
  const q = (sp.get('q') ?? '').trim().slice(0, 80)
  const limit = Math.min(24, Math.max(4, Number(sp.get('limit')) || 12))
  if (!q) return NextResponse.json({ items: [] as AssetItem[] })

  const data = await fetchJsonCached<OvRes>(
    `https://api.openverse.org/v1/audio/?q=${encodeURIComponent(q)}&page_size=${limit}&mature=false`,
    { ttlMs: 60 * 60_000, timeoutMs: 14000 },
  )
  const items = (data?.results ?? []).map(r => mapOpenverseAudio(r as never))

  return NextResponse.json({
    items,
    engine: 'openverse-audio',
    warning: items.length === 0 ? 'Openverse não respondeu — tente de novo em alguns segundos.' : undefined,
  })
}
