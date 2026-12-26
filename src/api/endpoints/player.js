import { api } from '../client'

export const playerApi = {
  getStreamInfo(trackId) {
    return api.get('/api/player/stream', { params: { trackId }, silent: true })
  },

  getState() {
    return api.get('/api/player/state', { silent: true })
  },

  play(payload = {}) {
    return api.put('/api/player/play', payload, { silent: true })
  },

  pause() {
    return api.put('/api/player/pause', {}, { silent: true })
  },

  seek(positionMs) {
    return api.put('/api/player/seek', { positionMs: Math.max(0, Math.round(positionMs)) }, { silent: true })
  },

  next() {
    return api.put('/api/player/next', {}, { silent: true })
  },

  previous() {
    return api.put('/api/player/previous', {}, { silent: true })
  },

  setShuffle(shuffle) {
    return api.put('/api/player/shuffle', { shuffle: Boolean(shuffle) }, { silent: true })
  },

  setRepeat(repeat) {
    return api.put('/api/player/repeat', { repeat }, { silent: true })
  },

  setVolume(volume) {
    return api.put('/api/player/volume', { volume: Math.max(0, Math.min(100, Math.round(volume))) }, { silent: true })
  },

  transfer({ deviceId, play }) {
    const body = { deviceId }
    if (typeof play === 'boolean') body.play = play
    return api.put('/api/player/transfer', body)
  },

  addToQueue(trackId) {
    return api.post('/api/player/queue', { trackId })
  },

  clearQueue() {
    return api.delete('/api/player/queue')
  },

  getDevices() {
    return api.get('/api/player/devices', { silent: true })
  },

  recordPlayEvent(payload) {
    return api.post('/api/player/events', payload, { silent: true })
  },
}
