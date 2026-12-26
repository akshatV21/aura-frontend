<script setup>
import { computed } from 'vue'
import { useLoadingStore } from '@/stores/loading'

const loading = useLoadingStore()

const barStyle = computed(() => ({
  transform: `scaleX(${Math.max(0.02, loading.progress / 100)})`,
  opacity: loading.visible ? 1 : 0,
}))
</script>

<template>
  <div
    class="pointer-events-none fixed inset-x-0 top-0 z-[60] h-[3px] overflow-hidden"
    aria-hidden="true"
  >
    <div
      class="h-full w-full origin-left bg-gradient-to-r from-[#EE6B47] via-[#F08A3C] to-[#4BC3B5] shadow-[0_0_12px_rgba(238,107,71,0.5)] transition-[transform,opacity] duration-200 ease-out"
      :style="barStyle"
    />
  </div>
</template>
