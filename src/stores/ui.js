import { ref, watch } from 'vue'
import { defineStore } from 'pinia'

const SIDEBAR_KEY = 'aura.ui.sidebarCollapsed'
const DRAWER_OPEN_KEY = 'aura.ui.drawerOpen'
const DRAWER_TAB_KEY = 'aura.ui.drawerTab'

function readBool(key, fallback) {
  try {
    const val = window.localStorage.getItem(key)
    if (val === 'true') return true
    if (val === 'false') return false
  } catch {
    // Ignore storage issues
  }
  return fallback
}

function readString(key, fallback, allowed) {
  try {
    const val = window.localStorage.getItem(key)
    if (val && allowed.includes(val)) return val
  } catch {
    // Ignore storage issues
  }
  return fallback
}

export const useUiStore = defineStore('ui', () => {
  const sidebarCollapsed = ref(readBool(SIDEBAR_KEY, false))
  const drawerOpen = ref(readBool(DRAWER_OPEN_KEY, true))
  const drawerTab = ref(readString(DRAWER_TAB_KEY, 'queue', ['queue', 'now-playing', 'friends']))
  const expandedPlayerOpen = ref(false)
  const devicePopoverOpen = ref(false)
  const commandPaletteOpen = ref(false)
  const createPlaylistModalOpen = ref(false)
  const searchQuery = ref('')

  watch(sidebarCollapsed, val => {
    try {
      window.localStorage.setItem(SIDEBAR_KEY, String(val))
    } catch {}
  })

  watch(drawerOpen, val => {
    try {
      window.localStorage.setItem(DRAWER_OPEN_KEY, String(val))
    } catch {}
  })

  watch(drawerTab, val => {
    try {
      window.localStorage.setItem(DRAWER_TAB_KEY, val)
    } catch {}
  })

  function toggleSidebar() {
    sidebarCollapsed.value = !sidebarCollapsed.value
  }

  function openDrawer(tab) {
    if (tab) drawerTab.value = tab
    drawerOpen.value = true
  }

  function toggleDrawer(tab) {
    if (tab && drawerTab.value !== tab) {
      drawerTab.value = tab
      drawerOpen.value = true
      return
    }
    drawerOpen.value = !drawerOpen.value
  }

  function closeDrawer() {
    drawerOpen.value = false
  }

  function toggleExpandedPlayer(force) {
    expandedPlayerOpen.value = typeof force === 'boolean' ? force : !expandedPlayerOpen.value
  }

  function toggleDevicePopover(force) {
    devicePopoverOpen.value = typeof force === 'boolean' ? force : !devicePopoverOpen.value
  }

  function toggleCommandPalette(force) {
    commandPaletteOpen.value = typeof force === 'boolean' ? force : !commandPaletteOpen.value
  }

  function toggleCreatePlaylistModal(force) {
    createPlaylistModalOpen.value = typeof force === 'boolean' ? force : !createPlaylistModalOpen.value
  }

  return {
    sidebarCollapsed,
    drawerOpen,
    drawerTab,
    expandedPlayerOpen,
    devicePopoverOpen,
    commandPaletteOpen,
    createPlaylistModalOpen,
    searchQuery,
    toggleSidebar,
    openDrawer,
    toggleDrawer,
    closeDrawer,
    toggleExpandedPlayer,
    toggleDevicePopover,
    toggleCommandPalette,
    toggleCreatePlaylistModal,
  }
})
