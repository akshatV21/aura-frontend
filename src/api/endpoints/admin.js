import { api } from '../client'

export const adminApi = {
  listUsers({ q, role, limit = 20, cursor, silent = false } = {}) {
    return api.get('/api/admin/users', {
      params: { q, role, limit, cursor },
      silent,
    })
  },

  updateUserRole(userId, role) {
    return api.patch('/api/admin/users/role', { role }, { params: { userId }, silent: true })
  },

  revokeUserSessions(userId) {
    return api.delete('/api/admin/users/sessions', { params: { userId } })
  },
}
