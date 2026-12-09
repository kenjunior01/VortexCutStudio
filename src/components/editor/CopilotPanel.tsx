'use client'

// VortexCut Studio — full editing copilot panel (dedicated tab).
// The AI reads a live snapshot of the project (tracks, clips, library) and
// returns an action plan that this panel executes against the editor store —
// with per-action log and one-click "undo whole plan".
import { useCallback, useEffect, useRef, useState } from 'react'
import {
  Bot, Send, BrainCircuit, ChevronDown, Undo2, Loader2, CheckCircle2, XCircle,
  Eye, MessageSquare, Zap, Sparkles,
} from 'lucide-react'
import { useEditor } from '@/lib/editor/store'
import {
  buildCopilotSnapshot, executeCopilotPlan, ensureExplicitGenerations, ACTION_LABELS,
  type CopilotAction, type AppliedAction,
} from '@/lib/editor/copilot'

interface ThreadItem {
  id: string
  role: 'user' | 'ai'
  text: string
  reasoning?: string
  actions?: AppliedAction[]
  undoAll?: () => void
  undone?: boolean
}

const QUICK_PROMPTS = [
  { icon: Sparkles, label: 'Analisar meu projeto', prompt: 'Analise meu projeto: aponte problemas de ritmo, cor e narrativa e corrija o que puder direto na timeline.' },
  { icon: Zap, label: 'Gancho viral', prompt: 'Adicione um gancho viral forte no início: texto de impacto, sfx e efeitos que prendam nos 3 primeiros segundos.' },
  { icon: Eye, label: 'Mais cinematográfico', prompt: 'Deixe tudo mais cinematográfico: cor, letterbox, movimentos de câmera e trilha coerente com o clima.' },
  { icon: MessageSquare, label: 'Legendas + CTA', prompt: 'Adicione legendas com energia de redes sociais ao longo do vídeo e um CTA forte no final.' },
  { icon: Bot, label: 'Fechar os vãos', prompt: 'Reorganize a timeline: remova os espaços vazios entre os clipes e deixe tudo contínuo e bem encaixado.' },
]

function uid(): string {
  return `c_${Math.random().toString(36).slice(2, 9)}${Date.now().toString(36).slice(-4)}`
}

function ActionRow({ a }: { a: AppliedAction }) {
  const Icon = a.ok ? CheckCircle2 : XCircle
  return (
    <li className="flex items-start gap-2 rounded-lg bg-black/30 border border-white/[0.06] px-2.5 py-1.5">
      <Icon size={13} className={`mt-0.5 shrink-0 ${a.ok ? 'text-emerald-400' : 'text-rose-400'}`} />
      <span className="text-[11px] leading-snug text-zinc-300">
        <span className="font-semibold text-zinc-100">{a.label}</span>
        {a.info ? <span className="text-zinc-500"> · {a.info}</span> : null}
      </span>
    </li>
  )
}

