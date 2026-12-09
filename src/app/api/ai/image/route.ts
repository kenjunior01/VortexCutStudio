// VortexCut Studio — AI image generation. Server-only. Primary engine is the
// studio's dedicated image lane (resolved through the key pool with failover);
// if the lane is empty or the engine errors, falls back to the built-in SDK.
// Prompts are sanitized and images come back as data URLs to the client.
import { NextRequest, NextResponse } from 'next/server'
import { resolveCandidates, reportLaneResult } from '@/lib/ai/pool'

export const dynamic = 'force-dynamic'
export const maxDuration = 120

const SIZES: Record<string, [number, number]> = {
  '16:9': [1536, 864],
  '9:16': [864, 1536],
  '1:1': [1024, 1024],
  '4:5': [864, 1088],
  '21:9': [1344, 576],
}

const STYLES: Record<string, string> = {
  none: '',
  cinematic: 'cinematic lighting, film still, dramatic composition, shallow depth of field',
  anime: 'anime style, vibrant colors, clean line art, studio quality',
  digital: 'digital painting, concept art, rich colors, highly detailed',
  photo: 'professional photography, natural lighting, high detail, photorealistic',
  neon: 'neon cyberpunk aesthetic, glowing lights, night city mood',
  watercolor: 'soft watercolor painting, artistic brush strokes, paper texture',
  retro: 'retro 80s poster style, vivid gradient, vintage grain',
  render3d: '3D render, octane render style, soft studio lighting, glossy materials, high detail CGI',
  product: 'professional product photography, studio softbox lighting, seamless backdrop, commercial advertising shot',
  portrait: 'dramatic portrait photography, 85mm lens, rim lighting, editorial magazine quality',
  fantasy: 'epic fantasy concept art, magical atmosphere, volumetric god rays, intricate details',
  minimal: 'minimalist composition, clean negative space, pastel color palette, elegant simplicity',
  comic: 'bold comic book illustration, ink outlines, halftone shading, dynamic angle, vivid flat colors',
}

/** Quality tiers: 'fast' rides the dedicated FLUX lane (distilled model,
 *  engine caps steps at 4); 'high'/'ultra' ride the refined SDK engine, with
 *  an extra detail boost on ultra. Every tier always has a fallback engine. */
type QualityTier = 'fast' | 'high' | 'ultra'
function tierFor(q: string | undefined): QualityTier {
  return q === 'ultra' || q === 'high' ? q : 'fast'
}

const MAX_PROMPT = 900

/** Studio image engine endpoint (invoke URL, not a base path). */
const DEFAULT_IMAGE_URL = 'https://ai.api.nvidia.com/v1/genai/black-forest-labs/flux.2-klein-4b'

/** Connect-phase budget per attempt — headers only; generation itself is slow
 *  and may take as long as it needs once the engine starts answering. */
const CONNECT_TIMEOUT_MS = 10_000

/** Image engine pixel budget: upstream rejects larger totals with 422
 *  ("Requested image size exceeds supported image size 1062400"). */
const LANE_MAX_PIXELS = 1_062_400

/** Sizes the built-in studio SDK engine actually accepts (it rejects anything
 *  else, which silently killed the no-key fallback). Every aspect maps to the
 *  closest supported ratio. */
const SDK_SIZES: Record<string, '1024x1024' | '768x1344' | '864x1152' | '1344x768' | '1152x864' | '1440x720' | '720x1440'> = {
  '16:9': '1344x768',
  '9:16': '768x1344',
  '1:1': '1024x1024',
  '4:5': '864x1152',
  '21:9': '1440x720',
}

/** Shrink to fit the engine's pixel budget, preserving the aspect ratio and
 *  snapping to multiples of 32 (engine-safe) with a 256px floor. */
function clampForLane(width: number, height: number): [number, number] {
  if (width * height <= LANE_MAX_PIXELS) return [width, height]
  const scale = Math.sqrt(LANE_MAX_PIXELS / (width * height))
  const snap = (v: number) => Math.max(256, Math.floor((v * scale) / 32) * 32)
  return [snap(width), snap(height)]
}

/**
 * Dedicated image engine (studio pool, lane "image"). Fast distilled model:
 * 4 steps. Accepts any upstream JSON shape and extracts the image payload.
 * Failover-safe: any healthy pool key can serve this endpoint, so borrowed
 * candidates fall back to the studio invoke URL instead of being skipped.
 */
