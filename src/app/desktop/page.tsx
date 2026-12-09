import type { Metadata } from 'next'
import DesktopPage from '@/components/landing/DesktopPage'

export const metadata: Metadata = {
  title: 'VortexCut Studio Desktop — v3.1.0 Edição IA',
  description:
    'A versão nativa do estúdio: Python + PySide6 com FFmpeg real até 4K, painel de IA rodando localmente, offline e sem marca d\u2019água. Veja como rodar no Windows, macOS ou direto do código.',
  keywords: [
    'editor de vídeo desktop',
    'editor offline',
    'ffmpeg',
    '4k',
    'inteligência artificial',
    'vortexai',
    'python',
    'pyside6',
  ],
  openGraph: {
    title: 'VortexCut Studio Desktop — v3.1.0 Edição IA',
    description: 'O mesmo estúdio, agora na sua máquina. Offline, privado e até 4K.',
    type: 'website',
  },
}

export default function Page() {
  return <DesktopPage />
}
