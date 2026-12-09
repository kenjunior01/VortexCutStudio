'use client'

// VortexCut Studio — left library panel with all tool tabs
import { useState } from 'react'
import {
  Bot, LayoutTemplate, Wand2, ArrowLeftRight, Type, Music, Sticker, Upload, Database, BrainCircuit, Film,
} from 'lucide-react'
import { useEditor } from '@/lib/editor/store'
import MediaTab from './panels/MediaTab'
import AssetsTab from './panels/AssetsTab'
import TemplatesTab from './panels/TemplatesTab'
import EffectsTab from './panels/EffectsTab'
import TransitionsTab from './panels/TransitionsTab'
import TextTab from './panels/TextTab'
import AudioTab from './panels/AudioTab'
import ElementsTab from './panels/ElementsTab'
import AITab from './panels/AITab'
import CopilotPanel from './CopilotPanel'

const TABS = [
  { id: 'copilot', label: 'Copiloto', icon: BrainCircuit },
  { id: 'ai', label: 'IA', icon: Bot },
  { id: 'media', label: 'Mídia', icon: Film },
  { id: 'assets', label: 'Bancos', icon: Database },
  { id: 'templates', label: 'Modelos', icon: LayoutTemplate },
  { id: 'effects', label: 'Efeitos', icon: Wand2 },
  { id: 'transitions', label: 'Transições', icon: ArrowLeftRight },
  { id: 'text', label: 'Texto', icon: Type },
  { id: 'audio', label: 'Áudio', icon: Music },
  { id: 'elements', label: 'Elementos', icon: Sticker },
]

export default function LeftPanel() {
  const leftTab = useEditor(s => s.leftTab)
  const setLeftTab = useEditor(s => s.setLeftTab)

  return (
    <aside className={`${leftTab === 'ai' || leftTab === 'copilot' ? 'w-[430px]' : 'w-[340px]'} shrink-0 flex border-r border-white/[0.06] bg-[#0b0b12]/80 backdrop-blur-xl transition-[width] duration-200`}>
      {/* rail */}
      <nav className="w-[64px] py-3 flex flex-col items-center gap-1 border-r border-white/[0.05]" aria-label="Ferramentas">
        {TABS.map(tab => {
          const Icon = tab.icon
          const active = leftTab === tab.id
          return (
            <button
              key={tab.id}
              onClick={() => setLeftTab(tab.id)}
              className={`relative w-[52px] py-2.5 rounded-xl flex flex-col items-center gap-1 transition-all ${
                active ? 'text-white bg-gradient-to-b from-violet-600/25 to-fuchsia-600/10' : 'text-zinc-500 hover:text-zinc-200 hover:bg-white/[0.05]'
              }`}
              aria-label={tab.label}
              aria-current={active ? 'page' : undefined}
            >
              {active && <span className="absolute left-0 top-1/2 -translate-y-1/2 w-[3px] h-6 rounded-full bg-gradient-to-b from-violet-400 to-fuchsia-400" />}
              <Icon size={18} strokeWidth={active ? 2.2 : 1.8} />
              <span className="text-[9.5px] font-medium tracking-wide">{tab.label}</span>
            </button>
          )
        })}
        <ImportButton />
      </nav>

      {/* content */}
      <div className="flex-1 min-w-0 flex flex-col">
        <div className="flex-1 overflow-y-auto vc-scroll p-3.5">
          {leftTab === 'copilot' && <CopilotPanel />}
          {leftTab === 'ai' && <AITab />}
          {leftTab === 'media' && <MediaTab />}
          {leftTab === 'assets' && <AssetsTab />}
          {leftTab === 'templates' && <TemplatesTab />}
          {leftTab === 'effects' && <EffectsTab />}
          {leftTab === 'transitions' && <TransitionsTab />}
          {leftTab === 'text' && <TextTab />}
          {leftTab === 'audio' && <AudioTab />}
          {leftTab === 'elements' && <ElementsTab />}
        </div>
      </div>
    </aside>
  )
}

function ImportButton() {
  const importFiles = useEditor(s => s.importFiles)
  const [busy, setBusy] = useState(false)
  return (
    <>
      <div className="flex-1" />
      <button
        onClick={() => {
          const input = document.createElement('input')
          input.type = 'file'
          input.accept = 'video/*,image/*,audio/*'
          input.multiple = true
          input.onchange = async () => {
            if (input.files?.length) {
              setBusy(true)
              await importFiles(input.files)
              setBusy(false)
              useEditor.getState().setLeftTab('media')
            }
          }
          input.click()
        }}
        className="w-[52px] py-2.5 rounded-xl flex flex-col items-center gap-1 text-zinc-500 hover:text-cyan-300 hover:bg-cyan-500/10 transition-colors"
        aria-label="Importar arquivos"
      >
        <Upload size={18} className={busy ? 'animate-bounce' : ''} />
        <span className="text-[9.5px] font-medium">Importar</span>
      </button>
    </>
  )
}
