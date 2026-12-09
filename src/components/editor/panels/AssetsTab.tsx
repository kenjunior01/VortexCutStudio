'use client'

// Bancos de recursos gratuitos — busca e importação de ícones, imagens,
// vídeos, áudio e stickers direto para a timeline (Iconify, Openverse,
// Wikimedia Commons, NASA, Openmoji — todos keyless e de graça).
import { useCallback, useEffect, useRef, useState } from 'react'
import {
  AlertTriangle,
  Check,
  Download,
  ExternalLink,
  Film,
  ImageIcon,
  Loader2,
  Music,
  RefreshCw,
  Search,
  Shapes,
  Sparkles,
} from 'lucide-react'
import { SectionTitle } from './MediaTab'
import { useEditor } from '@/lib/editor/store'
import type { AssetItem } from '@/lib/assets/types'
import { openmojiUrl, searchStickers, type StickerItem } from '@/lib/assets/stickers'

type Kind = 'icons' | 'images' | 'videos' | 'audio' | 'stickers'

const KINDS: Array<{ id: Kind; label: string; icon: typeof Film }> = [
  { id: 'icons', label: 'Ícones', icon: Shapes },
  { id: 'images', label: 'Imagens', icon: ImageIcon },
  { id: 'videos', label: 'Vídeos', icon: Film },
  { id: 'audio', label: 'Áudio', icon: Music },
  { id: 'stickers', label: 'Stickers', icon: Sparkles },
]

const EXAMPLES: Record<Kind, string[]> = {
  icons: ['seta', 'coração', 'estrela', 'play', 'câmera'],
  images: ['montanha', 'cidade à noite', 'abstrato', 'ceu'],
  videos: ['natureza', 'espaço', 'ondas', 'cidade'],
  audio: ['batida', 'whoosh', 'ambiente', 'risada'],
  stickers: ['fogo', 'amor', 'comemorar'],
}

const KIND_TITLES: Record<Kind, string> = {
  icons: 'Ícones SVG — Iconify',
  images: 'Imagens livres — Openverse + Wikimedia',
  videos: 'Vídeos livres — Wikimedia + NASA',
  audio: 'Trilhas e SFX — Openverse Audio',
  stickers: 'Stickers — Openmoji',
}

interface ClientAsset {
  id: string
  title: string
  thumb: string | null
  url: string | null
  pageUrl?: string
  author?: string
  license?: string
  source: string
  kind: AssetItem['kind']
  duration?: number
  resolveId?: string
}

function stickerToAsset(s: StickerItem): ClientAsset {
  return {
    id: s.id,
    title: s.title,
    thumb: openmojiUrl(s.emoji, 128),
    url: openmojiUrl(s.emoji, 512),
    pageUrl: `https://openmoji.org/library/#emoji=${encodeURIComponent(s.emoji)}`,
    author: 'Openmoji (HfG Schwäbisch Gmünd)',
    license: 'CC BY-SA 4.0',
    source: 'Openmoji',
    kind: 'icon',
  }
}

function slugify(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40) || 'asset'
}

function extFor(item: ClientAsset, blobType: string): string {
  if (item.kind === 'icon') return 'svg'
  const map: Record<string, string> = {
    'image/jpeg': 'jpg',
    'image/png': 'png',
    'image/webp': 'webp',
    'image/gif': 'gif',
    'video/webm': 'webm',
    'video/mp4': 'mp4',
    'video/ogg': 'ogv',
    'audio/mpeg': 'mp3',
    'audio/ogg': 'ogg',
    'audio/mp4': 'm4a',
    'audio/wav': 'wav',
    'audio/x-wav': 'wav',
  }
  return map[blobType.split(';')[0].trim().toLowerCase()] ?? (item.kind === 'audio' ? 'mp3' : item.kind === 'video' ? 'webm' : 'jpg')
}

function fmtDuration(s?: number): string {
  if (!s || s <= 0) return ''
  const m = Math.floor(s / 60)
  const r = Math.round(s % 60)
  return `${m}:${String(r).padStart(2, '0')}`
}

