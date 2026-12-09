// VortexCut Studio — AI video generation. Server-only. Primary engine is the
// studio's dedicated video lane (key pool, failover) pointing at NVIDIA's
// OpenAI-compatible video generation API (Wan 2.2 T2V/I2V; Cosmos Predict 2.5
// works too via the advanced baseUrl/model override). When no lane key is set
// (or every candidate fails), the built-in studio SDK engine takes over
// (async job + polling) so video generation works out of the box.
import { NextRequest, NextResponse } from 'next/server'
import { resolveCandidates, reportLaneResult } from '@/lib/ai/pool'

export const dynamic = 'force-dynamic'
export const maxDuration = 600

const MAX_PROMPT = 900

/** NVIDIA API base — hosted video endpoints live under this host. */
const DEFAULT_API_BASE = 'https://ai.api.nvidia.com'
/** OpenAI-compatible video generation (Wan 2.2 T2V/I2V family). */
const DEFAULT_VIDEO_MODEL = 'wan-ai/wan2.2'
/** NVIDIA's own hosted world-model (Cosmos 3 Nano, chat-style multimodal body). */
const COSMOS_PATH = '/v1/cosmos/nvidia/cosmos3-nano'

/** Sizes the engines accept per aspect (width x height). */
const SIZES: Record<string, string> = {
  '16:9': '1280x720',
  '9:16': '720x1280',
  '1:1': '1024x1024',
}

/** Duration options in seconds (string per OpenAI-compatible schema). */
const DURATIONS = new Set(['4', '5', '8', '10'])

/** Connect-phase budget per attempt — headers only; generation itself may
 *  take minutes once the engine starts answering. */
const CONNECT_TIMEOUT_MS = 10_000

/** Total polling budget for job-style engines (status + id in response). */
const POLL_BUDGET_MS = 240_000
const POLL_INTERVAL_MS = 4_000
const POLL_MAX = Math.floor(POLL_BUDGET_MS / POLL_INTERVAL_MS)

/** Style seasoning shared with the image studio (video engines take plain
 *  english prompts; keep it short — long tangle hurts motion quality). */
const STYLES: Record<string, string> = {
  none: '',
  cinematic: 'cinematic lighting, smooth camera motion, film look',
  anime: 'anime style animation, vibrant colors, clean motion',
  digital: 'digital concept art coming to life, rich colors',
  photo: 'photorealistic motion, natural lighting, handheld feel',
  neon: 'neon cyberpunk night city mood, glowing lights',
  retro: 'retro 80s vibe, vivid gradient, vintage grain',
  minimal: 'minimalist clean composition, soft pastel motion',
}

interface VideoCandidate { key: string; mask: string; custom: boolean; base: string; url: string; model: string }

function candidatesFor(keys: Awaited<ReturnType<typeof resolveCandidates>>): VideoCandidate[] {
  const envUrl = process.env.VIDEO_API_URL || ''
  return keys.slice(0, 3).map(c => {
    const customUrl = c.baseUrl || envUrl
    return {
      key: c.key,
      mask: c.mask,
      // custom = the owner pinned a full invoke URL (slot baseUrl or env) —
      // then we call exactly that endpoint and never guess shapes.
      custom: !!customUrl,
      base: customUrl ? '' : DEFAULT_API_BASE,
      url: customUrl,
      model: c.model || process.env.VIDEO_MODEL || DEFAULT_VIDEO_MODEL,
    }
  })
}

/** Endpoint shapes tried against one key, in order. A 404 means "this shape
 *  isn't offered to this key" → next shape; auth errors mean the host is right
 *  and the key is bad → candidate is done. */
interface EndpointShape { url: string; body: Record<string, unknown>; label: string }

function shapesFor(
  cand: VideoCandidate,
  prompt: string,
  image: string | undefined,
  seconds: string,
  size: string,
): EndpointShape[] {
  if (cand.custom) {
    const body: Record<string, unknown> = { model: cand.model, prompt, seconds, size }
    if (image) { body.image = image; body.input_reference = image }
    return [{ url: cand.url, body, label: 'custom' }]
  }
  const openai: Record<string, unknown> = { model: cand.model, prompt, seconds, size }
  if (image) { openai.image = image; openai.input_reference = image }
  const content: unknown[] = [{ type: 'text', text: prompt }]
  if (image) content.push({ type: 'image_url', image_url: { url: image } })
  return [
    { url: `${cand.base}/v1/videos/generations`, body: openai, label: 'openai-video' },
    { url: `${cand.base}${COSMOS_PATH}`, body: { messages: [{ role: 'user', content }] }, label: 'cosmos-nano' },
  ]
}

