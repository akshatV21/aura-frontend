import { api } from '../client'

export const usersApi = {
  getProfile(username, { silent = false } = {}) {
    return api.get('/api/user', { params: { username }, silent })
  },

  searchUsers(q, { silent = true } = {}) {
    return api.get('/api/user/search', { params: { q }, silent })
  },

  follow(userId) {
    return api.put('/api/user/follow', null, { params: { userId }, silent: true })
  },

  unfollow(userId) {
    return api.delete('/api/user/follow', { params: { userId }, silent: true })
  },

  getFollowers(userId, { limit = 20, cursor, silent = false } = {}) {
    return api.get('/api/user/followers', {
      params: { userId, limit, cursor },
      silent,
    })
  },

  getFollowing(userId, { limit = 20, cursor, silent = false } = {}) {
    return api.get('/api/user/following', {
      params: { userId, limit, cursor },
      silent,
    })
  },
}
