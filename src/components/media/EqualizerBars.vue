<script setup>
import { computed } from 'vue'

const props = defineProps({
  size: {
    type: String,
    default: 'md',
    validator: v => ['sm', 'md', 'lg', 'hero'].includes(v),
  },
})

// Signature 5-bar still Minta spectrum motif (zero bounce animation)
const bars = [
  { color: '#E85B3C', ratio: 0.56 },
  { color: '#F08A3C', ratio: 0.74 },
  { color: '#E7A35A', ratio: 0.94 },
  { color: '#4BC3B5', ratio: 0.78 },
  { color: '#2CA69B', ratio: 0.62 },
]

const wrapperClasses = computed(() => {
  switch (props.size) {
    case 'sm':
      return 'h-4 gap-[2px]'
    case 'lg':
      return 'h-9 gap-1.5'
    case 'hero':
      return 'h-24 gap-2.5'
    case 'md':
    default:
      return 'h-5.5 gap-1'
  }
})

const barWidthClass = computed(() => {
  switch (props.size) {
    case 'sm':
      return 'w-[3px]'
    case 'lg':
      return 'w-1.5'
    case 'hero':
      return 'w-5'
    case 'md':
    default:
      return 'w-1'
  }
})
</script>

<template>
  <div class="inline-flex items-end" :class="wrapperClasses" aria-hidden="true">
    <div
      v-for="(bar, idx) in bars"
      :key="idx"
      class="overflow-hidden rounded-t-full rounded-b-[3px]"
      :class="barWidthClass"
      :style="{
        height: `${Math.round(bar.ratio * 100)}%`,
        backgroundColor: bar.color,
      }"
    >
      <div v-if="size === 'hero'" class="h-3.5 w-full rounded-t-full bg-[#FAF6EE]/90" />
    </div>
  </div>
</template>
