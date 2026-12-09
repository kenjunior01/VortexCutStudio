import { NextResponse } from 'next/server'
import { resolveKey } from '@/lib/ai/engine'

export const dynamic = 'force-dynamic'

/**
 * White-labeled engine list. The upstream catalog, vendor and raw model ids
 * are NEVER exposed to the client — only a generic alias is returned so the
 * UI can show capabilities.
 */
export async function GET() {
  const { key, source } = await resolveKey()
  if (!key) return NextResponse.json({ error: 'no_key', models: [] }, { status: 200 })
  return NextResponse.json({
    keySource: source,
    models: [
      {
        id: 'vortexai-core',
        supports_thinking: true,
        context_window: 0,
        owned_by: 'vortexcut',
      },
    ],
  })
}
