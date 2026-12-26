<script setup>
import { computed, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import CommandPalette from '@/components/overlays/CommandPalette.vue'
import PlaylistModal from '@/components/overlays/PlaylistModal.vue'
import TrackContextMenu from '@/components/overlays/TrackContextMenu.vue'
import { useKeyboardShortcuts } from '@/composables/useKeyboardShortcuts'
import { useMediaSession } from '@/composables/useMediaSession'
import { useLibraryStore } from '@/stores/library'
import { usePlayerStore } from '@/stores/player'
import { useRealtimeStore } from '@/stores/realtime'
import { useToastStore } from '@/stores/toast'
import { useUiStore } from '@/stores/ui'
import ContextDrawer from './ContextDrawer.vue'
import DevicePopover from './DevicePopover.vue'
import ExpandedPlayer from './ExpandedPlayer.vue'
import LeftSidebar from './LeftSidebar.vue'
import PlayerDock from './PlayerDock.vue'
import TopBar from './TopBar.vue'

const router = useRouter()
const topBarRef = ref(null)
const searchInputRef = computed(() => topBarRef.value?.searchInputRef || null)

const realtime = useRealtimeStore()
const library = useLibraryStore()
const player = usePlayerStore()
const ui = useUiStore()
const toast = useToastStore()

const creatingPlaylist = ref(false)

useKeyboardShortcuts(searchInputRef)
useMediaSession()

async function handleCreatePlaylist(payload) {
  creatingPlaylist.value = true
  try {
    const created = await library.createPlaylist(payload)
    ui.toggleCreatePlaylistModal(false)
    if (created?.id) {
      router.push(`/playlist/${created.id}`)
    }
  } catch (err) {
    toast.error(err?.message || 'Could not create playlist.')
  } finally {
    creatingPlaylist.value = false
  }
}

onMounted(() => {
  realtime.connect()
  library.fetchSidebar()
  player.hydrateInitialState()
})
</script>

<template>
  <div class="relative flex h-screen w-screen flex-col overflow-hidden bg-ivory">
    <div class="flex min-h-0 flex-1 overflow-hidden">
      <LeftSidebar />

      <div class="flex min-w-0 flex-1 flex-col overflow-hidden">
        <TopBar ref="topBarRef" />

        <main class="relative z-0 flex-1 overflow-y-auto px-7 py-6 aura-scroll-stable">
          <RouterView v-slot="{ Component, route }">
            <Transition name="page-fade" mode="out-in">
              <component :is="Component" :key="route.fullPath" />
            </Transition>
          </RouterView>
        </main>
      </div>

      <ContextDrawer />
    </div>

    <DevicePopover />
    <PlayerDock />
    <ExpandedPlayer />
    <TrackContextMenu />
    <CommandPalette />
    <PlaylistModal
      :open="ui.createPlaylistModalOpen"
      :saving="creatingPlaylist"
      @close="ui.toggleCreatePlaylistModal(false)"
      @submit="handleCreatePlaylist"
    />
  </div>
</template>