/** Pull the video payload out of any upstream JSON shape. */
function extractVideo(j: unknown): { b64?: string; url?: string } {
  const obj = j as {
    data?: { video?: unknown; b64_json?: string; url?: string }[]
    video?: unknown
    b64_json?: string
    url?: string
    videos?: { b64_json?: string; url?: string }[]
    artifacts?: { b64_json?: string; base64?: string; url?: string }[]
  }
  const asObj = (v: unknown): { b64_json?: string; url?: string } | null =>
    v && typeof v === 'object' ? v as { b64_json?: string; url?: string } : null
  const big = (s?: string | null): s is string => !!s && s.length > 500
  const bigUrl = (s?: string | null): s is string => !!s && s.length > 8

  const d = obj.data?.[0]
  const dv = asObj(d?.video)
  if (typeof d?.video === 'string' && d.video.length > 16) return { url: d.video }
  if (dv && big(dv.b64_json)) return { b64: dv.b64_json }
  if (dv && bigUrl(dv.url)) return { url: dv.url }
  if (d && big(d.b64_json)) return { b64: d.b64_json }
  if (d && bigUrl(d.url)) return { url: d.url }

  const v2 = asObj(obj.video)
  if (typeof obj.video === 'string' && obj.video.length > 16) return { url: obj.video }
  if (v2 && big(v2.b64_json)) return { b64: v2.b64_json }
  if (v2 && bigUrl(v2.url)) return { url: v2.url }

  if (big(obj.b64_json)) return { b64: obj.b64_json }
  if (bigUrl(obj.url)) return { url: obj.url }

  const v = obj.videos?.[0]
  if (v && big(v.b64_json)) return { b64: v.b64_json }
  if (v && bigUrl(v.url)) return { url: v.url }

  const a = obj.artifacts?.[0]
  if (a && big(a.base64)) return { b64: a.base64 }
  if (a && big(a.b64_json)) return { b64: a.b64_json }
  if (a && bigUrl(a.url)) return { url: a.url }
  return {}
}

/** Fetch a returned video URL (absolute or engine-relative like
 *  /v1/videos/{id}/content) and wrap it as a data URL. */
async function videoUrlToDataUrl(url: string, key: string, base: string): Promise<string | null> {
  try {
    const target = url.startsWith('/')
      ? new URL(url, base || DEFAULT_API_BASE).toString()
      : url
    const res = await fetch(target, {
      headers: url.startsWith('/') ? { 'Authorization': `Bearer ${key}` } : {},
      signal: AbortSignal.timeout(60_000),
    })
    if (!res.ok) return null
    const buf = await res.arrayBuffer()
    if (buf.byteLength < 10_000) return null
    const mime = res.headers.get('content-type') || ''
    const type = mime.includes('webm') ? 'video/webm' : 'video/mp4'
    return `data:${type};base64,${Buffer.from(buf).toString('base64')}`
  } catch { return null }
}

/** Run one candidate key across its endpoint shapes. A 404 on a shape means
 *  the host doesn't offer that route to this key → next shape; anything else
 *  settles the attempt. */
async function attempt(
  cand: VideoCandidate,
  shapes: EndpointShape[],
): Promise<{ video?: string; error?: string; retryable?: boolean }> {
  for (const shape of shapes) {
    const r = await attemptOne(cand, shape)
    if (r.video) return r
    // 404 = route unavailable for this key/host — try the next shape instead
    if (r.error && r.error.includes('upstream_404')) continue
    return r
  }
  return { error: 'no_endpoint_shape' }
}

