// VortexCut Studio — persistent gallery for AI-generated images.
// Server-only storage in db/gallery.json (gitignored) so generations
// survive page reloads and editor restarts without any external database.
import { NextRequest, NextResponse } from 'next/server'
import { promises as fs } from 'fs'
import path from 'path'

export const dynamic = 'force-dynamic'

const DB_DIR = path.join(process.cwd(), 'db')
const DB_FILE = path.join(DB_DIR, 'gallery.json')

/** Keep the last N generations (data URLs are ~300-500KB each). */
const MAX_ITEMS = 12
const MAX_IMAGE_CHARS = 4_500_000

interface GalleryItem {
  id: string
  ts: number
  image: string
  prompt: string
  style: string
  aspect: string
}

async function readAll(): Promise<GalleryItem[]> {
  try {
    const raw = await fs.readFile(DB_FILE, 'utf8')
    const arr = JSON.parse(raw) as GalleryItem[]
    return Array.isArray(arr) ? arr : []
  } catch {
    return []
  }
}

async function writeAll(items: GalleryItem[]): Promise<void> {
  await fs.mkdir(DB_DIR, { recursive: true })
  await fs.writeFile(DB_FILE, JSON.stringify(items, null, 2), 'utf8')
}

export async function GET() {
  const items = await readAll()
  return NextResponse.json({ items: items.slice(0, MAX_ITEMS) })
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as {
      image?: string
      prompt?: string
      style?: string
      aspect?: string
    }
    const image = typeof body.image === 'string' ? body.image : ''
    if (!image.startsWith('data:image/') || image.length < 500 || image.length > MAX_IMAGE_CHARS) {
      return NextResponse.json({ error: 'Imagem inválida para a galeria.' }, { status: 400 })
    }
    const item: GalleryItem = {
      id: `g_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`,
      ts: Date.now(),
      image,
      prompt: (body.prompt ?? '').slice(0, 300),
      style: (body.style ?? 'none').slice(0, 24),
      aspect: (body.aspect ?? '9:16').slice(0, 10),
    }
    const items = await readAll()
    items.unshift(item)
    await writeAll(items.slice(0, MAX_ITEMS))
    return NextResponse.json({ ok: true, id: item.id })
  } catch (error) {
    console.error('Gallery route error:', error instanceof Error ? error.message : error)
    return NextResponse.json({ error: 'Falha ao salvar na galeria.' }, { status: 500 })
  }
}
