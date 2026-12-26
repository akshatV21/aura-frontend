<script setup>
import { computed, onMounted, ref } from 'vue'
import { ArrowUpRight, Compass, Disc3, Play, Sparkles } from 'lucide-vue-next'
import { activityApi } from '@/api/endpoints/activity'
import { catalogApi } from '@/api/endpoints/catalog'
import AuraImage from '@/components/media/AuraImage.vue'
import EqualizerBars from '@/components/media/EqualizerBars.vue'
import MediaCard from '@/components/media/MediaCard.vue'
import TrackRow from '@/components/media/TrackRow.vue'
import AuraButton from '@/components/ui/AuraButton.vue'
import AuraSpinner from '@/components/ui/AuraSpinner.vue'
import SkeletonGrid from '@/components/ui/SkeletonGrid.vue'
import SkeletonTrackList from '@/components/ui/SkeletonTrackList.vue'
import { useAuthStore } from '@/stores/auth'
import { usePlayerStore } from '@/stores/player'
import { formatArtists, formatDuration } from '@/utils/format'

const auth = useAuthStore()
const player = usePlayerStore()

const mixLoading = ref(true)
const releasesLoading = ref(true)
const trendingLoading = ref(true)
const recentLoading = ref(true)

const dailyMix = ref({ date: '', tracks: [] })
const newReleases = ref([])
const trending = ref([])
const recentTracks = ref([])
const trendingDays = ref(7)

const greeting = computed(() => {
  const hr = new Date().getHours()
  if (hr < 12) return 'Good morning'
  if (hr < 17) return 'Good afternoon'
  return 'Good evening'
})

async function fetchHome() {
  await Promise.all([
    activityApi
      .getDailyMix({ limit: 12, silent: true })
      .then(res => {
        dailyMix.value = { date: res?.date || '', tracks: res?.tracks || [] }
      })
      .catch(() => {})
      .finally(() => {
        mixLoading.value = false
      }),

    catalogApi
      .getNewReleases({ limit: 10, silent: true })
      .then(res => {
        newReleases.value = res?.albums || []
      })
      .catch(() => {})
      .finally(() => {
        releasesLoading.value = false
      }),

    fetchTrending(trendingDays.value),

    activityApi
      .getRecentlyPlayed({ limit: 12, silent: true })
      .then(res => {
        const seen = new Set()
        const deduped = []
        for (const play of res?.plays || []) {
          if (play?.track?.id && !seen.has(play.track.id)) {
            seen.add(play.track.id)
            deduped.push(play.track)
          }
          if (deduped.length >= 6) break
        }
        recentTracks.value = deduped
      })
      .catch(() => {})
      .finally(() => {
        recentLoading.value = false
      }),
  ])
}

async function fetchTrending(days) {
  trendingDays.value = days
  trendingLoading.value = true
  try {
    const res = await activityApi.getTrending({ days, limit: 8, silent: true })
    trending.value = (res?.tracks || []).map(item => item.track).filter(Boolean)
  } catch {
    trending.value = []
  } finally {
    trendingLoading.value = false
  }
}

function playDailyMix(startIndex = 0) {
  const list = dailyMix.value.tracks
  if (!list.length) return
  const chosen = list[startIndex]
  const queue = list.slice(startIndex + 1).map(t => t.id)
  player.playTrack(chosen, {
    contextType: 'radio',
    contextId: `daily-mix-${dailyMix.value.date}`,
    queue,
  })
}

async function playAlbumCard(album) {
  try {
    const res = await catalogApi.getAlbum(album.id, { silent: true })
    const tracks = (res?.album?.tracks || []).filter(t => t.status === 'ready')
    if (!tracks.length) return
    const first = { ...tracks[0], album: res.album }
    player.playTrack(first, {
      contextType: 'album',
      contextId: album.id,
      queue: tracks.slice(1).map(t => t.id),
    })
  } catch {}
}

function playTrendingTrack(track, idx) {
  player.playTrack(track, {
    contextType: 'search',
    contextId: `trending-${trendingDays.value}d`,
    queue: trending.value.slice(idx + 1).map(t => t.id),
  })
}

onMounted(() => {
  fetchHome()
})
</script>

