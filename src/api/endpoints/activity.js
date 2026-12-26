import { api } from '../client'

export const activityApi = {
  getDailyMix({ limit = 25, silent = false } = {}) {
    return api.get('/api/recommendations/daily-mix', {
      params: { limit },
      silent,
    })
  },

  getTrackRadio(trackId, { limit = 20, silent = false } = {}) {
    return api.get('/api/recommendations/radio', {
      params: { trackId, limit },
      silent,
    })
  },

  getTrending({ days = 7, limit = 20, silent = false } = {}) {
    return api.get('/api/charts/trending', {
      params: { days, limit },
      silent,
    })
  },

  getRecentlyPlayed({ limit = 12, cursor, silent = false } = {}) {
    return api.get('/api/me/recently-played', {
      params: { limit, cursor },
      silent,
    })
  },

  getTopTracks({ range = 'medium', limit = 20, silent = false } = {}) {
    return api.get('/api/me/top/tracks', {
      params: { range, limit },
      silent,
    })
  },

  getTopArtists({ range = 'medium', limit = 20, silent = false } = {}) {
    return api.get('/api/me/top/artists', {
      params: { range, limit },
      silent,
    })
  },
}
