const ACCESS_TOKEN_KEY = 'aura.auth.accessToken'
const REFRESH_TOKEN_KEY = 'aura.auth.refreshToken'

const baseUrl = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/+$/, '')

let memoryAccessToken = safeGetStorage(ACCESS_TOKEN_KEY)
let memoryRefreshToken = safeGetStorage(REFRESH_TOKEN_KEY)
let activeRefreshPromise = null

const authHooks = {
  onTokens: null,
  onSessionExpired: null,
}

const loadingHooks = {
  onStart: null,
  onEnd: null,
}

export class ApiError extends Error {
  constructor(status, code, message, data = null) {
    super(message || 'An unexpected API error occurred.')
    this.name = 'ApiError'
    this.status = status
    this.code = code || 'ApiError'
    this.data = data
  }
}

function safeGetStorage(key) {
  try {
    return window.localStorage.getItem(key)
  } catch {
    return null
  }
}

function safeSetStorage(key, value) {
  try {
    if (value === null || value === undefined) {
      window.localStorage.removeItem(key)
    } else {
      window.localStorage.setItem(key, value)
    }
  } catch {
    // Ignore storage quota / privacy mode errors
  }
}

if (typeof window !== 'undefined') {
  window.addEventListener('storage', event => {
    if (event.key === ACCESS_TOKEN_KEY) {
      memoryAccessToken = event.newValue
      if (!event.newValue && !safeGetStorage(REFRESH_TOKEN_KEY)) {
        authHooks.onSessionExpired?.(null)
      }
    } else if (event.key === REFRESH_TOKEN_KEY) {
      memoryRefreshToken = event.newValue
      if (!event.newValue) {
        authHooks.onSessionExpired?.(null)
      }
    }
  })
}

export const tokenStorage = {
  getAccessToken() {
    return memoryAccessToken ?? safeGetStorage(ACCESS_TOKEN_KEY)
  },
  getRefreshToken() {
    return memoryRefreshToken ?? safeGetStorage(REFRESH_TOKEN_KEY)
  },
  setTokens(accessToken, refreshToken) {
    memoryAccessToken = accessToken || null
    memoryRefreshToken = refreshToken || null
    safeSetStorage(ACCESS_TOKEN_KEY, memoryAccessToken)
    safeSetStorage(REFRESH_TOKEN_KEY, memoryRefreshToken)
  },
  clearTokens() {
    memoryAccessToken = null
    memoryRefreshToken = null
    safeSetStorage(ACCESS_TOKEN_KEY, null)
    safeSetStorage(REFRESH_TOKEN_KEY, null)
  },
  hasTokens() {
    return Boolean(this.getAccessToken() || this.getRefreshToken())
  },
}

export function registerAuthHooks(hooks = {}) {
  authHooks.onTokens = hooks.onTokens ?? null
  authHooks.onSessionExpired = hooks.onSessionExpired ?? null
}

export function registerLoadingHooks(hooks = {}) {
  loadingHooks.onStart = hooks.onStart ?? null
  loadingHooks.onEnd = hooks.onEnd ?? null
}

export function buildUrl(path, params) {
  const normalizedPath = path.startsWith('/') ? path : `/${path}`
  const url = `${baseUrl}${normalizedPath}`

  if (!params || typeof params !== 'object') {
    return url
  }

  const search = new URLSearchParams()
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null || value === '') continue
    if (Array.isArray(value)) {
      for (const item of value) {
        if (item !== undefined && item !== null && item !== '') {
          search.append(key, String(item))
        }
      }
    } else {
      search.set(key, String(value))
    }
  }

  const qs = search.toString()
  return qs ? `${url}?${qs}` : url
}

async function parseJsonSafe(response) {
  const text = await response.text()
  if (!text) return null
  try {
    return JSON.parse(text)
  } catch {
    return { success: false, error: 'InvalidJsonResponse', message: text }
  }
}

/**
 * Single-flight refresh lock ensures concurrent 401 responses share one
 * rotating refresh request and never trigger token-reuse family revocation.
 */
export async function refreshTokensSingleFlight() {
  if (activeRefreshPromise) {
    return activeRefreshPromise
  }

  const refreshToken = tokenStorage.getRefreshToken()
  if (!refreshToken) {
    const err = new ApiError(401, 'NoRefreshToken', 'No refresh token available.')
    tokenStorage.clearTokens()
    authHooks.onSessionExpired?.(err)
    throw err
  }

  activeRefreshPromise = (async () => {
    try {
      const response = await fetch(buildUrl('/api/auth/refresh'), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify({ refreshToken }),
      })

      const payload = await parseJsonSafe(response)
      if (!response.ok || payload?.success === false) {
        throw new ApiError(
          response.status,
          payload?.error || 'RefreshFailed',
          payload?.message || 'Your session has expired. Please sign in again.',
          payload,
        )
      }

      const data = payload?.data ?? payload
      if (!data?.accessToken || !data?.refreshToken) {
        throw new ApiError(401, 'InvalidRefreshPayload', 'Invalid token refresh response.')
      }

      tokenStorage.setTokens(data.accessToken, data.refreshToken)
      authHooks.onTokens?.(data)
      return data
    } catch (err) {
      tokenStorage.clearTokens()
      authHooks.onSessionExpired?.(err)
      throw err
    } finally {
      activeRefreshPromise = null
    }
  })()

  return activeRefreshPromise
}

export async function request(method, path, options = {}) {
  const {
    params,
    body,
    headers: customHeaders = {},
    skipAuth = false,
    silent = false,
    signal,
    _retried = false,
  } = options

  const url = buildUrl(path, params)
  const headers = {
    Accept: 'application/json',
    ...customHeaders,
  }

  let fetchBody
  if (body !== undefined && body !== null) {
    if (body instanceof FormData || typeof body === 'string') {
      fetchBody = body
    } else {
      headers['Content-Type'] = headers['Content-Type'] || 'application/json'
      fetchBody = JSON.stringify(body)
    }
  }

  if (!skipAuth) {
    const token = tokenStorage.getAccessToken()
    if (token) {
      headers.Authorization = `Bearer ${token}`
    }
  }

  if (!silent) {
    loadingHooks.onStart?.()
  }

  try {
    const response = await fetch(url, {
      method,
      headers,
      body: fetchBody,
      signal,
    })

    if (response.status === 401 && !skipAuth && !_retried && tokenStorage.getRefreshToken()) {
      await refreshTokensSingleFlight()
      return request(method, path, {
        ...options,
        _retried: true,
      })
    }

    const payload = await parseJsonSafe(response)

    if (!response.ok || payload?.success === false) {
      throw new ApiError(
        response.status,
        payload?.error || 'RequestError',
        payload?.message || response.statusText || 'Request failed.',
        payload,
      )
    }

    return payload?.data !== undefined ? payload.data : payload
  } catch (err) {
    if (err instanceof ApiError) {
      throw err
    }
    if (err?.name === 'AbortError') {
      throw err
    }
    throw new ApiError(0, 'NetworkError', 'Unable to reach the Aura server. Please check your connection.')
  } finally {
    if (!silent) {
      loadingHooks.onEnd?.()
    }
  }
}

export const api = {
  get: (path, options) => request('GET', path, options),
  post: (path, body, options = {}) => request('POST', path, { ...options, body }),
  put: (path, body, options = {}) => request('PUT', path, { ...options, body }),
  patch: (path, body, options = {}) => request('PATCH', path, { ...options, body }),
  delete: (path, options) => request('DELETE', path, options),
}