async function generateWithImageLane(
  prompt: string,
  width: number,
  height: number,
  signal?: AbortSignal,
): Promise<{ image?: string; error?: string }> {
  const candidates = await resolveCandidates('image')
  if (!candidates.length) return { error: 'no_lane_key' }

  let lastError = ''
  for (const cand of candidates.slice(0, 3)) {
    const url = cand.baseUrl || process.env.IMAGE_API_URL || DEFAULT_IMAGE_URL
    const [lw, lh] = clampForLane(width, height)
    // Connect-phase timeout: abort the attempt if headers never arrive (dead
    // upstream), without limiting generation time. Outer aborts propagate.
    const ac = new AbortController()
    const timer = setTimeout(() => ac.abort(), CONNECT_TIMEOUT_MS)
    const onOuterAbort = () => ac.abort()
    const detachOuter = () => signal?.removeEventListener('abort', onOuterAbort)
    signal?.addEventListener('abort', onOuterAbort, { once: true })
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${cand.key}`,
          'Accept': 'application/json',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ prompt, width: lw, height: lh, steps: 4 }),
        signal: ac.signal,
      })
      clearTimeout(timer)
      detachOuter()
      if (!res.ok) {
        let detail = ''
        try { detail = (await res.text()).slice(0, 160) } catch { /* ignore */ }
        lastError = `upstream_${res.status}${detail ? `: ${detail}` : ''}`
        reportLaneResult('image', cand.mask, false)
        if (res.status === 429 || res.status === 401 || res.status === 403 || res.status >= 500) continue
        return { error: lastError }
      }
      const j = (await res.json()) as {
        artifacts?: { base64?: string }[]
        data?: { b64_json?: string; base64?: string }[]
        image?: string
        images?: { b64_json?: string; url?: string }[]
        url?: string
      }
      const b64 = j.artifacts?.[0]?.base64 || j.data?.[0]?.b64_json || j.data?.[0]?.base64
        || (typeof j.image === 'string' ? j.image : '')
        || j.images?.[0]?.b64_json || ''
      if (b64 && b64.length > 500) {
        reportLaneResult('image', cand.mask, true)
        if (b64.startsWith('data:')) return { image: b64 }
        // sniff the real format from base64 magic bytes (engine may return
        // JPEG or PNG regardless of docs)
        const mime = b64.startsWith('/9j/') ? 'image/jpeg'
          : b64.startsWith('iVBORw') ? 'image/png'
          : b64.startsWith('UklGR') ? 'image/webp'
          : 'image/png'
        return { image: `data:${mime};base64,${b64}` }
      }
      const url2 = j.images?.[0]?.url || (typeof j.url === 'string' ? j.url : '')
      if (url2 && url2.length > 8) {
        reportLaneResult('image', cand.mask, true)
        return { image: url2 }
      }
      lastError = 'unexpected_engine_response'
      reportLaneResult('image', cand.mask, false)
    } catch (e) {
      lastError = e instanceof Error && e.name === 'AbortError' ? 'aborted' : 'network_error'
      reportLaneResult('image', cand.mask, false)
    } finally {
      clearTimeout(timer)
      detachOuter()
    }
  }
  return { error: lastError || 'image_engine_failed' }
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as { prompt?: string; aspect?: string; style?: string; steps?: string }
    const prompt = (body.prompt ?? '').replace(/\s+/g, ' ').trim().slice(0, MAX_PROMPT)
    const aspect = body.aspect && SIZES[body.aspect] ? body.aspect : '9:16'
    const styleKey = body.style && STYLES[body.style] ? body.style : 'none'
    const tier = tierFor(body.steps)

    if (prompt.length < 3) {
      return NextResponse.json({ error: 'Descreva a imagem com pelo menos algumas palavras.' }, { status: 400 })
    }

    // Ultra adds a detail boost on top of the chosen style.
    const boost = tier === 'ultra' ? ', ultra detailed, masterpiece quality, 8k resolution' : ''
    const full = [prompt + boost, STYLES[styleKey], 'high quality, detailed'].filter(Boolean).join(', ')
    const [width, height] = SIZES[aspect]

    const genSdk = async (): Promise<string | null> => {
      const ZAI = (await import('z-ai-web-dev-sdk')).default
      const zai = await ZAI.create()
      const response = await zai.images.generations.create({ prompt: full, size: SDK_SIZES[aspect] })
      const b64 = response?.data?.[0]?.base64
      if (!b64 || b64.length <= 500) return null
      // sniff the real format from magic bytes (the engine may return JPEG
      // regardless of the documented PNG) — browsers honor the dataURL mime
      const mime = b64.startsWith('/9j/') ? 'image/jpeg'
        : b64.startsWith('iVBORw') ? 'image/png'
        : b64.startsWith('UklGR') ? 'image/webp'
        : 'image/png'
      return `data:${mime};base64,${b64}`
    }

    if (tier === 'fast') {
      // dedicated studio engine first — seconds, not minutes
      const lane = await generateWithImageLane(full, width, height)
      if (lane.image) {
        return NextResponse.json({ image: lane.image, aspect, style: styleKey })
      }
      // no lane key (or lane down) → built-in studio engine takes over, so
      // image generation works out of the box for everyone
      try {
        const sdk = await genSdk()
        if (sdk) return NextResponse.json({ image: sdk, aspect, style: styleKey })
      } catch { /* engine hiccup — fall through to the error below */ }
      return NextResponse.json({ error: 'A geração de imagem falhou. Tente novamente.' }, { status: 502 })
    }

    // high/ultra: refined engine first, dedicated lane as safety net
    try {
      const sdk = await genSdk()
      if (sdk) return NextResponse.json({ image: sdk, aspect, style: styleKey })
    } catch { /* fall through to the lane */ }
    const lane = await generateWithImageLane(full, width, height)
    if (lane.image) {
      return NextResponse.json({ image: lane.image, aspect, style: styleKey })
    }
    return NextResponse.json({ error: 'A geração de imagem falhou. Tente novamente.' }, { status: 502 })
  } catch (error) {
    console.error('Image route error:', error instanceof Error ? error.message : error)
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Falha ao gerar a imagem.' },
      { status: 500 }
    )
  }
}
