'use client'

// Keyboard shortcuts modal
import { X } from 'lucide-react'
import { useEditor } from '@/lib/editor/store'

const SHORTCUTS: [string, string][] = [
  ['Espaço', 'Reproduzir / Pausar'],
  ['S', 'Dividir clipe no cursor'],
  ['M', 'Marcador no cursor'],
  ['Delete / Backspace', 'Excluir seleção (multi incluso)'],
  ['Ctrl + clique / Shift + clique', 'Seleção múltipla na timeline'],
  ['Ctrl + A', 'Selecionar todos os clipes'],
  ['Ctrl + D', 'Duplicar seleção'],
  ['Ctrl + Z', 'Desfazer'],
  ['Ctrl + Shift + Z / Ctrl + Y', 'Refazer'],
  ['← / →', 'Avançar 1 quadro'],
  ['Shift + ← / →', 'Avançar 1 segundo'],
  ['Home / End', 'Início / Fim'],
  ['+ / −  ·  Ctrl + rolagem', 'Zoom da timeline'],
]

export default function ShortcutsModal() {
  const open = useEditor(s => s.shortcutsOpen)
  const setOpen = useEditor(s => s.setShortcutsOpen)
  if (!open) return null

  return (
    <div className="fixed inset-0 z-[85] flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/70 backdrop-blur-sm" onClick={() => setOpen(false)} />
      <div className="relative w-full max-w-sm rounded-3xl bg-[#12121b] border border-white/10 shadow-2xl p-5 animate-[popIn_.2s_ease]">
        <div className="flex items-center justify-between mb-4">
          <h2 className="font-bold text-white">Atalhos de teclado</h2>
          <button onClick={() => setOpen(false)} className="w-8 h-8 rounded-xl flex items-center justify-center text-zinc-500 hover:text-white hover:bg-white/10" aria-label="Fechar">
            <X size={16} />
          </button>
        </div>
        <div className="space-y-1.5">
          {SHORTCUTS.map(([key, desc]) => (
            <div key={key} className="flex items-center justify-between py-1.5 px-2 rounded-lg hover:bg-white/[0.04]">
              <span className="text-xs text-zinc-400">{desc}</span>
              <kbd className="px-2 py-1 rounded-md bg-white/[0.07] border border-white/10 text-[10px] font-semibold text-zinc-300 font-mono">{key}</kbd>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
