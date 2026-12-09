'use client'

// VortexCut Studio — AI task queue bar (sits above the work timeline).
// Shows every copilot-requested media job (video/image/narration) with live
// status: queued → running → done (clip added to the timeline) or error
// (with retry). Collapses to a compact pill when everything is finished.
import { useEffect, useMemo, useState } from 'react'
import {
  CheckCircle2, ChevronDown, ChevronUp, Clock, Film, Image as ImageIcon,
  Loader2, Mic, RotateCcw, X, XCircle,
} from 'lucide-react'
import { useTasks, kindLabel, type AiTask } from '@/lib/editor/tasks'

function elapsedSince(from: number): string {
  const s = Math.max(1, Math.round((Date.now() - from) / 1000))
  if (s < 60) return `${s}s`
  return `${Math.floor(s / 60)}m${String(s % 60).padStart(2, '0')}`
}

function TaskIcon({ kind }: { kind: AiTask['kind'] }) {
  const cls = 'shrink-0'
  if (kind === 'video') return <Film size={13} className={`${cls} text-rose-300`} />
  if (kind === 'image') return <ImageIcon size={13} className={`${cls} text-sky-300`} />
  return <Mic size={13} className={`${cls} text-emerald-300`} />
}

function TaskRow({ t, now }: { t: AiTask; now: number }) {
  const retry = useTasks(s => s.retry)
  const dismiss = useTasks(s => s.dismiss)
  return (
    <li className="flex items-center gap-2 rounded-lg bg-black/35 border border-white/[0.06] px-2.5 py-1.5">
      <TaskIcon kind={t.kind} />
      <span className="min-w-0 flex-1 truncate text-[11px] leading-tight text-zinc-300" title={t.prompt}>
        <span className="font-semibold text-zinc-100">{kindLabel(t.kind)}</span>
        <span className="text-zinc-500"> · {t.label}</span>
      </span>
      {t.status === 'queued' && (
        <span className="flex shrink-0 items-center gap-1 text-[10px] font-semibold text-zinc-500">
          <Clock size={11} /> na fila
        </span>
      )}
      {t.status === 'running' && (
        <span className="flex shrink-0 items-center gap-1 text-[10px] font-semibold text-violet-300">
          <Loader2 size={11} className="animate-spin" /> {elapsedSince(t.createdAt)}
        </span>
      )}
      {t.status === 'done' && (
        <span className="flex shrink-0 items-center gap-1 text-[10px] font-semibold text-emerald-400">
          <CheckCircle2 size={11} /> {t.detail || 'na timeline'}
        </span>
      )}
      {t.status === 'error' && (
        <span className="flex min-w-0 items-center gap-1.5">
          <span className="truncate max-w-[180px] text-[10px] font-semibold text-rose-400" title={t.detail}>
            {t.detail || 'falhou'}
          </span>
          <button
            onClick={() => retry(t.id)}
            className="flex shrink-0 items-center gap-1 rounded-md border border-amber-400/30 bg-amber-500/10 px-1.5 py-0.5 text-[9.5px] font-bold text-amber-200 transition-colors hover:bg-amber-500/20 active:scale-95"
            aria-label={`Tentar de novo: ${t.label}`}
          >
            <RotateCcw size={10} /> de novo
          </button>
        </span>
      )}
      {(t.status === 'done' || t.status === 'error') && (
        <button
          onClick={() => dismiss(t.id)}
          className="shrink-0 rounded-md p-1 text-zinc-600 transition-colors hover:bg-white/[0.06] hover:text-zinc-300"
          aria-label={`Remover da fila: ${t.label}`}
        >
          <X size={11} />
        </button>
      )}
    </li>
  )
}

export default function TaskBar() {
  const tasks = useTasks(s => s.tasks)
  const clearFinished = useTasks(s => s.clearFinished)
  const [now, setNow] = useState(() => Date.now())
  // derived visibility: the user can close the list, but new active tasks
  // always force it open again — no effect needed (no cascading renders)
  const [closedByUser, setClosedByUser] = useState(false)

  // tick while something is running so the elapsed label stays alive
  const active = useMemo(() => tasks.filter(t => t.status === 'queued' || t.status === 'running'), [tasks])
  const finished = tasks.filter(t => t.status === 'done' || t.status === 'error')
  const hasActive = active.length > 0
  useEffect(() => {
    if (!hasActive) return
    const iv = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(iv)
  }, [hasActive])

  const open = hasActive ? true : !closedByUser
  const toggle = () => setClosedByUser(open)

  if (!tasks.length) return null

  return (
    <div className="shrink-0 border-t border-white/[0.06] bg-[#0b0b12]">
      <button
        onClick={toggle}
        className="flex w-full items-center gap-2 px-3 py-1.5 text-left transition-colors hover:bg-white/[0.02]"
        aria-expanded={open}
        aria-label="Fila de tarefas de IA"
      >
        <Film size={12} className="shrink-0 text-violet-300" />
        <span className="text-[10.5px] font-bold text-zinc-300">
          Fila de tarefas IA
          {hasActive && (
            <span className="ml-1.5 text-violet-300">· {active.length} ativa{active.length > 1 ? 's' : ''}</span>
          )}
          {!hasActive && finished.length > 0 && (
            <span className="ml-1.5 text-emerald-400">· {finished.length} concluída{finished.length > 1 ? 's' : ''}</span>
          )}
        </span>
        <span className="flex-1 truncate text-[10px] text-zinc-600">
          {hasActive
            ? `${active[0].label}${active.length > 1 ? ` +${active.length - 1}` : ''}`
            : 'resultados caem direto na timeline'}
        </span>
        {finished.length > 0 && (
          <span
            role="button"
            tabIndex={0}
            onClick={e => { e.stopPropagation(); clearFinished() }}
            onKeyDown={e => { if (e.key === 'Enter') { e.stopPropagation(); clearFinished() } }}
            className="rounded-md px-1.5 py-0.5 text-[9.5px] font-semibold text-zinc-500 transition-colors hover:bg-white/[0.06] hover:text-zinc-300"
            aria-label="Limpar tarefas concluídas"
          >
            limpar
          </span>
        )}
        {open ? <ChevronDown size={12} className="shrink-0 text-zinc-500" /> : <ChevronUp size={12} className="shrink-0 text-zinc-500" />}
      </button>
      {open && (
        <ul className="max-h-[108px] overflow-y-auto vc-scroll space-y-1 px-3 pb-2">
          {tasks.map(t => <TaskRow key={t.id} t={t} now={now} />)}
        </ul>
      )}
    </div>
  )
}
