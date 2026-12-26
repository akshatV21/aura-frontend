<script setup>
import { Disc3, ListMusic, Mic2, Play } from 'lucide-vue-next'
import AuraImage from './AuraImage.vue'

defineProps({
  title: {
    type: String,
    required: true,
  },
  subtitle: {
    type: String,
    default: '',
  },
  image: {
    type: String,
    default: '',
  },
  blurhash: {
    type: String,
    default: '',
  },
  color: {
    type: String,
    default: '',
  },
  kind: {
    type: String,
    default: 'album',
    validator: v => ['album', 'artist', 'playlist'].includes(v),
  },
  badge: {
    type: String,
    default: '',
  },
  to: {
    type: [String, Object],
    required: true,
  },
  playable: {
    type: Boolean,
    default: true,
  },
})

const emit = defineEmits(['play'])
</script>

<template>
  <router-link
    :to="to"
    draggable="false"
    class="aura-card group block rounded-[22px] p-3.5 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-[0_14px_30px_-14px_rgba(14,59,53,0.2)]"
  >
    <div class="relative">
      <AuraImage
        :src="image"
        size="md"
        :blurhash="blurhash"
        :dominant-color="color"
        :rounded="kind === 'artist' ? 'rounded-full' : 'rounded-[16px]'"
        :alt="title"
      >
        <template #fallback>
          <Mic2 v-if="kind === 'artist'" class="h-9 w-9 text-emerald-800/55" />
          <ListMusic v-else-if="kind === 'playlist'" class="h-9 w-9 text-emerald-800/55" />
          <Disc3 v-else class="h-9 w-9 text-emerald-800/55" />
        </template>
      </AuraImage>

      <span
        v-if="badge"
        class="absolute top-2.5 left-2.5 z-20 rounded-full bg-surface/90 px-2 py-0.5 font-mono text-[10px] font-semibold tracking-wider text-ink uppercase shadow-xs backdrop-blur-xs"
      >
        {{ badge }}
      </span>

      <button
        v-if="playable"
        type="button"
        class="absolute right-2.5 bottom-2.5 z-20 flex h-10 w-10 translate-y-1.5 items-center justify-center rounded-full bg-coral text-white opacity-0 shadow-[0_10px_22px_-6px_rgba(238,107,71,0.8)] transition-all duration-200 group-hover:translate-y-0 group-hover:opacity-100 hover:bg-coral-hover cursor-pointer"
        :aria-label="`Play ${title}`"
        @click.stop.prevent="emit('play')"
      >
        <Play class="ml-0.5 h-4.5 w-4.5 fill-current" />
      </button>
    </div>

    <div class="mt-3" :class="kind === 'artist' ? 'text-center' : ''">
      <p class="truncate text-[14px] font-bold tracking-[-0.01em] text-ink">
        {{ title }}
      </p>
      <p v-if="subtitle" class="mt-0.5 truncate text-[12px] text-ink-muted">
        {{ subtitle }}
      </p>
    </div>
  </router-link>
</template>
