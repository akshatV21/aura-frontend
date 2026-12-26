<script setup>
defineProps({
  count: {
    type: Number,
    default: 5,
  },
})
</script>

<template>
  <div class="space-y-1">
    <div
      v-for="n in count"
      :key="n"
      class="flex h-14 items-center gap-3 rounded-2xl px-3"
    >
      <div class="h-5 w-8 animate-pulse rounded-md bg-parchment" />
      <div class="h-10 w-10 shrink-0 animate-pulse rounded-xl bg-parchment" />
      <div class="flex-1 space-y-1.5">
        <div class="h-3.5 w-44 animate-pulse rounded-md bg-parchment" />
        <div class="h-3 w-28 animate-pulse rounded-md bg-parchment" />
      </div>
      <div class="h-3 w-10 animate-pulse rounded-md bg-parchment" />
    </div>
  </div>
</template>
