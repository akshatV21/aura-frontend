import { api } from '../client'

export const playlistsApi = {
  create({ name, description, visibility = 'public', collaborative = false }) {
    const body = { name, visibility, collaborative }
    if (description !== undefined && description !== null && description.trim()) {
      body.description = description.trim()
    }
    return api.post('/api/playlists', body)
  },

  getById(playlistId, { silent = false } = {}) {
    return api.get('/api/playlists', { params: { playlistId }, silent })
  },

  update(playlistId, data) {
    return api.patch('/api/playlists', data, { params: { playlistId } })
  },

  remove(playlistId) {
    return api.delete('/api/playlists', { params: { playlistId } })
  },

  addTracks(playlistId, trackIds) {
    return api.post('/api/playlists/tracks', { trackIds }, { params: { playlistId }, silent: true })
  },

  removeTrack(playlistId, entryId) {
    return api.delete('/api/playlists/tracks', { params: { playlistId, entryId }, silent: true })
  },

  reorderTrack(playlistId, entryId, { beforeId, afterId }) {
    const body = {}
    if (beforeId) body.beforeId = beforeId
    if (afterId) body.afterId = afterId
    return api.patch('/api/playlists/tracks/position', body, {
      params: { playlistId, entryId },
      silent: true,
    })
  },

  addCollaborator(playlistId, userId) {
    return api.put('/api/playlists/collaborators', null, {
      params: { playlistId, userId },
      silent: true,
    })
  },

  removeCollaborator(playlistId, userId) {
    return api.delete('/api/playlists/collaborators', {
      params: { playlistId, userId },
      silent: true,
    })
  },

  follow(playlistId) {
    return api.put('/api/playlists/follow', null, { params: { playlistId }, silent: true })
  },

  unfollow(playlistId) {
    return api.delete('/api/playlists/follow', { params: { playlistId }, silent: true })
  },
}
