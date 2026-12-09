// VortexCut Studio — AI task queue (CLIENT-SIDE).
// Copilot requests that take minutes (video generation, long media jobs) are
// enqueued here instead of blocking the chat. A background pump runs one task
// at a time; when a task finishes, its media lands directly on the timeline.
// Robustness rules:
//  - every task captures the playhead position at enqueue time (at) so the
//    clip lands where the user expected, even if they kept editing after;
//  - transient failures (network/timeout) auto-retry once with a backoff;
//  - deterministic failures stay visible in the queue with a manual retry;
//  - the pump never throws: one broken task can't stop the following ones.
import { create } from 'zustand'
import { useEditor } from './store'
import { player } from './player'

export type AiTaskKind = 'video' | 'image' | 'narration'

export type AiTaskStatus = 'queued' | 'running' | 'done' | 'error'

export interface AiTask {
  id: string
  kind: AiTaskKind
  /** short display label (prompt slice) */
  label: string
  prompt: string
  style?: string
  /** video duration option: '4' | '5' | '8' | '10' */
  duration?: string
  /** voice for narration */
  voice?: string
  /** timeline position captured at enqueue time */
  at: number
  status: AiTaskStatus
  /** result info (done) or error message (error) */
  detail?: string
  attempts: number
  createdAt: number
  finishedAt?: number
}

const MAX_TASKS = 24
const KIND_TIMEOUT_MS: Record<AiTaskKind, number> = {
  video: 700_000, // worst case: creation backoffs + long render + download
  image: 150_000,
  narration: 130_000,
}

const KIND_LABEL: Record<AiTaskKind, string> = {
  video: 'Vídeo IA',
  image: 'Imagem IA',
  narration: 'Narração IA',
}

export function kindLabel(kind: AiTaskKind): string {
  return KIND_LABEL[kind]
}

interface TasksStore {
  tasks: AiTask[]
  enqueue: (t: Omit<AiTask, 'id' | 'status' | 'attempts' | 'createdAt' | 'at'> & { at?: number }) => string
  retry: (id: string) => void
  dismiss: (id: string) => void
  clearFinished: () => void
}

export const useTasks = create<TasksStore>((set, get) => ({
  tasks: [],

  enqueue: t => {
    const id = `t_${Math.random().toString(36).slice(2, 9)}${Date.now().toString(36).slice(-4)}`
    const task: AiTask = {
      ...t,
      id,
      status: 'queued',
      attempts: 0,
      at: Math.max(0, t.at ?? player.time),
      createdAt: Date.now(),
    }
    set(s => {
      // keep the queue bounded: drop the oldest finished task when full
      const tasks = [...s.tasks, task]
      if (tasks.length > MAX_TASKS) {
        const firstDone = tasks.findIndex(x => x.status === 'done' || x.status === 'error')
        if (firstDone >= 0) tasks.splice(firstDone, 1)
        else tasks.shift()
      }
      return { tasks }
    })
    pump()
    return id
  },

  retry: id => {
    set(s => ({ tasks: s.tasks.map(t => t.id === id ? { ...t, status: 'queued', detail: undefined } : t) }))
    pump()
  },

  dismiss: id => set(s => ({ tasks: s.tasks.filter(t => t.id !== id) })),

  clearFinished: () => set(s => ({ tasks: s.tasks.filter(t => t.status === 'queued' || t.status === 'running') })),
}))

/* ------------------------------------------------------------------ */
/* background pump — sequential, fault-isolated                         */
/* ------------------------------------------------------------------ */

let pumping = false

function pump(): void {
  if (pumping) return
  pumping = true
  void (async () => {
    try {
      for (;;) {
        const next = useTasks.getState().tasks.find(t => t.status === 'queued')
        if (!next) break
        await runTask(next.id)
      }
    } catch {
      // pump-level safety net: a crash here must not wedge future runs
    } finally {
      pumping = false
    }
  })()
}

function isTransient(msg: string): boolean {
  return /timeout|network|abort|failed to fetch|liveload/i.test(msg)
}

/** Rate limits deserve a patient auto-retry (long backoff) instead of an
 *  immediate re-run that would burn the quota again. */
function rateLimited(msg: string): boolean {
  return /429|too many|rate limit|limite de uso/i.test(msg)
}

function retryDelayMs(msg: string, attempts: number): number {
  if (rateLimited(msg)) return Math.min(180_000, 45_000 * attempts)
  return 2500
}

const MAX_AUTO_RETRIES = 3

