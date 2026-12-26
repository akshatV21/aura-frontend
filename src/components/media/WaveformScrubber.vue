<script setup>
import { computed, ref } from 'vue'
import { formatDuration } from '@/utils/format'

const props = defineProps({
  peaks: {
    type: Array,
    default: null,
  },
  positionMs: {
    type: Number,
    default: 0,
  },
  durationMs: {
    type: Number,
    default: 0,
  },
  disabled: {
    type: Boolean,
    default: false,
  },
  size: {
    type: String,
    default: 'md',
    validator: v => ['md', 'lg'].includes(v),
  },
})

const emit = defineEmits(['seek'])

const trackRef = ref(null)
const isDragging = ref(false)
const hoverRatio = ref(null)
const dragRatio = ref(null)

const targetCount = computed(() => (props.size === 'lg' ? 120 : 88))

// Deterministic static contour when track peaks are absent or loading
const fallbackContour = computed(() => {
  const count = targetCount.value
  return Array.from({ length: count }, (_, idx) => {
    const wave =
      0.34 +
      0.22 * Math.sin(idx * 0.28) +
      0.16 * Math.cos(idx * 0.67) +
      0.12 * Math.sin(idx * 1.13)
    return Math.max(0.14, Math.min(0.92, wave))
  })
})

const displayBars = computed(() => {
  const source = Array.isArray(props.peaks) && props.peaks.length > 0 ? props.peaks : fallbackContour.value
  const count = targetCount.value
  if (source.length === count) return source

  const out = []
  const step = source.length / count
  for (let i = 0; i < count; i += 1) {
    const start = Math.floor(i * step)
    const end = Math.max(start + 1, Math.floor((i + 1) * step))
    let maxVal = 0
    for (let j = start; j < end && j < source.length; j += 1) {
      if (source[j] > maxVal) maxVal = source[j]
    }
    out.push(Math.max(0.12, Math.min(1, maxVal)))
  }
  return out
})

const progressRatio = computed(() => {
  if (isDragging.value && dragRatio.value !== null) {
    return dragRatio.value
  }
  if (!props.durationMs || props.durationMs <= 0) return 0
  return Math.max(0, Math.min(1, props.positionMs / props.durationMs))
})

const previewTimeLabel = computed(() => {
  const ratio = hoverRatio.value ?? dragRatio.value
  if (ratio === null || !props.durationMs) return ''
  return formatDuration(ratio * props.durationMs)
})

function computeRatio(clientX) {
  const el = trackRef.value
  if (!el) return 0
  const rect = el.getBoundingClientRect()
  if (rect.width <= 0) return 0
  return Math.max(0, Math.min(1, (clientX - rect.left) / rect.width))
}

function handlePointerDown(event) {
  if (props.disabled || !props.durationMs) return
  event.currentTarget.setPointerCapture?.(event.pointerId)
  isDragging.value = true
  dragRatio.value = computeRatio(event.clientX)
}

function handlePointerMove(event) {
  if (props.disabled || !props.durationMs) return
  const ratio = computeRatio(event.clientX)
  hoverRatio.value = ratio
  if (isDragging.value) {
    dragRatio.value = ratio
  }
}

function handlePointerUp(event) {
  if (!isDragging.value) return
  const ratio = computeRatio(event.clientX)
  isDragging.value = false
  dragRatio.value = null
  if (props.durationMs > 0) {
    emit('seek', Math.round(ratio * props.durationMs))
  }
}

function handlePointerLeave() {
  hoverRatio.value = null
}
</script>

<template>
  <div
    ref="trackRef"
    role="slider"
    tabindex="0"
    aria-label="Track progress"
    :aria-valuemin="0"
    :aria-valuemax="durationMs"
    :aria-valuenow="Math.round(positionMs)"
    class="group relative flex w-full select-none items-center touch-none"
    :class="[
      size === 'lg' ? 'h-14' : 'h-7',
      disabled || !durationMs ? 'cursor-default opacity-60' : 'cursor-pointer',
    ]"
    @pointerdown="handlePointerDown"
    @pointermove="handlePointerMove"
    @pointerup="handlePointerUp"
    @pointercancel="handlePointerUp"
    @pointerleave="handlePointerLeave"
  >
    <!-- Hover timestamp pill -->
    <div
      v-if="previewTimeLabel && !disabled && durationMs > 0"
      class="pointer-events-none absolute -top-7 z-20 -translate-x-1/2 rounded-md bg-ink px-1.5 py-0.5 font-mono text-[10px] font-medium text-ivory shadow-md tabular-nums"
      :style="{ left: `${(hoverRatio ?? dragRatio ?? 0) * 100}%` }"
    >
      {{ previewTimeLabel }}
    </div>

    <!-- Hover vertical hairline -->
    <div
      v-if="hoverRatio !== null && !disabled && durationMs > 0"
      class="pointer-events-none absolute inset-y-1 z-10 w-px bg-white/45"
      :style="{ left: `${hoverRatio * 100}%` }"
    />

    <!-- Still waveform bars (no animation) -->
    <div class="flex h-full w-full items-center justify-between gap-[2px]">
      <div
        v-for="(amp, idx) in displayBars"
        :key="idx"
        class="flex-1 rounded-full transition-colors duration-100"
        :style="{ height: `${Math.round(amp * 100)}%` }"
        :class="
          (idx + 0.5) / displayBars.length <= progressRatio
            ? 'bg-coral'
            : hoverRatio !== null && (idx + 0.5) / displayBars.length <= hoverRatio
              ? 'bg-mint/60'
              : 'bg-white/24'
        "
      />
    </div>
  </div>
</template>
