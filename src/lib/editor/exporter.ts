// VortexCut Studio — real timeline export via MediaRecorder (WebM)
// Uses manual frame capture (captureStream(0) + requestFrame) for reliability.
import type { Clip, MediaAsset, ProjectState, Track } from './types'
import { renderFrame } from './renderer'
import { player } from './player'
import { audioEngine } from './audio'
import { getAudioContext } from './procedural'

export interface ExportOptions {
  tracks: Track[]
  clips: Clip[]
  assets: Record<string, MediaAsset>
  project: ProjectState
  width: number
  height: number
  fps: number
  bitrate: number
  onProgress: (p: number, stage: string) => void
}

export interface ExportHandle {
  cancel: () => void
  promise: Promise<Blob | null>
}

interface Scene {
  tracks: Track[]
  clips: Clip[]
  assets: Record<string, MediaAsset>
  project: ProjectState
}

class Exporter {
  active = false
  private raf = 0
  private recorder: MediaRecorder | null = null

  start(opts: ExportOptions): ExportHandle {
    if (this.active) return { cancel: () => {}, promise: Promise.resolve(null) }
    this.active = true
    let cancelled = false

    const promise = new Promise<Blob | null>(resolve => {
      const canvas = document.createElement('canvas')
      canvas.width = opts.width
      canvas.height = opts.height
      const ctx = canvas.getContext('2d', { alpha: false }) as CanvasRenderingContext2D

      const scene: Scene = { tracks: opts.tracks, clips: opts.clips, assets: opts.assets, project: opts.project }
      const duration = opts.clips.reduce((m, c) => Math.max(m, c.start + c.duration), 0)
      if (duration <= 0.01) {
        opts.onProgress(0, 'Timeline vazia')
        this.active = false
        resolve(null)
        return
      }

      const mimeCandidates = [
        'video/webm;codecs=vp9,opus',
        'video/webm;codecs=vp8,opus',
        'video/webm',
      ]
      const mime = mimeCandidates.find(m => MediaRecorder.isTypeSupported(m))
      if (!mime || typeof canvas.captureStream !== 'function') {
        opts.onProgress(0, 'Navegador sem suporte a gravação')
        this.active = false
        resolve(null)
        return
      }

      try { void getAudioContext().resume() } catch { /* noop */ }

      // draw the FIRST frame BEFORE creating the capture stream (critical:
      // streams created on a virgin canvas may never receive frames)
      player.seek(0)
      renderFrame(ctx, scene, 0, opts.width, opts.height)

      // manual capture mode: every rendered frame is pushed via requestFrame()
      const stream = canvas.captureStream(0)
      const videoTrack = stream.getVideoTracks()[0] as CanvasCaptureMediaStreamTrack | undefined

      const audioStream = audioEngine.getMasterStream()
      if (audioStream) audioStream.getAudioTracks().forEach(t => stream.addTrack(t))

      this.beginRecording({
        stream, mime, opts, scene, duration, resolve,
        isCancelled: () => cancelled,
        ctx,
        manualTrack: videoTrack && typeof videoTrack.requestFrame === 'function' ? videoTrack : undefined,
      })
    })

    return {
      cancel: () => {
        cancelled = true
        if (this.recorder && this.recorder.state !== 'inactive') this.recorder.stop()
      },
      promise,
    }
  }

  private beginRecording(args: {
    stream: MediaStream
    mime: string
    opts: ExportOptions
    scene: Scene
    duration: number
    resolve: (b: Blob | null) => void
    isCancelled: () => boolean
    ctx: CanvasRenderingContext2D
    manualTrack?: CanvasCaptureMediaStreamTrack
  }) {
    const { stream, mime, opts, scene, duration, resolve, isCancelled, ctx, manualTrack } = args
    const chunks: Blob[] = []
    const recorder = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: opts.bitrate })
    this.recorder = recorder
    recorder.ondataavailable = e => { if (e.data.size) chunks.push(e.data) }
    recorder.onstop = () => {
      player.suppressed = false
      player.setPlaying(false)
      audioEngine.stopAll()
      this.active = false
      this.raf = 0
      resolve(isCancelled() ? null : new Blob(chunks, { type: 'video/webm' }))
    }

    // start: schedule audio, begin recording and playback
    player.setDuration(duration)
    player.seek(0)
    player.suppressed = true
    audioEngine.start(0, opts.clips, opts.tracks, opts.assets, duration)
    player.setPlaying(true)
    recorder.start(250)
    if (manualTrack) manualTrack.requestFrame()
    opts.onProgress(0, 'Renderizando quadros')

    let last = performance.now()
    const loop = () => {
      if (isCancelled()) {
        if (recorder.state !== 'inactive') recorder.stop()
        return
      }
      const now = performance.now()
      const dt = Math.min(0.25, (now - last) / 1000)
      last = now
      const state = player.tick(dt)
      const t = player.time
      renderFrame(ctx, scene, t, opts.width, opts.height)
      if (manualTrack) manualTrack.requestFrame()
      audioEngine.updateGains(t)
      opts.onProgress(Math.min(0.97, t / duration), 'Renderizando quadros')
      if (state === 'ended' || t >= duration - 0.001) {
        opts.onProgress(0.98, 'Codificando vídeo')
        setTimeout(() => {
          opts.onProgress(1, 'Finalizando')
          if (recorder.state !== 'inactive') recorder.stop()
        }, 400)
        return
      }
      this.raf = requestAnimationFrame(loop)
    }
    this.raf = requestAnimationFrame(loop)
  }
}

export const exporter = new Exporter()

export function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 10000)
}