export default function AssetsTab() {
  const importFiles = useEditor(s => s.importFiles)
  const [kind, setKind] = useState<Kind>('icons')
  const [input, setInput] = useState('')
  const [q, setQ] = useState('')
  const [items, setItems] = useState<ClientAsset[]>([])
  const [loading, setLoading] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [doneIds, setDoneIds] = useState<Set<string>>(new Set())
  const [failedIds, setFailedIds] = useState<Set<string>>(new Set())
  const abortRef = useRef<AbortController | null>(null)

  // debounce search input → query
  useEffect(() => {
    const t = setTimeout(() => setQ(input.trim()), 450)
    return () => clearTimeout(t)
  }, [input])

  useEffect(() => {
    if (kind === 'stickers') {
      const list = searchStickers(q).map(stickerToAsset)
      setItems(list)
      setErr(null)
      setLoading(false)
      return
    }
    if (!q) {
      setItems([])
      setLoading(false)
      return
    }
    abortRef.current?.abort()
    const ctl = new AbortController()
    abortRef.current = ctl
    setLoading(true)
    setErr(null)
    fetch(`/api/assets/${kind}?q=${encodeURIComponent(q)}`, { signal: ctl.signal })
      .then(r => r.json())
      .then((j: { items?: ClientAsset[] }) => {
        setItems(j.items ?? [])
        setLoading(false)
      })
      .catch(e => {
        if ((e as Error).name === 'AbortError') return
        setErr('Não foi possível buscar agora — verifique sua conexão e tente de novo.')
        setLoading(false)
      })
  }, [kind, q])

  const importItem = useCallback(
    async (item: ClientAsset) => {
      setBusyId(item.id)
      setFailedIds(prev => {
        const n = new Set(prev)
        n.delete(item.id)
        return n
      })
      try {
        let url = item.url
        if (!url && item.resolveId) {
          const r = await fetch(`/api/assets/videos?resolve=${encodeURIComponent(item.resolveId)}`)
          const j = (await r.json()) as { url?: string }
          url = j.url ?? null
        }
        if (!url) throw new Error('sem_url')
        const res = await fetch(`/api/assets/proxy?url=${encodeURIComponent(url)}`)
        if (!res.ok) throw new Error(`proxy_${res.status}`)
        const blob = await res.blob()
        const ext = extFor(item, blob.type)
        const mime = blob.type || (item.kind === 'icon' ? 'image/svg+xml' : 'application/octet-stream')
        const file = new File([blob], `${slugify(item.title)}.${ext}`, { type: mime })
        const dt = new DataTransfer()
        dt.items.add(file)
        await importFiles(dt.files)
        setDoneIds(prev => new Set(prev).add(item.id))
        useEditor.getState().setLeftTab('media')
      } catch {
        setFailedIds(prev => new Set(prev).add(item.id))
      } finally {
        setBusyId(null)
      }
    },
    [importFiles],
  )

  return (
    <div className="space-y-4">
      <SectionTitle title="Bancos de recursos grátis" hint="clique para importar na timeline" />

      {/* kind selector */}
      <div className="grid grid-cols-5 gap-1.5">
        {KINDS.map(k => {
          const Icon = k.icon
          const active = kind === k.id
          return (
            <button
              key={k.id}
              onClick={() => setKind(k.id)}
              className={`flex flex-col items-center gap-1 rounded-xl py-2 text-[10px] font-medium transition-all ${
                active
                  ? 'bg-gradient-to-b from-violet-600/30 to-cyan-500/10 text-white ring-1 ring-violet-400/40'
                  : 'text-zinc-500 hover:text-zinc-200 hover:bg-white/[0.04]'
              }`}
              aria-label={k.label}
              aria-current={active ? 'page' : undefined}
            >
              <Icon size={16} />
              {k.label}
            </button>
          )
        })}
      </div>

      {/* search */}
      <div className="relative">
        <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-500" />
        <input
          value={input}
          onChange={e => setInput(e.target.value)}
          placeholder={`Buscar em ${KIND_TITLES[kind]}…`}
          className="w-full rounded-xl border border-white/[0.08] bg-white/[0.04] py-2 pl-9 pr-3 text-xs text-zinc-200 placeholder:text-zinc-600 outline-none focus:border-violet-400/50 focus:bg-violet-500/[0.06] transition-colors"
        />
      </div>

      {/* example chips */}
      <div className="flex flex-wrap gap-1.5">
        {EXAMPLES[kind].map(ex => (
          <button
            key={ex}
            onClick={() => setInput(ex)}
            className="rounded-full border border-white/[0.08] px-2.5 py-1 text-[10px] text-zinc-500 hover:border-violet-400/40 hover:text-violet-300 transition-colors"
          >
            {ex}
          </button>
        ))}
      </div>

      {/* attribution hint */}
      <p className="text-[10px] leading-relaxed text-zinc-600">
        Bancos 100% gratuitos e sem chave. Ao importar, os créditos ficam na fonte original
        (autor/licença de cada banco aberto).
      </p>

      {/* states */}
      {loading && (
        <div className={`grid ${kind === 'icons' || kind === 'stickers' ? 'grid-cols-4' : 'grid-cols-2'} gap-2`}>
          {Array.from({ length: kind === 'icons' ? 8 : 4 }, (_, i) => (
            <div key={i} className={`${kind === 'icons' || kind === 'stickers' ? 'aspect-square' : 'aspect-video'} animate-pulse rounded-xl bg-white/[0.05]`} />
          ))}
        </div>
      )}

      {err && (
        <div className="flex items-start gap-2 rounded-xl border border-rose-500/25 bg-rose-500/[0.07] p-3 text-xs text-rose-300">
          <AlertTriangle size={14} className="mt-0.5 shrink-0" />
          <span className="flex-1">{err}</span>
          <button
            onClick={() => setQ(q + ' ')}
            className="flex items-center gap-1 rounded-lg border border-white/10 px-2 py-1 text-[10px] text-zinc-300 hover:border-violet-400/40"
            aria-label="Tentar de novo"
          >
            <RefreshCw size={11} />
            de novo
          </button>
        </div>
      )}

      {!loading && !err && !q && kind !== 'stickers' && (
        <div className="rounded-xl border border-dashed border-white/10 p-6 text-center text-xs text-zinc-600">
          Digite um termo para buscar mídia livre e importar direto no projeto.
        </div>
      )}

      {!loading && !err && q && kind !== 'stickers' && items.length === 0 && (
        <div className="rounded-xl border border-dashed border-white/10 p-6 text-center text-xs text-zinc-600">
          Nada encontrado para “{q}” neste banco — tente outro termo ou outra aba.
        </div>
      )}

      {/* results */}
      {!loading && (kind === 'icons' || kind === 'stickers') && items.length > 0 && (
        <div className="grid grid-cols-4 gap-2">
          {items.map(item => (
            <button
              key={item.id}
              onClick={() => void importItem(item)}
              className="group relative flex aspect-square flex-col items-center justify-center rounded-xl border border-white/[0.07] bg-white/[0.03] hover:border-violet-400/50 hover:bg-violet-500/[0.07] transition-all active:scale-[0.94]"
              title={`${item.title} · ${item.source}`}
            >
              <img src={item.thumb ?? ''} alt={item.title} loading="lazy" className="h-2/3 w-2/3 object-contain" />
              <span className="mt-1 w-full truncate px-1 text-center text-[9px] text-zinc-500 group-hover:text-zinc-300">
                {item.title}
              </span>
              {doneIds.has(item.id) ? (
                <span className="absolute right-1 top-1 flex h-4 w-4 items-center justify-center rounded-full bg-emerald-500/90 text-white">
                  <Check size={10} />
                </span>
              ) : busyId === item.id ? (
                <span className="absolute right-1 top-1 flex h-4 w-4 items-center justify-center rounded-full bg-violet-500/90 text-white">
                  <Loader2 size={10} className="animate-spin" />
                </span>
              ) : null}
              {failedIds.has(item.id) && (
                <span className="absolute right-1 top-1 flex h-4 w-4 items-center justify-center rounded-full bg-rose-500/90 text-white">
                  <AlertTriangle size={10} />
                </span>
              )}
            </button>
          ))}
        </div>
      )}

      {!loading && (kind === 'images' || kind === 'videos') && items.length > 0 && (
        <div className="grid grid-cols-2 gap-2.5">
          {items.map(item => (
            <button
              key={item.id}
              onClick={() => void importItem(item)}
              className="group relative overflow-hidden rounded-xl border border-white/[0.07] bg-white/[0.03] text-left hover:border-violet-400/50 transition-all active:scale-[0.97]"
              title={`${item.title} · ${item.source} · ${item.license ?? ''}`}
            >
              <div className="relative aspect-video bg-black/40">
                {item.thumb ? (
                  <img
                    src={item.thumb}
                    alt={item.title}
                    loading="lazy"
                    className="h-full w-full object-cover opacity-90 group-hover:opacity-100 group-hover:scale-105 transition-all duration-300"
                  />
                ) : (
                  <div className="flex h-full items-center justify-center text-zinc-600">
                    <Film size={22} />
                  </div>
                )}
                {item.duration ? (
                  <span className="absolute bottom-1 right-1 rounded-md bg-black/70 px-1.5 py-0.5 text-[9px] text-zinc-300 tabular-nums">
                    {fmtDuration(item.duration)}
                  </span>
                ) : null}
                {busyId === item.id && (
                  <span className="absolute inset-0 flex items-center justify-center bg-black/60">
                    <Loader2 size={18} className="animate-spin text-violet-300" />
                  </span>
                )}
                {doneIds.has(item.id) && (
                  <span className="absolute left-1 top-1 flex items-center gap-1 rounded-md bg-emerald-500/90 px-1.5 py-0.5 text-[9px] font-semibold text-white">
                    <Check size={10} /> adicionado
                  </span>
                )}
                {failedIds.has(item.id) && (
                  <span className="absolute left-1 top-1 rounded-md bg-rose-500/90 px-1.5 py-0.5 text-[9px] font-semibold text-white">
                    falhou — tente de novo
                  </span>
                )}
              </div>
              <div className="p-2">
                <p className="truncate text-[11px] font-medium text-zinc-300">{item.title}</p>
                <p className="mt-0.5 flex items-center gap-1 truncate text-[9px] text-zinc-600">
                  <span className="truncate">{item.source}{item.author ? ` · ${item.author}` : ''}</span>
                  {item.pageUrl && (
                    <ExternalLink
                      size={9}
                      className="ml-auto shrink-0 opacity-60 group-hover:opacity-100"
                      onClick={e => {
                        e.stopPropagation()
                        window.open(item.pageUrl, '_blank', 'noopener')
                      }}
                    />
                  )}
                </p>
              </div>
            </button>
          ))}
        </div>
      )}

      {!loading && kind === 'audio' && items.length > 0 && (
        <div className="space-y-1.5">
          {items.map(item => (
            <div
              key={item.id}
              className="group flex items-center gap-2.5 rounded-xl border border-white/[0.07] bg-white/[0.03] px-3 py-2.5 hover:border-violet-400/40 transition-colors"
            >
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-violet-600/40 to-cyan-500/20 text-violet-300">
                <Music size={14} />
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-[11px] font-medium text-zinc-300">{item.title}</p>
                <p className="truncate text-[9px] text-zinc-600">
                  {item.source}{item.author ? ` · ${item.author}` : ''}
                  {item.duration ? ` · ${fmtDuration(item.duration)}` : ''}
                </p>
              </div>
              <button
                onClick={() => void importItem(item)}
                disabled={busyId === item.id}
                className="flex shrink-0 items-center gap-1 rounded-lg bg-violet-600/80 px-2.5 py-1.5 text-[10px] font-semibold text-white hover:bg-violet-500 disabled:opacity-60 transition-colors"
                aria-label={`Importar ${item.title}`}
              >
                {busyId === item.id ? <Loader2 size={11} className="animate-spin" /> : doneIds.has(item.id) ? <Check size={11} /> : <Download size={11} />}
                {doneIds.has(item.id) ? 'ok' : 'usar'}
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
