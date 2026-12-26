<script setup>
import { computed, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { Bookmark, BookmarkCheck, Disc3, Pause, Play, Radio, Shuffle } from 'lucide-vue-next'
import { catalogApi } from '@/api/endpoints/catalog'
import AuraImage from '@/components/media/AuraImage.vue'
import TrackRow from '@/components/media/TrackRow.vue'
import AuraButton from '@/components/ui/AuraButton.vue'
import SkeletonTrackList from '@/components/ui/SkeletonTrackList.vue'
import { useLibraryStore } from '@/stores/library'
import { usePlayerStore } from '@/stores/player'
import { formatDuration, formatReleaseType, formatYear } from '@/utils/format'

const route = useRoute()
const player = usePlayerStore()
const library = useLibraryStore()

const loading = ref(true)
const error = ref('')
const album = ref(null)

const isSaved = computed(() => Boolean(album.value && library.isAlbumSaved(album.value.id)))

const readyTracks = computed(() => (album.value?.tracks || []).filter(t => t.status === 'ready'))
const releaseTypeLabel = computed(() => formatReleaseType(album.value?.type))
const showShuffle = computed(() => album.value?.type !== 'single' && readyTracks.value.length > 1)

const isPlayingThisAlbum = computed(() => {
  return Boolean(
    album.value &&
      player.isPlaying &&
      player.contextType === 'album' &&
      player.contextId === album.value.id,
  )
})

const hasMultipleDiscs = computed(() => {
  const tracks = album.value?.tracks || []
  return new Set(tracks.map(t => t.discNumber || 1)).size > 1
})

const heroStyle = computed(() => {
  const color = album.value?.color
  if (!color) return {}
  return {
    backgroundImage: `radial-gradient(58% 90% at 15% 15%, ${color}40 0%, transparent 65%), radial-gradient(64% 72% at 92% 8%, rgba(238, 107, 71, 0.24) 0%, transparent 68%), linear-gradient(155deg, #104F47 0%, #0E3B35 54%, #0B2D28 100%)`,
  }
})

async function fetchAlbum(albumId) {
  if (!albumId) return
  loading.value = true
  error.value = ''

  try {
    const res = await catalogApi.getAlbum(albumId, { silent: true })
    const fetched = res?.album || null
    album.value = fetched

    if (fetched) {
      library.setAlbumSavedCache(fetched.id, Boolean(fetched.isSaved))
      for (const track of fetched.tracks || []) {
        if (typeof track.liked === 'boolean') {
          library.setTrackLikedCache(track.id, track.liked)
        }
      }
    }
  } catch (err) {
    error.value = err?.message || 'Unable to load album.'
    album.value = null
  } finally {
    loading.value = false
  }
}

function enrichTrack(track) {
  return {
    ...track,
    album: {
      id: album.value.id,
      title: album.value.title,
      slug: album.value.slug,
      cover: album.value.cover,
      blurhash: album.value.blurhash,
      color: album.value.color,
    },
  }
}

function playFromIndex(idx = 0) {
  const ready = (album.value?.tracks || []).filter(t => t.status === 'ready')
  if (!ready.length) return
  const chosen = enrichTrack(ready[idx] || ready[0])
  player.playTrack(chosen, {
    contextType: 'album',
    contextId: album.value.id,
    queue: ready.slice(idx + 1).map(t => t.id),
  })
}

function playShuffled() {
  const ready = (album.value?.tracks || []).filter(t => t.status === 'ready')
  if (!ready.length) return
  const shuffled = [...ready].sort(() => Math.random() - 0.5)
  player.playTrack(enrichTrack(shuffled[0]), {
    contextType: 'album',
    contextId: album.value.id,
    queue: shuffled.slice(1).map(t => t.id),
  })
}

watch(
  () => route.params.albumId,
  id => {
    if (typeof id === 'string') {
      fetchAlbum(id)
    }
  },
  { immediate: true },
)
</script>

<template>
  <div class="mx-auto max-w-[1160px] space-y-7 pb-10">
    <!-- Loading Skeleton -->
    <template v-if="loading">
      <div class="h-[260px] w-full animate-pulse rounded-[28px] bg-parchment" />
      <div class="aura-card rounded-[24px] p-4">
        <SkeletonTrackList :count="6" />
      </div>
    </template>

    <!-- Error -->
    <div v-else-if="error || !album" class="aura-card rounded-[24px] p-10 text-center">
      <p class="text-[16px] font-bold text-ink">{{ error || 'Album not found' }}</p>
      <AuraButton class="mt-4" variant="secondary" @click="$router.push('/explore')">
        Explore Catalog
      </AuraButton>
    </div>

    <!-- Loaded Album -->
    <template v-else>
      <section
        class="aura-emerald-hero relative overflow-hidden rounded-[28px] p-7 text-ivory lg:p-9"
        :style="heroStyle"
      >
        <div class="flex flex-col gap-7 sm:flex-row sm:items-end">
          <div class="h-48 w-48 shrink-0 rounded-[22px] border border-white/12 p-1.5 bg-white/8 shadow-2xl">
            <AuraImage
              :src="album.cover || ''"
              size="lg"
              :fill="true"
              :blurhash="album.blurhash || ''"
              :dominant-color="album.color || ''"
              rounded="rounded-[16px]"
              :alt="album.title"
            >
              <template #fallback>
                <Disc3 class="h-12 w-12 text-sage" />
              </template>
            </AuraImage>
          </div>

          <div class="min-w-0 flex-1 space-y-3">
            <div class="flex flex-wrap items-center gap-2">
              <span class="rounded-full bg-white/12 px-3 py-0.5 font-mono text-[11px] font-semibold text-mint uppercase">
                {{ album.type }}
              </span>
              <span
                v-for="genre in album.genres || []"
                :key="genre.id"
                class="rounded-full border border-white/15 px-2.5 py-0.5 text-[11px] font-medium text-ivory/85"
              >
                {{ genre.name }}
              </span>
            </div>

            <h1 class="text-[32px] font-bold leading-tight tracking-[-0.03em] text-ivory lg:text-[40px]">
              {{ album.title }}
            </h1>

            <div class="flex flex-wrap items-center gap-2 text-[14px] text-sage">
              <router-link
                v-if="album.artist?.slug"
                :to="`/artist/${album.artist.slug}`"
                class="font-bold text-ivory hover:underline"
              >
                {{ album.artist.name }}
              </router-link>
              <span v-if="album.releaseDate">· {{ formatYear(album.releaseDate) }}</span>
              <span class="tabular-nums">
                · {{ album.trackCount }} {{ album.trackCount === 1 ? 'track' : 'tracks' }}
              </span>
              <span v-if="album.durationMs" class="tabular-nums">· {{ formatDuration(album.durationMs) }}</span>
            </div>

            <div class="flex flex-wrap items-center gap-3 pt-2">
              <AuraButton
                variant="coral"
                size="md"
                :disabled="!readyTracks.length"
                @click="isPlayingThisAlbum ? player.togglePlay() : playFromIndex(0)"
              >
                <Pause v-if="isPlayingThisAlbum" class="h-4 w-4 fill-current" />
                <Play v-else class="h-4 w-4 fill-current" />
                <span>{{ isPlayingThisAlbum ? 'Pause' : 'Play' }}</span>
              </AuraButton>

              <AuraButton
                v-if="showShuffle"
                variant="mint"
                size="md"
                @click="playShuffled"
              >
                <Shuffle class="h-4 w-4" />
                <span>Shuffle</span>
              </AuraButton>

              <button
                type="button"
                class="inline-flex h-10.5 items-center gap-2 rounded-[14px] border border-white/20 bg-white/10 px-4 text-[13.5px] font-semibold text-ivory transition-colors hover:bg-white/18 cursor-pointer"
                @click="library.toggleSaveAlbum(album)"
              >
                <BookmarkCheck v-if="isSaved" class="h-4 w-4 text-mint" />
                <Bookmark v-else class="h-4 w-4" />
                <span>{{ isSaved ? 'Saved' : `Save ${releaseTypeLabel}` }}</span>
              </button>

              <button
                v-if="readyTracks.length > 0"
                type="button"
                class="inline-flex h-10.5 items-center gap-2 rounded-[14px] border border-white/20 bg-white/10 px-4 text-[13.5px] font-semibold text-ivory transition-colors hover:bg-white/18 cursor-pointer"
                title="Start a radio queue of similar tracks based on this release"
                @click="player.startTrackRadio(enrichTrack(readyTracks[0]))"
              >
                <Radio class="h-4 w-4 text-mint" />
                <span>Radio</span>
              </button>
            </div>
          </div>
        </div>
      </section>

      <!-- Tracks Table -->
      <section class="aura-card rounded-[24px] p-4">
        <div
          v-if="!album.tracks || album.tracks.length === 0"
          class="py-10 text-center text-[13.5px] text-ink-muted"
        >
          No playable tracks on this {{ releaseTypeLabel.toLowerCase() }} yet.
        </div>

        <div v-else class="space-y-1">
          <template v-for="(track, idx) in album.tracks" :key="track.id">
            <div
              v-if="hasMultipleDiscs && (idx === 0 || track.discNumber !== album.tracks[idx - 1].discNumber)"
              class="px-3 pt-3 pb-1 font-mono text-[11px] font-semibold tracking-wider text-taupe uppercase"
            >
              Disc {{ track.discNumber || 1 }}
            </div>

            <TrackRow
              :track="enrichTrack(track)"
              :index="track.trackNumber"
              :show-cover="false"
              :show-album="false"
              :show-plays="true"
              :disabled="track.status !== 'ready'"
              @play="playFromIndex(idx)"
            />
          </template>
        </div>
      </section>

      <div v-if="album.label || album.releaseDate" class="px-2 text-[12px] text-taupe">
        <p v-if="album.label">© {{ album.label }}</p>
      </div>
    </template>
  </div>
</template>
