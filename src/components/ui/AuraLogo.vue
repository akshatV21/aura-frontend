<script setup>
import { computed } from 'vue'

const props = defineProps({
  size: {
    type: String,
    default: 'md',
    validator: v => ['sm', 'md', 'lg'].includes(v),
  },
  tone: {
    type: String,
    default: 'light',
    validator: v => ['light', 'dark'].includes(v),
  },
  compact: {
    type: Boolean,
    default: false,
  },
})

const textClasses = computed(() => {
  const color = props.tone === 'dark' ? 'text-ivory' : 'text-ink'
  if (props.compact) {
    return `text-[20px] font-extrabold tracking-[0.02em] ${color}`
  }
  if (props.size === 'sm') return `text-[15px] font-extrabold tracking-[0.26em] pl-[0.26em] ${color}`
  if (props.size === 'lg') return `text-[24px] font-extrabold tracking-[0.3em] pl-[0.3em] ${color}`
  return `text-[18px] font-extrabold tracking-[0.28em] pl-[0.28em] ${color}`
})
</script>

<template>
  <span
    class="inline-flex items-center justify-center uppercase leading-none select-none transition-colors duration-200"
    :class="textClasses"
    aria-label="Aura"
  >
    {{ compact ? 'A' : 'AURA' }}
  </span>
</template>