export default function CopilotPanel() {
  const toast = useEditor(s => s.pushToast)
  const clipsCount = useEditor(s => s.clips.length)
  const aspectId = useEditor(s => s.project.aspectId)
  const [thread, setThread] = useState<ThreadItem[]>([])
  const [input, setInput] = useState('')
  const [busy, setBusy] = useState(false)
  const [thinking, setThinking] = useState(false)
  const scrollRef = useRef<HTMLDivElement>(null)

  // keep the thread pinned to the newest message
  useEffect(() => {
    const el = scrollRef.current
    if (el) el.scrollTop = el.scrollHeight
  }, [thread, busy])

  const send = useCallback(async (rawPrompt?: string) => {
    const text = (rawPrompt ?? input).trim()
    if (!text || busy) return
    setInput('')
    setBusy(true)
    const userItem: ThreadItem = { id: uid(), role: 'user', text }
    const aiId = uid()
    setThread(t => [...t, userItem, { id: aiId, role: 'ai', text: '…' }])

    // robustness: hard timeout + one automatic retry on transient failures
    // (network blips / engine 5xx) so a hiccup doesn't kill the request
    const askOnce = async (): Promise<Response> => {
      const history = thread.slice(-6).map(m => ({ role: m.role === 'user' ? 'user' : 'assistant', content: m.text.slice(0, 1200) }))
      return fetch('/api/ai/copilot', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: text, snapshot: buildCopilotSnapshot(), history, thinking }),
        signal: AbortSignal.timeout(180_000),
      })
    }
    const askWithRetry = async (): Promise<Response> => {
      try {
        const res = await askOnce()
        if (res.status >= 500 || res.status === 429) throw Object.assign(new Error(`http_${res.status}`), { retryable: true })
        return res
      } catch (e) {
        const err = e as Error & { retryable?: boolean }
        const transient = err.retryable || err.name === 'TimeoutError' || err.name === 'TypeError' || err.name === 'AbortError'
        if (!transient) throw err
        await new Promise(r => setTimeout(r, 1500))
        return askOnce()
      }
    }

    try {
      const res = await askWithRetry()
      const j = (await res.json().catch(() => ({}))) as {
        error?: string
        reply?: string
        reasoning?: string
        actions?: CopilotAction[]
      }
      if (!res.ok || j.error) {
        const map: Record<string, string> = {
          empty: 'Escreva o que você quer que eu faça no projeto.',
          engine_error: 'O motor de IA está indisponível agora. Tente de novo em instantes.',
          bad_request: 'Pedido inválido.',
        }
        throw new Error(map[j.error ?? ''] ?? `Falha (${res.status})`)
      }

      const actions = Array.isArray(j.actions) ? j.actions : []

      // intent guard: an explicit "gera um vídeo/imagem…" that the model's
      // plan forgot is appended here — the request always reaches the queue
      const { actions: guarded, added } = ensureExplicitGenerations(text, actions)
      if (added.length) {
        toast(`Pedido explícito detectado (${added.join(' + ')}) — ação adicionada ao plano`)
      }

      if (!guarded.length) {
        setThread(t => t.map(m => m.id === aiId
          ? { ...m, text: j.reply || 'Feito! Me conta se quer ajustar algo mais.', reasoning: j.reasoning }
          : m))
        return
      }

      // show the reply + reasoning first, then execute with live progress
      setThread(t => t.map(m => m.id === aiId
        ? { ...m, text: `${j.reply}\n\nExecutando ${guarded.length} ação(ões)…`, reasoning: j.reasoning }
        : m))

      const { log, undoAll } = await executeCopilotPlan(guarded, live => {
        setThread(t => t.map(m => m.id === aiId ? { ...m, actions: live } : m))
      })
      const okCount = log.filter(l => l.ok).length
      setThread(t => t.map(m => m.id === aiId
        ? {
          ...m,
          text: j.reply || 'Plano aplicado!',
          actions: log,
          undoAll,
          undone: false,
        }
        : m))
      toast(`Copiloto aplicou ${okCount}/${log.length} ações — confira a timeline`)
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'Falha inesperada'
      setThread(t => t.map(m => m.id === aiId ? { ...m, text: `⚠ ${msg}` } : m))
    } finally {
      setBusy(false)
    }
  }, [busy, input, thread, thinking, toast])

  const undoItem = (item: ThreadItem) => {
    if (!item.undoAll || item.undone) return
    item.undoAll()
    setThread(t => t.map(m => m.id === item.id ? { ...m, undone: true } : m))
    toast('Plano desfeito — projeto restaurado')
  }

  const snapshotHint = `${clipsCount} clipe${clipsCount === 1 ? '' : 's'} · ${aspectId}`

  return (
    <div className="h-full flex flex-col">
      {/* header */}
      <div className="px-3 pt-3 pb-2 border-b border-white/[0.06]">
        <div className="flex items-center gap-2">
          <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-violet-500/80 to-fuchsia-500/70 shadow-[0_0_18px_rgba(168,85,247,0.35)]">
            <Bot size={16} className="text-white" />
          </span>
          <div className="min-w-0">
            <h3 className="text-[12.5px] font-bold leading-tight">Copiloto de Edição</h3>
            <p className="text-[10px] text-zinc-500 leading-tight">
              a IA enxerga seu projeto e edita junto com você
            </p>
          </div>
          <span className="ml-auto flex items-center gap-1.5 rounded-full bg-white/[0.05] border border-white/[0.08] px-2.5 py-1 text-[10px] font-semibold text-zinc-400">
            <Eye size={11} className="text-violet-300" />
            {snapshotHint}
          </span>
        </div>
      </div>

      {/* thread */}
      <div ref={scrollRef} className="flex-1 min-h-0 overflow-y-auto vc-scroll px-3 py-3 space-y-3">
        {!thread.length && (
          <div className="rounded-2xl border border-violet-400/20 bg-violet-500/[0.07] p-3.5">
            <p className="text-[12px] font-semibold text-violet-200 flex items-center gap-1.5">
              <BrainCircuit size={14} /> Acesso total ao editor
            </p>
            <p className="mt-1.5 text-[11px] leading-relaxed text-zinc-400">
              Peça o que quiser: &ldquo;deixa cinematográfico&rdquo;, &ldquo;monta um Reels de café em 15s&rdquo;,
              &ldquo;corta os silêncios e fecha os vãos&rdquo;, &ldquo;gera 3 cenas de cidade à noite&rdquo;,
              &ldquo;gera um vídeo de ondas ao pôr do sol&rdquo;, &ldquo;narra o texto com voz IA&rdquo;. Eu leio a
              timeline, decido as ações e executo — vídeos IA entram na fila de trabalho acima da timeline
              e caem nela automaticamente. Você pode desfazer tudo com um clique.
            </p>
          </div>
        )}

        {thread.map(item => (
          <div key={item.id} className={item.role === 'user' ? 'flex justify-end' : ''}>
            {item.role === 'user' ? (
              <div className="max-w-[85%] rounded-2xl rounded-br-md bg-violet-600/80 px-3.5 py-2 text-[12px] leading-relaxed text-white shadow-lg shadow-violet-950/40">
                {item.text}
              </div>
            ) : (
              <div className="space-y-2">
                {item.text !== '…' && (
                  <div className="max-w-full rounded-2xl rounded-bl-md bg-white/[0.05] border border-white/[0.07] px-3.5 py-2.5 text-[12px] leading-relaxed text-zinc-200">
                    {item.text.split('\n\n').map((p, i) => <p key={i} className={i ? 'mt-2' : ''}>{p}</p>)}
                  </div>
                )}
                {busy && item.text === '…' && (
                  <div className="flex items-center gap-2 text-[11px] text-zinc-500">
                    <Loader2 size={13} className="animate-spin text-violet-300" />
                    lendo o projeto e montando o plano…
                  </div>
                )}
                {item.reasoning && (
                  <details className="group rounded-xl border border-white/[0.06] bg-black/25 px-3 py-2">
                    <summary className="flex cursor-pointer list-none items-center gap-1.5 text-[10.5px] font-semibold text-zinc-400 hover:text-zinc-200">
                      <BrainCircuit size={12} className="text-fuchsia-300" />
                      raciocínio da IA
                      <ChevronDown size={12} className="ml-auto transition-transform group-open:rotate-180" />
                    </summary>
                    <p className="mt-2 max-h-40 overflow-y-auto vc-scroll whitespace-pre-wrap text-[10.5px] leading-relaxed text-zinc-500">
                      {item.reasoning.slice(0, 4000)}
                    </p>
                  </details>
                )}
                {!!item.actions?.length && (
                  <div className="space-y-1.5">
                    <ul className="space-y-1.5">
                      {item.actions.map((a, i) => <ActionRow key={i} a={a} />)}
                    </ul>
                    {item.undoAll && (
                      <button
                        onClick={() => undoItem(item)}
                        disabled={item.undone}
                        className={`flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[10.5px] font-bold border transition-all active:scale-95 ${
                          item.undone
                            ? 'border-white/[0.06] bg-white/[0.03] text-zinc-600'
                            : 'border-amber-400/30 bg-amber-500/10 text-amber-200 hover:bg-amber-500/20'
                        }`}
                      >
                        <Undo2 size={12} />
                        {item.undone ? 'plano desfeito' : 'desfazer plano inteiro'}
                      </button>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        ))}
      </div>

      {/* quick prompts */}
      <div className="px-3 pb-1.5 flex flex-wrap gap-1.5">
        {QUICK_PROMPTS.map(q => (
          <button
            key={q.label}
            onClick={() => void send(q.prompt)}
            disabled={busy}
            className="flex items-center gap-1 rounded-full border border-white/[0.08] bg-white/[0.04] px-2.5 py-1 text-[10px] font-semibold text-zinc-400 transition-all hover:border-violet-400/40 hover:text-violet-200 hover:bg-violet-500/10 disabled:opacity-40"
          >
            <q.icon size={11} />
            {q.label}
          </button>
        ))}
      </div>

      {/* composer */}
      <div className="px-3 pb-3">
        <div className="flex items-end gap-2 rounded-2xl border border-white/[0.09] bg-black/40 p-2 focus-within:border-violet-500/50 transition-colors">
          <button
            onClick={() => setThinking(v => !v)}
            title="Raciocínio profundo (mais lento, planos melhores)"
            className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border transition-colors ${
              thinking ? 'border-fuchsia-400/40 bg-fuchsia-500/20 text-fuchsia-200' : 'border-white/[0.08] bg-white/[0.04] text-zinc-500 hover:text-zinc-300'
            }`}
            aria-pressed={thinking}
            aria-label="Alternar raciocínio profundo"
          >
            <BrainCircuit size={14} />
          </button>
          <textarea
            value={input}
            onChange={e => setInput(e.target.value)}
            onKeyDown={e => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault()
                void send()
              }
            }}
            rows={2}
            placeholder="Ex: deixa o vídeo mais viral com legendas e sfx…"
            className="flex-1 resize-none bg-transparent text-[12px] leading-relaxed text-zinc-100 outline-none placeholder:text-zinc-600 py-1.5"
            aria-label="Pedido ao copiloto"
          />
          {busy ? (
            <span className="flex h-9 w-9 items-center justify-center text-violet-300" aria-label="executando">
              <Loader2 size={16} className="animate-spin" />
            </span>
          ) : (
            <button
              onClick={() => void send()}
              disabled={!input.trim()}
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-violet-500 to-fuchsia-500 text-white shadow-lg shadow-violet-950/50 transition-all hover:scale-105 active:scale-95 disabled:opacity-40 disabled:hover:scale-100"
              aria-label="Enviar pedido"
            >
              <Send size={15} />
            </button>
          )}
        </div>
        <p className="mt-1.5 text-[9.5px] text-zinc-600">
          {Object.keys(ACTION_LABELS).length} tipos de ação disponíveis · tudo com desfazer · Enter envia, Shift+Enter quebra linha
        </p>
      </div>
    </div>
  )
}
