// Free, keyless asset banks (Iconify, Openverse, Wikimedia Commons, NASA,
// Openmoji) — shared types + fetch helpers with in-memory TTL cache.

export interface AssetItem {
  id: string
  title: string
  kind: 'icon' | 'image' | 'video' | 'audio'
  /** small preview URL (hotlink-safe, rendered inside <img>) */
  thumb: string | null
  /** original media URL — download goes through /api/assets/proxy */
  url: string | null
  /** attribution / source landing page */
  pageUrl?: string
  author?: string
  license?: string
  source: string
  width?: number
  height?: number
  /** seconds (audio/video) */
  duration?: number
  /** NASA only: resolve the playable mp4 on demand via /api/assets/videos?resolve= */
  resolveId?: string
}

/** Host suffixes the /api/assets/proxy is allowed to fetch (SSRF guard). */
const PROXY_ALLOWED_SUFFIXES = [
  '.iconify.design',
  '.wikimedia.org',
  '.wikipedia.org',
  '.staticflickr.com',
  '.flickr.com',
  '.stocksnap.io',
  '.rawpixel.com',
  '.nasa.gov',
  '.freesound.org',
  '.jamendo.com',
  '.jsdelivr.net',
  '.openmoji.org',
  '.openverse.org',
  '.europeana.eu',
  '.si.edu',
]

export function isProxyAllowed(rawUrl: string): boolean {
  try {
    const u = new URL(rawUrl)
    if (u.protocol !== 'https:' && u.protocol !== 'http:') return false
    const host = u.hostname.toLowerCase()
    return PROXY_ALLOWED_SUFFIXES.some(s => host === s.slice(1) || host.endsWith(s))
  } catch {
    return false
  }
}

/** Openverse sometimes returns http:// thumbs — upgrade and null out junk. */
export function httpsify(u?: string | null): string | null {
  if (!u) return null
  if (u.startsWith('https://')) return u
  if (u.startsWith('http://')) return `https://${u.slice(7)}`
  return null
}

export function stripHtml(s?: string | null): string {
  if (!s) return ''
  return s
    .replace(/<[^>]*>/g, '')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .trim()
}

export function cleanTitle(t?: string | null): string {
  if (!t) return ''
  return t.replace(/^File:/, '').replace(/\.[a-z0-9]{2,5}$/i, '').trim()
}

/** NASA/Commons indexes are English-first — common PT→EN media terms. */
const PT_EN_MEDIA: Record<string, string> = {
  natureza: 'nature', paisagem: 'landscape', paisagens: 'landscape', ondas: 'waves',
  mar: 'sea', oceano: 'ocean', praia: 'beach', floresta: 'forest', animal: 'animal',
  animais: 'animals', pássaro: 'bird', pássaros: 'birds', ave: 'bird', espaço: 'space',
  estrelas: 'stars', galáxia: 'galaxy', nebulosa: 'nebula', cidade: 'city', chuva: 'rain',
  neve: 'snow', fogo: 'fire', montanha: 'mountain', montanhas: 'mountains',
  cachoeira: 'waterfall', deserto: 'desert', lua: 'moon', terra: 'earth',
  foguete: 'rocket', lançamento: 'launch', lancamento: 'launch', avião: 'airplane',
  aviao: 'airplane', água: 'water', agua: 'water', rio: 'river', lago: 'lake',
  vulcão: 'volcano', vulcao: 'volcano', aurora: 'aurora', sol: 'sun',
}

export function translateMediaQuery(q: string): string {
  return q
    .split(/\s+/)
    .map(w => PT_EN_MEDIA[w.toLowerCase()] ?? w)
    .join(' ')
}

const UA = 'VortexCutStudio/1.0 (browser-based video editor; asset search)'

/* ---------- tiny in-memory TTL cache (protects free APIs' rate limits) ---------- */
type Entry = { at: number; data: unknown }
const memo = new Map<string, Entry>()
const MEMO_MAX = 300

