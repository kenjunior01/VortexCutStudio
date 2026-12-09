// VortexCut Studio — central playback clock (outside React for 60fps smoothness)
type Listener = () => void

class PlayerClock {
  time = 0
  playing = false
  duration = 0
  loopPlayback = false
  /** when true the main app loop skips driving the clock (export mode drives it) */
  suppressed = false
  private listeners = new Set<Listener>()

  subscribe(fn: Listener): () => void {
    this.listeners.add(fn)
    return () => this.listeners.delete(fn)
  }

  private emit() {
    this.listeners.forEach(fn => fn())
  }

  seek(t: number) {
    this.time = Math.max(0, Math.min(this.duration, t))
    this.emit()
  }

  setDuration(d: number) {
    this.duration = d
    if (this.time > d) this.time = d
  }

  setPlaying(p: boolean) {
    this.playing = p
    this.emit()
  }

  /** Called by playback loop each frame; returns true when reaching end */
  tick(dt: number): 'running' | 'ended' {
    if (!this.playing) return 'running'
    this.time += dt
    if (this.time >= this.duration) {
      if (this.loopPlayback && this.duration > 0.05) {
        this.time = 0
        this.emit()
        return 'running'
      }
      this.time = this.duration
      this.playing = false
      this.emit()
      return 'ended'
    }
    return 'running'
  }
}

export const player = new PlayerClock()
