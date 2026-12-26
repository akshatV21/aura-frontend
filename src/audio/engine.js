import { refreshTokensSingleFlight, tokenStorage } from '@/api/client'

let hlsClassPromise = null
async function loadHlsClass() {
  if (!hlsClassPromise) {
    hlsClassPromise = import('hls.js').then(m => m.default)
  }
  return hlsClassPromise
}

const TARGET_LUFS = -14

function computeNormalizationGain(loudnessLufs) {
  if (!Number.isFinite(loudnessLufs)) return 1
  const dbDiff = TARGET_LUFS - loudnessLufs
  const linear = Math.pow(10, dbDiff / 20)
  return Math.max(0.25, Math.min(2.0, linear))
}

function isStreamManifestUrl(url) {
  if (!url) return false
  return url.includes('/api/player/stream/')
}

export async function fetchWaveformPeaks(peaksUrl) {
  if (!peaksUrl) return null
  try {
    const res = await fetch(peaksUrl)
    if (!res.ok) return null
    const data = await res.json()
    const arr = Array.isArray(data) ? data : Array.isArray(data?.peaks) ? data.peaks : null
    if (!arr || arr.length === 0) return null
    return arr.map(v => Math.max(0.04, Math.min(1, Number(v) || 0)))
  } catch {
    return null
  }
}

class AuraAudioEngine {
  constructor() {
    this.audio = null
    this.hls = null
    this.audioCtx = null
    this.sourceNode = null
    this.gainNode = null
    this.usingWebAudio = false

    this.listeners = new Map()
    this.currentUrl = null
    this.currentLoudness = null
    this.normalizationEnabled = true
    this.volume = 1
    this.muted = false
    this.retriedAuthForLoad = false
    this.loadSeq = 0
  }

  ensureAudioElement() {
    if (this.audio || typeof window === 'undefined') return

    const audio = new Audio()
    audio.preload = 'auto'
    audio.crossOrigin = 'anonymous'

    audio.addEventListener('timeupdate', () => {
      this.emit('timeupdate', {
        currentTimeMs: Math.round((audio.currentTime || 0) * 1000),
        durationMs: Number.isFinite(audio.duration) ? Math.round(audio.duration * 1000) : null,
      })
    })
    audio.addEventListener('playing', () => this.emit('playing'))
    audio.addEventListener('pause', () => this.emit('pause'))
    audio.addEventListener('waiting', () => this.emit('waiting'))
    audio.addEventListener('canplay', () => this.emit('canplay'))
    audio.addEventListener('ended', () => this.emit('ended'))
    audio.addEventListener('error', () => {
      if (this.currentUrl) {
        this.emit('error', new Error('Audio playback failed.'))
      }
    })

    this.audio = audio
    this.applyGainAndVolume()
  }

  ensureWebAudioGraph() {
    if (this.usingWebAudio || !this.audio || typeof window === 'undefined') return
    const AudioCtx = window.AudioContext || window.webkitAudioContext
    if (!AudioCtx) return

    try {
      this.audioCtx = new AudioCtx()
      this.sourceNode = this.audioCtx.createMediaElementSource(this.audio)
      this.gainNode = this.audioCtx.createGain()
      this.sourceNode.connect(this.gainNode)
      this.gainNode.connect(this.audioCtx.destination)
      this.usingWebAudio = true
      this.applyGainAndVolume()
    } catch {
      // Fall back gracefully to native HTMLAudioElement volume
      this.usingWebAudio = false
    }
  }

  applyGainAndVolume() {
    if (!this.audio) return
    const normGain = this.normalizationEnabled ? computeNormalizationGain(this.currentLoudness) : 1
    const effectiveVolume = this.muted ? 0 : Math.max(0, Math.min(1, this.volume))

    if (this.usingWebAudio && this.gainNode && this.audioCtx) {
      this.audio.volume = 1
      this.gainNode.gain.setTargetAtTime(effectiveVolume * normGain, this.audioCtx.currentTime, 0.02)
    } else {
      this.audio.volume = Math.max(0, Math.min(1, effectiveVolume * Math.min(1, normGain)))
    }
  }

  on(event, handler) {
    if (!this.listeners.has(event)) {
      this.listeners.set(event, new Set())
    }
    this.listeners.get(event).add(handler)
    return () => {
      this.listeners.get(event)?.delete(handler)
    }
  }

  emit(event, payload) {
    const handlers = this.listeners.get(event)
    if (!handlers) return
    for (const fn of handlers) {
      try {
        fn(payload)
      } catch {
        // Isolate subscriber errors
      }
    }
  }

  destroyHls() {
    if (this.hls) {
      this.hls.destroy()
      this.hls = null
    }
  }

