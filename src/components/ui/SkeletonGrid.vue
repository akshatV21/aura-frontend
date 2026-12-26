<script setup>
defineProps({
  count: {
    type: Number,
    default: 5,
  },
})
</script>

<template>
  <div class="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
    <div
      v-for="n in count"
      :key="n"
      class="aura-card rounded-[22px] p-3.5"
    >
      <div class="aspect-square w-full animate-pulse rounded-[16px] bg-parchment" />
      <div class="mt-3 h-4 w-3/4 animate-pulse rounded-md bg-parchment" />
      <div class="mt-1.5 h-3 w-1/2 animate-pulse rounded-md bg-parchment" />
    </div>
  </div>
</template>
