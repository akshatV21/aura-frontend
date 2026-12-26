<script setup>
import { onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { activityApi } from '@/api/endpoints/activity'
import { catalogApi } from '@/api/endpoints/catalog'
import MediaCard from '@/components/media/MediaCard.vue'
import TrackRow from '@/components/media/TrackRow.vue'
import AuraButton from '@/components/ui/AuraButton.vue'
import SkeletonGrid from '@/components/ui/SkeletonGrid.vue'
import SkeletonTrackList from '@/components/ui/SkeletonTrackList.vue'
import { usePlayerStore } from '@/stores/player'

const route = useRoute()
const router = useRouter()
const player = usePlayerStore()

const genres = ref([])
const activeGenre = ref(typeof route.query.genre === 'string' ? route.query.genre : 'all')
const activeType = ref('') // '' | 'album' | 'ep' | 'single' | 'compilation'

const albums = ref([])
const nextCursor = ref(null)
const albumsLoading = ref(true)
const loadingMore = ref(false)

const trendingDays = ref(7)
const trendingTracks = ref([])
const trendingLoading = ref(true)

async function loadCatalog(reset = true) {
  if (reset) {
    albumsLoading.value = true
    albums.value = []
    nextCursor.value = null
  } else {
    loadingMore.value = true
  }

  try {
    const cursor = reset ? undefined : nextCursor.value
    const res = activeGenre.value === 'all'
      ? await catalogApi.getNewReleases({ limit: 15, type: activeType.value || undefined, cursor, silent: true })
      : await catalogApi.getGenreAlbums(activeGenre.value, { limit: 15, cursor, silent: true })

    const incoming = res?.albums || []
    albums.value = reset ? incoming : [...albums.value, ...incoming]
    nextCursor.value = res?.cursor || null
  } catch {
    if (reset) albums.value = []
  } finally {
    albumsLoading.value = false
    loadingMore.value = false
  }
}

async function loadTrending(days) {
  trendingDays.value = days
  trendingLoading.value = true
  try {
    const res = await activityApi.getTrending({ days, limit: 15, silent: true })
    trendingTracks.value = (res?.tracks || []).map(item => item.track).filter(Boolean)
  } catch {
    trendingTracks.value = []
  } finally {
    trendingLoading.value = false
  }
}

function selectGenre(slug) {
  activeGenre.value = slug
  router.replace(slug === 'all' ? '/explore' : { path: '/explore', query: { genre: slug } })
  loadCatalog(true)
}

function selectAlbumType(typeVal) {
  activeType.value = typeVal
  loadCatalog(true)
}

async function playAlbumCard(album) {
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
  () => route.query.genre,
  val => {
    const slug = typeof val === 'string' && val ? val : 'all'
    if (slug !== activeGenre.value) {
      activeGenre.value = slug
      loadCatalog(true)
    }
  },
)

onMounted(async () => {
  const [genreRes] = await Promise.all([
    catalogApi.getGenres({ silent: true }).catch(() => ({ genres: [] })),
    loadCatalog(true),
    loadTrending(trendingDays.value),
  ])
  genres.value = genreRes?.genres || []
})
</script>

<template>
  <div class="mx-auto max-w-[1220px] space-y-9 pb-10">
    <!-- Header -->
    <div>
      <p class="aura-eyebrow text-taupe">Catalog &amp; Charts</p>
      <h1 class="mt-1.5 text-[32px] font-bold tracking-[-0.03em] text-ink">
        Explore Aura
      </h1>
    </div>

    <!-- Genre Filter Pills -->
    <div class="space-y-4">
      <div class="flex flex-wrap items-center gap-2">
        <button
          type="button"
          class="rounded-full px-4 py-2 text-[13px] font-semibold transition-all cursor-pointer"
          :class="
            activeGenre === 'all'
              ? 'bg-emerald-900 text-ivory shadow-xs'
              : 'border border-stone bg-surface text-ink-muted hover:text-ink'
          "
          @click="selectGenre('all')"
        >
          All Releases
        </button>

        <button
          v-for="genre in genres"
          :key="genre.id"
          type="button"
          class="rounded-full px-4 py-2 text-[13px] font-semibold transition-all cursor-pointer"
          :class="
            activeGenre === genre.slug
              ? 'bg-emerald-900 text-ivory shadow-xs'
              : 'border border-stone bg-surface text-ink-muted hover:text-ink'
          "
          @click="selectGenre(genre.slug)"
        >
          {{ genre.name }}
        </button>
      </div>

      <!-- Album Type Sub-Filter (for All Releases) -->
      <div v-if="activeGenre === 'all'" class="flex flex-wrap items-center gap-2">
        <button
          v-for="t in [
            { value: '', label: 'Everything' },
            { value: 'album', label: 'Albums' },
            { value: 'ep', label: 'EPs' },
            { value: 'single', label: 'Singles' },
            { value: 'compilation', label: 'Compilations' },
          ]"
          :key="t.value"
          type="button"
          class="rounded-full px-3 py-1 text-[12px] font-semibold transition-colors cursor-pointer"
          :class="
            activeType === t.value
              ? 'bg-mint-soft text-emerald-900'
              : 'bg-parchment/70 text-ink-muted hover:text-ink'
          "
          @click="selectAlbumType(t.value)"
        >
          {{ t.label }}
        </button>
      </div>

      <!-- Album Grid -->
      <SkeletonGrid v-if="albumsLoading" :count="10" />

      <div
        v-else-if="albums.length === 0"
        class="aura-card rounded-[24px] px-6 py-12 text-center text-[14px] text-ink-muted"
      >
        No published releases found for this filter yet.
      </div>

      <template v-else>
        <div class="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
          <MediaCard
            v-for="album in albums"
            :key="album.id"
            :title="album.title"
            :subtitle="album.artist?.name || 'Artist'"
            :image="album.cover || ''"
            :blurhash="album.blurhash || ''"
            :color="album.color || ''"
            :badge="album.type !== 'album' ? album.type : ''"
            kind="album"
            :to="`/album/${album.id}`"
            @play="playAlbumCard(album)"
          />
        </div>

        <div v-if="nextCursor" class="flex justify-center pt-2">
          <AuraButton variant="secondary" size="md" :loading="loadingMore" @click="loadCatalog(false)">
            Load more releases
          </AuraButton>
        </div>
      </template>
    </div>

    <!-- Trending Charts -->
    <section class="space-y-4">
      <div class="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p class="aura-eyebrow text-taupe">Global Pulse</p>
          <h2 class="mt-1 text-[21px] font-bold tracking-[-0.02em] text-ink">Top Trending Tracks</h2>
        </div>

        <div class="inline-flex rounded-full border border-stone bg-parchment/75 p-1">
          <button
            v-for="opt in [
              { days: 1, label: '24h' },
              { days: 7, label: '7 Days' },
              { days: 30, label: '30 Days' },
            ]"
            :key="opt.days"
            type="button"
            class="rounded-full px-3.5 py-1 text-[12px] font-semibold transition-colors cursor-pointer"
            :class="
              trendingDays === opt.days
                ? 'bg-emerald-900 text-ivory'
                : 'text-ink-muted hover:text-ink'
            "
            @click="loadTrending(opt.days)"
          >
            {{ opt.label }}
          </button>
        </div>
      </div>

      <div class="aura-card rounded-[24px] p-3">
        <SkeletonTrackList v-if="trendingLoading" :count="5" />
        <div
          v-else-if="trendingTracks.length === 0"
          class="py-10 text-center text-[13.5px] text-ink-muted"
        >
          No chart activity recorded yet.
        </div>
        <div v-else class="space-y-0.5">
          <TrackRow
            v-for="(track, idx) in trendingTracks"
            :key="track.id"
            :track="track"
            :index="idx + 1"
            :show-plays="true"
            @play="player.playTrack(track, { queue: trendingTracks.slice(idx + 1).map(t => t.id) })"
          />
        </div>
      </div>
    </section>
  </div>
</template>
