'use client'

// VortexCut Studio — main editor shell
import { useEffect, useRef, useState } from 'react'
import { useEditor } from '@/lib/editor/store'
import { player } from '@/lib/editor/player'
import { audioEngine } from '@/lib/editor/audio'
import { videoSyncList } from '@/lib/editor/renderer'
import TopBar from './TopBar'
import LeftPanel from './LeftPanel'
import PreviewPane from './PreviewPane'
import Inspector from './Inspector'
import Timeline from './Timeline'
import TaskBar from './TaskBar'
import ExportModal from './ExportModal'
import ShortcutsModal from './ShortcutsModal'
import StudioSplash from './StudioSplash'

export default function EditorShell() {
  const init = useEditor(s => s.init)
  const hydrated = useEditor(s => s.hydrated)
  const toast = useEditor(s => s.toast)
  const initialized = useRef(false)
  const [splashGone, setSplashGone] = useState(false)

  // ---- init ----
  useEffect(() => {
    if (!initialized.current) {
      initialized.current = true
      init()
    }
  }, [init])

  // ---- master playback loop ----
  const tracks = useEditor(s => s.tracks)
  const clips = useEditor(s => s.clips)
  const assets = useEditor(s => s.assets)
  const [, setTick] = useState(0)

  useEffect(() => {
    // re-render whenever playing flag changes via clock events
    const unsub = player.subscribe(() => setTick(t => t + 1))
    return unsub
  }, [])

  const loopRef = useRef({ tracks, clips, assets })
  useEffect(() => {
    loopRef.current = { tracks, clips, assets }
  }, [tracks, clips, assets])

  useEffect(() => {
    let raf = 0
    let last = performance.now()
    const loop = (now: number) => {
      raf = requestAnimationFrame(loop)
      if (player.suppressed) {
        last = now
        return
      }
      const dt = Math.min(0.2, (now - last) / 1000)
      last = now
      if (player.playing) {
        const state = player.tick(dt)
        const t = player.time
        const { tracks: tr, clips: cl, assets: as } = loopRef.current
        audioEngine.updateGains(t)
        // keep real <video> elements in sync
        for (const v of videoSyncList({ tracks: tr, clips: cl, assets: as, project: { name: '', aspectId: '16:9', fps: 30, bgColor: '#000' } }, t)) {
          try {
            if (!v.el.paused) v.el.pause()
            if (Math.abs(v.el.currentTime - v.target) > 0.25) v.el.currentTime = v.target
          } catch { /* noop */ }
        }
        if (state === 'ended') {
          audioEngine.stopAll()
        }
      } else {
        // paused: ensure video elements paused
        const { tracks: tr, clips: cl, assets: as } = loopRef.current
        for (const v of videoSyncList({ tracks: tr, clips: cl, assets: as, project: { name: '', aspectId: '16:9', fps: 30, bgColor: '#000' } }, player.time)) {
          try { if (!v.el.paused) v.el.pause() } catch { /* noop */ }
        }
      }
    }
    raf = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(raf)
  }, [])

  // reschedule audio when play starts / seek while playing
  useEffect(() => {
    const unsub = player.subscribe(() => {
      const st = useEditor.getState()
      if (player.playing && !player.suppressed) {
        const needsReschedule = Math.abs(audioEngine.isScheduledFor - player.time) > 0.05 || audioEngine.isScheduledFor < 0
        if (needsReschedule) {
          const dur = st.clips.reduce((m, c) => Math.max(m, c.start + c.duration), 0)
          audioEngine.start(player.time, st.clips, st.tracks, st.assets, Math.max(dur, player.time + 600))
        }
      } else if (!player.playing) {
        audioEngine.stopAll()
      }
    })
    return unsub
  }, [])

  // ---- keyboard shortcuts ----
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) return
      const st = useEditor.getState()
      const mod = e.ctrlKey || e.metaKey
      if (mod && e.key.toLowerCase() === 'z') {
        e.preventDefault()
        if (e.shiftKey) st.redo()
        else st.undo()
        return
      }
      if (mod && e.key.toLowerCase() === 'y') { e.preventDefault(); st.redo(); return }
      switch (e.key) {
        case ' ': e.preventDefault(); togglePlay(); break
        case 's': case 'S': e.preventDefault(); st.splitAtPlayhead(); break
        case 'm': case 'M': e.preventDefault(); st.addMarkerAt(player.time); break
        case 'Delete': case 'Backspace': e.preventDefault(); st.deleteSelected(); break
        case 'a': case 'A': if (mod) { e.preventDefault(); st.selectAll() } break
        case 'd': case 'D': if (mod) { e.preventDefault(); st.duplicateSelected() } break
        case 'Home': player.seek(0); break
        case 'End': player.seek(player.duration); break
        case 'ArrowLeft': player.seek(player.time - (e.shiftKey ? 1 : 1 / 30)); break
        case 'ArrowRight': player.seek(player.time + (e.shiftKey ? 1 : 1 / 30)); break
        case '+': case '=': st.setZoom(st.zoom * 1.25); break
        case '-': st.setZoom(st.zoom / 1.25); break
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  if (!hydrated || !splashGone) {
    return (
      <div className="h-screen w-screen bg-[#08080d]">
        {/* stage 2: splash stays until the store hydrates, then plays its exit */}
        <StudioSplash variant="editor" ready={hydrated} onExited={() => setSplashGone(true)} />
      </div>
    )
  }

  return (
    <div className="h-screen w-screen flex flex-col bg-[#08080d] text-zinc-200 overflow-hidden select-none">
      <ArtFilterDefs />
      <TopBar />
      <div className="flex-1 flex min-h-0">
        <LeftPanel />
        <div className="flex-1 flex flex-col min-w-0 min-h-0">
          <div className="flex-1 flex min-h-0">
            <PreviewPane />
            <Inspector />
          </div>
          <TaskBar />
          <Timeline />
        </div>
      </div>
      <ExportModal />
      <ShortcutsModal />
      {toast && (
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-[100] px-4 py-2.5 rounded-xl bg-zinc-900/95 border border-white/10 shadow-2xl shadow-black/60 text-sm text-zinc-100 backdrop-blur animate-[toastIn_.25s_ease]">
          {toast.msg}
        </div>
      )}
      <PlayingBridge />
    </div>
  )
}

