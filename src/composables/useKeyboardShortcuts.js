import { useEventListener } from '@vueuse/core'
import { useContextMenuStore } from '@/stores/contextMenu'
import { usePlayerStore } from '@/stores/player'
import { useUiStore } from '@/stores/ui'

function isEditableTarget(target) {
  if (!target) return false
  const tag = target.tagName
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable
}

export function useKeyboardShortcuts(searchInputRef) {
  const player = usePlayerStore()
  const ui = useUiStore()
  const contextMenu = useContextMenuStore()

  useEventListener(window, 'keydown', event => {
    const key = event.key

    // Command Palette (Cmd/Ctrl + K)
    if ((event.metaKey || event.ctrlKey) && key.toLowerCase() === 'k') {
      event.preventDefault()
      ui.toggleCommandPalette()
      return
    }

    if (key === 'Escape') {
      if (ui.createPlaylistModalOpen) {
        ui.toggleCreatePlaylistModal(false)
        return
      }
      if (ui.commandPaletteOpen) {
        ui.toggleCommandPalette(false)
        return
      }
      if (contextMenu.open) {
        contextMenu.close()
        return
      }
      if (ui.expandedPlayerOpen) {
        ui.toggleExpandedPlayer(false)
        return
      }
      if (ui.devicePopoverOpen) {
        ui.toggleDevicePopover(false)
        return
      }
    }

    if (isEditableTarget(event.target)) return
    if (event.metaKey || event.ctrlKey || event.altKey) return

    if (key === '/') {
      event.preventDefault()
      searchInputRef?.value?.focus()
      return
    }

    switch (key) {
      case ' ':
        event.preventDefault()
        player.togglePlay()
        break
      case 'ArrowLeft':
        event.preventDefault()
        player.seek(player.positionMs - (event.shiftKey ? 15_000 : 5_000))
        break
      case 'ArrowRight':
        event.preventDefault()
        player.seek(player.positionMs + (event.shiftKey ? 15_000 : 5_000))
        break
      case 'ArrowUp':
        event.preventDefault()
        player.setVolume(player.volume + 5)
        break
      case 'ArrowDown':
        event.preventDefault()
        player.setVolume(player.volume - 5)
        break
      case 'm':
      case 'M':
        player.toggleMute()
        break
      case 's':
      case 'S':
        player.toggleShuffle()
        break
      case 'r':
      case 'R':
        player.cycleRepeat()
        break
      case 'q':
      case 'Q':
        ui.toggleDrawer('queue')
        break
    }
  })
}
