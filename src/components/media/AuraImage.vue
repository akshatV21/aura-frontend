<script setup>
import { computed, onMounted, ref, watch } from 'vue'
import { decode } from 'blurhash'
import { resolveBannerUrl, resolveImageUrl } from '@/api/mediaUrl'

const props = defineProps({
  src: {
    type: String,
    default: '',
  },
  size: {
    type: String,
    default: 'md',
    validator: v => ['sm', 'md', 'lg'].includes(v),
  },
  kind: {
    type: String,
    default: 'square',
    validator: v => ['square', 'banner'].includes(v),
  },
  fill: {
    type: Boolean,
    default: false,
  },
  blurhash: {
    type: String,
    default: '',
  },
  dominantColor: {
    type: String,
    default: '',
  },
  alt: {
    type: String,
    default: '',
  },
  rounded: {
    type: String,
    default: 'rounded-2xl',
  },
  fallbackText: {
    type: String,
    default: '',
  },
})

const canvasRef = ref(null)
const loaded = ref(false)
const errored = ref(false)

const resolvedUrl = computed(() => {
  if (!props.src) return null
  return props.kind === 'banner'
    ? resolveBannerUrl(props.src, props.size)
    : resolveImageUrl(props.src, props.size)
})

const aspectClass = computed(() => {
  if (props.fill) return 'h-full w-full'
  return props.kind === 'banner' ? 'w-full aspect-[16/5]' : 'w-full aspect-square'
})

const fallbackTextClass = computed(() => {
  if (props.size === 'sm') return 'text-[11px] font-bold leading-none tracking-tight'
  if (props.size === 'lg') return 'text-3xl font-bold leading-none tracking-tight'
  return 'text-base font-bold leading-none tracking-tight'
})

const baseStyle = computed(() => ({
  backgroundColor: props.dominantColor || '#EFE8DA',
}))

function drawBlurhash() {
  const canvas = canvasRef.value
  if (!canvas || !props.blurhash) return

  try {
    const width = 32
    const height = props.kind === 'banner' ? 12 : 32
    const pixels = decode(props.blurhash, width, height)
    canvas.width = width
    canvas.height = height
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    const imageData = ctx.createImageData(width, height)
    imageData.data.set(pixels)
    ctx.putImageData(imageData, 0, 0)
  } catch {
    // Ignore malformed blurhash strings gracefully
  }
}

watch(
  () => resolvedUrl.value,
  () => {
    loaded.value = false
    errored.value = false
  },
)

watch(
  () => props.blurhash,
  () => {
    drawBlurhash()
  },
)

onMounted(() => {
  drawBlurhash()
})
</script>

<template>
  <div
    class="relative block overflow-hidden select-none"
    :class="[aspectClass, rounded]"
    :style="baseStyle"
  >
    <canvas
      v-if="blurhash"
      ref="canvasRef"
      class="absolute inset-0 h-full w-full object-cover transition-opacity duration-300"
      :class="loaded && !errored ? 'opacity-0' : 'opacity-100'"
      aria-hidden="true"
    />

    <img
      v-if="resolvedUrl && !errored"
      :src="resolvedUrl"
      :alt="alt"
      loading="lazy"
      decoding="async"
      class="absolute inset-0 z-10 block h-full w-full object-cover transition-opacity duration-300 ease-out"
      :class="loaded ? 'opacity-100' : 'opacity-0'"
      @load="loaded = true"
      @error="errored = true"
    />

    <div
      v-else-if="!blurhash || errored || !resolvedUrl"
      class="absolute inset-0 z-10 flex items-center justify-center bg-gradient-to-br from-emerald-800/15 via-parchment to-coral-soft/65 text-emerald-900"
    >
      <span v-if="fallbackText" class="uppercase opacity-80" :class="fallbackTextClass">
        {{ fallbackText }}
      </span>
      <slot v-else name="fallback" />
    </div>
  </div>
</template>
