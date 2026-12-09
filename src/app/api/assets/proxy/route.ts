import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'
import { isProxyAllowed } from '@/lib/assets/types'
import { curlBuffer } from '@/lib/assets/wm'

/**
 * Streaming download proxy for free asset banks. Two jobs:
 *  1. dodge CORS when the editor imports media (blob → File → timeline)
 *  2. set Content-Disposition so browsers download instead of navigating
 * Guarded by a host allowlist (SSRF-safe). Nothing is stored server-side.
 */

const CT_EXT: Record<string, string> = {
  'image/svg+xml': 'svg',
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/gif': 'gif',
  'video/webm': 'webm',
  'video/mp4': 'mp4',
  'video/ogg': 'ogv',
  'audio/mpeg': 'mp3',
  'audio/mp4': 'm4a',
  'audio/ogg': 'ogg',
  'audio/wav': 'wav',
  'audio/x-wav': 'wav',
}

function filenameFor(url: URL, ct: string): string {
  const base = (url.pathname.split('/').pop() ?? 'asset')
    .replace(/[^\w.\-]+/g, '-')
    .slice(0, 64) || 'asset'
  const ext = CT_EXT[ct.split(';')[0].trim().toLowerCase()]
  if (ext && !base.toLowerCase().endsWith(`.${ext}`)) return `${base}.${ext}`
  return base
}

export async function GET(req: NextRequest) {
  const target = new URL(req.url).searchParams.get('url')?.trim()
  if (!target) return NextResponse.json({ error: 'missing_url' }, { status: 400 })
  if (!isProxyAllowed(target)) {
    return NextResponse.json({ error: 'host_not_allowed' }, { status: 403 })
  }

  const ctl = new AbortController()
  const timer = setTimeout(() => ctl.abort(), 45_000)
  try {
    const upstream = await fetch(target, {
      signal: ctl.signal,
      headers: {
        'User-Agent': 'VortexCutStudio/1.0 (asset download proxy)',
        Referer: 'https://vortexcut.app/',
      },
      cache: 'no-store',
    })
    if (!upstream.ok || !upstream.body) {
      return curlFallback(target)
    }
    const ct = upstream.headers.get('content-type') ?? 'application/octet-stream'
    return streamResponse(upstream.body, ct, new URL(target))
  } catch {
    return curlFallback(target)
  } finally {
    clearTimeout(timer)
  }
}

/** Wikimedia's edge 403s some server-side fetch fingerprints — curl passes. */
async function curlFallback(target: string): Promise<Response> {
  const got = await curlBuffer(target, 220 * 1024 * 1024, 60_000)
  if (!got) return NextResponse.json({ error: 'upstream_error' }, { status: 502 })
  return streamResponse(Buffer.from(got.body), got.ct, new URL(target))
}

function streamResponse(body: BodyInit, ct: string, u: URL): Response {
  const headers = new Headers({
    'Content-Type': ct,
    'Cache-Control': 'public, max-age=86400',
    'X-Content-Type-Options': 'nosniff',
  })
  // SVG previews are inlined by the editor; everything else downloads
  const inline = ct.includes('image/svg')
  if (!inline) headers.set('Content-Disposition', `attachment; filename="${filenameFor(u, ct)}"`)
  return new Response(body, { status: 200, headers })
}
