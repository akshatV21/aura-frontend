import { ref } from 'vue'
import { defineStore } from 'pinia'

export const useContextMenuStore = defineStore('contextMenu', () => {
  const open = ref(false)
  const x = ref(0)
  const y = ref(0)
  const track = ref(null)

  function openTrackMenu(event, targetTrack) {
    if (!targetTrack) return
    event?.preventDefault?.()
    event?.stopPropagation?.()

    const menuW = 224
    const menuH = 264
    const vw = typeof window !== 'undefined' ? window.innerWidth : 1280
    const vh = typeof window !== 'undefined' ? window.innerHeight : 800

    const rawX = event?.clientX ?? vw / 2
    const rawY = event?.clientY ?? vh / 2

    x.value = Math.max(12, Math.min(rawX, vw - menuW - 12))
    y.value = Math.max(12, Math.min(rawY, vh - menuH - 12))
    track.value = targetTrack
    open.value = true
  }

  function close() {
    open.value = false
  }

  return {
    open,
    x,
    y,
    track,
    openTrackMenu,
    close,
  }
})
