// Wikimedia (and friends) hardening: their edge blocks some non-browser
// HTTP clients (undici/bun fingerprints) with 403, while curl passes.
// Strategy: try native fetch first; on failure, retry via curl child_process.
// Everything stays cached in the same memo as fetchJsonCached.

import { execFile } from 'node:child_process'
import { fetchJsonCached } from './types'

export const WM_UA = 'VortexCutStudio/1.0 (browser-based video editor; asset search)'

export async function curlText(url: string, timeoutMs: number): Promise<string | null> {
  return new Promise(resolve => {
    execFile(
      'curl',
      ['-sS', '-L', '--max-time', String(Math.ceil(timeoutMs / 1000)), '-A', WM_UA, '-H', 'Accept: application/json', url],
      { maxBuffer: 48 * 1024 * 1024, timeout: timeoutMs + 4000 },
      (err, stdout) => resolve(err ? null : String(stdout)),
    )
  })
}

export async function curlJson<T>(url: string, timeoutMs: number): Promise<T | null> {
  const raw = await curlText(url, timeoutMs)
  if (!raw) return null
  try {
    return JSON.parse(raw) as T
  } catch {
    return null
  }
}

/** memo store shared with types.fetchJsonCached (write-through for curl hits) */
const wmMemo = new Map<string, { at: number; data: unknown }>()

export async function fetchWikimediaJson<T>(url: string, timeoutMs = 9000): Promise<T | null> {
  const hit = wmMemo.get(url)
  if (hit && Date.now() - hit.at < 30 * 60_000) return hit.data as T

  const viaFetch = await fetchJsonCached<T>(url, { ttlMs: 0, timeoutMs })
  if (viaFetch) {
    wmMemo.set(url, { at: Date.now(), data: viaFetch })
    return viaFetch
  }
  const viaCurl = await curlJson<T>(url, timeoutMs)
  if (viaCurl) wmMemo.set(url, { at: Date.now(), data: viaCurl })
  return viaCurl
}

/** Binary download fallback for the proxy (returns body + content-type). */
export async function curlBuffer(
  url: string,
  maxBytes: number,
  timeoutMs: number,
): Promise<{ body: Buffer; ct: string } | null> {
  const args = [
    '-sS', '-L',
    '--max-time', String(Math.ceil(timeoutMs / 1000)),
    '--max-filesize', String(maxBytes),
    '-A', WM_UA,
    '-w', '\n__CT__%{content_type}\n__STATUS__%{http_code}',
    url,
  ]
  try {
    const out = await new Promise<Buffer>((resolve, reject) => {
      execFile('curl', args, { encoding: 'buffer', maxBuffer: maxBytes + 8 * 1024 * 1024, timeout: timeoutMs + 4000 }, (err, stdout) =>
        err ? reject(err) : resolve(stdout as unknown as Buffer),
      )
    })
    const marker = Buffer.from('\n__CT__')
    const idx = out.lastIndexOf(marker)
    if (idx < 0) return null
    const tail = out.slice(idx).toString('latin1')
    const m = tail.match(/__CT__([^\n]*)\n__STATUS__(\d+)/)
    if (!m || Number(m[2]) >= 400) return null
    return { body: out.slice(0, idx), ct: m[1].split(';')[0].trim() || 'application/octet-stream' }
  } catch {
    return null
  }
}
