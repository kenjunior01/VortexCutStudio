// VortexCut Studio — IndexedDB side-store for AI-generated media payloads
// (mp4 dataUrls from video generation, wav dataUrls from narration) that are
// far too large for localStorage. Clips reference assets by id and persist in
// localStorage as usual; the heavy payloads live here so a page reload can
// rebuild them. Best-effort by design: if IndexedDB is unavailable (private
// mode, quota pressure), every call degrades to a no-op and the studio keeps
// the previous memory-only behavior — nothing ever throws.

const DB_NAME = 'vortexcut-ai-media'
const STORE = 'media'
const MAX_ENTRIES = 16

export interface AiMediaEntry {
  id: string
  kind: 'video' | 'audio'
  name: string
  duration: number
  dataUrl: string
  createdAt: number
}

let dbPromise: Promise<IDBDatabase | null> | null = null

function openDb(): Promise<IDBDatabase | null> {
  if (dbPromise) return dbPromise
  dbPromise = new Promise(resolve => {
    try {
      if (typeof indexedDB === 'undefined') return resolve(null)
      const req = indexedDB.open(DB_NAME, 1)
      req.onupgradeneeded = () => {
        const db = req.result
        if (!db.objectStoreNames.contains(STORE)) {
          db.createObjectStore(STORE, { keyPath: 'id' })
        }
      }
      req.onsuccess = () => resolve(req.result)
      req.onerror = () => resolve(null)
      req.onblocked = () => resolve(null)
    } catch { resolve(null) }
  })
  return dbPromise
}

function txDone(tx: IDBTransaction): Promise<void> {
  return new Promise(resolve => {
    tx.oncomplete = () => resolve()
    tx.onerror = () => resolve()
    tx.onabort = () => resolve()
  })
}

/** Store (or replace) one AI media payload and cap the store at MAX_ENTRIES
 *  newest — old generations roll off instead of eating quota forever. */
export async function saveAiMedia(entry: AiMediaEntry): Promise<void> {
  const db = await openDb()
  if (!db) return
  try {
    const tx = db.transaction(STORE, 'readwrite')
    const store = tx.objectStore(STORE)
    store.put(entry)
    const all = store.getAll()
    all.onsuccess = () => {
      const entries = ((all.result as AiMediaEntry[]) ?? [])
        .sort((a, b) => a.createdAt - b.createdAt)
      for (const e of entries.slice(0, Math.max(0, entries.length - MAX_ENTRIES))) {
        store.delete(e.id)
      }
    }
    await txDone(tx)
  } catch { /* best effort */ }
}

export async function loadAiMedia(): Promise<Record<string, AiMediaEntry>> {
  const db = await openDb()
  if (!db) return {}
  try {
    const tx = db.transaction(STORE, 'readonly')
    const all = tx.objectStore(STORE).getAll()
    const settled = txDone(tx)
    const result = await new Promise<Record<string, AiMediaEntry>>(resolve => {
      all.onsuccess = () => {
        const out: Record<string, AiMediaEntry> = {}
        for (const e of (all.result as AiMediaEntry[]) ?? []) out[e.id] = e
        resolve(out)
      }
      all.onerror = () => resolve({})
    })
    await settled
    return result
  } catch { return {} }
}

/** Wipe the side-store (used by "Novo projeto" — the media it held is gone). */
export async function clearAiMedia(): Promise<void> {
  const db = await openDb()
  if (!db) return
  try {
    const tx = db.transaction(STORE, 'readwrite')
    tx.objectStore(STORE).clear()
    await txDone(tx)
  } catch { /* best effort */ }
}

/** ArrayBuffer → base64 data URL, chunked to dodge call-stack limits on
 *  multi-MB payloads. */
export function bufferToDataUrl(buf: ArrayBuffer, mime: string): string {
  const bytes = new Uint8Array(buf)
  let bin = ''
  const CHUNK = 0x8000
  for (let i = 0; i < bytes.length; i += CHUNK) {
    bin += String.fromCharCode(...bytes.subarray(i, i + CHUNK))
  }
  return `data:${mime};base64,${btoa(bin)}`
}
