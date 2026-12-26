import { api, buildUrl } from '../client'

export const authApi = {
  login({ username, password }) {
    return api.post('/api/auth/login', { username, password }, { skipAuth: true })
  },

  register({ username, password, displayName }) {
    const payload = { username, password }
    if (displayName && displayName.trim()) {
      payload.displayName = displayName.trim()
    }
    return api.post('/api/auth/register', payload, { skipAuth: true })
  },

  refresh(refreshToken) {
    return api.post('/api/auth/refresh', { refreshToken }, { skipAuth: true })
  },

  logout({ refreshToken, all = false } = {}) {
    return api.post(
      '/api/auth/logout',
      { refreshToken, all },
      { silent: true },
    )
  },

  getMe({ silent = false } = {}) {
    return api.get('/api/user/me', { silent })
  },

  updateProfile({ displayName }) {
    return api.patch('/api/user/profile', { displayName })
  },

  changePassword({ currentPassword, newPassword }) {
    return api.patch('/api/user/password', { currentPassword, newPassword })
  },

  listSessions({ silent = false } = {}) {
    return api.get('/api/auth/sessions', { silent })
  },

  revokeSession(sessionId) {
    return api.delete('/api/auth/sessions', { params: { sessionId } })
  },

  revokeAllSessions() {
    return api.delete('/api/auth/sessions/all')
  },

  async checkHealth() {
    const res = await fetch(buildUrl('/api/auth/login'), {
      method: 'OPTIONS',
      headers: {
        'Access-Control-Request-Method': 'POST',
      },
    })
    if (!res.ok && res.status !== 204) {
      throw new Error('Gateway unavailable')
    }
    return { status: 'ok' }
  },
}