export async function fetchJsonCached<T>(
  url: string,
  opts: { ttlMs: number; timeoutMs: number; headers?: Record<string, string> },
): Promise<T | null> {
  const hit = memo.get(url)
  if (hit && Date.now() - hit.at < opts.ttlMs) return hit.data as T
  const ctl = new AbortController()
  const timer = setTimeout(() => ctl.abort(), opts.timeoutMs)
  try {
    const res = await fetch(url, {
      signal: ctl.signal,
      headers: { 'User-Agent': UA, Accept: 'application/json', ...(opts.headers ?? {}) },
      cache: 'no-store',
    })
    if (!res.ok) return null
    const data = (await res.json()) as T
    if (memo.size > MEMO_MAX) memo.clear()
    memo.set(url, { at: Date.now(), data })
    return data
  } catch {
    return null
  } finally {
    clearTimeout(timer)
  }
}

/* ---------- shared normalizers ---------- */

interface OvDoc {
  id?: string
  title?: string
  url?: string
  thumbnail?: string | null
  width?: number
  height?: number
  duration?: number
  license?: string
  license_version?: string
  creator?: string
  foreign_landing_url?: string
  source?: string
}

export function mapOpenverseImage(r: OvDoc): AssetItem {
  return {
    id: `ov-${r.id ?? r.url}`,
    title: cleanTitle(r.title) || 'Imagem sem título',
    kind: 'image',
    thumb: httpsify(r.thumbnail) ?? httpsify(r.url),
    url: httpsify(r.url),
    pageUrl: r.foreign_landing_url,
    author: stripHtml(r.creator) || undefined,
    license: r.license ? `CC ${r.license.toUpperCase()}${r.license_version ? ' ' + r.license_version : ''}` : 'CC',
    source: 'Openverse',
    width: r.width,
    height: r.height,
  }
}

export function mapOpenverseAudio(r: OvDoc): AssetItem {
  return {
    id: `ova-${r.id ?? r.url}`,
    title: cleanTitle(r.title) || 'Áudio sem título',
    kind: 'audio',
    thumb: httpsify(r.thumbnail),
    url: httpsify(r.url),
    pageUrl: r.foreign_landing_url,
    author: stripHtml(r.creator) || undefined,
    license: r.license ? `CC ${r.license.toUpperCase()}${r.license_version ? ' ' + r.license_version : ''}` : 'CC',
    source: 'Openverse Áudio',
    duration: typeof r.duration === 'number' ? Math.round(r.duration / 1000) : undefined,
  }
}

interface WmPage {
  title?: string
  imageinfo?: Array<{
    url?: string
    thumburl?: string
    descriptionurl?: string
    mime?: string
    width?: number
    height?: number
    duration?: number
    extmetadata?: Record<string, { value?: string }>
  }>
}

export function mapWikimedia(p: WmPage, kind: AssetItem['kind']): AssetItem {
  const ii = p.imageinfo?.[0] ?? {}
  const em = ii.extmetadata ?? {}
  const license = em.LicenseShortName?.value || em.UsageTerms?.value || 'Ver página'
  // Commons appends utm_* tracking params to imageinfo URLs — strip them so
  // file extensions survive. Videos keep the original media URL (thumburl is
  // a jpg poster); images prefer a mid-size thumb (originals can be huge).
  const bare = (u?: string) => u?.split('?')[0]
  const origUrl = bare(ii.url)
  const thumbUrl = bare(ii.thumburl)
  const url = kind === 'video' ? origUrl : thumbUrl ?? origUrl
  return {
    id: `wm-${p.title ?? ii.url}`,
    title: cleanTitle(p.title) || 'Arquivo da Commons',
    kind,
    thumb: httpsify(thumbUrl) ?? httpsify(origUrl),
    url: httpsify(url),
    pageUrl: ii.descriptionurl,
    author: stripHtml(em.Artist?.value) || undefined,
    license,
    source: 'Wikimedia Commons',
    width: ii.width,
    height: ii.height,
    duration: ii.duration,
  }
}