function PlayingBridge() {
  // subscribes React to player.playing so components re-render on play state
  const [, setT] = useState(0)
  useEffect(() => player.subscribe(() => setT(t => t + 1)), [])
  return null
}

/** Hidden SVG filter defs used by canvas art filters (watercolor displacement). */
function ArtFilterDefs() {
  return (
    <svg aria-hidden="true" focusable="false" style={{ position: 'absolute', width: 0, height: 0, pointerEvents: 'none' }}>
      <defs>
        <filter id="vc-art-watercolor" x="-5%" y="-5%" width="110%" height="110%">
          <feTurbulence type="fractalNoise" baseFrequency="0.012 0.02" numOctaves="3" seed="7" result="noise" />
          <feDisplacementMap in="SourceGraphic" in2="noise" scale="14" xChannelSelector="R" yChannelSelector="G" result="disp" />
          <feGaussianBlur in="disp" stdDeviation="0.7" />
        </filter>
      </defs>
    </svg>
  )
}

export function togglePlay() {
  if (player.playing) {
    player.setPlaying(false)
    audioEngine.stopAll()
  } else {
    const st = useEditor.getState()
    const dur = st.clips.reduce((m, c) => Math.max(m, c.start + c.duration), 0)
    player.setDuration(dur)
    if (player.time >= dur - 0.01) player.seek(0)
    player.setPlaying(true)
    audioEngine.start(player.time, st.clips, st.tracks, st.assets, Math.max(dur, player.time + 600))
  }
}
