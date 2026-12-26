<script setup>
import { computed, ref } from 'vue'
import {
  Disc3,
  Heart,
  ListMusic,
  Maximize2,
  MonitorSpeaker,
  Pause,
  Play,
  Repeat,
  Repeat1,
  Shuffle,
  SkipBack,
  SkipForward,
  Volume2,
  VolumeX,
} from 'lucide-vue-next'
import AuraImage from '@/components/media/AuraImage.vue'
import WaveformScrubber from '@/components/media/WaveformScrubber.vue'
import AuraSpinner from '@/components/ui/AuraSpinner.vue'
import { useLibraryStore } from '@/stores/library'
import { usePlayerStore } from '@/stores/player'
import { useRealtimeStore } from '@/stores/realtime'
import { useUiStore } from '@/stores/ui'
import { formatArtists, formatDuration } from '@/utils/format'

const player = usePlayerStore()
const library = useLibraryStore()
const realtime = useRealtimeStore()
const ui = useUiStore()

const isLiked = computed(() => library.isTrackLiked(player.currentTrackId))

const dockAccentStyle = computed(() => {
  const color = player.currentTrack?.album?.color
  if (!color) return {}
  return {
    backgroundImage: `radial-gradient(50% 130% at 15% 0%, ${color}2B 0%, transparent 65%), radial-gradient(64% 72% at 92% 8%, rgba(238, 107, 71, 0.22) 0%, transparent 68%), linear-gradient(155deg, #104F47 0%, #0E3B35 56%, #0B2D28 100%)`,
  }
})

const volumeTrackRef = ref(null)
const isDraggingVolume = ref(false)

function updateVolumeFromPointer(clientX) {
  const el = volumeTrackRef.value
  if (!el) return
  const rect = el.getBoundingClientRect()
  if (rect.width <= 0) return
  const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width))
  player.setVolume(Math.round(ratio * 100))
}

function handleVolumePointerDown(event) {
  event.currentTarget.setPointerCapture?.(event.pointerId)
  isDraggingVolume.value = true
  updateVolumeFromPointer(event.clientX)
}

function handleVolumePointerMove(event) {
  if (!isDraggingVolume.value) return
  updateVolumeFromPointer(event.clientX)
}

function handleVolumePointerUp() {
  isDraggingVolume.value = false
}

const effectiveVolume = computed(() => (player.muted ? 0 : player.volume))
</script>

