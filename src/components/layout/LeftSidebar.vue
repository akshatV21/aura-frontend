<script setup>
import { computed, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import {
  ChevronLeft,
  Compass,
  Disc3,
  GripVertical,
  Heart,
  Home,
  Library,
  ListMusic,
  Mic2,
  Plus,
  Search,
  Shield,
  Sparkles,
} from 'lucide-vue-next'
import AuraImage from '@/components/media/AuraImage.vue'
import AuraSpinner from '@/components/ui/AuraSpinner.vue'
import { useAuthStore } from '@/stores/auth'
import { useLibraryStore } from '@/stores/library'
import { useUiStore } from '@/stores/ui'
import { formatReleaseType } from '@/utils/format'

const route = useRoute()
const router = useRouter()
const auth = useAuthStore()
const library = useLibraryStore()
const ui = useUiStore()

const primaryNav = computed(() => {
  const items = [
    { name: 'home', label: 'Home', to: '/', icon: Home },
    { name: 'explore', label: 'Explore', to: '/explore', icon: Compass },
    { name: 'search', label: 'Search', to: '/search', icon: Search },
    { name: 'library', label: 'Library', to: '/library', icon: Library },
  ]
  if (auth.isUploader) {
    items.push({ name: 'studio', label: 'Studio', to: '/studio', icon: Sparkles })
  }
  if (auth.isAdmin) {
    items.push({ name: 'admin', label: 'Admin', to: '/admin', icon: Shield })
  }
  return items
})

function isActive(item) {
  if (item.to === '/') return route.path === '/'
  return route.path.startsWith(item.to)
}

function itemTitle(entry) {
  if (entry.kind === 'album') return entry.item?.title || 'Untitled Album'
  return entry.item?.name || 'Untitled'
}

function itemSubtitle(entry) {
  if (entry.kind === 'playlist') {
    const owner = entry.item?.owner?.displayName || entry.item?.owner?.username || 'Playlist'
    return `Playlist · ${owner}`
  }
  if (entry.kind === 'album') {
    const artist = entry.item?.artist?.name || 'Artist'
    return `${formatReleaseType(entry.item?.type)} · ${artist}`
  }
  return 'Artist'
}

function itemImage(entry) {
  if (entry.kind === 'artist') return entry.item?.avatar || ''
  return entry.item?.cover || ''
}

const draggedIdx = ref(null)
const dropTargetIdx = ref(null)
let suppressClickUntil = 0

function onDragStart(idx, event) {
  draggedIdx.value = idx
  if (event?.dataTransfer) {
    event.dataTransfer.effectAllowed = 'move'
    event.dataTransfer.setData('text/plain', String(idx))
  }
}

function onDragOver(idx) {
  if (draggedIdx.value === null) return
  dropTargetIdx.value = idx
}

function onDrop(targetIdx) {
  const fromIdx = draggedIdx.value
  draggedIdx.value = null
  dropTargetIdx.value = null
  suppressClickUntil = Date.now() + 180
  if (fromIdx === null || fromIdx === targetIdx) return
  library.reorderSidebarItems(fromIdx, targetIdx)
}

function onDragEnd() {
  draggedIdx.value = null
  dropTargetIdx.value = null
  suppressClickUntil = Date.now() + 180
}

function handleLibraryClick(entry) {
  if (Date.now() < suppressClickUntil) return
  if (entry.kind === 'playlist' && entry.item?.id) router.push(`/playlist/${entry.item.id}`)
  else if (entry.kind === 'album' && entry.item?.id) router.push(`/album/${entry.item.id}`)
  else if (entry.kind === 'artist' && entry.item?.slug) router.push(`/artist/${entry.item.slug}`)
  else router.push('/library')
}
</script>

<template>
  <aside
    class="relative z-[35] h-full shrink-0 border-r border-stone bg-parchment/55 transition-[width] duration-220 ease-[cubic-bezier(0.22,1,0.36,1)] select-none"
    :class="ui.sidebarCollapsed ? 'w-[76px]' : 'w-[264px]'"
  >
    <!-- Floating Edge Collapse/Expand Handle (never shifts nav vertically) -->
    <button
      type="button"
      class="absolute top-5 -right-3 z-30 flex h-6 w-6 items-center justify-center rounded-full border border-stone bg-surface text-ink-muted shadow-xs transition-colors hover:border-taupe/60 hover:text-ink cursor-pointer"
      :aria-label="ui.sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'"
      :title="ui.sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'"
      @click="ui.toggleSidebar()"
    >
      <ChevronLeft
        class="h-3.5 w-3.5 transition-transform duration-220 ease-[cubic-bezier(0.22,1,0.36,1)]"
        :class="ui.sidebarCollapsed ? 'rotate-180' : ''"
      />
    </button>

    <div class="flex h-full w-full flex-col overflow-hidden">
      <!-- Fixed-Baseline Logo Header -->
      <div class="flex h-16 shrink-0 items-center border-b border-stone/70 overflow-hidden">
        <router-link
          to="/"
          class="flex h-full w-full items-center pl-[29px] focus:outline-none"
          title="Aura Home"
        >
          <span class="inline-flex items-center text-[16px] font-extrabold uppercase leading-none tracking-[0.26em] text-ink whitespace-nowrap">
            <span>A</span>
            <span
              class="transition-opacity duration-150"
              :class="ui.sidebarCollapsed ? 'opacity-0' : 'opacity-100'"
            >URA</span>
          </span>
        </router-link>
      </div>

      <!-- Primary Navigation (Fixed 52px Icon Column — Zero Horizontal/Vertical Hop) -->
      <nav class="space-y-1 py-4" aria-label="Main navigation">
        <router-link
          v-for="item in primaryNav"
          :key="item.name"
          :to="item.to"
          :title="ui.sidebarCollapsed ? item.label : undefined"
          class="mx-3 flex h-10 items-center overflow-hidden rounded-2xl text-[13.5px] font-semibold transition-colors duration-150"
          :class="
            isActive(item)
              ? 'bg-emerald-900 text-ivory shadow-[0_8px_18px_-8px_rgba(14,59,53,0.55)]'
              : 'text-ink-muted hover:bg-surface/80 hover:text-ink'
          "
        >
          <span class="flex h-10 w-[52px] shrink-0 items-center justify-center">
            <component :is="item.icon" class="h-4.5 w-4.5" />
          </span>
          <span
            class="truncate whitespace-nowrap pr-3 transition-opacity duration-150"
            :class="ui.sidebarCollapsed ? 'opacity-0 pointer-events-none' : 'opacity-100'"
          >
            {{ item.label }}
          </span>
        </router-link>
      </nav>

      <!-- Unified Library Feed -->
      <div class="flex min-h-0 flex-1 flex-col border-t border-stone/70 pt-2">
        <!-- Fixed-Height Library Header with Create Playlist '+' -->
        <div class="mx-3 flex h-11 shrink-0 items-center overflow-hidden">
          <div class="flex h-11 w-[52px] shrink-0 items-center justify-center">
            <button
              type="button"
              class="flex h-8 w-8 items-center justify-center rounded-xl text-ink-muted transition-colors hover:bg-surface/90 hover:text-ink cursor-pointer"
              title="Create playlist"
              aria-label="Create playlist"
              @click="ui.toggleCreatePlaylistModal(true)"
            >
              <Plus class="h-4.5 w-4.5" />
            </button>
          </div>

          <div
            class="flex min-w-0 flex-1 items-center justify-between pr-2 transition-opacity duration-150"
            :class="ui.sidebarCollapsed ? 'opacity-0 pointer-events-none' : 'opacity-100'"
          >
            <span class="aura-eyebrow whitespace-nowrap text-taupe">Your Library</span>
            <span class="font-mono text-[10.5px] text-ink-muted tabular-nums">
              {{ library.sidebarItems.length }}
            </span>
          </div>
        </div>

        <!-- Scrollable Library List (Fixed 52px Thumbnail Column) -->
        <div class="flex-1 overflow-x-hidden overflow-y-auto pb-4 space-y-0.5 aura-scroll-stable">
          <!-- Pinned Liked Songs -->
          <router-link
            to="/liked"
            :title="ui.sidebarCollapsed ? 'Liked Songs' : undefined"
            class="mx-3 flex h-13 items-center overflow-hidden rounded-2xl transition-colors hover:bg-surface/85"
            :class="route.path === '/liked' ? 'bg-surface shadow-xs' : ''"
          >
            <span class="flex h-13 w-[52px] shrink-0 items-center justify-center">
              <span class="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-coral to-tangerine text-white shadow-xs">
                <Heart class="h-4.5 w-4.5 fill-current" />
              </span>
            </span>
            <div
              class="min-w-0 flex-1 pr-3 transition-opacity duration-150"
              :class="ui.sidebarCollapsed ? 'opacity-0 pointer-events-none' : 'opacity-100'"
            >
              <p class="truncate text-[13px] font-semibold text-ink">Liked Songs</p>
              <p class="truncate text-[11.5px] text-ink-muted tabular-nums">
                {{ library.likedTracksCount }} {{ library.likedTracksCount === 1 ? 'track' : 'tracks' }}
              </p>
            </div>
          </router-link>

          <!-- Loading Spinner -->
          <div
            v-if="library.loading && !library.loaded"
            class="flex items-center justify-center py-6 text-ink-muted"
          >
            <AuraSpinner size="sm" />
          </div>

          <!-- Library Entries -->
          <button
            v-for="(entry, idx) in library.sidebarItems"
            :key="`${entry.kind}-${entry.item?.id}`"
            type="button"
            draggable="true"
            :title="ui.sidebarCollapsed ? itemTitle(entry) : undefined"
            class="group mx-3 flex h-13 w-[calc(100%-1.5rem)] items-center overflow-hidden rounded-2xl text-left transition-colors hover:bg-surface/85 cursor-pointer"
            :class="[
              draggedIdx === idx ? 'opacity-45' : '',
              dropTargetIdx === idx && draggedIdx !== idx ? 'ring-2 ring-coral/65' : '',
            ]"
            @dragstart="onDragStart(idx, $event)"
            @dragover.prevent="onDragOver(idx)"
            @drop.prevent="onDrop(idx)"
            @dragend="onDragEnd"
            @click="handleLibraryClick(entry)"
          >
            <span class="flex h-13 w-[52px] shrink-0 items-center justify-center">
              <span class="h-10 w-10 overflow-hidden">
                <AuraImage
                  :src="itemImage(entry)"
                  size="sm"
                  :fill="true"
                  :blurhash="entry.item?.blurhash || ''"
                  :dominant-color="entry.item?.color || ''"
                  :rounded="entry.kind === 'artist' ? 'rounded-full' : 'rounded-xl'"
                  :alt="itemTitle(entry)"
                >
                  <template #fallback>
                    <Mic2 v-if="entry.kind === 'artist'" class="h-4 w-4 text-emerald-800/70" />
                    <Disc3 v-else-if="entry.kind === 'album'" class="h-4 w-4 text-emerald-800/70" />
                    <ListMusic v-else class="h-4 w-4 text-emerald-800/70" />
                  </template>
                </AuraImage>
              </span>
            </span>

            <span
              class="min-w-0 flex-1 pr-2 transition-opacity duration-150"
              :class="ui.sidebarCollapsed ? 'opacity-0 pointer-events-none' : 'opacity-100'"
            >
              <span class="block truncate text-[13px] font-semibold text-ink">
                {{ itemTitle(entry) }}
              </span>
              <span class="block truncate text-[11.5px] text-ink-muted">
                {{ itemSubtitle(entry) }}
              </span>
            </span>

            <span
              v-if="!ui.sidebarCollapsed"
              class="shrink-0 pr-2.5 text-taupe/60 opacity-0 transition-opacity group-hover:opacity-100"
              aria-hidden="true"
            >
              <GripVertical class="h-3.5 w-3.5" />
            </span>
          </button>
        </div>
      </div>
    </div>
  </aside>
</template>
