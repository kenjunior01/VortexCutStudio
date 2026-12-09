import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'
import {
  fetchJsonCached,
  mapOpenverseImage,
  mapWikimedia,
  type AssetItem,
} from '@/lib/assets/types'
import { fetchWikimediaJson } from '@/lib/assets/wm'

/**
 * Free image bank. Primary engine: Openverse (hundreds of millions of
 * openly-licensed images aggregated from Flickr/Wikimedia/etc — keyless).
 * Fallback engine: Wikimedia Commons search (also keyless), so the panel
 * still works when Openverse is rate-limited or slow.
 */

interface OvRes { results?: Array<Record<string, unknown>> }
interface WmRes { query?: { pages?: Record<string, { title?: string; imageinfo?: Array<Record<string, unknown>> }> } }

async function fromOpenverse(q: string, limit: number): Promise<AssetItem[]> {
  const data = await fetchJsonCached<OvRes>(
    `https://api.openverse.org/v1/images/?q=${encodeURIComponent(q)}&page_size=${limit}&mature=false`,
    { ttlMs: 30 * 60_000, timeoutMs: 7000 },
  )
  if (!data?.results?.length) return []
  return data.results.map(r => mapOpenverseImage(r as never))
}

async function fromWikimedia(q: string, limit: number): Promise<AssetItem[]> {
  const url =
    'https://commons.wikimedia.org/w/api.php?action=query&format=json&origin=*' +
    '&generator=search&gsrnamespace=6' +
    `&gsrsearch=${encodeURIComponent(`filetype:bitmap ${q}`)}&gsrlimit=${limit}` +
    '&prop=imageinfo&iiprop=url%7Csize%7Cextmetadata&iiurlwidth=1024'
  const data = await fetchWikimediaJson<WmRes>(url)
  const pages = Object.values(data?.query?.pages ?? {})
  if (!pages.length) return []
  return pages.map(p => mapWikimedia(p as never, 'image'))
}

export async function GET(req: NextRequest) {
  const sp = new URL(req.url).searchParams
  const q = (sp.get('q') ?? '').trim().slice(0, 80)
  const limit = Math.min(36, Math.max(6, Number(sp.get('limit')) || 18))
  if (!q) return NextResponse.json({ items: [] as AssetItem[] })

  let items: AssetItem[] = []
  let engine = 'openverse'
  try {
    items = await fromOpenverse(q, limit)
  } catch { /* fall through to wikimedia */ }
  if (items.length === 0) {
    items = await fromWikimedia(q, limit)
    engine = 'wikimedia'
  }

  return NextResponse.json({ items, engine })
}
