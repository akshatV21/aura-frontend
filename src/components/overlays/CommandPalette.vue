<script setup>
import { computed, nextTick, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { ArrowRight, Compass, Disc3, Home, Library, Mic2, Play, Search, Settings, Shield, Sparkles } from 'lucide-vue-next'
import { catalogApi } from '@/api/endpoints/catalog'
import AuraImage from '@/components/media/AuraImage.vue'
import AuraSpinner from '@/components/ui/AuraSpinner.vue'
import { useAuthStore } from '@/stores/auth'
import { usePlayerStore } from '@/stores/player'
import { useUiStore } from '@/stores/ui'
import { formatArtists } from '@/utils/format'

const router = useRouter()
const auth = useAuthStore()
const player = usePlayerStore()
const ui = useUiStore()

const inputRef = ref(null)
const query = ref('')
const loading = ref(false)
const results = ref({ tracks: [], artists: [], albums: [], playlists: [] })

let debounceTimer = null
let activeController = null

const quickLinks = computed(() => {
  const links = [
    { label: 'Home', to: '/', icon: Home, hint: 'Feed & Daily Mix' },
    { label: 'Explore', to: '/explore', icon: Compass, hint: 'Genres & Charts' },
    { label: 'Search', to: '/search', icon: Search, hint: 'Full Catalog' },
    { label: 'Library', to: '/library', icon: Library, hint: 'Saved & Playlists' },
    { label: 'Settings', to: '/settings', icon: Settings, hint: 'Profile & Sessions' },
  ]
  if (auth.isUploader) {
    links.push({ label: 'Creator Studio', to: '/studio', icon: Sparkles, hint: 'Uploads & Drafts' })
  }
  if (auth.isAdmin) {
    links.push({ label: 'Admin Console', to: '/admin', icon: Shield, hint: 'Genres & Users' })
  }
  return links
})

const hasResults = computed(() => {
  const r = results.value
  return r.tracks.length > 0 || r.artists.length > 0 || r.albums.length > 0
})

watch(
  () => ui.commandPaletteOpen,
  async open => {
    if (open) {
      query.value = ''
      results.value = { tracks: [], artists: [], albums: [], playlists: [] }
      await nextTick()
      inputRef.value?.focus()
    } else if (activeController) {
      activeController.abort()
      activeController = null
    }
  },
)

watch(query, val => {
  if (debounceTimer) clearTimeout(debounceTimer)
  const trimmed = val.trim()

  if (!trimmed) {
    if (activeController) activeController.abort()
    loading.value = false
    results.value = { tracks: [], artists: [], albums: [], playlists: [] }
    return
  }

  loading.value = true
  debounceTimer = setTimeout(async () => {
    if (activeController) activeController.abort()
    activeController = new AbortController()

    try {
      const data = await catalogApi.search({
        q: trimmed,
        type: 'all',
        limit: 4,
        signal: activeController.signal,
        silent: true,
      })
      results.value = {
        tracks: data?.tracks || [],
        artists: data?.artists || [],
        albums: data?.albums || [],
        playlists: data?.playlists || [],
      }
    } catch (err) {
      if (err?.name !== 'AbortError') {
        results.value = { tracks: [], artists: [], albums: [], playlists: [] }
      }
    } finally {
      loading.value = false
    }
  }, 200)
})

function close() {
  ui.toggleCommandPalette(false)
}

function goTo(path) {
  close()
  router.push(path)
}

function playAndClose(track) {
  close()
  player.playTrack(track)
}

function submitFullSearch() {
  const q = query.value.trim()
  close()
  ui.searchQuery = q
  router.push(q ? { path: '/search', query: { q } } : '/search')
}
</script>

<template>
  <Teleport to="body">
    <Transition name="fade">
      <div
        v-if="ui.commandPaletteOpen"
        class="fixed inset-0 z-50 flex items-start justify-center bg-ink/35 px-4 pt-[12vh] backdrop-blur-xs"
        @click.self="close"
      >
        <div class="w-full max-w-[600px] overflow-hidden rounded-[26px] border border-stone bg-surface shadow-[0_30px_70px_-18px_rgba(11,45,40,0.4)]">
          <!-- Input Bar -->
          <form class="flex h-15 items-center gap-3 border-b border-stone px-5" @submit.prevent="submitFullSearch">
            <Search class="h-4.5 w-4.5 shrink-0 text-ink-muted" />
            <input
              ref="inputRef"
              v-model="query"
              type="text"
              placeholder="Jump to a track, album, artist, or page..."
              class="h-full flex-1 bg-transparent text-[15px] text-ink placeholder:text-taupe/75 focus:outline-none"
            >
            <AuraSpinner v-if="loading" size="sm" />
            <kbd class="rounded-md border border-stone bg-parchment/80 px-2 py-0.5 font-mono text-[10.5px] text-taupe">
              ESC
            </kbd>
          </form>

          <!-- Body -->
          <div class="max-h-[420px] overflow-y-auto p-3 aura-scroll-stable">
            <!-- Empty Query: Quick Navigation -->
            <div v-if="!query.trim()" class="space-y-1">
              <p class="aura-eyebrow px-3 py-1.5 text-taupe">Quick Jump</p>
              <button
                v-for="item in quickLinks"
                :key="item.to"
                type="button"
                class="flex w-full items-center justify-between rounded-2xl px-3 py-2.5 text-left transition-colors hover:bg-parchment/75 cursor-pointer"
                @click="goTo(item.to)"
              >
                <div class="flex items-center gap-3">
                  <div class="flex h-8 w-8 items-center justify-center rounded-xl bg-parchment text-emerald-900">
                    <component :is="item.icon" class="h-4 w-4" />
                  </div>
                  <span class="text-[13.5px] font-semibold text-ink">{{ item.label }}</span>
                </div>
                <span class="text-[12px] text-ink-muted">{{ item.hint }}</span>
              </button>
            </div>

            <!-- Live Search Results -->
            <div v-else-if="hasResults" class="space-y-4">
              <div v-if="results.tracks.length > 0">
                <p class="aura-eyebrow px-3 pb-1 text-taupe">Tracks</p>
                <button
                  v-for="track in results.tracks"
                  :key="track.id"
                  type="button"
                  class="group flex w-full items-center justify-between gap-3 rounded-2xl px-3 py-2 text-left transition-colors hover:bg-parchment/75 cursor-pointer"
                  @click="playAndClose(track)"
                >
                  <div class="flex min-w-0 items-center gap-3">
                    <div class="h-9 w-9 shrink-0">
                      <AuraImage :src="track.album?.cover || ''" size="sm" rounded="rounded-lg" :alt="track.title" />
                    </div>
                    <div class="min-w-0">
                      <p class="truncate text-[13.5px] font-semibold text-ink">{{ track.title }}</p>
                      <p class="truncate text-[12px] text-ink-muted">{{ formatArtists(track) }}</p>
                    </div>
                  </div>
                  <Play class="h-4 w-4 shrink-0 text-coral opacity-0 transition-opacity group-hover:opacity-100" />
                </button>
              </div>

              <div v-if="results.artists.length > 0">
                <p class="aura-eyebrow px-3 pb-1 text-taupe">Artists</p>
                <button
                  v-for="artist in results.artists"
                  :key="artist.id"
                  type="button"
                  class="flex w-full items-center gap-3 rounded-2xl px-3 py-2 text-left transition-colors hover:bg-parchment/75 cursor-pointer"
                  @click="goTo(`/artist/${artist.slug}`)"
                >
                  <div class="h-9 w-9 shrink-0">
                    <AuraImage :src="artist.avatar || ''" size="sm" rounded="rounded-full" :alt="artist.name">
                      <template #fallback>
                        <Mic2 class="h-4 w-4 text-emerald-800/70" />
                      </template>
                    </AuraImage>
                  </div>
                  <span class="truncate text-[13.5px] font-semibold text-ink">{{ artist.name }}</span>
                </button>
              </div>

              <div v-if="results.albums.length > 0">
                <p class="aura-eyebrow px-3 pb-1 text-taupe">Albums</p>
                <button
                  v-for="album in results.albums"
                  :key="album.id"
                  type="button"
                  class="flex w-full items-center gap-3 rounded-2xl px-3 py-2 text-left transition-colors hover:bg-parchment/75 cursor-pointer"
                  @click="goTo(`/album/${album.id}`)"
                >
                  <div class="h-9 w-9 shrink-0">
                    <AuraImage :src="album.cover || ''" size="sm" rounded="rounded-lg" :alt="album.title">
                      <template #fallback>
                        <Disc3 class="h-4 w-4 text-emerald-800/70" />
                      </template>
                    </AuraImage>
                  </div>
                  <div class="min-w-0">
                    <p class="truncate text-[13.5px] font-semibold text-ink">{{ album.title }}</p>
                    <p class="truncate text-[12px] text-ink-muted">{{ album.artist?.name }}</p>
                  </div>
                </button>
              </div>

              <button
                type="button"
                class="flex w-full items-center justify-between rounded-2xl bg-parchment/70 px-4 py-2.5 text-[13px] font-semibold text-emerald-900 transition-colors hover:bg-mint-soft/80 cursor-pointer"
                @click="submitFullSearch"
              >
                <span>View all results for "{{ query.trim() }}"</span>
                <ArrowRight class="h-4 w-4" />
              </button>
            </div>

            <div v-else-if="!loading" class="py-10 text-center text-[13px] text-ink-muted">
              No matches found for "{{ query.trim() }}".
            </div>
          </div>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>
