import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'
import {
  fetchJsonCached,
  mapWikimedia,
  translateMediaQuery,
  type AssetItem,
} from '@/lib/assets/types'
import { fetchWikimediaJson } from '@/lib/assets/wm'

/**
 * Free video bank — keyless:
 *  • Wikimedia Commons (webm/ogv, direct file URLs, CC/PD)
 *  • NASA Image & Video Library (space footage; mp4 resolved on demand)
 *
 * GET ?q=nature          → search (merged results)
 * GET ?resolve={nasa_id} → resolve a NASA item's playable mp4 URL
 */

interface WmRes { query?: { pages?: Record<string, unknown> } }
interface NasaRes {
  collection?: {
    items?: Array<{
      data?: Array<{ nasa_id?: string; title?: string; description?: string }>
      links?: Array<{ rel?: string; href?: string }>
    }>
  }
}

async function fromWikimedia(q: string, limit: number): Promise<AssetItem[]> {
  const build = (term: string) =>
    'https://commons.wikimedia.org/w/api.php?action=query&format=json&origin=*' +
    '&generator=search&gsrnamespace=6' +
    `&gsrsearch=${encodeURIComponent(`filetype:video ${term}`)}&gsrlimit=${limit}` +
    '&prop=imageinfo&iiprop=url%7Csize%7Cmime%7Cduration%7Cextmetadata&iiurlwidth=480'
  // Commons indexes mostly in English — try translated first, then the original
  const translated = translateMediaQuery(q)
  const terms = translated !== q ? [translated, q] : [q]
  for (const term of terms) {
    const data = await fetchWikimediaJson<WmRes>(build(term))
    const pages = Object.values(data?.query?.pages ?? {})
    const items = pages
      .map(p => mapWikimedia(p as never, 'video'))
      .filter(v => v.url && /\.(webm|ogv)$/i.test(v.url))
    if (items.length) return items
  }
  return []
}

async function fromNasa(q: string, limit: number): Promise<AssetItem[]> {
  const term = translateMediaQuery(q)
  const data = await fetchJsonCached<NasaRes>(
    `https://images-api.nasa.gov/search?q=${encodeURIComponent(term)}&media_type=video&page_size=${limit}`,
    { ttlMs: 60 * 60_000, timeoutMs: 8000 },
  )
  const out: AssetItem[] = []
  for (const it of data?.collection?.items ?? []) {
    const d = it.data?.[0]
    if (!d?.nasa_id) continue
    const thumb = it.links?.find(l => l.rel === 'preview')?.href ?? null
    out.push({
      id: `nasa-${d.nasa_id}`,
      title: d.title?.trim() || 'Vídeo NASA',
      kind: 'video',
      thumb,
      url: null,
      resolveId: d.nasa_id,
      pageUrl: `https://images.nasa.gov/details/${d.nasa_id}`,
      author: 'NASA',
      license: 'Uso educacional/pessoal (NASA)',
      source: 'NASA',
    })
  }
  return out
}

async function resolveNasa(id: string): Promise<string | null> {
  type AssetRes = { collection?: { items?: Array<{ href?: string }> } }
  const data = await fetchJsonCached<AssetRes>(
    `https://images-api.nasa.gov/asset/${encodeURIComponent(id)}`,
    { ttlMs: 60 * 60_000, timeoutMs: 8000 },
  )
  const hrefs = (data?.collection?.items ?? []).map(i => i.href ?? '')
  const pick =
    hrefs.find(h => h.endsWith('mobile.mp4')) ??
    hrefs.find(h => h.endsWith('preview.mp4')) ??
    hrefs.find(h => h.endsWith('.mp4'))
  return pick ?? null
}

export async function GET(req: NextRequest) {
  const sp = new URL(req.url).searchParams
  const resolve = sp.get('resolve')?.trim()
  if (resolve) {
    const url = await resolveNasa(resolve)
    return NextResponse.json({ url }, { status: url ? 200 : 404 })
  }

  const q = (sp.get('q') ?? '').trim().slice(0, 80)
  const limit = Math.min(24, Math.max(4, Number(sp.get('limit')) || 12))
  if (!q) return NextResponse.json({ items: [] as AssetItem[] })

  const [wm, nasa] = await Promise.all([
    fromWikimedia(q, limit).catch(() => [] as AssetItem[]),
    fromNasa(q, limit).catch(() => [] as AssetItem[]),
  ])

  return NextResponse.json({ items: [...wm, ...nasa].slice(0, limit + 6), engine: 'wikimedia+nasa' })
}
