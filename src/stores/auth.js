import { computed, ref } from 'vue'
import { defineStore } from 'pinia'
import { buildUrl, registerAuthHooks, tokenStorage } from '@/api/client'
import { authApi } from '@/api/endpoints/auth'
import { runOptimistic } from '@/api/optimistic'
import router from '@/router'
import { useToastStore } from './toast'

export const useAuthStore = defineStore('auth', () => {
  const user = ref(null)
  const initialized = ref(false)
  const isSubmitting = ref(false)
  const lastError = ref('')

  let bootstrapPromise = null

  const isAuthenticated = computed(() => Boolean(user.value))
  const isAdmin = computed(() => user.value?.role === 'admin')
  const isUploader = computed(() => user.value?.role === 'uploader' || user.value?.role === 'admin')

  const initials = computed(() => {
    const label = user.value?.displayName || user.value?.username || 'A'
    const parts = label.trim().split(/\s+/)
    if (parts.length >= 2) {
      return `${parts[0][0]}${parts[1][0]}`.toUpperCase()
    }
    return label.slice(0, 2).toUpperCase()
  })

  registerAuthHooks({
    onTokens(data) {
      if (data?.user) {
        user.value = data.user
      }
    },
    onSessionExpired(err) {
      const wasAuthenticated = Boolean(user.value)
      user.value = null
      if (wasAuthenticated && err) {
        const toast = useToastStore()
        toast.warning('Your session expired. Please sign in again.', 'Session ended')
      }
      const currentRoute = router.currentRoute.value
      if (currentRoute?.meta?.requiresAuth) {
        router.replace({
          name: 'auth',
          query: currentRoute.fullPath && currentRoute.fullPath !== '/' ? { redirect: currentRoute.fullPath } : undefined,
        })
      }
    },
  })

  async function bootstrap() {
    if (initialized.value) return user.value
    if (bootstrapPromise) return bootstrapPromise

    bootstrapPromise = (async () => {
      if (!tokenStorage.hasTokens()) {
        user.value = null
        initialized.value = true
        return null
      }

      try {
        const data = await authApi.getMe({ silent: true })
        user.value = data?.user ?? null
      } catch {
        tokenStorage.clearTokens()
        user.value = null
      } finally {
        initialized.value = true
        bootstrapPromise = null
      }

      return user.value
    })()

    return bootstrapPromise
  }

  async function login({ username, password }) {
    isSubmitting.value = true
    lastError.value = ''

    try {
      const data = await authApi.login({
        username: username.trim().toLowerCase(),
        password,
      })

      tokenStorage.setTokens(data.accessToken, data.refreshToken)
      user.value = data.user
      initialized.value = true

      // Hydrate full profile stats (followerCount, followingCount, createdAt) silently
      authApi
        .getMe({ silent: true })
        .then(me => {
          if (me?.user) user.value = me.user
        })
        .catch(() => {})

      return data.user
    } catch (err) {
      lastError.value = err?.message || 'Unable to sign in.'
      throw err
    } finally {
      isSubmitting.value = false
    }
  }

  async function register({ username, password, displayName }) {
    isSubmitting.value = true
    lastError.value = ''

    try {
      const normalizedUsername = username.trim().toLowerCase()
      await authApi.register({
        username: normalizedUsername,
        password,
        displayName,
      })

      return await login({
        username: normalizedUsername,
        password,
      })
    } catch (err) {
      lastError.value = err?.message || 'Unable to create your account.'
      throw err
    } finally {
      isSubmitting.value = false
    }
  }

  async function logout({ all = false } = {}) {
    const toast = useToastStore()
    const refreshToken = tokenStorage.getRefreshToken()
    const accessToken = tokenStorage.getAccessToken()

    // Optimistic local sign-out for immediate UI response
    tokenStorage.clearTokens()
    user.value = null
    lastError.value = ''

    if (router.currentRoute.value?.name !== 'auth') {
      await router.replace({ name: 'auth' })
    }

    toast.info(all ? 'Signed out of all devices.' : 'Signed out cleanly.')

    if (accessToken) {
      fetch(buildUrl('/api/auth/logout'), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify({ refreshToken: refreshToken || undefined, all }),
      }).catch(() => {})
    }
  }

  async function updateDisplayName(newDisplayName) {
    const trimmed = newDisplayName.trim()
    const toast = useToastStore()

    return runOptimistic({
      apply() {
        const previous = user.value ? { ...user.value } : null
        if (user.value) {
          user.value = { ...user.value, displayName: trimmed }
        }
        return previous
      },
      request() {
        return authApi.updateProfile({ displayName: trimmed })
      },
      rollback(previous) {
        if (previous) {
          user.value = previous
        }
      },
      onSuccess(data) {
        if (data?.user && user.value) {
          user.value = { ...user.value, ...data.user }
        }
        toast.success('Display name updated.')
      },
      onError(err) {
        toast.error(err?.message || 'Could not update display name.')
      },
    })
  }

  return {
    user,
    initialized,
    isSubmitting,
    lastError,
    isAuthenticated,
    isAdmin,
    isUploader,
    initials,
    bootstrap,
    login,
    register,
    logout,
    updateDisplayName,
  }
})