/** One attempt against one endpoint shape. */
async function attemptOne(
  cand: VideoCandidate,
  shape: EndpointShape,
): Promise<{ video?: string; error?: string; retryable?: boolean }> {
  const ac = new AbortController()
  const timer = setTimeout(() => ac.abort(), CONNECT_TIMEOUT_MS)
  try {
    const res = await fetch(shape.url, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${cand.key}`,
        'Accept': 'application/json',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(shape.body),
      signal: ac.signal,
    })
    clearTimeout(timer)

    if (!res.ok) {
      const detail = (await res.text().catch(() => '')).slice(0, 160)
      const err = `upstream_${res.status}${detail ? `: ${detail}` : ''}`
      // 404 on a built-in shape is a routing miss, not a lane failure
      if (!(res.status === 404 && !cand.custom)) reportLaneResult('video', cand.mask, false)
      const retryable = res.status === 429 || res.status === 401 || res.status === 403 || res.status >= 500
      return { error: `${shape.label}: ${err}`, retryable }
    }

    const j = (await res.json().catch(() => ({}))) as {
      id?: string
      status?: string
      error?: { message?: string } | string
    }

    // Job-style engine: an id + pending status means we poll until done.
    const status = (j.status || '').toLowerCase()
    const pending = ['queued', 'pending', 'in_progress', 'running', 'processing', 'submitted']
      .includes(status)
    if (j.id && (pending || !j.status)) {
      const base = shape.url.replace(/\/$/, '')
      const pollUrls = [`${base}/${j.id}`, `${base.replace(/\/generations$/, '')}/videos/${j.id}`]
      for (let i = 0; i < POLL_MAX; i++) {
        await new Promise(r => setTimeout(r, POLL_INTERVAL_MS))
        let done: unknown = null
        for (const pu of pollUrls) {
          try {
            const pr = await fetch(pu, { headers: { 'Authorization': `Bearer ${cand.key}` } })
            if (pr.status === 404) continue
            if (!pr.ok) continue
            done = await pr.json()
            break
          } catch { /* retry next tick */ }
        }
        if (!done) continue
        const dj = done as { status?: string; error?: { message?: string } | string }
        const st = (dj.status || '').toLowerCase()
        if (['failed', 'error', 'canceled', 'cancelled'].includes(st)) {
          const msg = typeof dj.error === 'string' ? dj.error : dj.error?.message || 'engine_failed'
          reportLaneResult('video', cand.mask, false)
          return { error: `engine_failed: ${String(msg).slice(0, 140)}` }
        }
        const ex = extractVideo(done)
        if (ex.b64 || ex.url) {
          reportLaneResult('video', cand.mask, true)
          if (ex.b64) return { video: `data:video/mp4;base64,${ex.b64}` }
          const dl = await videoUrlToDataUrl(ex.url as string, cand.key, cand.base)
          if (dl) return { video: dl }
          return { video: ex.url }
        }
        if (['completed', 'succeeded', 'success', 'done'].includes(st) && !ex.b64 && !ex.url) {
          reportLaneResult('video', cand.mask, false)
          return { error: 'engine_completed_without_video' }
        }
      }
      reportLaneResult('video', cand.mask, false)
      return { error: 'engine_timeout' }
    }

    // Direct-style engine: video came back in the first response.
    const ex = extractVideo(j)
    if (ex.b64 || ex.url) {
      reportLaneResult('video', cand.mask, true)
      if (ex.b64) return { video: `data:video/mp4;base64,${ex.b64}` }
      const dl = await videoUrlToDataUrl(ex.url as string, cand.key, cand.base)
      if (dl) return { video: dl }
      return { video: ex.url }
    }
    reportLaneResult('video', cand.mask, false)
    return { error: 'unexpected_engine_response' }
  } catch (e) {
    clearTimeout(timer)
    reportLaneResult('video', cand.mask, false)
    return { error: e instanceof Error && e.name === 'AbortError' ? 'aborted' : 'network_error' }
  } finally {
    clearTimeout(timer)
  }
}

/** Built-in studio SDK engine (no key required). Async job: create → poll →
 *  download. Returns a data URL ready for the editor timeline. Retries task
 *  creation on rate limits (429) before giving up. */
async function generateWithSdk(
  prompt: string,
  aspect: string,
  duration: string,
): Promise<string | null> {
  const ZAI = (await import('z-ai-web-dev-sdk')).default
  const zai = await ZAI.create()
  const size = aspect === '16:9' ? '1920x1080' : aspect === '9:16' ? '1080x1920' : '1024x1024'
  const dur = Number(duration) >= 8 ? 10 : 5
  // task creation is rate-limited upstream — back off and try again;
  // if the quota is still exhausted, surface a typed rate-limit error
  let task: { id?: string } | null = null
  const backoffs = [30_000, 60_000, 120_000]
  let rateLimited = false
  for (let a = 0; a <= backoffs.length && !task?.id; a++) {
    if (a > 0) await new Promise(r => setTimeout(r, backoffs[a - 1]))
    try {
      task = await zai.video.generations.create({
        prompt: prompt.slice(0, 500),
        quality: 'speed',
        with_audio: false,
        size,
        fps: 30,
        duration: dur,
      })
    } catch (e) {
      const msg = e instanceof Error ? e.message : ''
      if (/429|too many|rate/i.test(msg)) { rateLimited = true; continue }
      if (!/temporar|timeout|network/i.test(msg)) throw e
    }
  }
  if (!task?.id) {
    if (rateLimited) throw new Error('sdk_rate_limited')
    return null
  }
  console.log('SDK video task created:', task.id)
  // poll until SUCCESS/FAIL — engines render for 2-6+ minutes under load
  const maxPolls = 100
  for (let i = 0; i < maxPolls; i++) {
    await new Promise(r => setTimeout(r, i < 4 ? 6000 : 5000))
    let r: { task_status?: string; video_result?: { url?: string }[]; video_url?: string; url?: string; video?: string } | null = null
    try {
      r = await zai.async.result.query(task.id as string)
    } catch { /* transient poll error — retry */ }
    if (!r) continue
    const st = (r.task_status || '').toUpperCase()
    if (st === 'FAIL' || st === 'FAILED') return null
    if (st !== 'SUCCESS') continue
    const url = r.video_result?.[0]?.url || r.video_url || (typeof r.url === 'string' ? r.url : '')
      || (typeof r.video === 'string' ? r.video : '')
    if (!url) return null
    // download and inline as data URL so the editor can play/export offline
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(60_000) })
      if (!res.ok) return url
      const buf = await res.arrayBuffer()
      if (buf.byteLength < 10_000) return url
      return `data:video/mp4;base64,${Buffer.from(buf).toString('base64')}`
    } catch {
      return url // playable remote URL is better than nothing
    }
  }
  throw new Error('sdk_render_timeout')
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as {
      prompt?: string
      aspect?: string
      style?: string
      duration?: string | number
      image?: string
    }
    const prompt = (body.prompt ?? '').replace(/\s+/g, ' ').trim().slice(0, MAX_PROMPT)
    const aspect = body.aspect && SIZES[body.aspect] ? body.aspect : '16:9'
    const styleKey = body.style && STYLES[body.style] ? body.style : 'none'
    const durRaw = String(body.duration ?? '5')
    const duration = DURATIONS.has(durRaw) ? durRaw : '5'
    // optional first frame (data URL) switches the engine to image-to-video
    const image = typeof body.image === 'string' && body.image.startsWith('data:image/')
      && body.image.length > 1000 ? body.image : undefined

    if (prompt.length < 3) {
      return NextResponse.json({ error: 'Descreva o vídeo com pelo menos algumas palavras.' }, { status: 400 })
    }

    const full = [prompt, STYLES[styleKey], 'high quality, smooth motion'].filter(Boolean).join(', ')

    const keys = await resolveCandidates('video')
    if (keys.length) {
      let lastErr = ''
      for (const cand of candidatesFor(keys)) {
        const r = await attempt(cand, shapesFor(cand, full, image, duration, SIZES[aspect]))
        if (r.video) return NextResponse.json({ video: r.video, aspect, style: styleKey, duration })
        if (r.error) lastErr = r.error
        if (!r.retryable && r.error && r.error.includes('upstream_4')) {
          // deterministic rejection (bad prompt, unsupported size…) — stop here
          return NextResponse.json({
            error: `O motor de vídeo recusou o pedido (${r.error.slice(-140)}). Ajuste o prompt e tente de novo.`,
          }, { status: 502 })
        }
      }
      // every dedicated-lane candidate failed → fall through to the built-in
      // SDK engine below (the studio must never dead-end on one provider)
      void lastErr
    }

    // Built-in studio engine (no key needed) — the default path.
    try {
      const sdk = await generateWithSdk(full, aspect, duration)
      if (sdk) return NextResponse.json({ video: sdk, aspect, style: styleKey, duration, engine: 'sdk' })
    } catch (e) {
      // rate limit is a different, honest failure: the queue auto-retries it
      const em = e instanceof Error ? e.message : ''
      if (em === 'sdk_rate_limited') {
        return NextResponse.json({
          error: 'O motor de vídeo está no limite de uso agora — nova tentativa automática em instantes.',
          code: 'rate_limited',
        }, { status: 429 })
      }
      if (em === 'sdk_render_timeout') {
        return NextResponse.json({
          error: 'O motor de vídeo ainda está renderizando (timeout de espera) — nova tentativa automática em instantes.',
          code: 'render_timeout',
        }, { status: 504 })
      }
    }

    // every engine failed — tell the user WHY, in plain terms
    return NextResponse.json({
      error: 'A geração de vídeo falhou agora. Se o problema persistir, cole uma chave NVIDIA na função '
        + '"Geração de Vídeo" das configurações da IA (a mesma chave do estúdio serve) e tente de novo.',
    }, { status: 502 })
  } catch (error) {
    console.error('Video route error:', error instanceof Error ? error.message : error)
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Falha ao gerar o vídeo.' },
      { status: 500 }
    )
  }
}
