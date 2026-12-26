import { ref } from 'vue'
import { defineStore } from 'pinia'

const MAX_TOASTS = 4

export const useToastStore = defineStore('toast', () => {
  const toasts = ref([])
  const timers = new Map()
  let seq = 0

  function startTimer(toast) {
    if (!toast.duration || toast.duration <= 0) return
    const timer = setTimeout(() => {
      dismiss(toast.id)
    }, toast.duration)
    timers.set(toast.id, {
      timer,
      remaining: toast.duration,
      startedAt: Date.now(),
    })
  }

  function push({ type = 'info', title = '', message = '', duration = 4200, action = null }) {
    const id = `toast-${++seq}-${Date.now()}`
    const item = {
      id,
      type,
      title,
      message,
      duration,
      action,
    }

    toasts.value = [...toasts.value, item].slice(-MAX_TOASTS)
    startTimer(item)
    return id
  }

  function dismiss(id) {
    const entry = timers.get(id)
    if (entry?.timer) {
      clearTimeout(entry.timer)
    }
    timers.delete(id)
    toasts.value = toasts.value.filter(t => t.id !== id)
  }

  function pauseTimer(id) {
    const entry = timers.get(id)
    if (!entry) return
    clearTimeout(entry.timer)
    const elapsed = Date.now() - entry.startedAt
    entry.remaining = Math.max(600, entry.remaining - elapsed)
    entry.timer = null
  }

  function resumeTimer(id) {
    const entry = timers.get(id)
    if (!entry || entry.timer) return
    entry.startedAt = Date.now()
    entry.timer = setTimeout(() => {
      dismiss(id)
    }, entry.remaining)
  }

  function success(message, title = '') {
    return push({ type: 'success', title, message })
  }

  function error(message, title = '') {
    return push({ type: 'error', title, message, duration: 5400 })
  }

  function info(message, title = '') {
    return push({ type: 'info', title, message })
  }

  function warning(message, title = '') {
    return push({ type: 'warning', title, message, duration: 4800 })
  }

  return {
    toasts,
    push,
    dismiss,
    pauseTimer,
    resumeTimer,
    success,
    error,
    info,
    warning,
  }
})
