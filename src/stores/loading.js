import { computed, ref } from 'vue'
import { defineStore } from 'pinia'

export const useLoadingStore = defineStore('loading', () => {
  const activeRequests = ref(0)
  const isNavigating = ref(false)
  const visible = ref(false)
  const progress = ref(0)

  let showTimer = null
  let trickleTimer = null
  let hideTimer = null

  const isLoading = computed(() => activeRequests.value > 0 || isNavigating.value)

  function clearTimers() {
    if (showTimer) {
      clearTimeout(showTimer)
      showTimer = null
    }
    if (trickleTimer) {
      clearInterval(trickleTimer)
      trickleTimer = null
    }
    if (hideTimer) {
      clearTimeout(hideTimer)
      hideTimer = null
    }
  }

  function startBar(immediate = false) {
    if (hideTimer) {
      clearTimeout(hideTimer)
      hideTimer = null
    }

    if (visible.value) return

    const activate = () => {
      if (!isLoading.value) return
      visible.value = true
      progress.value = 18

      if (!trickleTimer) {
        trickleTimer = setInterval(() => {
          if (progress.value < 86) {
            const step = (90 - progress.value) * 0.12
            progress.value = Math.min(86, progress.value + Math.max(1.2, step))
          }
        }, 160)
      }
    }

    if (immediate) {
      if (showTimer) {
        clearTimeout(showTimer)
        showTimer = null
      }
      activate()
    } else if (!showTimer) {
      showTimer = setTimeout(() => {
        showTimer = null
        activate()
      }, 110)
    }
  }

  function maybeFinishBar() {
    if (isLoading.value) return

    if (showTimer) {
      clearTimeout(showTimer)
      showTimer = null
    }
    if (trickleTimer) {
      clearInterval(trickleTimer)
      trickleTimer = null
    }

    if (!visible.value) {
      progress.value = 0
      return
    }

    progress.value = 100
    hideTimer = setTimeout(() => {
      visible.value = false
      progress.value = 0
      hideTimer = null
    }, 220)
  }

  function startRequest() {
    activeRequests.value += 1
    startBar(false)
  }

  function endRequest() {
    activeRequests.value = Math.max(0, activeRequests.value - 1)
    maybeFinishBar()
  }

  function startRoute() {
    isNavigating.value = true
    startBar(true)
  }

  function finishRoute() {
    isNavigating.value = false
    maybeFinishBar()
  }

  function reset() {
    clearTimers()
    activeRequests.value = 0
    isNavigating.value = false
    visible.value = false
    progress.value = 0
  }

  return {
    activeRequests,
    isNavigating,
    isLoading,
    visible,
    progress,
    startRequest,
    endRequest,
    startRoute,
    finishRoute,
    reset,
  }
})
