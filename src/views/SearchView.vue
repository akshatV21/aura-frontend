<script setup>
import { computed, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { Disc3, Mic2, Play, Search } from 'lucide-vue-next'
import { catalogApi } from '@/api/endpoints/catalog'
import AuraImage from '@/components/media/AuraImage.vue'
import MediaCard from '@/components/media/MediaCard.vue'
import TrackRow from '@/components/media/TrackRow.vue'
import AuraButton from '@/components/ui/AuraButton.vue'
import AuraSpinner from '@/components/ui/AuraSpinner.vue'
import SkeletonGrid from '@/components/ui/SkeletonGrid.vue'
import SkeletonTrackList from '@/components/ui/SkeletonTrackList.vue'
import { usePlayerStore } from '@/stores/player'
import { useUiStore } from '@/stores/ui'
import { formatArtists } from '@/utils/format'

const route = useRoute()
const router = useRouter()
const player = usePlayerStore()
const ui = useUiStore()

const activeTab = ref('all') // 'all' | 'tracks' | 'albums' | 'artists' | 'playlists'
const loading = ref(false)
const loadingMore = ref(false)
const genres = ref([])

const results = ref({
  tracks: [],
  albums: [],
  artists: [],
  playlists: [],
})
const nextOffset = ref(null)

let debounceTimer = null
let activeController = null

const queryText = computed(() => {
  const fromRoute = typeof route.query.q === 'string' ? route.query.q : ''
  return (ui.searchQuery || fromRoute).trim()
})

const topResult = computed(() => {
  if (results.value.artists.length > 0) {
    return { kind: 'artist', item: results.value.artists[0] }
  }
  if (results.value.albums.length > 0) {
    return { kind: 'album', item: results.value.albums[0] }
  }
  if (results.value.tracks.length > 0) {
    return { kind: 'track', item: results.value.tracks[0] }
  }
  return null
})

const hasAnyResult = computed(() => {
  const r = results.value
  return r.tracks.length > 0 || r.albums.length > 0 || r.artists.length > 0 || r.playlists.length > 0
})

async function runSearch(reset = true) {
  const q = queryText.value
  if (!q) {
    results.value = { tracks: [], albums: [], artists: [], playlists: [] }
    nextOffset.value = null
    loading.value = false
    return
  }

  if (reset) {
    loading.value = true
    nextOffset.value = null
  } else {
    loadingMore.value = true
  }

  if (activeController) activeController.abort()
  activeController = new AbortController()

  try {
    const offset = reset ? 0 : (nextOffset.value ?? 0)
    const limit = activeTab.value === 'all' ? 5 : 20
    const data = await catalogApi.search({
      q,
      type: activeTab.value,
      limit,
      offset,
      signal: activeController.signal,
      silent: true,
    })

    if (activeTab.value === 'all') {
      results.value = {
        tracks: data?.tracks || [],
        albums: data?.albums || [],
        artists: data?.artists || [],
        playlists: data?.playlists || [],
      }
      nextOffset.value = null
    } else {
      const key = activeTab.value
      const incoming = data?.[key] || []
      results.value = {
        tracks: key === 'tracks' ? (reset ? incoming : [...results.value.tracks, ...incoming]) : [],
        albums: key === 'albums' ? (reset ? incoming : [...results.value.albums, ...incoming]) : [],
        artists: key === 'artists' ? (reset ? incoming : [...results.value.artists, ...incoming]) : [],
        playlists: key === 'playlists' ? (reset ? incoming : [...results.value.playlists, ...incoming]) : [],
      }
      nextOffset.value = data?.nextOffset ?? null
    }
  } catch (err) {
    if (err?.name !== 'AbortError' && reset) {
      results.value = { tracks: [], albums: [], artists: [], playlists: [] }
    }
  } finally {
    loading.value = false
    loadingMore.value = false
  }
}

function scheduleSearch() {
  if (debounceTimer) clearTimeout(debounceTimer)
  if (!queryText.value) {
    runSearch(true)
    return
  }
  loading.value = true
  debounceTimer = setTimeout(() => {
    runSearch(true)
  }, 220)
}

function switchTab(tab) {
  activeTab.value = tab
  if (queryText.value) {
    runSearch(true)
  }
}

async function playAlbum(album) {
  try {
    const res = await catalogApi.getAlbum(album.id, { silent: true })
    const tracks = (res?.album?.tracks || []).filter(t => t.status === 'ready')
    if (!tracks.length) return
    player.playTrack({ ...tracks[0], album: res.album }, {
      contextType: 'album',
      contextId: album.id,
      queue: tracks.slice(1).map(t => t.id),
    })
  } catch {}
}

watch(
  () => route.query.q,
  val => {
    const q = typeof val === 'string' ? val : ''
    if (q !== ui.searchQuery) {
      ui.searchQuery = q
    }
    scheduleSearch()
  },
  { immediate: true },
)

watch(
  () => ui.searchQuery,
  () => {
    scheduleSearch()
  },
)

onMounted(async () => {
  try {
    const res = await catalogApi.getGenres({ silent: true })
    genres.value = res?.genres || []
  } catch {}
})
</script>

<template>
  <div class="mx-auto max-w-[1220px] space-y-7 pb-10">
    <!-- Header + Filter Pills -->
    <div class="flex flex-wrap items-end justify-between gap-4">
      <div>
        <p class="aura-eyebrow text-taupe">Full-Text Search</p>
        <h1 class="mt-1 text-[30px] font-bold tracking-[-0.03em] text-ink">
          {{ queryText ? `Results for "${queryText}"` : 'Search Aura' }}
        </h1>
      </div>

      <div v-if="queryText" class="flex flex-wrap items-center gap-1.5">
        <button
          v-for="tab in [
            { id: 'all', label: 'All' },
            { id: 'tracks', label: 'Tracks' },
            { id: 'albums', label: 'Albums' },
            { id: 'artists', label: 'Artists' },
            { id: 'playlists', label: 'Playlists' },
          ]"
          :key="tab.id"
          type="button"
          class="rounded-full px-3.5 py-1.5 text-[12.5px] font-semibold transition-colors cursor-pointer"
          :class="
            activeTab === tab.id
              ? 'bg-emerald-900 text-ivory'
              : 'border border-stone bg-surface text-ink-muted hover:text-ink'
          "
          @click="switchTab(tab.id)"
        >
          {{ tab.label }}
        </button>
      </div>
    </div>

    <!-- Empty Query: Genre Browse Cards -->
    <div v-if="!queryText" class="space-y-4">
      <p class="text-[14px] text-ink-muted">
        Start typing in the search bar above or pick a genre to explore.
      </p>
      <div class="grid grid-cols-2 gap-3.5 sm:grid-cols-3 lg:grid-cols-4">
        <button
          v-for="(genre, idx) in genres"
          :key="genre.id"
          type="button"
          class="aura-card group relative overflow-hidden rounded-[22px] p-5 text-left transition-all hover:-translate-y-0.5 hover:border-emerald-800/40 cursor-pointer"
          @click="router.push({ path: '/explore', query: { genre: genre.slug } })"
        >
          <span
            class="inline-block h-2.5 w-8 rounded-full"
            :class="[
              idx % 4 === 0 ? 'bg-coral' : '',
              idx % 4 === 1 ? 'bg-mint' : '',
              idx % 4 === 2 ? 'bg-ochre' : '',
              idx % 4 === 3 ? 'bg-emerald-800' : '',
            ]"
          />
          <p class="mt-3 text-[17px] font-bold tracking-tight text-ink">
            {{ genre.name }}
          </p>
          <p class="mt-0.5 font-mono text-[11px] uppercase tracking-wider text-taupe">
            /{{ genre.slug }}
          </p>
        </button>
      </div>
    </div>

    <!-- Loading -->
    <div v-else-if="loading" class="space-y-6">
      <SkeletonTrackList :count="5" />
      <SkeletonGrid :count="5" />
    </div>

    <!-- No Matches -->
    <div
      v-else-if="!hasAnyResult"
      class="aura-card flex flex-col items-center rounded-[26px] px-6 py-14 text-center"
    >
      <Search class="h-8 w-8 text-taupe" />
      <p class="mt-3 text-[17px] font-bold text-ink">No results for "{{ queryText }}"</p>
      <p class="mt-1 text-[13.5px] text-ink-muted">
        Try a different track title, artist name, or album.
      </p>
    </div>

    <!-- ALL Tab Layout -->
    <div v-else-if="activeTab === 'all'" class="space-y-8">
      <div class="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <!-- Top Result -->
        <div v-if="topResult" class="lg:col-span-4">
          <p class="aura-eyebrow mb-3 text-taupe">Top Result</p>
          <div
            class="aura-emerald-hero group relative flex h-[252px] flex-col justify-between rounded-[26px] p-6 text-ivory cursor-pointer"
            @click="
              topResult.kind === 'artist'
                ? router.push(`/artist/${topResult.item.slug}`)
                : topResult.kind === 'album'
                  ? router.push(`/album/${topResult.item.id}`)
                  : player.playTrack(topResult.item)
            "
          >
            <div class="h-20 w-20">
              <AuraImage
                :src="topResult.kind === 'artist' ? (topResult.item.avatar || '') : topResult.kind === 'album' ? (topResult.item.cover || '') : (topResult.item.album?.cover || '')"
                size="md"
                :rounded="topResult.kind === 'artist' ? 'rounded-full' : 'rounded-2xl'"
                :alt="topResult.item.name || topResult.item.title"
              >
                <template #fallback>
                  <Mic2 v-if="topResult.kind === 'artist'" class="h-7 w-7 text-emerald-900" />
                  <Disc3 v-else class="h-7 w-7 text-emerald-900" />
                </template>
              </AuraImage>
            </div>

            <div>
              <span class="rounded-full bg-white/12 px-2.5 py-0.5 font-mono text-[10px] font-semibold tracking-wider text-mint uppercase">
                {{ topResult.kind }}
              </span>
              <h3 class="mt-2 truncate text-[24px] font-bold tracking-tight text-ivory">
                {{ topResult.item.name || topResult.item.title }}
              </h3>
              <p v-if="topResult.kind === 'track'" class="truncate text-[13px] text-sage">
                {{ formatArtists(topResult.item) }}
              </p>
              <p v-else-if="topResult.kind === 'album'" class="truncate text-[13px] text-sage">
                {{ topResult.item.artist?.name }}
              </p>
            </div>

            <button
              v-if="topResult.kind !== 'artist'"
              type="button"
              class="absolute right-6 bottom-6 flex h-12 w-12 items-center justify-center rounded-full bg-coral text-white shadow-lg transition-colors hover:bg-coral-hover cursor-pointer"
              @click.stop="topResult.kind === 'track' ? player.playTrack(topResult.item) : playAlbum(topResult.item)"
            >
              <Play class="ml-0.5 h-5 w-5 fill-current" />
            </button>
          </div>
        </div>

        <!-- Top Tracks -->
        <div v-if="results.tracks.length > 0" :class="topResult ? 'lg:col-span-8' : 'lg:col-span-12'">
          <p class="aura-eyebrow mb-3 text-taupe">Tracks</p>
          <div class="aura-card rounded-[24px] p-2.5">
            <TrackRow
              v-for="(track, idx) in results.tracks"
              :key="track.id"
              :track="track"
              :index="idx + 1"
              :show-album="false"
              @play="player.playTrack(track)"
            />
          </div>
        </div>
      </div>

      <!-- Artists -->
      <section v-if="results.artists.length > 0" class="space-y-3">
        <p class="aura-eyebrow text-taupe">Artists</p>
        <div class="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
          <MediaCard
            v-for="artist in results.artists"
            :key="artist.id"
            :title="artist.name"
            subtitle="Artist"
            :image="artist.avatar || ''"
            :blurhash="artist.blurhash || ''"
            :color="artist.color || ''"
            kind="artist"
            :playable="false"
            :to="`/artist/${artist.slug}`"
          />
        </div>
      </section>

      <!-- Albums -->
      <section v-if="results.albums.length > 0" class="space-y-3">
        <p class="aura-eyebrow text-taupe">Albums</p>
        <div class="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
          <MediaCard
            v-for="album in results.albums"
            :key="album.id"
            :title="album.title"
            :subtitle="album.artist?.name || 'Album'"
            :image="album.cover || ''"
            :blurhash="album.blurhash || ''"
            :color="album.color || ''"
            kind="album"
            :to="`/album/${album.id}`"
            @play="playAlbum(album)"
          />
        </div>
      </section>

      <!-- Playlists -->
      <section v-if="results.playlists.length > 0" class="space-y-3">
        <p class="aura-eyebrow text-taupe">Playlists</p>
        <div class="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
          <MediaCard
            v-for="pl in results.playlists"
            :key="pl.id"
            :title="pl.name"
            :subtitle="`By ${pl.owner?.displayName || pl.owner?.username || 'Listener'}`"
            :image="pl.cover || ''"
            :blurhash="pl.blurhash || ''"
            :color="pl.color || ''"
            kind="playlist"
            :playable="false"
            :to="`/playlist/${pl.id}`"
          />
        </div>
      </section>
    </div>

    <!-- Single Category Tab Layout -->
    <div v-else class="space-y-6">
      <div v-if="activeTab === 'tracks'" class="aura-card rounded-[24px] p-3">
        <TrackRow
          v-for="(track, idx) in results.tracks"
          :key="track.id"
          :track="track"
          :index="idx + 1"
          :show-plays="true"
          @play="player.playTrack(track, { queue: results.tracks.slice(idx + 1).map(t => t.id) })"
        />
      </div>

      <div v-else-if="activeTab === 'albums'" class="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
        <MediaCard
          v-for="album in results.albums"
          :key="album.id"
          :title="album.title"
          :subtitle="album.artist?.name || 'Album'"
          :image="album.cover || ''"
          :blurhash="album.blurhash || ''"
          :color="album.color || ''"
          kind="album"
          :to="`/album/${album.id}`"
          @play="playAlbum(album)"
        />
      </div>

      <div v-else-if="activeTab === 'artists'" class="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
        <MediaCard
          v-for="artist in results.artists"
          :key="artist.id"
          :title="artist.name"
          subtitle="Artist"
          :image="artist.avatar || ''"
          :blurhash="artist.blurhash || ''"
          :color="artist.color || ''"
          kind="artist"
          :playable="false"
          :to="`/artist/${artist.slug}`"
        />
      </div>

      <div v-else-if="activeTab === 'playlists'" class="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
        <MediaCard
          v-for="pl in results.playlists"
          :key="pl.id"
          :title="pl.name"
          :subtitle="`By ${pl.owner?.displayName || pl.owner?.username || 'Listener'}`"
          :image="pl.cover || ''"
          :blurhash="pl.blurhash || ''"
          :color="pl.color || ''"
          kind="playlist"
          :playable="false"
          :to="`/playlist/${pl.id}`"
        />
      </div>

      <div v-if="nextOffset !== null" class="flex justify-center">
        <AuraButton variant="secondary" size="md" :loading="loadingMore" @click="runSearch(false)">
          <AuraSpinner v-if="loadingMore" size="sm" />
          <span>Load more results</span>
        </AuraButton>
      </div>
    </div>
  </div>
</template>
