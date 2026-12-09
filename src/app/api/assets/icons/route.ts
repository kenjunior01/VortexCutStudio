import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'
import { fetchJsonCached, type AssetItem } from '@/lib/assets/types'

/**
 * Free icon bank — Iconify (200k+ SVG icons across 150+ collections).
 * Keyless: api.iconify.design public API. Preview is tinted with the studio
 * violet so icons read well on the editor's dark panel.
 */
const PREVIEW_COLOR = '%23a78bfa'

/** Iconify's search index is English — translate common PT nouns. */
const PT_EN: Record<string, string> = {
  seta: 'arrow', setas: 'arrows', coração: 'heart', coracao: 'heart', estrela: 'star',
  estrelas: 'stars', casa: 'house', carro: 'car', flor: 'flower', flores: 'flowers',
  árvore: 'tree', arvore: 'tree', cachorro: 'dog', cão: 'dog', cao: 'dog', gato: 'cat',
  fogo: 'fire', água: 'water', agua: 'water', câmera: 'camera', camera: 'camera',
  cidade: 'city', montanha: 'mountain', montanhas: 'mountains', pessoa: 'person',
  usuário: 'user', usuario: 'user', escudo: 'shield', raio: 'bolt', sol: 'sun',
  lua: 'moon', música: 'music', musica: 'music', vídeo: 'video', video: 'video',
  bateria: 'battery', coraçãozinho: 'heart', cadeado: 'lock', chave: 'key',
  olho: 'eye', olhos: 'eyes', cor: 'palette', cores: 'palette', relógio: 'clock',
  relogio: 'clock', calendário: 'calendar', calendario: 'calendar', lixeira: 'trash',
  lupa: 'search', pesquisa: 'search', config: 'settings', configurações: 'settings',
  download: 'download', envio: 'send', enviar: 'send',
  céu: 'cloud', ceu: 'cloud', nuvem: 'cloud', fone: 'headphones', microfone: 'microphone',
  robo: 'robot', robô: 'robot', foguete: 'rocket', avião: 'plane', aviao: 'plane',
}

function translateQuery(q: string): string {
  return q.split(/\s+/).map(w => PT_EN[w.toLowerCase()] ?? w).join(' ')
}

export async function GET(req: NextRequest) {
  const sp = new URL(req.url).searchParams
  const q = (sp.get('q') ?? '').trim().slice(0, 64)
  const limit = Math.min(48, Math.max(6, Number(sp.get('limit')) || 24))
  if (!q) return NextResponse.json({ items: [] as AssetItem[] })

  type SearchRes = { icons?: string[] }
  const data = await fetchJsonCached<SearchRes>(
    `https://api.iconify.design/search?query=${encodeURIComponent(translateQuery(q))}&limit=${limit}`,
    { ttlMs: 24 * 3600_000, timeoutMs: 8000 },
  )

  const items: AssetItem[] = (data?.icons ?? []).slice(0, limit).map(full => {
    const [prefix, name] = full.split(':')
    const svgUrl = (h: number) => `https://api.iconify.design/${prefix}/${name}.svg?height=${h}&color=${PREVIEW_COLOR}`
    return {
      id: `ic-${full}`,
      title: name.replace(/[-_]/g, ' '),
      kind: 'icon' as const,
      thumb: svgUrl(96),
      url: svgUrl(512),
      pageUrl: `https://icon-sets.iconify.design/${prefix}/${name}/`,
      author: prefix,
      license: 'Coleções livres (MIT/CC0/Apache)',
      source: 'Iconify',
    }
  })

  return NextResponse.json({ items, engine: 'iconify' })
}
