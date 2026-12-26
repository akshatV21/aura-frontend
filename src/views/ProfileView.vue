<script setup>
import { ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { Search, UserCheck, UserPlus, Users, X } from 'lucide-vue-next'
import { activityApi } from '@/api/endpoints/activity'
import { usersApi } from '@/api/endpoints/users'
import { runOptimistic } from '@/api/optimistic'
import AuraImage from '@/components/media/AuraImage.vue'
import MediaCard from '@/components/media/MediaCard.vue'
import TrackRow from '@/components/media/TrackRow.vue'
import AuraButton from '@/components/ui/AuraButton.vue'
import AuraSpinner from '@/components/ui/AuraSpinner.vue'
import SkeletonGrid from '@/components/ui/SkeletonGrid.vue'
import SkeletonTrackList from '@/components/ui/SkeletonTrackList.vue'
import { usePlayerStore } from '@/stores/player'
import { useToastStore } from '@/stores/toast'
import { formatCount } from '@/utils/format'

const route = useRoute()
const router = useRouter()
const player = usePlayerStore()
const toast = useToastStore()

const loading = ref(true)
const error = ref('')
const profile = ref(null)

// Personal stats (own profile)
const statsRange = ref('medium') // 'short' | 'medium' | 'long'
const topTracks = ref([])
const topArtists = ref([])
const statsLoading = ref(false)

// Followers / Following modal
const followModalType = ref(null) // 'followers' | 'following' | null
const followList = ref([])
const followCursor = ref(null)
const followLoading = ref(false)
const followLoadingMore = ref(false)

// Find people search
const peopleQuery = ref('')
const peopleSearching = ref(false)
const peopleResults = ref([])
let peopleTimer = null

async function fetchProfile(username) {
  if (!username) return
  loading.value = true
  error.value = ''

  try {
    const res = await usersApi.getProfile(username, { silent: true })
    profile.value = res?.profile || null
    if (profile.value?.same) {
      fetchPersonalStats(statsRange.value)
    }
  } catch (err) {
    error.value = err?.message || 'Unable to load profile.'
    profile.value = null
  } finally {
    loading.value = false
  }
}

async function fetchPersonalStats(range) {
  statsRange.value = range
  statsLoading.value = true
  try {
    const [tracksRes, artistsRes] = await Promise.all([
      activityApi.getTopTracks({ range, limit: 10, silent: true }),
      activityApi.getTopArtists({ range, limit: 10, silent: true }),
    ])
    topTracks.value = (tracksRes?.tracks || []).map(item => item.track).filter(Boolean)
    topArtists.value = (artistsRes?.artists || []).map(item => item.artist).filter(Boolean)
  } catch {
    topTracks.value = []
    topArtists.value = []
  } finally {
    statsLoading.value = false
  }
}

async function handleToggleFollow() {
  if (!profile.value || profile.value.same) return
  const target = !profile.value.isFollowing
  await runOptimistic({
    swallowError: true,
    apply() {
      const prev = {
        isFollowing: profile.value.isFollowing,
        followers: profile.value.stats?.followers ?? 0,
      }
      profile.value.isFollowing = target
      profile.value.stats = {
        ...(profile.value.stats || {}),
        followers: Math.max(0, prev.followers + (target ? 1 : -1)),
      }
      return prev
    },
    request() {
      return target ? usersApi.follow(profile.value.id) : usersApi.unfollow(profile.value.id)
    },
    rollback(prev) {
      profile.value.isFollowing = prev.isFollowing
      profile.value.stats = { ...(profile.value.stats || {}), followers: prev.followers }
    },
    onSuccess() {
      toast.success(target ? `Following ${profile.value.displayName}.` : `Unfollowed ${profile.value.displayName}.`)
    },
    onError(err) {
      toast.error(err?.message || 'Could not update follow status.')
    },
  })
}

async function openFollowModal(type, reset = true) {
  if (!profile.value) return
  followModalType.value = type
  if (reset) {
    followLoading.value = true
    followList.value = []
    followCursor.value = null
  } else {
    followLoadingMore.value = true
  }

  try {
    const res = type === 'followers'
      ? await usersApi.getFollowers(profile.value.id, { limit: 20, cursor: reset ? undefined : followCursor.value, silent: true })
      : await usersApi.getFollowing(profile.value.id, { limit: 20, cursor: reset ? undefined : followCursor.value, silent: true })

    const incoming = (type === 'followers' ? res?.followers : res?.following) || []
    followList.value = reset ? incoming : [...followList.value, ...incoming]
    followCursor.value = res?.cursor || null
  } catch {
    if (reset) followList.value = []
  } finally {
    followLoading.value = false
    followLoadingMore.value = false
  }
}

watch(peopleQuery, val => {
  if (peopleTimer) clearTimeout(peopleTimer)
  const q = val.trim()
  if (!q) {
    peopleResults.value = []
    return
  }
  peopleSearching.value = true
  peopleTimer = setTimeout(async () => {
    try {
      const res = await usersApi.searchUsers(q, { silent: true })
      peopleResults.value = res?.users || []
    } catch {
      peopleResults.value = []
    } finally {
      peopleSearching.value = false
    }
  }, 220)
})

watch(
  () => route.params.username,
  username => {
    if (typeof username === 'string') {
      followModalType.value = null
      fetchProfile(username)
    }
  },
  { immediate: true },
)
</script>

<template>
  <div class="mx-auto max-w-[1160px] space-y-8 pb-10">
    <!-- Loading -->
    <template v-if="loading">
      <div class="h-[220px] w-full animate-pulse rounded-[28px] bg-parchment" />
      <SkeletonTrackList :count="5" />
    </template>

    <!-- Error -->
    <div v-else-if="error || !profile" class="aura-card rounded-[24px] p-10 text-center">
      <p class="text-[16px] font-bold text-ink">{{ error || 'User not found' }}</p>
      <AuraButton class="mt-4" variant="secondary" @click="router.push('/')">
        Back to Home
      </AuraButton>
    </div>

    <!-- Loaded Profile -->
    <template v-else>
      <section class="aura-emerald-hero relative overflow-hidden rounded-[28px] p-7 text-ivory lg:p-9">
        <div class="flex flex-col gap-6 sm:flex-row sm:items-center sm:justify-between">
          <div class="flex items-center gap-6">
            <div class="h-28 w-28 shrink-0 rounded-full border-2 border-white/25 bg-white/10 p-1 shadow-xl">
              <AuraImage
                :src="profile.avatar || ''"
                size="lg"
                :fill="true"
                rounded="rounded-full"
                :fallback-text="(profile.displayName || profile.username).slice(0, 2).toUpperCase()"
                :alt="profile.displayName"
              />
            </div>

            <div>
              <span class="rounded-full bg-white/12 px-3 py-0.5 font-mono text-[11px] font-semibold text-mint uppercase">
                {{ profile.role }}
              </span>
              <h1 class="mt-2 text-[32px] font-bold leading-tight tracking-[-0.03em] text-ivory">
                {{ profile.displayName }}
              </h1>
              <p class="font-mono text-[13px] text-sage">@{{ profile.username }}</p>

              <div class="mt-3 flex items-center gap-4 text-[13.5px] text-sage">
                <button
                  type="button"
                  class="hover:text-ivory hover:underline cursor-pointer tabular-nums"
                  @click="openFollowModal('followers')"
                >
                  <strong class="text-ivory">{{ formatCount(profile.stats?.followers ?? 0) }}</strong> followers
                </button>
                <button
                  type="button"
                  class="hover:text-ivory hover:underline cursor-pointer tabular-nums"
                  @click="openFollowModal('following')"
                >
                  <strong class="text-ivory">{{ formatCount(profile.stats?.following ?? 0) }}</strong> following
                </button>
              </div>
            </div>
          </div>

          <div class="flex items-center gap-3">
            <AuraButton
              v-if="profile.same"
              variant="mint"
              size="md"
              @click="router.push('/settings')"
            >
              Edit Profile &amp; Avatar
            </AuraButton>

            <button
              v-else
              type="button"
              class="inline-flex h-10.5 items-center gap-2 rounded-[14px] border border-white/20 px-4 text-[13.5px] font-semibold transition-colors cursor-pointer"
              :class="
                profile.isFollowing
                  ? 'bg-mint-soft text-emerald-950 border-mint'
                  : 'bg-coral text-white border-coral hover:bg-coral-hover'
              "
              @click="handleToggleFollow"
            >
              <UserCheck v-if="profile.isFollowing" class="h-4 w-4" />
              <UserPlus v-else class="h-4 w-4" />
              <span>{{ profile.isFollowing ? 'Following' : 'Follow' }}</span>
            </button>
          </div>
        </div>
      </section>

      <!-- Personal Listening Stats (when viewing own profile) -->
      <section v-if="profile.same" class="space-y-6">
        <div class="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p class="aura-eyebrow text-taupe">Personal Analytics</p>
            <h2 class="mt-1 text-[22px] font-bold tracking-[-0.02em] text-ink">Your Top Rotation</h2>
          </div>

          <div class="inline-flex rounded-full border border-stone bg-parchment/75 p-1">
            <button
              v-for="opt in [
                { id: 'short', label: '4 Weeks' },
                { id: 'medium', label: '6 Months' },
                { id: 'long', label: 'All Time' },
              ]"
              :key="opt.id"
              type="button"
              class="rounded-full px-3.5 py-1 text-[12px] font-semibold transition-colors cursor-pointer"
              :class="
                statsRange === opt.id
                  ? 'bg-emerald-900 text-ivory'
                  : 'text-ink-muted hover:text-ink'
              "
              @click="fetchPersonalStats(opt.id)"
            >
              {{ opt.label }}
            </button>
          </div>
        </div>

        <div class="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div class="aura-card rounded-[24px] p-4 lg:col-span-7">
            <p class="aura-eyebrow px-3 pb-2 text-taupe">Top Tracks</p>
            <SkeletonTrackList v-if="statsLoading" :count="5" />
            <div v-else-if="topTracks.length === 0" class="py-10 text-center text-[13.5px] text-ink-muted">
              Stream tracks to build your personal top list.
            </div>
            <div v-else class="space-y-0.5">
              <TrackRow
                v-for="(track, idx) in topTracks"
                :key="track.id"
                :track="track"
                :index="idx + 1"
                :show-album="false"
                @play="player.playTrack(track, { queue: topTracks.slice(idx + 1).map(t => t.id) })"
              />
            </div>
          </div>

          <div class="lg:col-span-5 space-y-3">
            <p class="aura-eyebrow text-taupe">Top Artists</p>
            <SkeletonGrid v-if="statsLoading" :count="4" />
            <div v-else-if="topArtists.length === 0" class="aura-card rounded-[24px] py-10 text-center text-[13.5px] text-ink-muted">
              Your top artists will appear here.
            </div>
            <div v-else class="grid grid-cols-2 gap-3.5">
              <MediaCard
                v-for="artist in topArtists.slice(0, 6)"
                :key="artist.id"
                :title="artist.name"
                subtitle="Top Artist"
                :image="artist.avatar || ''"
                :blurhash="artist.blurhash || ''"
                :color="artist.color || ''"
                kind="artist"
                :playable="false"
                :to="`/artist/${artist.slug}`"
              />
            </div>
          </div>
        </div>
      </section>

      <!-- Find Friends -->
      <section class="aura-card rounded-[24px] p-6">
        <div class="flex flex-wrap items-center justify-between gap-4">
          <div>
            <p class="aura-eyebrow text-taupe">Community</p>
            <h2 class="mt-0.5 text-[18px] font-bold text-ink">Find Listeners</h2>
          </div>

          <div class="relative w-full max-w-[320px]">
            <Search class="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-ink-muted" />
            <input
              v-model="peopleQuery"
              type="text"
              placeholder="Search by username or name..."
              class="h-10 w-full rounded-full border border-stone bg-surface pr-10 pl-10 text-[13.5px] focus:border-emerald-800 focus:outline-none focus:ring-4 focus:ring-emerald-800/10"
            >
            <AuraSpinner v-if="peopleSearching" size="sm" class="absolute top-1/2 right-3.5 -translate-y-1/2" />
          </div>
        </div>

        <div v-if="peopleResults.length > 0" class="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <router-link
            v-for="u in peopleResults"
            :key="u.id"
            :to="`/user/${u.username}`"
            class="flex items-center gap-3 rounded-2xl border border-stone bg-parchment/45 p-3 transition-colors hover:bg-parchment/80"
          >
            <div class="h-10 w-10 shrink-0">
              <AuraImage
                :src="u.avatar || ''"
                size="sm"
                :fill="true"
                rounded="rounded-full"
                :fallback-text="(u.displayName || u.username).slice(0, 2).toUpperCase()"
              />
            </div>
            <div class="min-w-0">
              <p class="truncate text-[13.5px] font-bold text-ink">{{ u.displayName }}</p>
              <p class="truncate font-mono text-[11px] text-ink-muted">@{{ u.username }}</p>
            </div>
          </router-link>
        </div>
      </section>

      <!-- Followers / Following Modal -->
      <Teleport to="body">
        <Transition name="fade">
          <div
            v-if="followModalType"
            class="fixed inset-0 z-50 flex items-center justify-center bg-ink/40 px-4 backdrop-blur-xs"
            @click.self="followModalType = null"
          >
            <div class="w-full max-w-[420px] rounded-[28px] border border-stone bg-surface p-6 text-ink shadow-2xl">
              <div class="flex items-center justify-between border-b border-stone pb-3.5">
                <div class="flex items-center gap-2">
                  <Users class="h-4.5 w-4.5 text-emerald-800" />
                  <h3 class="text-[17px] font-bold capitalize">{{ followModalType }}</h3>
                </div>
                <button
                  type="button"
                  class="flex h-8 w-8 items-center justify-center rounded-full text-ink-muted hover:bg-parchment cursor-pointer"
                  @click="followModalType = null"
                >
                  <X class="h-4 w-4" />
                </button>
              </div>

              <div class="mt-4 max-h-[340px] space-y-1.5 overflow-y-auto">
                <div v-if="followLoading" class="flex justify-center py-8">
                  <AuraSpinner size="md" />
                </div>
                <div v-else-if="followList.length === 0" class="py-8 text-center text-[13px] text-ink-muted">
                  No users to show.
                </div>
                <template v-else>
                  <router-link
                    v-for="u in followList"
                    :key="u.id"
                    :to="`/user/${u.username}`"
                    class="flex items-center gap-3 rounded-2xl p-2.5 transition-colors hover:bg-parchment"
                    @click="followModalType = null"
                  >
                    <div class="h-10 w-10 shrink-0">
                      <AuraImage
                        :src="u.avatar || ''"
                        size="sm"
                        :fill="true"
                        rounded="rounded-full"
                        :fallback-text="(u.displayName || u.username).slice(0, 2).toUpperCase()"
                      />
                    </div>
                    <div class="min-w-0">
                      <p class="truncate text-[13.5px] font-semibold text-ink">{{ u.displayName }}</p>
                      <p class="truncate font-mono text-[11px] text-ink-muted">@{{ u.username }}</p>
                    </div>
                  </router-link>

                  <div v-if="followCursor" class="pt-2 text-center">
                    <AuraButton
                      variant="secondary"
                      size="sm"
                      :loading="followLoadingMore"
                      @click="openFollowModal(followModalType, false)"
                    >
                      Load more
                    </AuraButton>
                  </div>
                </template>
              </div>
            </div>
          </div>
        </Transition>
      </Teleport>
    </template>
  </div>
</template>
