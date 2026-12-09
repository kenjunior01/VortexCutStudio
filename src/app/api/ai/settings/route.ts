import { NextResponse } from 'next/server'
import { getStatus, writeUserKey } from '@/lib/ai/engine'
import { laneExists, writeLaneKey, clearLaneKey } from '@/lib/ai/pool'

export const dynamic = 'force-dynamic'

// GET: masked status of the studio pool (4 function lanes) + fallback key.
// Raw keys never leave the server — only ••••••••tail forms.
export async function GET() {
  try {
    const status = await getStatus()
    return NextResponse.json(status)
  } catch {
    return NextResponse.json({ error: 'status_failed' }, { status: 500 })
  }
}

// POST accepts:
//   { apiKey }                 → personal fallback key (used only if the pool is empty)
//   { lane, apiKey }           → set/replace the dedicated key for one AI function
//   { lane, clear: true }      → remove that lane's dedicated key
export async function POST(req: Request) {
  try {
    const body = await req.json() as {
      apiKey?: string
      lane?: unknown
      clear?: boolean
      baseUrl?: string
      model?: string
    }

    if (laneExists(body.lane)) {
      const lane = body.lane
      if (body.clear) {
        await clearLaneKey(lane)
      } else {
        const key = (body.apiKey ?? '').trim()
        if (key.length < 20 || !/^[\w.-]+$/.test(key)) {
          return NextResponse.json({ error: 'invalid_key' }, { status: 400 })
        }
        await writeLaneKey(lane, key, { baseUrl: body.baseUrl, model: body.model })
      }
      const status = await getStatus()
      return NextResponse.json({ ok: true, ...status })
    }

    // legacy personal fallback key
    const key = (body.apiKey ?? '').trim()
    if (key && (key.length < 20 || !/^[\w.-]+$/.test(key))) {
      return NextResponse.json({ error: 'invalid_key' }, { status: 400 })
    }
    await writeUserKey(key)
    const status = await getStatus()
    return NextResponse.json({ ok: true, ...status })
  } catch {
    return NextResponse.json({ error: 'save_failed' }, { status: 500 })
  }
}
