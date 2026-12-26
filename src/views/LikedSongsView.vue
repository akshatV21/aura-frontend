<script setup>
import { computed, onMounted, ref, watch } from 'vue'
import { Heart, Play, Search, Shuffle } from 'lucide-vue-next'
import { libraryApi } from '@/api/endpoints/library'
import TrackRow from '@/components/media/TrackRow.vue'
import AuraButton from '@/components/ui/AuraButton.vue'
import SkeletonTrackList from '@/components/ui/SkeletonTrackList.vue'
import { useLibraryStore } from '@/stores/library'
import { usePlayerStore } from '@/stores/player'
import { formatArtists } from '@/utils/format'

const library = useLibraryStore()
const player = usePlayerStore()

const loading = ref(true)
const loadingMore = ref(false)
const tracks = ref([])
const nextCursor = ref(null)
const filterText = ref('')

const filteredTracks = computed(() => {
  const q = filterText.value.trim().toLowerCase()
  if (!q) return tracks.value
  return tracks.value.filter(t => {
    const title = (t.title || '').toLowerCase()
    const artists = formatArtists(t).toLowerCase()
    const album = (t.album?.title || '').toLowerCase()
    return title.includes(q) || artists.includes(q) || album.includes(q)
  })
})

async function loadLiked(reset = true) {
  if (reset) {
    loading.value = true
    nextCursor.value = null
  } else {
    loadingMore.value = true
  }

  try {
    const res = await libraryApi.getLikedTracks({
      limit: 30,
      cursor: reset ? undefined : nextCursor.value,
      silent: true,
    })
    const incoming = (res?.tracks || []).map(row => row.track).filter(Boolean)
    for (const t of incoming) {
      library.setTrackLikedCache(t.id, true)
    }
    tracks.value = reset ? incoming : [...tracks.value, ...incoming]
    nextCursor.value = res?.cursor || null
  } catch {
    if (reset) tracks.value = []
  } finally {
    loading.value = false
    loadingMore.value = false
  }
}

// Optimistically drop unliked tracks from the Liked Songs list
watch(
  () => library.likedTrackIds,
  likedSet => {
    if (loading.value || tracks.value.length === 0) return
    tracks.value = tracks.value.filter(t => likedSet.has(t.id))
  },
)

function playFromIndex(idx = 0) {
  const list = filteredTracks.value
  if (!list.length) return
  player.playTrack(list[idx], {
    contextType: 'liked',
    contextId: 'liked',
    queue: list.slice(idx + 1).map(t => t.id),
  })
}

function playShuffled() {
  const list = [...filteredTracks.value].sort(() => Math.random() - 0.5)
  if (!list.length) return
  player.playTrack(list[0], {
    contextType: 'liked',
    contextId: 'liked',
    queue: list.slice(1).map(t => t.id),
  })
}

onMounted(() => {
  loadLiked(true)
})
</script>

<template>
  <div class="mx-auto max-w-[1160px] space-y-7 pb-10">
    <!-- Hero -->
    <section class="aura-emerald-hero relative overflow-hidden rounded-[28px] p-7 text-ivory lg:p-9">
      <div class="flex flex-col gap-6 sm:flex-row sm:items-end">
        <div class="flex h-44 w-44 shrink-0 items-center justify-center rounded-[24px] bg-gradient-to-br from-coral via-tangerine to-ochre text-white shadow-2xl">
          <Heart class="h-18 w-18 fill-current" />
        </div>

        <div class="min-w-0 flex-1 space-y-3">
          <span class="aura-eyebrow text-mint">Personal Collection</span>
          <h1 class="text-[36px] font-bold leading-none tracking-[-0.03em] text-ivory lg:text-[44px]">
            Liked Songs
          </h1>
          <p class="text-[14px] text-sage tabular-nums">
            {{ library.likedTracksCount }} {{ library.likedTracksCount === 1 ? 'track' : 'tracks' }}
          </p>

          <div class="flex flex-wrap items-center gap-3 pt-1">
            <AuraButton variant="coral" size="md" :disabled="filteredTracks.length === 0" @click="playFromIndex(0)">
              <Play class="h-4 w-4 fill-current" />
              <span>Play All</span>
            </AuraButton>
            <AuraButton variant="mint" size="md" :disabled="filteredTracks.length === 0" @click="playShuffled">
              <Shuffle class="h-4 w-4" />
              <span>Shuffle</span>
            </AuraButton>
          </div>
        </div>
      </div>
    </section>

    <!-- Local Filter Bar -->
    <div class="flex items-center justify-between gap-4">
      <div class="relative w-full max-w-[340px]">
        <Search class="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-ink-muted" />
        <input
          v-model="filterText"
          type="text"
          placeholder="Filter liked tracks..."
          class="h-10 w-full rounded-full border border-stone bg-surface pr-4 pl-10 text-[13.5px] text-ink placeholder:text-taupe/75 focus:border-emerald-800 focus:outline-none focus:ring-4 focus:ring-emerald-800/10"
        >
      </div>
    </div>

    <!-- Track List -->
    <section class="aura-card rounded-[24px] p-4">
      <SkeletonTrackList v-if="loading" :count="6" />

      <div v-else-if="filteredTracks.length === 0" class="py-12 text-center">
        <Heart class="mx-auto h-7 w-7 text-taupe" />
        <p class="mt-2.5 text-[15px] font-bold text-ink">
          {{ filterText ? 'No matching liked tracks' : 'No liked tracks yet' }}
        </p>
        <p class="mt-1 text-[13px] text-ink-muted">
          {{ filterText ? 'Try clearing your filter.' : 'Tap the heart on any track to save it here.' }}
        </p>
      </div>

      <template v-else>
        <div class="space-y-0.5">
          <TrackRow
            v-for="(track, idx) in filteredTracks"
            :key="track.id"
            :track="track"
            :index="idx + 1"
            @play="playFromIndex(idx)"
          />
        </div>

        <div v-if="nextCursor && !filterText" class="mt-4 flex justify-center">
          <AuraButton variant="secondary" size="md" :loading="loadingMore" @click="loadLiked(false)">
            Load more liked tracks
          </AuraButton>
        </div>
      </template>
    </section>
  </div>
</template>
