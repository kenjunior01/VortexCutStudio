import { NextResponse } from 'next/server'
import { addMemory, deleteMemory, listMemories } from '@/lib/ai/memory'

export const dynamic = 'force-dynamic'

/** VortexAI memory CRUD. Text is pinned client-side, stored server-side. */
export async function GET() {
  try {
    return NextResponse.json({ memories: await listMemories() })
  } catch {
    return NextResponse.json({ error: 'list_failed', memories: [] }, { status: 500 })
  }
}

export async function POST(req: Request) {
  try {
    const body = await req.json() as { text?: string }
    const text = (body.text ?? '').trim()
    if (!text || text.length < 2) {
      return NextResponse.json({ error: 'empty' }, { status: 400 })
    }
    if (text.length > 4000) {
      return NextResponse.json({ error: 'too_long' }, { status: 400 })
    }
    return NextResponse.json({ ok: true, memories: await addMemory(text) })
  } catch {
    return NextResponse.json({ error: 'add_failed' }, { status: 500 })
  }
}

export async function DELETE(req: Request) {
  try {
    const id = new URL(req.url).searchParams.get('id') ?? ''
    if (!id) return NextResponse.json({ error: 'missing_id' }, { status: 400 })
    return NextResponse.json({ ok: true, memories: await deleteMemory(id) })
  } catch {
    return NextResponse.json({ error: 'delete_failed' }, { status: 500 })
  }
}
