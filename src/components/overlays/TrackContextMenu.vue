<script setup>
import { computed, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { onClickOutside, useEventListener } from '@vueuse/core'
import {
  ChevronRight,
  Disc3,
  Heart,
  ListMusic,
  ListPlus,
  Mic2,
  Pause,
  Play,
  Plus,
  Radio,
} from 'lucide-vue-next'
import { useContextMenuStore } from '@/stores/contextMenu'
import { useLibraryStore } from '@/stores/library'
import { usePlayerStore } from '@/stores/player'
import { useUiStore } from '@/stores/ui'

const router = useRouter()
const menu = useContextMenuStore()
const player = usePlayerStore()
const library = useLibraryStore()
const ui = useUiStore()

const menuRef = ref(null)
const showPlaylistPicker = ref(false)

watch(
  () => menu.open,
  val => {
    if (!val) showPlaylistPicker.value = false
  },
)

onClickOutside(menuRef, () => {
  if (menu.open) menu.close()
})

useEventListener(window, 'scroll', () => {
  if (menu.open) menu.close()
}, true)

const isCurrent = computed(() => Boolean(menu.track && player.currentTrackId === menu.track.id))
const isPlaying = computed(() => isCurrent.value && player.isPlaying)
const isLiked = computed(() => Boolean(menu.track && library.isTrackLiked(menu.track.id)))

const primaryArtist = computed(() => {
  const first = menu.track?.artists?.[0]
  return first?.artist || first || null
})

function runAndClose(fn) {
  fn()
  menu.close()
}
</script>

<template>
  <Teleport to="body">
    <Transition name="panel-fade">
      <div
        v-if="menu.open && menu.track"
        ref="menuRef"
        class="fixed z-50 w-60 origin-top-left rounded-2xl border border-stone bg-surface p-1.5 text-ink shadow-[0_22px_48px_-14px_rgba(11,45,40,0.3)]"
        :style="{ left: `${menu.x}px`, top: `${menu.y}px` }"
      >
        <div class="border-b border-stone/80 px-3 py-2">
          <p class="truncate text-[12.5px] font-bold text-ink">{{ menu.track.title }}</p>
        </div>

        <button
          type="button"
          class="mt-1 flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-[13px] font-medium hover:bg-parchment cursor-pointer"
          @click="runAndClose(() => isCurrent ? player.togglePlay() : player.playTrack(menu.track))"
        >
          <Pause v-if="isPlaying" class="h-4 w-4 text-coral" />
          <Play v-else class="h-4 w-4 text-coral" />
          <span>{{ isPlaying ? 'Pause' : 'Play now' }}</span>
        </button>

        <button
          type="button"
          class="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-[13px] font-medium hover:bg-parchment cursor-pointer"
          @click="runAndClose(() => player.addToQueue(menu.track))"
        >
          <ListPlus class="h-4 w-4 text-ink-muted" />
          <span>Add to Queue</span>
        </button>

        <button
          type="button"
          class="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-[13px] font-medium hover:bg-parchment cursor-pointer"
          @click="runAndClose(() => player.startTrackRadio(menu.track))"
        >
          <Radio class="h-4 w-4 text-emerald-800" />
          <span>Start Track Radio</span>
        </button>

        <button
          type="button"
          class="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-[13px] font-medium hover:bg-parchment cursor-pointer"
          @click="runAndClose(() => library.toggleLikeTrack(menu.track))"
        >
          <Heart class="h-4 w-4" :class="isLiked ? 'fill-coral text-coral' : 'text-ink-muted'" />
          <span>{{ isLiked ? 'Remove from Liked' : 'Save to Liked Songs' }}</span>
        </button>

        <!-- Add to Playlist Expandable Section -->
        <div>
          <button
            type="button"
            class="flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-[13px] font-medium hover:bg-parchment cursor-pointer"
            @click="showPlaylistPicker = !showPlaylistPicker"
          >
            <span class="flex items-center gap-2.5">
              <ListMusic class="h-4 w-4 text-ink-muted" />
              <span>Add to Playlist</span>
            </span>
            <ChevronRight
              class="h-3.5 w-3.5 text-ink-muted transition-transform duration-150"
              :class="showPlaylistPicker ? 'rotate-90' : ''"
            />
          </button>

          <div
            v-if="showPlaylistPicker"
            class="mt-1 max-h-40 space-y-0.5 overflow-y-auto rounded-xl border border-stone/70 bg-parchment/55 p-1"
          >
            <button
              type="button"
              class="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-[12px] font-semibold text-emerald-900 hover:bg-surface cursor-pointer"
              @click="runAndClose(() => ui.toggleCreatePlaylistModal(true))"
            >
              <Plus class="h-3.5 w-3.5" />
              <span>New Playlist</span>
            </button>

            <button
              v-for="pl in library.editablePlaylists"
              :key="pl.id"
              type="button"
              class="flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-[12px] font-medium text-ink hover:bg-surface cursor-pointer"
              @click="runAndClose(() => library.addTrackToPlaylist(pl.id, menu.track))"
            >
              <span class="truncate">{{ pl.name }}</span>
              <span class="ml-2 font-mono text-[10px] text-ink-muted tabular-nums">{{ pl.trackCount }}</span>
            </button>

            <p
              v-if="library.editablePlaylists.length === 0"
              class="px-2.5 py-1.5 text-[11.5px] text-ink-muted"
            >
              No editable playlists yet.
            </p>
          </div>
        </div>

        <div class="my-1 border-t border-stone/70" />

        <button
          v-if="primaryArtist?.slug"
          type="button"
          class="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-[13px] font-medium hover:bg-parchment cursor-pointer"
          @click="runAndClose(() => router.push(`/artist/${primaryArtist.slug}`))"
        >
          <Mic2 class="h-4 w-4 text-ink-muted" />
          <span>Go to Artist</span>
        </button>

        <button
          v-if="menu.track.album?.id"
          type="button"
          class="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-[13px] font-medium hover:bg-parchment cursor-pointer"
          @click="runAndClose(() => router.push(`/album/${menu.track.album.id}`))"
        >
          <Disc3 class="h-4 w-4 text-ink-muted" />
          <span>Go to Album</span>
        </button>
      </div>
    </Transition>
  </Teleport>
</template>
