<script setup>
import { computed } from 'vue'
import AuraSpinner from './AuraSpinner.vue'

const props = defineProps({
  variant: {
    type: String,
    default: 'coral',
    validator: v => ['coral', 'emerald', 'secondary', 'mint', 'ghost'].includes(v),
  },
  size: {
    type: String,
    default: 'md',
    validator: v => ['sm', 'md', 'lg'].includes(v),
  },
  type: {
    type: String,
    default: 'button',
  },
  loading: {
    type: Boolean,
    default: false,
  },
  disabled: {
    type: Boolean,
    default: false,
  },
  block: {
    type: Boolean,
    default: false,
  },
})

const variantClasses = computed(() => {
  switch (props.variant) {
    case 'emerald':
      return 'bg-emerald-900 text-ivory hover:bg-emerald-800 shadow-[0_8px_20px_-8px_rgba(14,59,53,0.45)] focus-visible:ring-emerald-800/35'
    case 'secondary':
      return 'bg-surface text-ink border border-stone hover:bg-parchment/70 hover:border-taupe/40 focus-visible:ring-emerald-800/20'
    case 'mint':
      return 'bg-mint-soft text-emerald-800 hover:bg-[#CEE9E4] focus-visible:ring-mint/40'
    case 'ghost':
      return 'bg-transparent text-ink-muted hover:text-ink hover:bg-parchment/70 focus-visible:ring-emerald-800/20'
    case 'coral':
    default:
      return 'bg-coral text-white hover:bg-coral-hover shadow-[0_10px_24px_-8px_rgba(238,107,71,0.55)] focus-visible:ring-coral/40'
  }
})

const sizeClasses = computed(() => {
  switch (props.size) {
    case 'sm':
      return 'h-9 px-3.5 text-[13px] rounded-xl gap-1.5'
    case 'lg':
      return 'h-12 px-6 text-[15px] rounded-2xl gap-2.5'
    case 'md':
    default:
      return 'h-10.5 px-4.5 text-[14px] rounded-[14px] gap-2'
  }
})
</script>

<template>
  <button
    :type="type"
    :disabled="disabled || loading"
    class="relative inline-flex items-center justify-center font-semibold tracking-[-0.01em] transition-[background-color,border-color,box-shadow,opacity] duration-150 ease-out disabled:pointer-events-none disabled:opacity-55 focus:outline-none focus-visible:ring-4 cursor-pointer select-none"
    :class="[variantClasses, sizeClasses, block ? 'w-full' : '']"
  >
    <!-- Slot stays mounted & invisible during loading so button width never jumps -->
    <span
      class="inline-flex items-center justify-center gap-2 transition-opacity duration-150"
      :class="loading ? 'opacity-0' : 'opacity-100'"
    >
      <slot />
    </span>

    <span
      v-if="loading"
      class="absolute inset-0 flex items-center justify-center"
      aria-hidden="true"
    >
      <AuraSpinner :size="size === 'lg' ? 'md' : 'sm'" />
    </span>
  </button>
</template>
