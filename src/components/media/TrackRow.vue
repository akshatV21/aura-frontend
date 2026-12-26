<script setup>
import { computed } from 'vue'
import { Disc3, Heart, MoreHorizontal, Pause, Play } from 'lucide-vue-next'
import AuraImage from '@/components/media/AuraImage.vue'
import AuraSpinner from '@/components/ui/AuraSpinner.vue'
import { useContextMenuStore } from '@/stores/contextMenu'
import { useLibraryStore } from '@/stores/library'
import { usePlayerStore } from '@/stores/player'
import { formatCount, formatDuration } from '@/utils/format'

const props = defineProps({
  track: {
    type: Object,
    required: true,
  },
  index: {
    type: Number,
    default: 1,
  },
  showCover: {
    type: Boolean,
    default: true,
  },
  showAlbum: {
    type: Boolean,
    default: true,
  },
  showPlays: {
    type: Boolean,
    default: false,
  },
  disabled: {
    type: Boolean,
    default: false,
  },
})

const emit = defineEmits(['play'])

const player = usePlayerStore()
const library = useLibraryStore()
const contextMenu = useContextMenuStore()

const isCurrent = computed(() => player.currentTrackId === props.track?.id)
const isPlayingThis = computed(() => isCurrent.value && player.isPlaying)
const isBufferingThis = computed(() => isCurrent.value && (player.isLoadingTrack || player.isBuffering))
const isLiked = computed(() => library.isTrackLiked(props.track?.id))

const artistItems = computed(() => {
  const list = props.track?.artists
  if (!Array.isArray(list)) return []
  return list
    .map(item => item?.artist || item)
    .filter(a => a && a.name)
})

function handlePrimaryClick() {
  if (props.disabled) return
  if (isCurrent.value) {
    player.togglePlay()
    return
  }
  emit('play', props.track)
}
</script>

<template>
  <div
    class="group flex h-14 items-center gap-3 rounded-2xl px-3 transition-colors select-none"
    :class="[
      disabled ? 'opacity-50 pointer-events-none' : '',
      isCurrent ? 'bg-mint-soft/70 text-emerald-950' : 'hover:bg-parchment/75',
    ]"
    @dblclick="handlePrimaryClick"
    @contextmenu.prevent="contextMenu.openTrackMenu($event, track)"
  >
    <!-- Index / Play CTA -->
    <button
      type="button"
      class="relative flex h-8 w-8 shrink-0 items-center justify-center cursor-pointer"
      :aria-label="isPlayingThis ? `Pause ${track.title}` : `Play ${track.title}`"
      @click="handlePrimaryClick"
    >
      <span
        class="font-mono text-[12px] text-ink-muted tabular-nums transition-opacity"
        :class="isCurrent ? 'opacity-0' : 'group-hover:opacity-0'"
      >
        {{ index }}
      </span>
      <span
        class="absolute inset-0 flex items-center justify-center rounded-full transition-opacity"
        :class="
          isCurrent
            ? 'bg-coral text-white opacity-100 shadow-xs'
            : 'bg-ink text-ivory opacity-0 group-hover:opacity-100'
        "
      >
        <AuraSpinner v-if="isBufferingThis" size="sm" />
        <Pause v-else-if="isPlayingThis" class="h-3.5 w-3.5 fill-current" />
        <Play v-else class="ml-0.5 h-3.5 w-3.5 fill-current" />
      </span>
    </button>

    <!-- Cover + Title + Artists -->
    <div class="flex min-w-0 flex-1 items-center gap-3">
      <div v-if="showCover" class="h-10 w-10 shrink-0">
        <AuraImage
          :src="track.album?.cover || ''"
          size="sm"
          :blurhash="track.album?.blurhash || ''"
          :dominant-color="track.album?.color || ''"
          rounded="rounded-xl"
          :alt="track.title"
        >
          <template #fallback>
            <Disc3 class="h-4 w-4 text-emerald-800/60" />
          </template>
        </AuraImage>
      </div>

      <div class="min-w-0 flex-1">
        <div class="flex items-center gap-1.5">
          <button
            type="button"
            class="truncate text-left text-[13.5px] font-semibold tracking-[-0.01em] hover:underline cursor-pointer"
            :class="isCurrent ? 'text-emerald-900' : 'text-ink'"
            @click="handlePrimaryClick"
          >
            {{ track.title }}
          </button>
          <span
            v-if="track.explicit"
            class="inline-flex h-4 shrink-0 items-center rounded-[4px] bg-stone px-1 font-mono text-[9.5px] font-bold text-ink-muted"
            title="Explicit"
          >
            E
          </span>
        </div>

        <p class="mt-0.5 truncate text-[12px] text-ink-muted">
          <template v-if="artistItems.length > 0">
            <template v-for="(artist, aIdx) in artistItems" :key="artist.id || aIdx">
              <router-link
                v-if="artist.slug"
                :to="`/artist/${artist.slug}`"
                class="hover:text-ink hover:underline"
                @click.stop
              >
                {{ artist.name }}
              </router-link>
              <span v-else>{{ artist.name }}</span>
              <span v-if="aIdx < artistItems.length - 1">, </span>
            </template>
          </template>
          <span v-else>Unknown Artist</span>
        </p>
      </div>
    </div>

    <!-- Optional Album Column -->
    <div v-if="showAlbum" class="hidden w-[24%] min-w-0 md:block">
      <router-link
        v-if="track.album?.id"
        :to="`/album/${track.album.id}`"
        class="block truncate text-[12.5px] text-ink-muted hover:text-ink hover:underline"
      >
        {{ track.album.title }}
      </router-link>
    </div>

    <!-- Optional Play Count Column -->
    <div
      v-if="showPlays"
      class="hidden w-20 text-right font-mono text-[12px] text-ink-muted tabular-nums sm:block"
    >
      {{ formatCount(track.playCount) }}
    </div>

    <!-- Right Controls: Like, Duration, Context Menu -->
    <div class="flex shrink-0 items-center gap-1.5">
      <button
        type="button"
        class="flex h-8 w-8 items-center justify-center rounded-full transition-colors cursor-pointer"
        :class="
          isLiked
            ? 'text-coral opacity-100'
            : 'text-ink-muted opacity-0 group-hover:opacity-100 hover:bg-surface hover:text-ink'
        "
        :aria-label="isLiked ? 'Remove from Liked Songs' : 'Add to Liked Songs'"
        @click.stop="library.toggleLikeTrack(track)"
      >
        <Heart class="h-4 w-4" :class="isLiked ? 'fill-current' : ''" />
      </button>

      <span class="w-11 text-right font-mono text-[12px] text-ink-muted tabular-nums">
        {{ formatDuration(track.durationMs) }}
      </span>

      <button
        type="button"
        class="flex h-8 w-8 items-center justify-center rounded-full text-ink-muted opacity-0 transition-all group-hover:opacity-100 hover:bg-surface hover:text-ink cursor-pointer"
        aria-label="More options"
        @click.stop="contextMenu.openTrackMenu($event, track)"
      >
        <MoreHorizontal class="h-4 w-4" />
      </button>
    </div>
  </div>
</template>
