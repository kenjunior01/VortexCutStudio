// VortexCut Studio — AI key pool (SERVER-ONLY, white-labeled).
// Four dedicated key slots ("lanes"), one per AI function, so every end user
// gets working AI out of the box through the studio owner's keys. Keys live in
// db/ai-keys.json (gitignored) or env vars and NEVER reach the client: routes
// expose only masked tails and generic health status.
//
// Failover: if a lane's own key is rate-limited/unhealthy, the engine silently
// borrows the next healthy slot, then the personal fallback key. Users never
// see an outage just because one key hit its quota.
import { promises as fs } from 'fs'
import path from 'path'

export type AILane = 'chat' | 'director' | 'translate' | 'music' | 'image' | 'video' | 'vision'

const POOL_PATH = path.join(process.cwd(), 'db', 'ai-keys.json')

/** White-labeled lane metadata (never mentions any vendor). */
export const LANE_META: Record<AILane, { label: string; desc: string }> = {
  chat: {
    label: 'Conversa VortexAI',
    desc: 'Assistente, ideias, chat contínuo — a função de maior tráfego.',
  },
  director: {
    label: 'Diretor IA',
    desc: 'Roteiros, cortes inteligentes, storyboards e ações na timeline.',
  },
  translate: {
    label: 'Dublagem & Tradução',
    desc: 'Legendagem e tradução para alcance internacional.',
  },
  music: {
    label: 'Trilha Sonora',
    desc: 'Geração de parâmetros musicais sob medida para o vídeo.',
  },
  image: {
    label: 'Geração de Imagens',
    desc: 'Cenas e visuais criados na hora pelo motor de imagem do estúdio.',
  },
  video: {
    label: 'Geração de Vídeo',
    desc: 'Clips em movimento por IA: texto→vídeo e imagem→vídeo (chave NVIDIA dedicada).',
  },
  vision: {
    label: 'Análise Visual',
    desc: 'A IA enxerga frames do vídeo e analisa composição e qualidade.',
  },
}

const LANES: AILane[] = ['chat', 'director', 'translate', 'music', 'image', 'video', 'vision']

interface LaneSlot {
  apiKey: string
  baseUrl?: string
  model?: string
}

interface PoolFile {
  _readme?: string
  chat?: LaneSlot
  director?: LaneSlot
  translate?: LaneSlot
  music?: LaneSlot
  image?: LaneSlot
  video?: LaneSlot
  vision?: LaneSlot
}

export interface LaneCandidate {
  key: string
  baseUrl?: string
  model?: string
  mask: string
  source: 'slot' | 'env' | 'global' | 'borrowed' | 'user'
}

export interface LaneStatus {
  lane: AILane
  label: string
  desc: string
  masked: string
  active: boolean
  healthy: boolean
  source: LaneCandidate['source'] | 'none'
  requests: number
  failures: number
  /** True when the lane ALSO has a built-in studio engine that works with no
   *  key at all (out-of-the-box AI). Currently: image (SDK engine). */
  builtin?: boolean
}

function maskKey(key: string): string {
  if (!key) return ''
  const tail = key.slice(-4)
  return `••••••••${tail}`
}

// ---------------- persisted slots (db/ai-keys.json, gitignored) ----------------

async function readPool(): Promise<PoolFile> {
  try {
    const raw = await fs.readFile(POOL_PATH, 'utf-8')
    const json = JSON.parse(raw) as PoolFile
    if (json && typeof json === 'object') return json
    return {}
  } catch {
    return {}
  }
}

export async function writeLaneKey(
  lane: AILane,
  key: string,
  extra?: { baseUrl?: string | null; model?: string | null },
): Promise<void> {
  const pool = await readPool()
  const prev = pool[lane]
  // Merge semantics: undefined keeps the previous advanced config, null clears
  // it, a non-empty string replaces it — so swapping the key via the panel
  // never silently drops a custom baseUrl/model.
  const baseUrl = extra?.baseUrl === null ? undefined : (extra?.baseUrl?.trim() || prev?.baseUrl)
  const model = extra?.model === null ? undefined : (extra?.model?.trim() || prev?.model)
  const slot: LaneSlot = {
    apiKey: key.trim(),
    ...(baseUrl ? { baseUrl } : {}),
    ...(model ? { model } : {}),
  }
  const next: PoolFile = { ...pool, [lane]: slot }
  delete next._readme
  await fs.mkdir(path.dirname(POOL_PATH), { recursive: true })
  await fs.writeFile(POOL_PATH, JSON.stringify(next, null, 2), 'utf-8')
}

export async function clearLaneKey(lane: AILane): Promise<void> {
  const pool = await readPool()
  const next = { ...pool }
  delete next[lane]
  await fs.mkdir(path.dirname(POOL_PATH), { recursive: true })
  await fs.writeFile(POOL_PATH, JSON.stringify(next, null, 2), 'utf-8')
}

// ---------------- env fallbacks ----------------

