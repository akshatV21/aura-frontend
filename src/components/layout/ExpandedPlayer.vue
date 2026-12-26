<script setup>
import { computed } from 'vue'
import {
  ChevronDown,
  Disc3,
  Heart,
  Pause,
  Play,
  Repeat,
  Repeat1,
  Shuffle,
  SkipBack,
  SkipForward,
  Sliders,
} from 'lucide-vue-next'
import AuraImage from '@/components/media/AuraImage.vue'
import WaveformScrubber from '@/components/media/WaveformScrubber.vue'
import AuraLogo from '@/components/ui/AuraLogo.vue'
import AuraSpinner from '@/components/ui/AuraSpinner.vue'
import { useLibraryStore } from '@/stores/library'
import { usePlayerStore } from '@/stores/player'
import { useUiStore } from '@/stores/ui'
import { formatArtists, formatDuration } from '@/utils/format'

const ui = useUiStore()
const player = usePlayerStore()
const library = useLibraryStore()

const isLiked = computed(() => library.isTrackLiked(player.currentTrackId))

const bgStyle = computed(() => {
  const color = player.currentTrack?.album?.color
  if (!color) return {}
  return {
    backgroundImage: `radial-gradient(55% 65% at 22% 20%, ${color}33 0%, transparent 65%), radial-gradient(64% 72% at 92% 8%, rgba(238, 107, 71, 0.24) 0%, transparent 68%), linear-gradient(155deg, #104F47 0%, #0E3B35 54%, #0B2D28 100%)`,
  }
})
</script>