<template>
  <div class="mx-auto max-w-[1220px] space-y-9 pb-10">
    <!-- Editorial Greeting -->
    <div class="flex flex-wrap items-end justify-between gap-4">
      <div>
        <p class="aura-eyebrow text-taupe">
          {{ greeting }}, {{ auth.user?.displayName }}
        </p>
        <h1 class="mt-1.5 text-[34px] font-bold leading-[1.1] tracking-[-0.03em] text-ink">
          What will you listen to today?
        </h1>
      </div>

      <router-link
        to="/explore"
        class="inline-flex items-center gap-2 rounded-full border border-stone bg-surface px-4 py-2 text-[13px] font-semibold text-ink transition-colors hover:bg-parchment"
      >
        <Compass class="h-4 w-4 text-emerald-800" />
        <span>Browse Genres</span>
      </router-link>
    </div>

    <!-- Minta Daily Mix Hero Feature Card -->
    <section class="aura-emerald-hero relative overflow-hidden rounded-[28px] p-7 text-ivory lg:p-9">
      <div class="grid grid-cols-1 gap-8 lg:grid-cols-12 lg:items-center">
        <div class="space-y-4 lg:col-span-6">
          <div class="flex items-center gap-3">
            <span class="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/10 px-3 py-1 font-mono text-[11px] font-semibold tracking-wider text-mint uppercase">
              <Sparkles class="h-3.5 w-3.5" />
              Daily Mix {{ dailyMix.date ? `· ${dailyMix.date}` : '' }}
            </span>
          </div>

          <h2 class="text-[28px] font-bold leading-tight tracking-[-0.025em] text-ivory lg:text-[32px]">
            {{
              dailyMix.tracks.length > 0
                ? 'Curated from your listening pulse'
                : 'Your studio mix warms up as you listen'
            }}
          </h2>

          <p class="max-w-[440px] text-[14.5px] leading-relaxed text-sage">
            {{
              dailyMix.tracks.length > 0
                ? `${dailyMix.tracks.length} personalized tracks blending recent favorites and co-occurrence discoveries.`
                : 'Play tracks or explore releases to build your personalized daily rotation.'
            }}
          </p>

          <div class="flex flex-wrap items-center gap-3 pt-1">
            <AuraButton
              v-if="dailyMix.tracks.length > 0"
              variant="coral"
              size="md"
              @click="playDailyMix(0)"
            >
              <Play class="h-4 w-4 fill-current" />
              <span>Play Daily Mix</span>
            </AuraButton>
            <AuraButton
              v-else
              variant="mint"
              size="md"
              @click="$router.push('/explore')"
            >
              <Compass class="h-4 w-4" />
              <span>Explore Catalog</span>
            </AuraButton>
          </div>
        </div>

        <!-- Right Preview Card inside Hero -->
        <div class="lg:col-span-6">
          <div
            v-if="mixLoading"
            class="flex h-[200px] items-center justify-center rounded-[22px] border border-white/12 bg-white/8"
          >
            <AuraSpinner size="md" />
          </div>

          <div
            v-else-if="dailyMix.tracks.length > 0"
            class="space-y-2 rounded-[22px] border border-white/12 bg-white/8 p-3.5 backdrop-blur-sm"
          >
            <button
              v-for="(track, idx) in dailyMix.tracks.slice(0, 3)"
              :key="track.id"
              type="button"
              class="group flex w-full items-center gap-3 rounded-2xl p-2 text-left transition-colors hover:bg-white/10 cursor-pointer"
              @click="playDailyMix(idx)"
            >
              <div class="h-11 w-11 shrink-0">
                <AuraImage
                  :src="track.album?.cover || ''"
                  size="sm"
                  :blurhash="track.album?.blurhash || ''"
                  :dominant-color="track.album?.color || ''"
                  rounded="rounded-xl"
                  :alt="track.title"
                />
              </div>
              <div class="min-w-0 flex-1">
                <p class="truncate text-[13.5px] font-semibold text-ivory">{{ track.title }}</p>
                <p class="truncate text-[12px] text-sage">{{ formatArtists(track) }}</p>
              </div>
              <span class="font-mono text-[11px] text-sage tabular-nums">
                {{ formatDuration(track.durationMs) }}
              </span>
            </button>
          </div>

          <div
            v-else
            class="flex items-center justify-between rounded-[22px] border border-white/12 bg-[#FAF6EE] p-6 text-ink"
          >
            <div>
              <span class="font-mono text-[11px] font-semibold tracking-wider text-taupe uppercase">
                AURA / STUDIO
              </span>
              <p class="mt-2 text-[18px] font-bold tracking-tight text-ink">
                Ready for your first play
              </p>
              <p class="mt-1 text-[13px] text-ink-muted">
                Publish tracks or explore genres to populate your mix.
              </p>
            </div>
            <EqualizerBars size="hero" />
          </div>
        </div>
      </div>
    </section>

    <!-- Recently Played -->
    <section v-if="recentLoading || recentTracks.length > 0" class="space-y-4">
      <div class="flex items-center justify-between">
        <div>
          <p class="aura-eyebrow text-taupe">Jump Back In</p>
          <h2 class="mt-1 text-[21px] font-bold tracking-[-0.02em] text-ink">Recently Played</h2>
        </div>
      </div>

      <div v-if="recentLoading" class="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <div
          v-for="n in 3"
          :key="n"
          class="aura-card h-18 animate-pulse rounded-2xl"
        />
      </div>

      <div v-else class="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <button
          v-for="track in recentTracks"
          :key="track.id"
          type="button"
          class="aura-card group flex items-center gap-3.5 rounded-2xl p-2.5 text-left transition-all hover:-translate-y-0.5 hover:shadow-[0_10px_24px_-12px_rgba(14,59,53,0.18)] cursor-pointer"
          @click="player.playTrack(track)"
        >
          <div class="h-12 w-12 shrink-0">
            <AuraImage
              :src="track.album?.cover || ''"
              size="sm"
              :blurhash="track.album?.blurhash || ''"
              :dominant-color="track.album?.color || ''"
              rounded="rounded-xl"
              :alt="track.title"
            >
              <template #fallback>
                <Disc3 class="h-5 w-5 text-emerald-800/60" />
              </template>
            </AuraImage>
          </div>
          <div class="min-w-0 flex-1">
            <p class="truncate text-[13.5px] font-bold text-ink">{{ track.title }}</p>
            <p class="truncate text-[12px] text-ink-muted">{{ formatArtists(track) }}</p>
          </div>
          <span class="mr-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-coral text-white opacity-0 transition-opacity group-hover:opacity-100">
            <Play class="ml-0.5 h-3.5 w-3.5 fill-current" />
          </span>
        </button>
      </div>
    </section>

    <!-- New Releases -->
    <section class="space-y-4">
      <div class="flex items-center justify-between">
        <div>
          <p class="aura-eyebrow text-taupe">Fresh Arrivals</p>
          <h2 class="mt-1 text-[21px] font-bold tracking-[-0.02em] text-ink">New Releases</h2>
        </div>

        <router-link
          to="/explore"
          class="inline-flex items-center gap-1 text-[13px] font-semibold text-coral-hover hover:underline"
        >
          <span>View all</span>
          <ArrowUpRight class="h-4 w-4" />
        </router-link>
      </div>

      <SkeletonGrid v-if="releasesLoading" :count="5" />

      <div
        v-else-if="newReleases.length === 0"
        class="aura-card rounded-[24px] px-6 py-10 text-center text-[13.5px] text-ink-muted"
      >
        No published albums in the catalog yet.
      </div>

      <div v-else class="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
        <MediaCard
          v-for="album in newReleases"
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
    </section>

    <!-- Trending Charts -->
    <section class="space-y-4">
      <div class="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p class="aura-eyebrow text-taupe">Charts</p>
          <h2 class="mt-1 text-[21px] font-bold tracking-[-0.02em] text-ink">Trending Now</h2>
        </div>

        <div class="inline-flex rounded-full border border-stone bg-parchment/75 p-1">
          <button
            v-for="opt in [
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
            @click="fetchTrending(opt.days)"
          >
            {{ opt.label }}
          </button>
        </div>
      </div>

      <div class="aura-card rounded-[24px] p-3">
        <SkeletonTrackList v-if="trendingLoading" :count="5" />

        <div
          v-else-if="trending.length === 0"
          class="py-10 text-center text-[13.5px] text-ink-muted"
        >
          Trending tracks will populate once listeners stream published tracks.
        </div>

        <div v-else class="space-y-0.5">
          <TrackRow
            v-for="(track, idx) in trending"
            :key="track.id"
            :track="track"
            :index="idx + 1"
            :show-plays="true"
            @play="playTrendingTrack(track, idx)"
          />
        </div>
      </div>
    </section>
  </div>
</template>
