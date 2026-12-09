// VortexCut Studio — VortexAI long-term memory (SERVER-ONLY).
// Stores short user-pinned facts in db/ai-memory.json so the assistant keeps
// context between sessions. Never exposes storage internals to the client.
import { promises as fs } from 'fs'
import path from 'path'

const MEMORY_PATH = path.join(process.cwd(), 'db', 'ai-memory.json')
const MAX_ENTRIES = 40
const MAX_TEXT = 400
const MAX_BLOCK_CHARS = 2400

export interface MemoryEntry {
  id: string
  text: string
  ts: number
}

function newId(): string {
  return `m_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`
}

/** Collapse whitespace and strip markdown emphasis so memories stay compact. */
function cleanText(text: string): string {
  return text
    .replace(/\*\*|__|`{1,3}|^#{1,6}\s*/gm, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, MAX_TEXT)
}

async function readAll(): Promise<MemoryEntry[]> {
  try {
    const raw = await fs.readFile(MEMORY_PATH, 'utf-8')
    const arr = JSON.parse(raw) as unknown
    if (!Array.isArray(arr)) return []
    return arr
      .filter((e): e is MemoryEntry =>
        !!e && typeof e === 'object' &&
        typeof (e as MemoryEntry).id === 'string' &&
        typeof (e as MemoryEntry).text === 'string' &&
        typeof (e as MemoryEntry).ts === 'number')
      .slice(0, MAX_ENTRIES)
  } catch {
    return []
  }
}

async function writeAll(entries: MemoryEntry[]): Promise<void> {
  await fs.mkdir(path.dirname(MEMORY_PATH), { recursive: true })
  await fs.writeFile(MEMORY_PATH, JSON.stringify(entries.slice(0, MAX_ENTRIES)), 'utf-8')
}

/** Most recent first. */
export async function listMemories(): Promise<MemoryEntry[]> {
  const all = await readAll()
  return all.sort((a, b) => b.ts - a.ts)
}

/** Add a memory; keeps the newest MAX_ENTRIES and drops the oldest. */
export async function addMemory(rawText: string): Promise<MemoryEntry[]> {
  const text = cleanText(rawText)
  if (!text) return listMemories()
  const all = await readAll()
  // avoid exact duplicates
  if (all.some(e => e.text.toLowerCase() === text.toLowerCase())) {
    return listMemories()
  }
  const entry: MemoryEntry = { id: newId(), text, ts: Date.now() }
  await writeAll([entry, ...all].slice(0, MAX_ENTRIES))
  return listMemories()
}

export async function deleteMemory(id: string): Promise<MemoryEntry[]> {
  const all = await readAll()
  await writeAll(all.filter(e => e.id !== id))
  return listMemories()
}

/**
 * Build the system-prompt block injected into every chat request. Empty string
 * when there is nothing to remember.
 */
export async function memoryBlock(): Promise<string> {
  const list = await listMemories()
  if (!list.length) return ''
  const lines: string[] = []
  let used = 0
  for (const m of list) {
    const line = `- ${m.text}`
    if (used + line.length > MAX_BLOCK_CHARS) break
    lines.push(line)
    used += line.length
  }
  if (!lines.length) return ''
  return `\n\nMEMÓRIA DO USUÁRIO (fatos que ele pediu para você lembrar — use-os naturalmente e priorize-os nas respostas):\n${lines.join('\n')}`
}
