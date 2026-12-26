import { buildUrl, tokenStorage } from '@/api/client'
import { playerApi } from '@/api/endpoints/player'

const MIN_REPORT_MS = 1500

export class PlayTelemetryTracker {
  constructor() {
    this.trackId = null
    this.contextType = null
    this.contextId = null
    this.accumulatedMs = 0
    this.playingSince = null

    if (typeof window !== 'undefined') {
      this.handlePageHide = () => {
        this.flushKeepalive('pause')
      }
      window.addEventListener('pagehide', this.handlePageHide)
    }
  }

  startTrack({ trackId, contextType = null, contextId = null }) {
    this.trackId = trackId || null
    this.contextType = contextType || null
    this.contextId = contextId || null
    this.accumulatedMs = 0
    this.playingSince = null
  }

  onPlay() {
    if (!this.trackId) return
    if (this.playingSince === null) {
      this.playingSince = performance.now()
    }
  }

  onPause() {
    if (this.playingSince !== null) {
      this.accumulatedMs += Math.max(0, performance.now() - this.playingSince)
      this.playingSince = null
    }
  }

  getElapsedMs() {
    if (this.playingSince !== null) {
      return this.accumulatedMs + Math.max(0, performance.now() - this.playingSince)
    }
    return this.accumulatedMs
  }

  async flush(reason = 'end') {
    this.onPause()
    const trackId = this.trackId
    const msPlayed = Math.round(this.accumulatedMs)
    const contextType = this.contextType
    const contextId = this.contextId

    this.accumulatedMs = 0

    if (!trackId || msPlayed < MIN_REPORT_MS) return

    const payload = {
      trackId,
      msPlayed,
      reason,
    }
    if (contextType) payload.contextType = contextType
    if (contextId) payload.contextId = contextId

    try {
      await playerApi.recordPlayEvent(payload)
    } catch {
      // Telemetry failures must never disrupt playback
    }
  }

  flushKeepalive(reason = 'pause') {
    this.onPause()
    const trackId = this.trackId
    const msPlayed = Math.round(this.accumulatedMs)
    const token = tokenStorage.getAccessToken()
    this.accumulatedMs = 0

    if (!trackId || msPlayed < MIN_REPORT_MS || !token) return

    const payload = {
      trackId,
      msPlayed,
      reason,
    }
    if (this.contextType) payload.contextType = this.contextType
    if (this.contextId) payload.contextId = this.contextId

    try {
      fetch(buildUrl('/api/player/events'), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(payload),
        keepalive: true,
      }).catch(() => {})
    } catch {
      // Ignore unload errors
    }
  }

  reset() {
    this.trackId = null
    this.contextType = null
    this.contextId = null
    this.accumulatedMs = 0
    this.playingSince = null
  }
}
