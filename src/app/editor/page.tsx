'use client'

import dynamic from 'next/dynamic'
import StudioSplash from '@/components/editor/StudioSplash'

const EditorShell = dynamic(() => import('@/components/editor/EditorShell'), {
  ssr: false,
  // stage 1: splash while the editor chunk loads (stage 2 continues inside EditorShell)
  loading: () => <StudioSplash variant="editor" />,
})

export default function EditorPage() {
  return <EditorShell />
}