async function runTask(id: string): Promise<void> {
  const task = useTasks.getState().tasks.find(t => t.id === id)
  if (!task) return
  useTasks.setState(s => ({
    tasks: s.tasks.map(t => t.id === id ? { ...t, status: 'running', attempts: t.attempts + 1, detail: undefined } : t),
  }))
  try {
    const info = await execTask(task)
    useTasks.setState(s => ({
      tasks: s.tasks.map(t => t.id === id
        ? { ...t, status: 'done', detail: info, finishedAt: Date.now() }
        : t),
    }))
    useEditor.getState().pushToast(`${KIND_LABEL[task.kind]} pronta — clipe adicionado à timeline`)
  } catch (e) {
    const msg = e instanceof Error ? e.message : 'falha desconhecida'
    // transient hiccup or upstream rate limit and retries remain → back into
    // the queue with a growing backoff instead of failing the user's request
    if (task.attempts <= MAX_AUTO_RETRIES && (isTransient(msg) || rateLimited(msg))) {
      const delay = retryDelayMs(msg, task.attempts + 1)
      useTasks.setState(s => ({
        tasks: s.tasks.map(t => t.id === id
          ? { ...t, status: 'queued', detail: `nova tentativa em ${Math.round(delay / 1000)}s: ${msg.slice(0, 80)}` }
          : t),
      }))
      await new Promise(r => setTimeout(r, delay))
      return
    }
    useTasks.setState(s => ({
      tasks: s.tasks.map(t => t.id === id
        ? { ...t, status: 'error', detail: msg.slice(0, 240), finishedAt: Date.now() }
        : t),
    }))
    useEditor.getState().pushToast(`${KIND_LABEL[task.kind]} falhou — veja a fila acima da timeline`)
  }
}

/* ------------------------------------------------------------------ */
/* executors — one per kind, each lands its result on the timeline      */
/* ------------------------------------------------------------------ */

async function postJson(url: string, body: unknown, timeoutMs: number): Promise<{ ok: boolean; status: number; json: Record<string, unknown> }> {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(timeoutMs),
  })
  let json: Record<string, unknown> = {}
  try {
    json = (await res.json()) as Record<string, unknown>
  } catch { /* empty body */ }
  return { ok: res.ok, status: res.status, json }
}

function serverError(j: Record<string, unknown>, status: number, fallback: string): string {
  const msg = typeof j.error === 'string' && j.error ? j.error : fallback
  return `${msg} (erro ${status})`
}

async function execTask(task: AiTask): Promise<string> {
  const st = useEditor.getState()
  switch (task.kind) {
    case 'video': {
      const r = await postJson('/api/ai/video', {
        prompt: task.prompt, style: task.style ?? 'none', duration: task.duration ?? '5',
      }, KIND_TIMEOUT_MS.video)
      if (!r.ok) throw new Error(serverError(r.json, r.status, 'o motor de vídeo não respondeu'))
      const video = typeof r.json.video === 'string' ? r.json.video : ''
      if (!video) throw new Error('o motor não retornou um arquivo de vídeo')
      const id = await st.addAIVideo(video, task.label, { at: task.at })
      if (!id) throw new Error('não foi possível colocar o vídeo na timeline (trilha de vídeo ausente?)')
      return `clipe em ${Math.round(useEditor.getState().clips.find(c => c.id === id)?.start ?? task.at)}s`
    }
    case 'image': {
      const aspect = st.project.aspectId || '9:16'
      const r = await postJson('/api/ai/image', {
        prompt: task.prompt, aspect, style: task.style ?? 'none', steps: 'fast',
      }, KIND_TIMEOUT_MS.image)
      if (!r.ok) throw new Error(serverError(r.json, r.status, 'o motor de imagem não respondeu'))
      const image = typeof r.json.image === 'string' ? r.json.image : ''
      if (!image.startsWith('data:')) throw new Error('o motor não retornou um arquivo de imagem válido')
      const id = await st.addAIImage(image, task.label, { at: task.at })
      if (!id) throw new Error('não foi possível colocar a imagem na timeline (trilha de vídeo ausente?)')
      return `clipe em ${Math.round(useEditor.getState().clips.find(c => c.id === id)?.start ?? task.at)}s`
    }
    case 'narration': {
      // TTS route answers with raw WAV bytes, not JSON
      const res = await fetch('/api/ai/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: task.prompt, voice: task.voice ?? 'tongtong', speed: 1 }),
        signal: AbortSignal.timeout(KIND_TIMEOUT_MS.narration),
      })
      if (!res.ok) {
        let msg = ''
        try { msg = ((await res.json()) as { error?: string }).error ?? '' } catch { /* binary error body */ }
        throw new Error(`${msg || 'a narração não respondeu'} (erro ${res.status})`)
      }
      const buf = await res.arrayBuffer()
      if (buf.byteLength < 100) throw new Error('o motor de voz retornou áudio vazio')
      await st.addNarration(buf, task.label)
      return `${Math.round(buf.byteLength / 1024)}KB de áudio`
    }
    default:
      throw new Error('tipo de tarefa desconhecido')
  }
}
