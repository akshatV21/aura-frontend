import { api } from '../client'

export const catalogApi = {
  getTrack(trackId, { silent = true } = {}) {
    return api.get('/api/tracks', { params: { trackId }, silent })
  },

  createTrack(albumId, data) {
    return api.post('/api/albums/tracks', data, { params: { albumId } })
  },

  updateTrack(trackId, data) {
    return api.patch('/api/tracks', data, { params: { trackId } })
  },

  deleteTrack(trackId) {
    return api.delete('/api/tracks', { params: { trackId } })
  },

  getNewReleases({ limit = 12, cursor, type, silent = false } = {}) {
    return api.get('/api/browse/new-releases', {
      params: { limit, cursor, type },
      silent,
    })
  },

  getGenres({ silent = false } = {}) {
    return api.get('/api/genres', { silent })
  },

  createGenre({ name, slug }) {
    const body = { name }
    if (slug && slug.trim()) body.slug = slug.trim().toLowerCase()
    return api.post('/api/genres', body)
  },

  deleteGenre(genreId) {
    return api.delete('/api/genres', { params: { genreId } })
  },

  getGenreAlbums(slug, { limit = 20, cursor, silent = false } = {}) {
    return api.get('/api/browse/genres', {
      params: { slug, limit, cursor },
      silent,
    })
  },

  listDraftAlbums({ limit = 20, cursor, silent = false } = {}) {
    return api.get('/api/albums/drafts', {
      params: { limit, cursor },
      silent,
    })
  },

  getAlbum(albumId, { silent = false } = {}) {
    return api.get('/api/albums', { params: { albumId }, silent })
  },

  createAlbum(data) {
    return api.post('/api/albums', data)
  },

  updateAlbum(albumId, data) {
    return api.patch('/api/albums', data, { params: { albumId } })
  },

  deleteAlbum(albumId) {
    return api.delete('/api/albums', { params: { albumId } })
  },

  publishAlbum(albumId) {
    return api.post('/api/albums/publish', {}, { params: { albumId } })
  },

  unpublishAlbum(albumId) {
    return api.post('/api/albums/unpublish', {}, { params: { albumId } })
  },

  getArtists({ q, limit = 20, cursor, silent = false } = {}) {
    return api.get('/api/artists', {
      params: { q, limit, cursor },
      silent,
    })
  },

  createArtist({ name, slug, bio }) {
    const body = { name }
    if (slug && slug.trim()) body.slug = slug.trim().toLowerCase()
    if (bio && bio.trim()) body.bio = bio.trim()
    return api.post('/api/artists', body)
  },

  updateArtist(artistId, data) {
    return api.patch('/api/artists', data, { params: { artistId } })
  },

  deleteArtist(artistId) {
    return api.delete('/api/artists', { params: { artistId } })
  },

  getArtistDetail(slug, { silent = false } = {}) {
    return api.get('/api/artists/detail', {
      params: { slug },
      silent,
    })
  },

  getArtistTopTracks(artistId, { silent = false } = {}) {
    return api.get('/api/artists/top-tracks', {
      params: { artistId },
      silent,
    })
  },

  getArtistAlbums(artistId, { type, includeDrafts = false, limit = 20, cursor, silent = false } = {}) {
    return api.get('/api/artists/albums', {
      params: {
        artistId,
        type,
        includeDrafts: includeDrafts ? 'true' : undefined,
        limit,
        cursor,
      },
      silent,
    })
  },

  search({ q, type = 'all', limit, offset, signal, silent = false } = {}) {
    return api.get('/api/search', {
      params: { q, type, limit, offset },
      signal,
      silent,
    })
  },
}
