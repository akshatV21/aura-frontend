<script setup>
import { computed, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { Disc3, Mic2, Play, UserCheck, UserPlus } from 'lucide-vue-next'
import { catalogApi } from '@/api/endpoints/catalog'
import AuraImage from '@/components/media/AuraImage.vue'
import MediaCard from '@/components/media/MediaCard.vue'
import TrackRow from '@/components/media/TrackRow.vue'
import AuraButton from '@/components/ui/AuraButton.vue'
import SkeletonGrid from '@/components/ui/SkeletonGrid.vue'
import SkeletonTrackList from '@/components/ui/SkeletonTrackList.vue'
import { useLibraryStore } from '@/stores/library'
import { usePlayerStore } from '@/stores/player'
import { formatCount, formatReleaseType, formatYear } from '@/utils/format'

const route = useRoute()
const player = usePlayerStore()
const library = useLibraryStore()

const loading = ref(true)
const error = ref('')
const artist = ref(null)
const topTracks = ref([])
const showAllTracks = ref(false)

const albums = ref([])
const albumsLoading = ref(false)
const loadingMore = ref(false)
const nextCursor = ref(null)
const albumTypeFilter = ref('')

const isFollowing = computed(() => Boolean(artist.value && library.isArtistFollowed(artist.value.id)))

const visibleTopTracks = computed(() => {
  return showAllTracks.value ? topTracks.value : topTracks.value.slice(0, 5)
})

async function fetchArtistPage(slug) {
  if (!slug) return
  loading.value = true
  error.value = ''
  showAllTracks.value = false
  albumTypeFilter.value = ''

  try {
    const detail = await catalogApi.getArtistDetail(slug, { silent: true })
    const found = detail?.artist || null
    artist.value = found

    if (!found) {
      error.value = 'Artist not found.'
      return
    }

    library.setArtistFollowedCache(found.id, Boolean(found.isFollowing))

    const [topRes, albumsRes] = await Promise.all([
      catalogApi.getArtistTopTracks(found.id, { silent: true }),
      catalogApi.getArtistAlbums(found.id, { limit: 12, silent: true }),
    ])

    const tracks = topRes?.tracks || []
    for (const t of tracks) {
      if (typeof t.liked === 'boolean') library.setTrackLikedCache(t.id, t.liked)
    }
    topTracks.value = tracks
    albums.value = albumsRes?.albums || []
    nextCursor.value = albumsRes?.cursor || null
  } catch (err) {
    error.value = err?.message || 'Unable to load artist.'
    artist.value = null
  } finally {
    loading.value = false
  }
}

async function loadArtistAlbums(reset = true) {
  if (!artist.value) return
  if (reset) {
    albumsLoading.value = true
    nextCursor.value = null
  } else {
    loadingMore.value = true
  }

  try {
    const res = await catalogApi.getArtistAlbums(artist.value.id, {
      type: albumTypeFilter.value || undefined,
      limit: 12,
      cursor: reset ? undefined : nextCursor.value,
      silent: true,
    })
    const incoming = res?.albums || []
    albums.value = reset ? incoming : [...albums.value, ...incoming]
    nextCursor.value = res?.cursor || null
  } finally {
    albumsLoading.value = false
    loadingMore.value = false
  }
}

function selectAlbumType(typeVal) {
  albumTypeFilter.value = typeVal
  loadArtistAlbums(true)
}

function playTopTracks(startIdx = 0) {
  if (!topTracks.value.length) return
  const chosen = topTracks.value[startIdx] || topTracks.value[0]
  player.playTrack(chosen, {
    contextType: 'artist',
    contextId: artist.value.id,
    queue: topTracks.value.slice(startIdx + 1).map(t => t.id),
  })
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
  () => route.params.slug,
  slug => {
    if (typeof slug === 'string') {
      fetchArtistPage(slug)
    }
  },
  { immediate: true },
)
</script>

<template>
  <div class="mx-auto max-w-[1200px] space-y-8 pb-10">
    <!-- Loading -->
    <template v-if="loading">
      <div class="h-[270px] w-full animate-pulse rounded-[28px] bg-parchment" />
      <SkeletonTrackList :count="5" />
      <SkeletonGrid :count="5" />
    </template>

    <!-- Error -->
    <div v-else-if="error || !artist" class="aura-card rounded-[24px] p-10 text-center">
      <p class="text-[16px] font-bold text-ink">{{ error || 'Artist not found' }}</p>
      <AuraButton class="mt-4" variant="secondary" @click="$router.push('/explore')">
        Explore Artists
      </AuraButton>
    </div>

    <!-- Loaded Artist -->
    <template v-else>
      <section class="aura-emerald-hero relative overflow-hidden rounded-[28px] text-ivory">
        <!-- Optional Banner Background -->
        <div v-if="artist.banner" class="absolute inset-0">
          <AuraImage
            :src="artist.banner"
            kind="banner"
            size="md"
            :fill="true"
            rounded="rounded-none"
            :alt="`${artist.name} banner`"
          />
          <div class="absolute inset-0 bg-gradient-to-t from-emerald-950/95 via-emerald-950/70 to-emerald-900/45" />
        </div>

        <div class="relative z-10 flex flex-col gap-6 p-7 sm:flex-row sm:items-end lg:p-9">
          <div class="h-32 w-32 shrink-0 rounded-full border-2 border-white/25 bg-white/10 p-1 shadow-xl">
            <AuraImage
              :src="artist.avatar || ''"
              size="lg"
              :fill="true"
              :blurhash="artist.blurhash || ''"
              :dominant-color="artist.color || ''"
              rounded="rounded-full"
              :alt="artist.name"
            >
              <template #fallback>
                <Mic2 class="h-10 w-10 text-sage" />
              </template>
            </AuraImage>
          </div>

          <div class="min-w-0 flex-1 space-y-2.5">
            <span class="aura-eyebrow text-mint">Verified Artist</span>
            <h1 class="text-[36px] font-bold leading-none tracking-[-0.03em] text-ivory lg:text-[46px]">
              {{ artist.name }}
            </h1>
            <p class="text-[13.5px] text-sage tabular-nums">
              <strong class="text-ivory">{{ formatCount(artist.monthlyListeners) }}</strong> monthly listeners ·
              <strong class="text-ivory">{{ formatCount(artist.followerCount) }}</strong> followers
            </p>

            <div class="flex flex-wrap items-center gap-3 pt-2">
              <AuraButton
                variant="coral"
                size="md"
                :disabled="topTracks.length === 0"
                @click="playTopTracks(0)"
              >
                <Play class="h-4 w-4 fill-current" />
                <span>Play Popular</span>
              </AuraButton>

              <button
                type="button"
                class="inline-flex h-10.5 items-center gap-2 rounded-[14px] border border-white/20 px-4 text-[13.5px] font-semibold transition-colors cursor-pointer"
                :class="
                  isFollowing
                    ? 'bg-mint-soft text-emerald-950 border-mint'
                    : 'bg-white/10 text-ivory hover:bg-white/18'
                "
                @click="library.toggleFollowArtist(artist)"
              >
                <UserCheck v-if="isFollowing" class="h-4 w-4" />
                <UserPlus v-else class="h-4 w-4" />
                <span>{{ isFollowing ? 'Following' : 'Follow' }}</span>
              </button>
            </div>
          </div>
        </div>
      </section>

      <!-- Popular Tracks -->
      <section v-if="topTracks.length > 0" class="space-y-3.5">
        <div class="flex items-center justify-between">
          <div>
            <p class="aura-eyebrow text-taupe">Most Played</p>
            <h2 class="mt-1 text-[21px] font-bold tracking-[-0.02em] text-ink">Popular</h2>
          </div>

          <button
            v-if="topTracks.length > 5"
            type="button"
            class="text-[13px] font-semibold text-coral-hover hover:underline cursor-pointer"
            @click="showAllTracks = !showAllTracks"
          >
            {{ showAllTracks ? 'Show fewer' : `See all ${topTracks.length}` }}
          </button>
        </div>

        <div class="aura-card rounded-[24px] p-3">
          <TrackRow
            v-for="(track, idx) in visibleTopTracks"
            :key="track.id"
            :track="track"
            :index="idx + 1"
            :show-plays="true"
            @play="playTopTracks(idx)"
          />
        </div>
      </section>

      <!-- Discography -->
      <section class="space-y-4">
        <div class="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p class="aura-eyebrow text-taupe">Discography</p>
            <h2 class="mt-1 text-[21px] font-bold tracking-[-0.02em] text-ink">Releases</h2>
          </div>

          <div class="flex flex-wrap items-center gap-1.5">
            <button
              v-for="t in [
                { value: '', label: 'All' },
                { value: 'album', label: 'Albums' },
                { value: 'ep', label: 'EPs' },
                { value: 'single', label: 'Singles' },
                { value: 'compilation', label: 'Compilations' },
              ]"
              :key="t.value"
              type="button"
              class="rounded-full px-3.5 py-1.5 text-[12px] font-semibold transition-colors cursor-pointer"
              :class="
                albumTypeFilter === t.value
                  ? 'bg-emerald-900 text-ivory'
                  : 'border border-stone bg-surface text-ink-muted hover:text-ink'
              "
              @click="selectAlbumType(t.value)"
            >
              {{ t.label }}
            </button>
          </div>
        </div>

        <SkeletonGrid v-if="albumsLoading" :count="5" />

        <div
          v-else-if="albums.length === 0"
          class="aura-card flex flex-col items-center rounded-[24px] px-6 py-10 text-center text-[13.5px] text-ink-muted"
        >
          <Disc3 class="h-7 w-7 text-taupe" />
          <p class="mt-2">No published releases in this category.</p>
        </div>

        <template v-else>
          <div class="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
            <MediaCard
              v-for="album in albums"
              :key="album.id"
              :title="album.title"
              :subtitle="`${formatYear(album.releaseDate) || 'Release'} · ${formatReleaseType(album.type)}`"
              :image="album.cover || ''"
              :blurhash="album.blurhash || ''"
              :color="album.color || ''"
              kind="album"
              :to="`/album/${album.id}`"
              @play="playAlbumCard(album)"
            />
          </div>

          <div v-if="nextCursor" class="flex justify-center pt-2">
            <AuraButton variant="secondary" size="md" :loading="loadingMore" @click="loadArtistAlbums(false)">
              Load more releases
            </AuraButton>
          </div>
        </template>
      </section>

      <!-- About Bio -->
      <section v-if="artist.bio" class="aura-card rounded-[24px] p-6">
        <p class="aura-eyebrow text-taupe">About</p>
        <p class="mt-2.5 max-w-[780px] whitespace-pre-line text-[14.5px] leading-relaxed text-ink-muted">
          {{ artist.bio }}
        </p>
      </section>
    </template>
  </div>
</template>