<template>
  <Transition name="panel-fade">
    <div
      v-if="ui.expandedPlayerOpen && player.currentTrack"
      class="aura-emerald-hero fixed inset-0 z-40 flex flex-col justify-between p-8 text-ivory lg:px-14 lg:py-10"
      :style="bgStyle"
    >
      <!-- Top Bar -->
      <div class="flex items-center justify-between">
        <AuraLogo size="sm" tone="dark" />

        <div class="flex items-center gap-3">
          <button
            type="button"
            class="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/8 px-3.5 py-1.5 font-mono text-[11px] font-medium text-ivory/90 transition-colors hover:bg-white/14 cursor-pointer"
            @click="player.toggleNormalization()"
          >
            <Sliders class="h-3.5 w-3.5 text-mint" />
            <span>{{ player.normalizationEnabled ? '-14 LUFS Norm On' : 'Norm Off' }}</span>
          </button>

          <button
            type="button"
            class="flex h-10 w-10 items-center justify-center rounded-full border border-white/15 bg-white/10 text-ivory transition-colors hover:bg-white/20 cursor-pointer"
            aria-label="Minimize expanded player"
            @click="ui.toggleExpandedPlayer(false)"
          >
            <ChevronDown class="h-5 w-5" />
          </button>
        </div>
      </div>

      <!-- Center Showcase -->
      <div class="mx-auto flex w-full max-w-[820px] flex-col items-center text-center">
        <div class="w-full max-w-[320px] rounded-[28px] border border-white/12 bg-white/8 p-2.5 shadow-[0_30px_70px_-20px_rgba(0,0,0,0.6)]">
          <AuraImage
            :src="player.currentTrack.album?.cover || ''"
            size="lg"
            :blurhash="player.currentTrack.album?.blurhash || ''"
            :dominant-color="player.currentTrack.album?.color || ''"
            rounded="rounded-[20px]"
            :alt="player.currentTrack.title"
          >
            <template #fallback>
              <Disc3 class="h-16 w-16 text-sage/75" />
            </template>
          </AuraImage>
        </div>

        <div class="mt-7 flex items-center gap-3">
          <span class="rounded-full bg-white/10 px-3 py-0.5 font-mono text-[11px] uppercase tracking-wider text-mint">
            {{ player.bitrateLabel }}
          </span>
          <span v-if="player.currentTrack.album?.title" class="text-[12.5px] text-sage">
            {{ player.currentTrack.album.title }}
          </span>
        </div>

        <div class="mt-2.5 flex items-center gap-3">
          <h2 class="text-[32px] font-bold tracking-[-0.03em] text-ivory">
            {{ player.currentTrack.title }}
          </h2>
          <button
            type="button"
            class="flex h-9 w-9 items-center justify-center rounded-full transition-colors cursor-pointer"
            :class="isLiked ? 'text-coral' : 'text-sage hover:text-ivory'"
            @click="library.toggleLikeTrack(player.currentTrack)"
          >
            <Heart class="h-5 w-5" :class="isLiked ? 'fill-current' : ''" />
          </button>
        </div>

        <p class="mt-1 text-[16px] font-medium text-sage">
          {{ formatArtists(player.currentTrack) }}
        </p>

        <!-- Large Still Waveform Scrubber -->
        <div class="mt-7 w-full space-y-2">
          <WaveformScrubber
            :peaks="player.peaks"
            :position-ms="player.positionMs"
            :duration-ms="player.durationMs"
            size="lg"
            @seek="player.seek($event)"
          />
          <div class="flex items-center justify-between font-mono text-[12px] text-sage tabular-nums">
            <span>{{ formatDuration(player.positionMs) }}</span>
            <span>{{ formatDuration(player.durationMs) }}</span>
          </div>
        </div>

        <!-- Transport -->
        <div class="mt-5 flex items-center gap-5">
          <button
            type="button"
            class="flex h-10 w-10 items-center justify-center rounded-full transition-colors cursor-pointer"
            :class="player.shuffle ? 'bg-white/12 text-mint' : 'text-sage hover:text-ivory'"
            @click="player.toggleShuffle()"
          >
            <Shuffle class="h-5 w-5" />
          </button>

          <button
            type="button"
            class="flex h-11 w-11 items-center justify-center rounded-full text-ivory transition-colors hover:bg-white/10 cursor-pointer"
            @click="player.previous()"
          >
            <SkipBack class="h-6 w-6 fill-current" />
          </button>

          <button
            type="button"
            class="flex h-15 w-15 items-center justify-center rounded-full bg-coral text-white shadow-[0_14px_30px_-8px_rgba(238,107,71,0.75)] transition-colors hover:bg-coral-hover cursor-pointer"
            @click="player.togglePlay()"
          >
            <AuraSpinner v-if="player.isLoadingTrack || player.isBuffering" size="md" />
            <Pause v-else-if="player.isPlaying" class="h-6 w-6 fill-current" />
            <Play v-else class="ml-0.5 h-6 w-6 fill-current" />
          </button>

          <button
            type="button"
            class="flex h-11 w-11 items-center justify-center rounded-full text-ivory transition-colors hover:bg-white/10 cursor-pointer"
            @click="player.next()"
          >
            <SkipForward class="h-6 w-6 fill-current" />
          </button>

          <button
            type="button"
            class="flex h-10 w-10 items-center justify-center rounded-full transition-colors cursor-pointer"
            :class="player.repeat !== 'off' ? 'bg-white/12 text-mint' : 'text-sage hover:text-ivory'"
            @click="player.cycleRepeat()"
          >
            <Repeat1 v-if="player.repeat === 'track'" class="h-5 w-5" />
            <Repeat v-else class="h-5 w-5" />
          </button>
        </div>
      </div>

      <!-- Footer Queue Hint -->
      <div class="flex items-center justify-center text-[12.5px] text-sage/90">
        <span v-if="player.queueTracks.length > 0">
          Up next: <strong class="text-ivory">{{ player.queueTracks[0].title || 'Loading...' }}</strong>
        </span>
        <span v-else class="font-mono text-[11px] uppercase tracking-wider">
          Press Esc to close
        </span>
      </div>
    </div>
  </Transition>
</template>