<template>
  <footer
    class="aura-emerald-hero relative z-30 flex h-[88px] shrink-0 items-center justify-between gap-6 border-t border-white/10 px-6 text-ivory"
    :style="dockAccentStyle"
  >
    <!-- LEFT ZONE: Active Track & Like -->
    <div class="flex w-[28%] min-w-[220px] items-center gap-3.5">
      <div
        class="h-14 w-14 shrink-0 overflow-hidden rounded-2xl border border-white/12 shadow-md transition-opacity duration-200 hover:opacity-90 cursor-pointer"
        @click="player.currentTrack && ui.toggleExpandedPlayer(true)"
      >
        <AuraImage
          v-if="player.currentTrack"
          :src="player.currentTrack.album?.cover || ''"
          size="sm"
          :blurhash="player.currentTrack.album?.blurhash || ''"
          :dominant-color="player.currentTrack.album?.color || ''"
          rounded="rounded-none"
          :alt="player.currentTrack.title"
        >
          <template #fallback>
            <div class="flex h-full w-full items-center justify-center bg-emerald-800/80 text-sage">
              <Disc3 class="h-6 w-6" />
            </div>
          </template>
        </AuraImage>
        <div
          v-else
          class="flex h-full w-full items-center justify-center bg-white/8 text-sage/75"
        >
          <Disc3 class="h-5 w-5" />
        </div>
      </div>

      <div class="min-w-0 flex-1">
        <p class="truncate text-[14px] font-bold tracking-tight text-ivory">
          {{ player.currentTrack ? player.currentTrack.title : 'Ready to listen' }}
        </p>
        <p class="mt-0.5 truncate text-[12px] text-sage">
          {{ player.currentTrack ? formatArtists(player.currentTrack) : 'Select any track from the catalog' }}
        </p>
      </div>

      <button
        v-if="player.currentTrack"
        type="button"
        class="flex h-8 w-8 shrink-0 items-center justify-center rounded-full transition-colors duration-150 cursor-pointer"
        :class="isLiked ? 'text-coral' : 'text-sage hover:text-ivory'"
        :aria-label="isLiked ? 'Unlike track' : 'Like track'"
        @click="library.toggleLikeTrack(player.currentTrack)"
      >
        <Heart class="h-4.5 w-4.5" :class="isLiked ? 'fill-current' : ''" />
      </button>
    </div>

    <!-- CENTER ZONE: Transport + Still Waveform Scrubber -->
    <div class="flex max-w-[560px] flex-1 flex-col items-center justify-center gap-1.5">
      <div class="flex items-center gap-3.5">
        <button
          type="button"
          class="flex h-8 w-8 items-center justify-center rounded-full transition-colors cursor-pointer"
          :class="player.shuffle ? 'text-mint bg-white/10' : 'text-sage hover:text-ivory'"
          aria-label="Toggle shuffle"
          title="Shuffle (S)"
          @click="player.toggleShuffle()"
        >
          <Shuffle class="h-4 w-4" />
        </button>

        <button
          type="button"
          class="flex h-8 w-8 items-center justify-center rounded-full text-ivory/85 transition-colors hover:bg-white/10 hover:text-ivory disabled:opacity-40 cursor-pointer"
          :disabled="!player.currentTrack"
          aria-label="Previous track"
          @click="player.previous()"
        >
          <SkipBack class="h-4.5 w-4.5 fill-current" />
        </button>

        <button
          type="button"
          class="flex h-10 w-10 items-center justify-center rounded-full bg-coral text-white shadow-[0_8px_22px_-6px_rgba(238,107,71,0.75)] transition-colors duration-150 hover:bg-coral-hover disabled:opacity-50 cursor-pointer"
          :disabled="!player.currentTrack"
          :aria-label="player.isPlaying ? 'Pause' : 'Play'"
          title="Play / Pause (Space)"
          @click="player.togglePlay()"
        >
          <AuraSpinner v-if="player.isLoadingTrack || player.isBuffering" size="sm" />
          <Pause v-else-if="player.isPlaying" class="h-4.5 w-4.5 fill-current" />
          <Play v-else class="ml-0.5 h-4.5 w-4.5 fill-current" />
        </button>

        <button
          type="button"
          class="flex h-8 w-8 items-center justify-center rounded-full text-ivory/85 transition-colors hover:bg-white/10 hover:text-ivory disabled:opacity-40 cursor-pointer"
          :disabled="!player.currentTrack && player.queueIds.length === 0"
          aria-label="Next track"
          @click="player.next()"
        >
          <SkipForward class="h-4.5 w-4.5 fill-current" />
        </button>

        <button
          type="button"
          class="flex h-8 w-8 items-center justify-center rounded-full transition-colors cursor-pointer"
          :class="player.repeat !== 'off' ? 'text-mint bg-white/10' : 'text-sage hover:text-ivory'"
          aria-label="Cycle repeat mode"
          title="Repeat (R)"
          @click="player.cycleRepeat()"
        >
          <Repeat1 v-if="player.repeat === 'track'" class="h-4 w-4" />
          <Repeat v-else class="h-4 w-4" />
        </button>
      </div>

      <div class="flex w-full items-center gap-3">
        <span class="w-10 text-right font-mono text-[11px] text-sage tabular-nums">
          {{ formatDuration(player.positionMs) }}
        </span>

        <WaveformScrubber
          :peaks="player.peaks"
          :position-ms="player.positionMs"
          :duration-ms="player.durationMs"
          :disabled="!player.currentTrack"
          size="md"
          @seek="player.seek($event)"
        />

        <span class="w-10 font-mono text-[11px] text-sage tabular-nums">
          {{ formatDuration(player.durationMs) }}
        </span>
      </div>
    </div>

    <!-- RIGHT ZONE: Remote Handoff, Queue, Devices, Volume, Expand -->
    <div class="flex w-[28%] min-w-[220px] items-center justify-end gap-2">
      <!-- Active Remote Device Pill -->
      <button
        v-if="!player.isActiveDevice && player.currentTrack"
        type="button"
        class="hidden items-center gap-1.5 rounded-full bg-mint-soft/20 border border-mint/35 px-2.5 py-1 text-[11px] font-semibold text-mint hover:bg-mint-soft/30 xl:inline-flex cursor-pointer"
        @click="player.transferToDevice(realtime.deviceId)"
      >
        <MonitorSpeaker class="h-3 w-3" />
        <span>Listen here</span>
      </button>

      <button
        type="button"
        class="flex h-8 w-8 items-center justify-center rounded-xl transition-colors cursor-pointer"
        :class="ui.drawerOpen && ui.drawerTab === 'queue' ? 'bg-white/14 text-mint' : 'text-sage hover:bg-white/10 hover:text-ivory'"
        title="Queue (Q)"
        aria-label="Toggle queue"
        @click="ui.toggleDrawer('queue')"
      >
        <ListMusic class="h-4 w-4" />
      </button>

      <button
        type="button"
        class="flex h-8 w-8 items-center justify-center rounded-xl transition-colors cursor-pointer"
        :class="ui.devicePopoverOpen ? 'bg-white/14 text-mint' : 'text-sage hover:bg-white/10 hover:text-ivory'"
        title="Connect devices"
        aria-label="Connect devices"
        @click="ui.toggleDevicePopover()"
      >
        <MonitorSpeaker class="h-4 w-4" />
      </button>

      <div class="flex items-center gap-2 pl-1">
        <button
          type="button"
          class="flex h-8 w-8 items-center justify-center rounded-xl text-sage transition-colors hover:bg-white/10 hover:text-ivory cursor-pointer"
          aria-label="Toggle mute"
          title="Mute (M)"
          @click="player.toggleMute()"
        >
          <VolumeX v-if="player.muted || player.volume === 0" class="h-4 w-4 text-coral" />
          <Volume2 v-else class="h-4 w-4" />
        </button>

        <div
          ref="volumeTrackRef"
          role="slider"
          tabindex="0"
          aria-label="Volume"
          :aria-valuemin="0"
          :aria-valuemax="100"
          :aria-valuenow="effectiveVolume"
          class="group relative flex h-6 w-22 cursor-pointer items-center touch-none select-none"
          @pointerdown="handleVolumePointerDown"
          @pointermove="handleVolumePointerMove"
          @pointerup="handleVolumePointerUp"
          @pointercancel="handleVolumePointerUp"
        >
          <div class="relative h-1.5 w-full overflow-hidden rounded-full bg-white/20">
            <div
              class="h-full rounded-full bg-coral transition-[width] duration-75"
              :style="{ width: `${effectiveVolume}%` }"
            />
          </div>
          <div
            class="pointer-events-none absolute h-3 w-3 -translate-x-1/2 rounded-full bg-ivory shadow-sm opacity-0 transition-opacity group-hover:opacity-100"
            :class="isDraggingVolume ? 'opacity-100' : ''"
            :style="{ left: `${effectiveVolume}%` }"
          />
        </div>
      </div>

      <button
        type="button"
        class="flex h-8 w-8 items-center justify-center rounded-xl text-sage transition-colors hover:bg-white/10 hover:text-ivory disabled:opacity-40 cursor-pointer"
        :disabled="!player.currentTrack"
        title="Expanded player"
        aria-label="Open expanded player"
        @click="ui.toggleExpandedPlayer(true)"
      >
        <Maximize2 class="h-4 w-4" />
      </button>
    </div>
  </footer>
</template>
