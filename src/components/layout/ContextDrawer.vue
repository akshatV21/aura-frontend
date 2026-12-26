<script setup>
import { computed, watch } from 'vue'
import { Disc3, ListMusic, Play, Sliders, Trash2, Users, X } from 'lucide-vue-next'
import AuraImage from '@/components/media/AuraImage.vue'
import AuraSpinner from '@/components/ui/AuraSpinner.vue'
import { usePlayerStore } from '@/stores/player'
import { useRealtimeStore } from '@/stores/realtime'
import { useUiStore } from '@/stores/ui'
import { formatArtists, formatDuration, formatRelativeTime } from '@/utils/format'

const ui = useUiStore()
const player = usePlayerStore()
const realtime = useRealtimeStore()

const tabs = [
  { id: 'queue', label: 'Queue' },
  { id: 'now-playing', label: 'Playing' },
  { id: 'friends', label: 'Friends' },
]

watch(
  () => [ui.drawerOpen, ui.drawerTab],
  ([open, tab]) => {
    if (open && tab === 'friends') {
      realtime.markFriendsRead()
    }
  },
)

const currentTrackAlbumTitle = computed(() => player.currentTrack?.album?.title || 'Single / Album')
</script>

<template>
  <aside
    class="relative z-20 h-full shrink-0 overflow-hidden bg-surface/85 transition-[width] duration-220 ease-[cubic-bezier(0.22,1,0.36,1)]"
    :class="ui.drawerOpen ? 'w-[332px]' : 'w-0'"
  >
    <div
      class="flex h-full w-[332px] flex-col border-l border-stone transition-opacity duration-150"
      :class="ui.drawerOpen ? 'opacity-100' : 'opacity-0 pointer-events-none'"
    >
      <!-- Drawer Header & Segmented Tabs -->
      <div class="flex h-16 shrink-0 items-center justify-between gap-2 border-b border-stone/70 px-4">
        <div class="grid flex-1 grid-cols-3 rounded-xl border border-stone bg-parchment/70 p-0.5">
          <button
            v-for="tab in tabs"
            :key="tab.id"
            type="button"
            class="h-8 rounded-[9px] text-[12px] font-semibold transition-all cursor-pointer"
            :class="
              ui.drawerTab === tab.id
                ? 'bg-emerald-900 text-ivory shadow-xs'
                : 'text-ink-muted hover:text-ink'
            "
            @click="ui.openDrawer(tab.id)"
          >
            {{ tab.label }}
          </button>
        </div>

        <button
          type="button"
          class="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl text-ink-muted transition-colors hover:bg-parchment hover:text-ink cursor-pointer"
          aria-label="Close right drawer"
          @click="ui.closeDrawer()"
        >
          <X class="h-4 w-4" />
        </button>
      </div>

      <!-- Drawer Body -->
      <div class="flex-1 overflow-y-auto p-4 aura-scroll-stable">
        <!-- TAB 1: QUEUE -->
        <div v-if="ui.drawerTab === 'queue'" class="space-y-5">
          <div>
            <p class="aura-eyebrow text-taupe">Now Playing</p>
            <div
              v-if="player.currentTrack"
              class="mt-2.5 flex items-center gap-3 rounded-2xl border border-stone bg-parchment/55 p-3"
            >
              <div class="h-12 w-12 shrink-0">
                <AuraImage
                  :src="player.currentTrack.album?.cover || ''"
                  size="sm"
                  :blurhash="player.currentTrack.album?.blurhash || ''"
                  :dominant-color="player.currentTrack.album?.color || ''"
                  rounded="rounded-xl"
                  :alt="player.currentTrack.title"
                >
                  <template #fallback>
                    <Disc3 class="h-5 w-5 text-emerald-800/70" />
                  </template>
                </AuraImage>
              </div>
              <div class="min-w-0 flex-1">
                <p class="truncate text-[13.5px] font-bold text-ink">
                  {{ player.currentTrack.title }}
                </p>
                <p class="truncate text-[12px] text-ink-muted">
                  {{ formatArtists(player.currentTrack) }}
                </p>
              </div>
              <span class="font-mono text-[11px] text-ink-muted tabular-nums">
                {{ formatDuration(player.durationMs) }}
              </span>
            </div>
            <div
              v-else
              class="mt-2.5 rounded-2xl border border-dashed border-stone bg-parchment/35 px-4 py-5 text-center text-[12.5px] text-ink-muted"
            >
              Nothing playing yet. Pick any track to begin.
            </div>
          </div>

          <div>
            <div class="flex items-center justify-between">
              <p class="aura-eyebrow text-taupe">
                Up Next <span class="tabular-nums">({{ player.queueIds.length }})</span>
              </p>
              <button
                v-if="player.queueIds.length > 0"
                type="button"
                class="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11.5px] font-semibold text-coral-hover transition-colors hover:bg-coral-soft/70 cursor-pointer"
                @click="player.clearQueue()"
              >
                <Trash2 class="h-3 w-3" />
                <span>Clear</span>
              </button>
            </div>

            <div v-if="player.queueTracks.length > 0" class="mt-2.5 space-y-1.5">
              <button
                v-for="(item, idx) in player.queueTracks"
                :key="`${item.id}-${idx}`"
                type="button"
                class="group flex w-full items-center gap-3 rounded-2xl p-2 text-left transition-colors hover:bg-parchment/70 cursor-pointer"
                @click="!item._loading && player.playTrack(item)"
              >
                <div class="relative h-10 w-10 shrink-0">
                  <div
                    v-if="item._loading"
                    class="flex h-full w-full items-center justify-center rounded-xl bg-parchment"
                  >
                    <AuraSpinner size="sm" />
                  </div>
                  <AuraImage
                    v-else
                    :src="item.album?.cover || ''"
                    size="sm"
                    :blurhash="item.album?.blurhash || ''"
                    :dominant-color="item.album?.color || ''"
                    rounded="rounded-xl"
                    :alt="item.title"
                  />
                  <div class="absolute inset-0 flex items-center justify-center rounded-xl bg-ink/45 text-white opacity-0 transition-opacity group-hover:opacity-100">
                    <Play class="h-3.5 w-3.5 fill-current" />
                  </div>
                </div>

                <div class="min-w-0 flex-1">
                  <p class="truncate text-[13px] font-semibold text-ink">
                    {{ item._loading ? 'Loading track...' : item.title }}
                  </p>
                  <p class="truncate text-[11.5px] text-ink-muted">
                    {{ item._loading ? 'Hydrating metadata' : formatArtists(item) }}
                  </p>
                </div>

                <span v-if="!item._loading" class="font-mono text-[11px] text-ink-muted tabular-nums">
                  {{ formatDuration(item.durationMs) }}
                </span>
              </button>
            </div>

            <div
              v-else
              class="mt-2.5 flex flex-col items-center rounded-2xl border border-dashed border-stone bg-parchment/35 px-4 py-8 text-center"
            >
              <ListMusic class="h-6 w-6 text-taupe/70" />
              <p class="mt-2 text-[13px] font-semibold text-ink">Queue is empty</p>
              <p class="mt-0.5 text-[12px] text-ink-muted">
                Tracks added to your queue will appear here.
              </p>
            </div>
          </div>
        </div>

        <!-- TAB 2: NOW PLAYING DETAILS -->
        <div v-else-if="ui.drawerTab === 'now-playing'" class="space-y-5">
          <div v-if="player.currentTrack" class="space-y-4">
            <div class="overflow-hidden rounded-[22px] border border-stone bg-parchment/40 p-2 shadow-xs">
              <AuraImage
                :src="player.currentTrack.album?.cover || ''"
                size="lg"
                :blurhash="player.currentTrack.album?.blurhash || ''"
                :dominant-color="player.currentTrack.album?.color || ''"
                rounded="rounded-[16px]"
                :alt="player.currentTrack.title"
              >
                <template #fallback>
                  <Disc3 class="h-12 w-12 text-emerald-800/50" />
                </template>
              </AuraImage>
            </div>

            <div>
              <span class="inline-flex items-center rounded-full bg-coral-soft px-2.5 py-0.5 font-mono text-[10.5px] font-semibold text-coral-hover uppercase">
                {{ player.bitrateLabel }}
              </span>
              <h3 class="mt-2 text-[19px] font-bold leading-snug tracking-tight text-ink">
                {{ player.currentTrack.title }}
              </h3>
              <p class="mt-0.5 text-[13.5px] font-medium text-ink-muted">
                {{ formatArtists(player.currentTrack) }}
              </p>
              <p class="mt-1 text-[12px] text-taupe">
                {{ currentTrackAlbumTitle }}
              </p>
            </div>

            <div class="space-y-2.5 rounded-2xl border border-stone bg-parchment/55 p-3.5">
              <div class="flex items-center justify-between text-[12px]">
                <span class="text-ink-muted">Measured loudness</span>
                <span class="font-mono font-semibold text-ink tabular-nums">
                  {{ player.loudness !== null ? `${player.loudness.toFixed(1)} LUFS` : 'Standard' }}
                </span>
              </div>
              <div class="flex items-center justify-between text-[12px]">
                <span class="text-ink-muted">Normalize (-14 LUFS)</span>
                <button
                  type="button"
                  class="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold transition-colors cursor-pointer"
                  :class="
                    player.normalizationEnabled
                      ? 'bg-emerald-900 text-ivory'
                      : 'bg-surface text-ink-muted border border-stone'
                  "
                  @click="player.toggleNormalization()"
                >
                  <Sliders class="h-3 w-3" />
                  <span>{{ player.normalizationEnabled ? 'On' : 'Off' }}</span>
                </button>
              </div>
            </div>
          </div>

          <div
            v-else
            class="flex flex-col items-center rounded-2xl border border-dashed border-stone bg-parchment/35 px-4 py-10 text-center"
          >
            <Disc3 class="h-7 w-7 text-taupe/70" />
            <p class="mt-2.5 text-[13px] font-semibold text-ink">No active track</p>
            <p class="mt-1 text-[12px] text-ink-muted">
              Start playing music to inspect artwork and stream diagnostics.
            </p>
          </div>
        </div>

        <!-- TAB 3: FRIEND ACTIVITY -->
        <div v-else class="space-y-3">
          <div class="flex items-center justify-between">
            <p class="aura-eyebrow text-taupe">Live Listening</p>
            <span class="font-mono text-[10.5px] text-emerald-800">
              {{ realtime.isConnected ? 'Live' : 'Offline' }}
            </span>
          </div>

          <div v-if="realtime.friendActivity.length > 0" class="space-y-2">
            <div
              v-for="entry in realtime.friendActivity"
              :key="entry.id"
              class="flex items-start gap-3 rounded-2xl border border-stone bg-parchment/45 p-3 transition-colors hover:bg-parchment/75"
            >
              <div class="h-9 w-9 shrink-0">
                <AuraImage
                  :src="entry.user?.avatar || ''"
                  size="sm"
                  rounded="rounded-full"
                  :fallback-text="(entry.user?.displayName || entry.user?.username || 'F').slice(0, 2).toUpperCase()"
                  :alt="entry.user?.displayName"
                />
              </div>
              <div class="min-w-0 flex-1">
                <div class="flex items-center justify-between gap-2">
                  <router-link
                    v-if="entry.user?.username"
                    :to="`/user/${entry.user.username}`"
                    class="truncate text-[12.5px] font-bold text-ink hover:underline"
                  >
                    {{ entry.user?.displayName || entry.user?.username }}
                  </router-link>
                  <p v-else class="truncate text-[12.5px] font-bold text-ink">
                    {{ entry.user?.displayName || entry.user?.username }}
                  </p>
                  <span class="shrink-0 font-mono text-[10px] text-taupe">
                    {{ formatRelativeTime(entry.playedAt) }}
                  </span>
                </div>
                <p class="mt-0.5 truncate text-[12.5px] font-medium text-emerald-800">
                  {{ entry.track?.title }}
                </p>
                <p class="truncate text-[11.5px] text-ink-muted">
                  {{ formatArtists(entry.track) }}
                </p>
              </div>
            </div>
          </div>

          <div
            v-else
            class="flex flex-col items-center rounded-2xl border border-dashed border-stone bg-parchment/35 px-4 py-10 text-center"
          >
            <Users class="h-6 w-6 text-taupe/70" />
            <p class="mt-2.5 text-[13px] font-semibold text-ink">No live friend activity yet</p>
            <p class="mt-1 text-[12px] leading-relaxed text-ink-muted">
              When users you follow finish qualifying plays while you are online, they stream here in real time.
            </p>
          </div>
        </div>
      </div>
    </div>
  </aside>
</template>