  async loadTrack({ masterUrl, loudness = null, startPositionMs = 0, autoPlay = true }) {
    this.ensureAudioElement()
    this.ensureWebAudioGraph()

    const seq = ++this.loadSeq
    this.currentUrl = masterUrl
    this.currentLoudness = loudness
    this.retriedAuthForLoad = false
    this.applyGainAndVolume()

    const startSeconds = Math.max(0, (startPositionMs || 0) / 1000)

    this.destroyHls()

    if (!masterUrl) {
      this.audio.removeAttribute('src')
      this.audio.load()
      return
    }

    const Hls = await loadHlsClass()
    if (seq !== this.loadSeq) return

    if (Hls.isSupported()) {
      const hls = new Hls({
        enableWorker: true,
        startPosition: startSeconds,
        maxBufferLength: 30,
        maxMaxBufferLength: 60,
        xhrSetup: (xhr, url) => {
          if (isStreamManifestUrl(url)) {
            const token = tokenStorage.getAccessToken()
            if (token) {
              xhr.setRequestHeader('Authorization', `Bearer ${token}`)
            }
          }
        },
      })

      this.hls = hls

      hls.on(Hls.Events.MANIFEST_PARSED, (_evt, data) => {
        if (seq !== this.loadSeq) return
        const levels = data?.levels || []
        if (levels.length > 0) {
          const highest = levels[levels.length - 1]
          const kbps = highest?.bitrate ? Math.round(highest.bitrate / 1000) : null
          this.emit('levelchange', kbps ? `${kbps}K HLS` : 'HLS')
        } else {
          this.emit('levelchange', 'HLS')
        }

        if (startSeconds > 0 && Math.abs((this.audio.currentTime || 0) - startSeconds) > 1.2) {
          this.audio.currentTime = startSeconds
        }

        if (autoPlay) {
          this.play()
        }
      })

      hls.on(Hls.Events.LEVEL_SWITCHED, (_evt, data) => {
        if (seq !== this.loadSeq) return
        const level = hls.levels?.[data?.level]
        if (level?.bitrate) {
          this.emit('levelchange', `${Math.round(level.bitrate / 1000)}K HLS`)
        }
      })

      hls.on(Hls.Events.ERROR, async (_evt, data) => {
        if (seq !== this.loadSeq) return

        const httpCode = data?.response?.code
        if (httpCode === 401 && !this.retriedAuthForLoad && tokenStorage.getRefreshToken()) {
          this.retriedAuthForLoad = true
          try {
            await refreshTokensSingleFlight()
            if (seq === this.loadSeq && this.hls) {
              this.hls.loadSource(masterUrl)
              return
            }
          } catch {
            // Fall through to fatal error handling
          }
        }

        if (data?.fatal) {
          if (data.type === Hls.ErrorTypes.NETWORK_ERROR) {
            this.emit('error', new Error('Network error while streaming audio.'))
          } else if (data.type === Hls.ErrorTypes.MEDIA_ERROR) {
            hls.recoverMediaError()
          } else {
            this.destroyHls()
            this.emit('error', new Error('Unable to decode audio stream.'))
          }
        }
      })

      hls.attachMedia(this.audio)
      hls.loadSource(masterUrl)
      return
    }

    // Native HLS fallback (Safari / WebKit)
    if (this.audio.canPlayType('application/vnd.apple.mpegurl')) {
      this.audio.src = masterUrl
      if (startSeconds > 0) {
        this.audio.currentTime = startSeconds
      }
      this.emit('levelchange', 'HLS')
      if (autoPlay) {
        await this.play()
      }
      return
    }

    this.emit('error', new Error('HLS audio streaming is not supported in this browser.'))
  }

  async play() {
    this.ensureAudioElement()
    if (!this.audio) return false

    if (this.audioCtx?.state === 'suspended') {
      await this.audioCtx.resume().catch(() => {})
    }

    try {
      await this.audio.play()
      return true
    } catch (err) {
      if (err?.name === 'NotAllowedError') {
        this.emit('autoplayBlocked')
        return false
      }
      this.emit('error', err)
      return false
    }
  }

  pause() {
    if (!this.audio) return
    this.audio.pause()
  }

  seek(positionMs) {
    if (!this.audio) return
    const targetSec = Math.max(0, positionMs / 1000)
    if (Number.isFinite(this.audio.duration) && this.audio.duration > 0) {
      this.audio.currentTime = Math.min(targetSec, this.audio.duration)
    } else {
      this.audio.currentTime = targetSec
    }
  }

  setVolume(volume0To100) {
    this.volume = Math.max(0, Math.min(1, volume0To100 / 100))
    this.applyGainAndVolume()
  }

  setMuted(muted) {
    this.muted = Boolean(muted)
    this.applyGainAndVolume()
  }

  setNormalization(enabled) {
    this.normalizationEnabled = Boolean(enabled)
    this.applyGainAndVolume()
  }

  stop() {
    this.loadSeq += 1
    this.currentUrl = null
    this.destroyHls()
    if (this.audio) {
      this.audio.pause()
      this.audio.removeAttribute('src')
      this.audio.load()
    }
  }
}

export const audioEngine = new AuraAudioEngine()
