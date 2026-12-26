import { api } from '../client'

export const libraryApi = {
  getSidebar({ silent = true } = {}) {
    return api.get('/api/library', { silent })
  },

  getLikedTracks({ limit = 25, cursor, silent = false } = {}) {
    return api.get('/api/library/tracks', {
      params: { limit, cursor },
      silent,
    })
  },

  likeTrack(trackId) {
    return api.put('/api/library/tracks', null, { params: { trackId }, silent: true })
  },

  unlikeTrack(trackId) {
    return api.delete('/api/library/tracks', { params: { trackId }, silent: true })
  },

  getSavedAlbums({ limit = 24, cursor, silent = false } = {}) {
    return api.get('/api/library/albums', {
      params: { limit, cursor },
      silent,
    })
  },

  saveAlbum(albumId) {
    return api.put('/api/library/albums', null, { params: { albumId }, silent: true })
  },

  unsaveAlbum(albumId) {
    return api.delete('/api/library/albums', { params: { albumId }, silent: true })
  },

  getFollowedArtists({ limit = 24, cursor, silent = false } = {}) {
    return api.get('/api/library/artists', {
      params: { limit, cursor },
      silent,
    })
  },

  followArtist(artistId) {
    return api.put('/api/library/artists', null, { params: { artistId }, silent: true })
  },

  unfollowArtist(artistId) {
    return api.delete('/api/library/artists', { params: { artistId }, silent: true })
  },
}
