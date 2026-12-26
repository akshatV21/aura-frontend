<script setup>
import { computed } from 'vue'

const props = defineProps({
  size: {
    type: String,
    default: 'md',
    validator: v => ['sm', 'md', 'lg'].includes(v),
  },
  label: {
    type: String,
    default: 'Loading',
  },
})

const sizeClass = computed(() => {
  if (props.size === 'sm') return 'h-3.5 w-3.5'
  if (props.size === 'lg') return 'h-7 w-7'
  return 'h-4.5 w-4.5'
})
</script>

<template>
  <svg
    class="animate-spin text-current shrink-0"
    :class="sizeClass"
    viewBox="0 0 24 24"
    fill="none"
    role="status"
    :aria-label="label"
  >
    <circle
      class="opacity-25"
      cx="12"
      cy="12"
      r="9.5"
      stroke="currentColor"
      stroke-width="2.5"
    />
    <path
      class="opacity-95"
      fill="currentColor"
      d="M12 2.5a9.5 9.5 0 0 1 9.5 9.5h-2.5A7 7 0 0 0 12 5V2.5z"
    />
  </svg>
</template>
