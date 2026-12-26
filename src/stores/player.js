import { computed, ref, watch } from 'vue'
import { defineStore } from 'pinia'
import { activityApi } from '@/api/endpoints/activity'
import { catalogApi } from '@/api/endpoints/catalog'
import { playerApi } from '@/api/endpoints/player'
import { runOptimistic } from '@/api/optimistic'
import { audioEngine, fetchWaveformPeaks } from '@/audio/engine'
import { PlayTelemetryTracker } from '@/audio/telemetry'
import { useAuthStore } from './auth'
import { useLibraryStore } from './library'
import { useRealtimeStore } from './realtime'
import { useToastStore } from './toast'

const NORM_KEY = 'aura.player.normalization'
const VOLUME_KEY = 'aura.player.volume'

function readStoredNorm() {
  try {
    return window.localStorage.getItem(NORM_KEY) !== 'false'
  } catch {
    return true
  }
}

function readStoredVolume() {
  try {
    const raw = Number(window.localStorage.getItem(VOLUME_KEY))
    if (Number.isFinite(raw) && raw >= 0 && raw <= 100) return Math.round(raw)
  } catch {}
  return 85
}

export const usePlayerStore = defineStore('player', () => {
  const auth = useAuthStore()
  const realtime = useRealtimeStore()
  const library = useLibraryStore()
  const toast = useToastStore()

  const telemetry = new PlayTelemetryTracker()

  // Entity caches
  const trackCache = ref(new Map())
  const inflightTracks = new Map()
  const streamCache = new Map()

  // Playback state
  const currentTrackId = ref(null)
  const queueIds = ref([])
  const isPlaying = ref(false)
  const isBuffering = ref(false)
  const isLoadingTrack = ref(false)
  const autoplayBlocked = ref(false)
  const positionMs = ref(0)
  const durationMs = ref(0)

  const volume = ref(readStoredVolume())
  const muted = ref(false)
  const shuffle = ref(false)
  const repeat = ref('off') // 'off' | 'context' | 'track'
  const contextType = ref(null)
  const contextId = ref(null)
  const activeDeviceId = ref(null)

  const peaks = ref(null)
  const loudness = ref(null)
  const bitrateLabel = ref('HLS')
  const normalizationEnabled = ref(readStoredNorm())

  // Internal sync helpers
  let lastMutationAt = 0
  let remoteStartedAt = 0
  let remoteAnchorPosMs = 0
  let remoteTicker = null
  let volumeSyncTimer = null
  let streamLoadSeq = 0
  let loadedTrackInEngineId = null
  let engineBound = false

  const currentTrack = computed(() => {
    if (!currentTrackId.value) return null
    return trackCache.value.get(currentTrackId.value) || null
  })

  const queueTracks = computed(() => {
    return queueIds.value.map(id => trackCache.value.get(id) || { id, _loading: true })
  })

  const isActiveDevice = computed(() => {
    if (!activeDeviceId.value) return true
    return activeDeviceId.value === realtime.deviceId
  })

  const activeDevice = computed(() => {
    if (!activeDeviceId.value) return null
    return realtime.devices.find(d => d.id === activeDeviceId.value) || null
  })

  function cacheTrack(track) {
    if (!track?.id) return track
    const existing = trackCache.value.get(track.id)
    const merged = existing ? { ...existing, ...track } : track
    const next = new Map(trackCache.value)
    next.set(track.id, merged)
    trackCache.value = next

    if (typeof track.liked === 'boolean') {
      library.setTrackLikedCache(track.id, track.liked)
    }
    return merged
  }

  async function hydrateTrack(trackId) {
    if (!trackId) return null
    const cached = trackCache.value.get(trackId)
    if (cached && cached.album && cached.artists) return cached

    if (inflightTracks.has(trackId)) {
      return inflightTracks.get(trackId)
    }

    const promise = (async () => {
      try {
        const res = await catalogApi.getTrack(trackId, { silent: true })
        const track = res?.track || res
        if (track?.id) {
          return cacheTrack(track)
        }
        return null
      } catch {
        return null
      } finally {
        inflightTracks.delete(trackId)
      }
    })()

    inflightTracks.set(trackId, promise)
    return promise
  }

  async function hydrateQueue(ids) {
    const slice = (ids || []).slice(0, 15)
    await Promise.all(slice.map(id => hydrateTrack(id)))
  }

  function startRemoteTicker() {
    stopRemoteTicker()
    if (!isPlaying.value || isActiveDevice.value) return
    remoteTicker = setInterval(() => {
      if (!isPlaying.value || isActiveDevice.value) {
        stopRemoteTicker()
        return
      }
      const elapsed = Math.max(0, Date.now() - remoteStartedAt)
      const cap = durationMs.value || Infinity
      positionMs.value = Math.min(cap, remoteAnchorPosMs + elapsed)
    }, 250)
  }

  function stopRemoteTicker() {
    if (remoteTicker) {
      clearInterval(remoteTicker)
      remoteTicker = null
    }
  }

  async function loadStreamAndPlay(trackId, { startPosMs = 0, autoPlay = true } = {}) {
    const seq = ++streamLoadSeq
    isLoadingTrack.value = true
    autoplayBlocked.value = false
    peaks.value = null

    try {
      let stream = streamCache.get(trackId)
      if (!stream) {
        const res = await playerApi.getStreamInfo(trackId)
        stream = res?.stream || res
        if (stream?.masterUrl) {
          streamCache.set(trackId, stream)
        }
      }

      if (seq !== streamLoadSeq) return

      if (!stream?.masterUrl) {
        throw new Error('Track stream is unavailable.')
      }

      loudness.value = stream.loudness ?? null
      if (stream.durationMs && !durationMs.value) {
        durationMs.value = stream.durationMs
      }

      if (stream.peaksUrl) {
        fetchWaveformPeaks(stream.peaksUrl).then(arr => {
          if (seq === streamLoadSeq && arr) {
            peaks.value = arr
          }
        })
      }

      loadedTrackInEngineId = trackId
      telemetry.startTrack({
        trackId,
        contextType: contextType.value,
        contextId: contextId.value,
      })

      await audioEngine.loadTrack({
        masterUrl: stream.masterUrl,
        loudness: stream.loudness ?? null,
        startPositionMs: startPosMs,
        autoPlay,
      })
    } catch (err) {
      if (seq === streamLoadSeq) {
        isLoadingTrack.value = false
        isBuffering.value = false
        toast.error(err?.message || 'Unable to play this track.')
      }
    }
  }

  function bindEngineEvents() {
    if (engineBound) return
    engineBound = true

    audioEngine.setVolume(volume.value)
    audioEngine.setMuted(muted.value)
    audioEngine.setNormalization(normalizationEnabled.value)

    audioEngine.on('timeupdate', ({ currentTimeMs, durationMs: audioDuration }) => {
      if (!isActiveDevice.value) return
      positionMs.value = currentTimeMs
      if (audioDuration && audioDuration > 0 && !durationMs.value) {
        durationMs.value = audioDuration
      }
    })

    audioEngine.on('playing', () => {
      isLoadingTrack.value = false
      isBuffering.value = false
      autoplayBlocked.value = false
      if (isActiveDevice.value) {
        isPlaying.value = true
        telemetry.onPlay()
      }
    })

    audioEngine.on('pause', () => {
      if (isActiveDevice.value) {
        telemetry.onPause()
      }
    })

    audioEngine.on('waiting', () => {
      if (isActiveDevice.value && isPlaying.value) {
        isBuffering.value = true
      }
    })

    audioEngine.on('canplay', () => {
      isBuffering.value = false
      isLoadingTrack.value = false
    })

    audioEngine.on('levelchange', label => {
      if (label) bitrateLabel.value = label
    })

    audioEngine.on('autoplayBlocked', () => {
      isPlaying.value = false
      isLoadingTrack.value = false
      isBuffering.value = false
      autoplayBlocked.value = true
      toast.info('Click Play to start audio in this browser.', 'Playback ready')
    })

    audioEngine.on('ended', async () => {
      if (!isActiveDevice.value) return
      await telemetry.flush('end')
      if (repeat.value === 'track') {
        positionMs.value = 0
        audioEngine.seek(0)
        telemetry.startTrack({
          trackId: currentTrackId.value,
          contextType: contextType.value,
          contextId: contextId.value,
        })
        await audioEngine.play()
        playerApi.play({ positionMs: 0, deviceId: realtime.deviceId }).catch(() => {})
        return
      }
      await next({ fromEnded: true })
    })

    audioEngine.on('error', err => {
      isBuffering.value = false
      isLoadingTrack.value = false
      telemetry.flush('error')
      toast.error(err?.message || 'Audio playback error.')
    })

    realtime.onPlayerState(payload => {
      if (payload?.state) {
        applyRemoteState(payload.state, payload.queue)
      }
    })
  }

  async function applyRemoteState(state, queue) {
    if (!state) return
    // Ignore stale WS broadcasts shortly after an optimistic local action
    if (Date.now() - lastMutationAt < 650 && state.deviceId === realtime.deviceId) {
      if (Array.isArray(queue)) {
        queueIds.value = queue
        hydrateQueue(queue)
      }
      return
    }

    const prevTrackId = currentTrackId.value
    const nextTrackId = state.trackId || null

    currentTrackId.value = nextTrackId
    if (Array.isArray(queue)) {
      queueIds.value = queue
      hydrateQueue(queue)
    }

    activeDeviceId.value = state.deviceId || null
    shuffle.value = Boolean(state.shuffle)
    repeat.value = state.repeat || 'off'
    contextType.value = state.contextType || null
    contextId.value = state.contextId || null

    if (typeof state.volume === 'number' && Math.abs(state.volume - volume.value) > 2) {
      volume.value = state.volume
      audioEngine.setVolume(state.volume)
    }

    const trackChanged = nextTrackId !== prevTrackId
    if (nextTrackId) {
      const hydrated = await hydrateTrack(nextTrackId)
      if (hydrated?.durationMs) {
        durationMs.value = hydrated.durationMs
      }
    } else {
      durationMs.value = 0
      peaks.value = null
    }

    const livePos = state.isPlaying && state.startedAt
      ? Math.max(0, (state.positionMs || 0) + Math.max(0, Date.now() - state.startedAt))
      : (state.positionMs || 0)

    isPlaying.value = Boolean(state.isPlaying)
    positionMs.value = durationMs.value ? Math.min(livePos, durationMs.value) : livePos
    remoteAnchorPosMs = positionMs.value
    remoteStartedAt = Date.now()

    const localOwnsPlayback = !state.deviceId || state.deviceId === realtime.deviceId
    if (!localOwnsPlayback) {
      audioEngine.pause()
      if (isPlaying.value) startRemoteTicker()
      else stopRemoteTicker()
      return
    }

    stopRemoteTicker()

    if (!nextTrackId) {
      audioEngine.stop()
      loadedTrackInEngineId = null
      return
    }

    if (trackChanged || loadedTrackInEngineId !== nextTrackId) {
      await loadStreamAndPlay(nextTrackId, {
        startPosMs: positionMs.value,
        autoPlay: isPlaying.value,
      })
    } else {
      if (Math.abs((audioEngine.audio?.currentTime || 0) * 1000 - positionMs.value) > 1800) {
        audioEngine.seek(positionMs.value)
      }
      if (isPlaying.value) {
        await audioEngine.play()
      } else {
        audioEngine.pause()
      }
    }
  }

  async function hydrateInitialState() {
    bindEngineEvents()
    try {
      const [stateRes, devicesRes] = await Promise.all([
        playerApi.getState(),
        playerApi.getDevices().catch(() => null),
      ])

      if (Array.isArray(devicesRes?.devices)) {
        realtime.setDevices(devicesRes.devices)
      }

      if (stateRes?.state) {
        const st = stateRes.state
        // On initial reload, don't force-autoplay without user gesture; keep paused unless transferred
        currentTrackId.value = st.trackId || null
        queueIds.value = Array.isArray(stateRes.queue) ? stateRes.queue : []
        activeDeviceId.value = st.deviceId || null
        shuffle.value = Boolean(st.shuffle)
        repeat.value = st.repeat || 'off'
        contextType.value = st.contextType || null
        contextId.value = st.contextId || null
        positionMs.value = st.positionMs || 0
        if (typeof st.volume === 'number') {
          volume.value = st.volume
          audioEngine.setVolume(st.volume)
        }
        isPlaying.value = Boolean(st.isPlaying && st.deviceId && st.deviceId !== realtime.deviceId)

        if (st.trackId) {
          const track = await hydrateTrack(st.trackId)
          if (track?.durationMs) durationMs.value = track.durationMs
          if (!st.deviceId || st.deviceId === realtime.deviceId) {
            await loadStreamAndPlay(st.trackId, {
              startPosMs: st.positionMs || 0,
              autoPlay: false,
            })
          } else if (st.isPlaying) {
            remoteAnchorPosMs = st.positionMs || 0
            remoteStartedAt = Date.now()
            startRemoteTicker()
          }
        }
        hydrateQueue(queueIds.value)
      }
    } catch {
      // Initial empty player state is valid
    }
  }

  async function playTrack(trackOrId, options = {}) {
    bindEngineEvents()

    const trackObj = typeof trackOrId === 'object' ? trackOrId : null
    const trackId = typeof trackOrId === 'string' ? trackOrId : trackOrId?.id
    if (!trackId) return

    if (currentTrackId.value && currentTrackId.value !== trackId) {
      await telemetry.flush('skip')
    }

    lastMutationAt = Date.now()
    stopRemoteTicker()

    if (trackObj) {
      cacheTrack(trackObj)
    }

    const startPos = options.positionMs ?? 0
    const nextQueue = Array.isArray(options.queue) ? options.queue : undefined

    const snapshot = {
      currentTrackId: currentTrackId.value,
      isPlaying: isPlaying.value,
      positionMs: positionMs.value,
      durationMs: durationMs.value,
      activeDeviceId: activeDeviceId.value,
      queueIds: [...queueIds.value],
      contextType: contextType.value,
      contextId: contextId.value,
    }

    currentTrackId.value = trackId
    activeDeviceId.value = realtime.deviceId
    isPlaying.value = true
    positionMs.value = startPos
    durationMs.value = trackObj?.durationMs || trackCache.value.get(trackId)?.durationMs || 0
    if (options.contextType !== undefined) contextType.value = options.contextType
    if (options.contextId !== undefined) contextId.value = options.contextId
    if (nextQueue !== undefined) {
      queueIds.value = nextQueue
      hydrateQueue(nextQueue)
    }

    if (!trackObj?.album || !trackObj?.artists) {
      hydrateTrack(trackId).then(hydrated => {
        if (hydrated?.durationMs && currentTrackId.value === trackId) {
          durationMs.value = hydrated.durationMs
        }
      })
    }

    const payload = {
      trackId,
      positionMs: startPos,
      deviceId: realtime.deviceId,
    }
    if (options.contextType) payload.contextType = options.contextType
    if (options.contextId) payload.contextId = options.contextId
    if (nextQueue !== undefined) payload.queue = nextQueue

    loadStreamAndPlay(trackId, { startPosMs: startPos, autoPlay: true })

    try {
      await playerApi.play(payload)
    } catch (err) {
      currentTrackId.value = snapshot.currentTrackId
      isPlaying.value = snapshot.isPlaying
      positionMs.value = snapshot.positionMs
      durationMs.value = snapshot.durationMs
      activeDeviceId.value = snapshot.activeDeviceId
      queueIds.value = snapshot.queueIds
      contextType.value = snapshot.contextType
      contextId.value = snapshot.contextId
      audioEngine.pause()
      toast.error(err?.message || 'Could not start playback.')
    }
  }

  async function play() {
    if (!currentTrackId.value) return
    bindEngineEvents()
    lastMutationAt = Date.now()
    stopRemoteTicker()

    const prevPlaying = isPlaying.value
    const prevDevice = activeDeviceId.value

    isPlaying.value = true
    activeDeviceId.value = realtime.deviceId

    if (loadedTrackInEngineId !== currentTrackId.value) {
      loadStreamAndPlay(currentTrackId.value, { startPosMs: positionMs.value, autoPlay: true })
    } else {
      await audioEngine.play()
    }

    try {
      await playerApi.play({
        positionMs: Math.round(positionMs.value),
        deviceId: realtime.deviceId,
      })
    } catch (err) {
      isPlaying.value = prevPlaying
      activeDeviceId.value = prevDevice
      audioEngine.pause()
      toast.error(err?.message || 'Unable to resume playback.')
    }
  }

  async function pause() {
    if (!currentTrackId.value) return
    lastMutationAt = Date.now()

    await runOptimistic({
      swallowError: true,
      apply() {
        const prev = isPlaying.value
        isPlaying.value = false
        if (isActiveDevice.value) {
          audioEngine.pause()
        } else {
          stopRemoteTicker()
        }
        return prev
      },
      request() {
        return playerApi.pause()
      },
      rollback(prev) {
        isPlaying.value = prev
        if (prev && isActiveDevice.value) {
          audioEngine.play()
        }
      },
      onError(err) {
        toast.error(err?.message || 'Unable to pause playback.')
      },
    })
  }

  function togglePlay() {
    if (!currentTrackId.value) return
    if (isPlaying.value) {
      return pause()
    }
    return play()
  }

  async function seek(targetMs) {
    if (!currentTrackId.value) return
    lastMutationAt = Date.now()
    const clamped = Math.max(0, durationMs.value ? Math.min(targetMs, durationMs.value) : targetMs)

    if (isActiveDevice.value && isPlaying.value) {
      await telemetry.flush('seek')
      telemetry.startTrack({
        trackId: currentTrackId.value,
        contextType: contextType.value,
        contextId: contextId.value,
      })
      telemetry.onPlay()
    }

    await runOptimistic({
      swallowError: true,
      apply() {
        const prev = positionMs.value
        positionMs.value = clamped
        remoteAnchorPosMs = clamped
        remoteStartedAt = Date.now()
        if (isActiveDevice.value) {
          audioEngine.seek(clamped)
        }
        return prev
      },
      request() {
        return playerApi.seek(clamped)
      },
      rollback(prev) {
        positionMs.value = prev
        if (isActiveDevice.value) {
          audioEngine.seek(prev)
        }
      },
    })
  }

  async function next({ fromEnded = false } = {}) {
    if (!currentTrackId.value && queueIds.value.length === 0) return
    lastMutationAt = Date.now()

    if (!fromEnded && currentTrackId.value) {
      await telemetry.flush('skip')
    }

    const prevState = {
      currentTrackId: currentTrackId.value,
      queueIds: [...queueIds.value],
      isPlaying: isPlaying.value,
      positionMs: positionMs.value,
    }

    // Optimistic dequeue when queue has items
    if (repeat.value === 'track' && currentTrackId.value) {
      positionMs.value = 0
      isPlaying.value = true
      if (isActiveDevice.value) {
        audioEngine.seek(0)
        audioEngine.play()
      }
    } else if (queueIds.value.length > 0) {
      const [nextId, ...rest] = queueIds.value
      currentTrackId.value = nextId
      queueIds.value = rest
      positionMs.value = 0
      isPlaying.value = true
      const cached = await hydrateTrack(nextId)
      durationMs.value = cached?.durationMs || 0
      if (isActiveDevice.value) {
        loadStreamAndPlay(nextId, { startPosMs: 0, autoPlay: true })
      }
    } else {
      isPlaying.value = false
      positionMs.value = 0
      if (isActiveDevice.value) audioEngine.pause()
    }

    try {
      const res = await playerApi.next()
      if (res?.state) {
        applyRemoteState(res.state, res.queue)
      }
    } catch (err) {
      currentTrackId.value = prevState.currentTrackId
      queueIds.value = prevState.queueIds
      isPlaying.value = prevState.isPlaying
      positionMs.value = prevState.positionMs
      toast.error(err?.message || 'Unable to skip to next track.')
    }
  }

  async function previous() {
    if (!currentTrackId.value) return
    lastMutationAt = Date.now()

    if (positionMs.value > 3000) {
      return seek(0)
    }

    await telemetry.flush('skip')

    try {
      const res = await playerApi.previous()
      if (res?.state) {
        await applyRemoteState(res.state, res.queue)
      }
    } catch (err) {
      toast.error(err?.message || 'Unable to move to previous track.')
    }
  }

  async function toggleShuffle() {
    lastMutationAt = Date.now()
    const target = !shuffle.value
    await runOptimistic({
      swallowError: true,
      apply() {
        const prev = shuffle.value
        shuffle.value = target
        return prev
      },
      request() {
        return playerApi.setShuffle(target)
      },
      rollback(prev) {
        shuffle.value = prev
      },
      onError(err) {
        toast.error(err?.message || 'Failed to update shuffle.')
      },
    })
  }

  async function cycleRepeat() {
    lastMutationAt = Date.now()
    const order = ['off', 'context', 'track']
    const nextMode = order[(order.indexOf(repeat.value) + 1) % order.length]

    await runOptimistic({
      swallowError: true,
      apply() {
        const prev = repeat.value
        repeat.value = nextMode
        return prev
      },
      request() {
        return playerApi.setRepeat(nextMode)
      },
      rollback(prev) {
        repeat.value = prev
      },
      onError(err) {
        toast.error(err?.message || 'Failed to update repeat mode.')
      },
    })
  }

  function setVolume(nextVal) {
    const clamped = Math.max(0, Math.min(100, Math.round(nextVal)))
    volume.value = clamped
    if (clamped > 0 && muted.value) {
      muted.value = false
      audioEngine.setMuted(false)
    }
    audioEngine.setVolume(clamped)
    try {
      window.localStorage.setItem(VOLUME_KEY, String(clamped))
    } catch {}

    if (volumeSyncTimer) clearTimeout(volumeSyncTimer)
    volumeSyncTimer = setTimeout(() => {
      playerApi.setVolume(clamped).catch(() => {})
    }, 260)
  }

  function toggleMute() {
    muted.value = !muted.value
    audioEngine.setMuted(muted.value)
  }

  function toggleNormalization() {
    normalizationEnabled.value = !normalizationEnabled.value
    audioEngine.setNormalization(normalizationEnabled.value)
    try {
      window.localStorage.setItem(NORM_KEY, String(normalizationEnabled.value))
    } catch {}
    toast.info(
      normalizationEnabled.value
        ? 'Loudness normalization enabled (-14 LUFS).'
        : 'Loudness normalization disabled.',
    )
  }

  async function addToQueue(trackOrId) {
    const trackObj = typeof trackOrId === 'object' ? trackOrId : null
    const trackId = typeof trackOrId === 'string' ? trackOrId : trackOrId?.id
    if (!trackId) return

    if (trackObj) cacheTrack(trackObj)
    else hydrateTrack(trackId)

    await runOptimistic({
      swallowError: true,
      apply() {
        const prev = [...queueIds.value]
        queueIds.value = [...queueIds.value, trackId]
        return prev
      },
      request() {
        return playerApi.addToQueue(trackId)
      },
      rollback(prev) {
        queueIds.value = prev
      },
      onSuccess() {
        toast.success('Added to Up Next queue.')
      },
      onError(err) {
        toast.error(err?.message || 'Unable to add track to queue.')
      },
    })
  }

  async function clearQueue() {
    if (queueIds.value.length === 0) return
    await runOptimistic({
      swallowError: true,
      apply() {
        const prev = [...queueIds.value]
        queueIds.value = []
        return prev
      },
      request() {
        return playerApi.clearQueue()
      },
      rollback(prev) {
        queueIds.value = prev
      },
      onSuccess() {
        toast.info('Queue cleared.')
      },
      onError(err) {
        toast.error(err?.message || 'Unable to clear queue.')
      },
    })
  }

  async function transferToDevice(deviceId) {
    if (!deviceId) return
    lastMutationAt = Date.now()
    const targetPlay = Boolean(currentTrackId.value && isPlaying.value)

    await runOptimistic({
      swallowError: true,
      apply() {
        const prevDevice = activeDeviceId.value
        activeDeviceId.value = deviceId
        if (deviceId !== realtime.deviceId) {
          audioEngine.pause()
        }
        return prevDevice
      },
      request() {
        return playerApi.transfer({ deviceId, play: targetPlay })
      },
      rollback(prevDevice) {
        activeDeviceId.value = prevDevice
      },
      onSuccess(res) {
        if (res?.state) {
          applyRemoteState(res.state, res.queue)
        }
        toast.success(
          deviceId === realtime.deviceId
            ? 'Playback moved to this browser.'
            : 'Playback transferred.',
        )
      },
      onError(err) {
        toast.error(err?.message || 'Could not transfer playback.')
      },
    })
  }

  async function startTrackRadio(seedTrack) {
    const trackId = typeof seedTrack === 'string' ? seedTrack : seedTrack?.id
    if (!trackId) return

    try {
      const res = await activityApi.getTrackRadio(trackId, { limit: 20 })
      const radioTracks = Array.isArray(res?.tracks) ? res.tracks : []
      for (const t of radioTracks) {
        cacheTrack(t)
      }
      const seedObj = typeof seedTrack === 'object' ? seedTrack : await hydrateTrack(trackId)
      await playTrack(seedObj || trackId, {
        contextType: 'radio',
        contextId: trackId,
        queue: radioTracks.map(t => t.id),
      })
      toast.success(`Started Track Radio${seedObj?.title ? ` from "${seedObj.title}"` : ''}.`)
    } catch (err) {
      toast.error(err?.message || 'Unable to start Track Radio.')
    }
  }

  watch(
    () => auth.isAuthenticated,
    authed => {
      if (!authed) {
        telemetry.flush('pause')
        telemetry.reset()
        audioEngine.stop()
        stopRemoteTicker()
        currentTrackId.value = null
        queueIds.value = []
        isPlaying.value = false
        positionMs.value = 0
        durationMs.value = 0
        peaks.value = null
        loadedTrackInEngineId = null
      }
    },
  )

  return {
    currentTrackId,
    currentTrack,
    queueIds,
    queueTracks,
    isPlaying,
    isBuffering,
    isLoadingTrack,
    autoplayBlocked,
    positionMs,
    durationMs,
    volume,
    muted,
    shuffle,
    repeat,
    contextType,
    contextId,
    activeDeviceId,
    activeDevice,
    isActiveDevice,
    peaks,
    loudness,
    bitrateLabel,
    normalizationEnabled,
    cacheTrack,
    hydrateTrack,
    hydrateInitialState,
    playTrack,
    togglePlay,
    play,
    pause,
    seek,
    next,
    previous,
    toggleShuffle,
    cycleRepeat,
    setVolume,
    toggleMute,
    toggleNormalization,
    addToQueue,
    clearQueue,
    transferToDevice,
    startTrackRadio,
  }
})