function envForLane(lane: AILane): string {
  const names: Record<AILane, string> = {
    chat: 'NVIDIA_API_KEY_CHAT',
    director: 'NVIDIA_API_KEY_DIRECTOR',
    translate: 'NVIDIA_API_KEY_TRANSLATE',
    music: 'NVIDIA_API_KEY_MUSIC',
    image: 'NVIDIA_API_KEY_IMAGE',
    video: 'NVIDIA_API_KEY_VIDEO',
    vision: 'NVIDIA_API_KEY_VISION',
  }
  return process.env[names[lane]] || ''
}

// ---------------- health + stats (in-memory) ----------------

const COOLDOWN_MS = 60_000
const cooldown = new Map<string, number>() // key mask -> retry-after timestamp
const stats = new Map<AILane, { requests: number; failures: number }>()

function laneStats(lane: AILane): { requests: number; failures: number } {
  let s = stats.get(lane)
  if (!s) { s = { requests: 0, failures: 0 }; stats.set(lane, s) }
  return s
}

export function reportLaneResult(lane: AILane, mask: string, ok: boolean): void {
  const s = laneStats(lane)
  s.requests += 1
  if (!ok) {
    s.failures += 1
    cooldown.set(mask, Date.now() + COOLDOWN_MS)
  } else {
    cooldown.delete(mask)
  }
}

function isHealthy(mask: string): boolean {
  const until = cooldown.get(mask) || 0
  return Date.now() >= until
}

// round-robin so borrowed lanes don't always dump onto the same slot
let borrowCursor = 0

/**
 * Ordered candidate keys for a lane: dedicated slot → lane env → global env →
 * healthy sibling slots → personal fallback key. Unhealthy keys are skipped so
 * the engine fails over without user-visible errors.
 */
export async function resolveCandidates(lane: AILane, fallbackKey?: string): Promise<LaneCandidate[]> {
  const out: LaneCandidate[] = []
  const seen = new Set<string>()
  const push = (key: string, source: LaneCandidate['source'], baseUrl?: string, model?: string) => {
    const k = (key || '').trim()
    if (!k || seen.has(k)) return
    seen.add(k)
    out.push({ key: k, mask: maskKey(k), source, baseUrl, model })
  }

  const pool = await readPool()
  const slot = pool[lane]
  if (slot?.apiKey?.trim()) push(slot.apiKey, 'slot', slot.baseUrl, slot.model)

  const laneEnv = envForLane(lane)
  if (laneEnv.trim()) push(laneEnv, 'env')

  const globalEnv = process.env.NVIDIA_API_KEY || ''
  if (globalEnv.trim()) push(globalEnv, 'global')

  // borrow healthy slots from other lanes (dedicated keys stay first in line).
  // IMPORTANT: borrowed candidates lend the KEY only — a lane's custom
  // baseUrl/model is endpoint-specific (e.g. an image-gen URL) and must never
  // leak into another lane's chat-completions calls.
  const borrowed: LaneCandidate[] = []
  for (let i = 0; i < LANES.length; i++) {
    const other = LANES[(borrowCursor + i) % LANES.length]
    if (other === lane) continue
    const otherSlot = pool[other]
    if (otherSlot?.apiKey?.trim()) {
      const c: LaneCandidate = {
        key: otherSlot.apiKey.trim(),
        mask: maskKey(otherSlot.apiKey.trim()),
        source: 'borrowed',
      }
      if (isHealthy(c.mask)) borrowed.push(c)
    }
  }
  borrowCursor = (borrowCursor + 1) % LANES.length
  for (const c of borrowed) push(c.key, 'borrowed')

  if (fallbackKey?.trim()) push(fallbackKey, 'user')

  // unhealthy dedicated keys move to the back instead of blocking every call
  const healthy = out.filter(c => isHealthy(c.mask))
  const sick = out.filter(c => !isHealthy(c.mask))
  return [...healthy, ...sick]
}

/** Masked status for the settings API — never raw keys. */
export async function getPoolStatus(fallbackKey?: string): Promise<{ included: boolean; pool: LaneStatus[] }> {
  const pool = await readPool()
  const lanes: LaneStatus[] = []
  for (const lane of LANES) {
    const slot = pool[lane]
    const envKey = envForLane(lane)
    const globalKey = process.env.NVIDIA_API_KEY || ''
    const own = slot?.apiKey?.trim() || envKey.trim() || globalKey.trim()
    const candidates = await resolveCandidates(lane, fallbackKey)
    const s = laneStats(lane)
    const src: LaneStatus['source'] = own
      ? slot?.apiKey?.trim() ? 'slot' : envKey.trim() ? 'env' : 'global'
      : candidates.length ? 'borrowed' : fallbackKey?.trim() ? 'user' : 'none'
    lanes.push({
      lane,
      label: LANE_META[lane].label,
      desc: LANE_META[lane].desc,
      masked: candidates[0]?.mask || '',
      active: candidates.length > 0,
      healthy: candidates.some(c => isHealthy(c.mask)),
      source: src,
      requests: s.requests,
      failures: s.failures,
      // A geração de imagens nunca fica indisponível: sem chave nenhuma, o
      // motor integrado do estúdio assume (route /api/ai/image, genSdk).
      ...(lane === 'image' ? { builtin: true } : {}),
    })
  }
  return { included: lanes.some(l => l.active), pool: lanes }
}

export function laneExists(lane: unknown): lane is AILane {
  return typeof lane === 'string' && (LANES as string[]).includes(lane)
}
