import { computed, ref, watch } from 'vue'
import { defineStore } from 'pinia'
import { io } from 'socket.io-client'
import { tokenStorage } from '@/api/client'
import { useAuthStore } from './auth'

const DEVICE_ID_KEY = 'aura.connect.deviceId'
const HEARTBEAT_INTERVAL_MS = 40_000
const MAX_FRIEND_ACTIVITY = 30

function getOrCreateDeviceId() {
  try {
    let existing = window.sessionStorage.getItem(DEVICE_ID_KEY)
    if (!existing) {
      const uuid = window.crypto?.randomUUID ? window.crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`
      existing = `web-${uuid.slice(0, 12)}`
      window.sessionStorage.setItem(DEVICE_ID_KEY, existing)
    }
    return existing
  } catch {
    return `web-${Math.random().toString(36).slice(2, 10)}`
  }
}

function detectDeviceName() {
  if (typeof navigator === 'undefined') return 'Aura Desktop Web'
  const ua = navigator.userAgent || ''
  let browser = 'Browser'
  if (ua.includes('Edg/')) browser = 'Edge'
  else if (ua.includes('Chrome/')) browser = 'Chrome'
  else if (ua.includes('Firefox/')) browser = 'Firefox'
  else if (ua.includes('Safari/')) browser = 'Safari'

  let os = 'Desktop'
  if (ua.includes('Windows')) os = 'Windows'
  else if (ua.includes('Mac OS')) os = 'macOS'
  else if (ua.includes('Linux')) os = 'Linux'

  return `${browser} on ${os}`
}

export const useRealtimeStore = defineStore('realtime', () => {
  const auth = useAuthStore()

  const deviceId = ref(getOrCreateDeviceId())
  const deviceName = ref(detectDeviceName())
  const status = ref('disconnected') // 'disconnected' | 'connecting' | 'connected'
  const devices = ref([])
  const friendActivity = ref([])
  const unreadFriendCount = ref(0)

  let socket = null
  let heartbeatTimer = null

  const playerStateHandlers = new Set()
  const trackReadyHandlers = new Set()
  const trackFailedHandlers = new Set()

  const isConnected = computed(() => status.value === 'connected')

  function startHeartbeat() {
    stopHeartbeat()
    heartbeatTimer = setInterval(() => {
      if (socket?.connected) {
        socket.emit('heartbeat')
      }
    }, HEARTBEAT_INTERVAL_MS)
  }

  function stopHeartbeat() {
    if (heartbeatTimer) {
      clearInterval(heartbeatTimer)
      heartbeatTimer = null
    }
  }

  function connect() {
    const token = tokenStorage.getAccessToken()
    if (!token || !auth.isAuthenticated) return

    if (socket) {
      if (socket.connected) return
      socket.auth = {
        token,
        deviceId: deviceId.value,
        deviceName: deviceName.value,
        deviceType: 'web',
      }
      status.value = 'connecting'
      socket.connect()
      return
    }

    const wsBase = (import.meta.env.VITE_WS_URL || window.location.origin).replace(/\/+$/, '')
    status.value = 'connecting'

    socket = io(wsBase, {
      path: '/ws/gateway',
      transports: ['websocket', 'polling'],
      auth: {
        token,
        deviceId: deviceId.value,
        deviceName: deviceName.value,
        deviceType: 'web',
      },
      reconnection: true,
      reconnectionDelay: 1500,
      reconnectionDelayMax: 10000,
    })

    socket.on('connect', () => {
      status.value = 'connected'
      startHeartbeat()
    })

    socket.on('disconnect', () => {
      status.value = 'disconnected'
      stopHeartbeat()
    })

    socket.on('connect_error', () => {
      status.value = 'disconnected'
      const latestToken = tokenStorage.getAccessToken()
      if (socket && latestToken) {
        socket.auth = {
          token: latestToken,
          deviceId: deviceId.value,
          deviceName: deviceName.value,
          deviceType: 'web',
        }
      }
    })

    socket.on('devices:update', payload => {
      if (Array.isArray(payload?.devices)) {
        devices.value = payload.devices
      }
    })

    socket.on('player:state', payload => {
      for (const fn of playerStateHandlers) {
        try {
          fn(payload)
        } catch {}
      }
    })

    socket.on('track:ready', payload => {
      for (const fn of trackReadyHandlers) {
        try {
          fn(payload)
        } catch {}
      }
    })

    socket.on('track:failed', payload => {
      for (const fn of trackFailedHandlers) {
        try {
          fn(payload)
        } catch {}
      }
    })

    socket.on('friend:activity', payload => {
      if (!payload?.user || !payload?.track) return
      const entry = {
        id: `${payload.user.id}-${payload.track.id}-${payload.playedAt || Date.now()}`,
        user: payload.user,
        track: payload.track,
        playedAt: payload.playedAt || new Date().toISOString(),
      }
      friendActivity.value = [
        entry,
        ...friendActivity.value.filter(item => item.user.id !== entry.user.id || item.track.id !== entry.track.id),
      ].slice(0, MAX_FRIEND_ACTIVITY)
      unreadFriendCount.value += 1
    })
  }

  function disconnect() {
    stopHeartbeat()
    if (socket) {
      socket.removeAllListeners()
      socket.disconnect()
      socket = null
    }
    status.value = 'disconnected'
    devices.value = []
  }

  function reconnectWithFreshToken() {
    const token = tokenStorage.getAccessToken()
    if (!token || !socket) return
    socket.auth = {
      token,
      deviceId: deviceId.value,
      deviceName: deviceName.value,
      deviceType: 'web',
    }
    if (socket.connected) {
      socket.disconnect()
    }
    socket.connect()
  }

  function markFriendsRead() {
    unreadFriendCount.value = 0
  }

  function setDevices(list) {
    if (Array.isArray(list)) {
      devices.value = list
    }
  }

  function onPlayerState(fn) {
    playerStateHandlers.add(fn)
    return () => playerStateHandlers.delete(fn)
  }

  function onTrackReady(fn) {
    trackReadyHandlers.add(fn)
    return () => trackReadyHandlers.delete(fn)
  }

  function onTrackFailed(fn) {
    trackFailedHandlers.add(fn)
    return () => trackFailedHandlers.delete(fn)
  }

  watch(
    () => auth.isAuthenticated,
    authed => {
      if (!authed) {
        disconnect()
        friendActivity.value = []
        unreadFriendCount.value = 0
      }
    },
  )

  return {
    deviceId,
    deviceName,
    status,
    isConnected,
    devices,
    friendActivity,
    unreadFriendCount,
    connect,
    disconnect,
    reconnectWithFreshToken,
    markFriendsRead,
    setDevices,
    onPlayerState,
    onTrackReady,
    onTrackFailed,
  }
})
