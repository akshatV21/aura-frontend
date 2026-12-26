<script setup>
import { AlertCircle, CheckCircle2, Info, TriangleAlert, X } from 'lucide-vue-next'
import { useToastStore } from '@/stores/toast'

const toastStore = useToastStore()

function iconFor(type) {
  switch (type) {
    case 'success':
      return CheckCircle2
    case 'error':
      return AlertCircle
    case 'warning':
      return TriangleAlert
    default:
      return Info
  }
}

function badgeClasses(type) {
  switch (type) {
    case 'success':
      return 'bg-mint-soft text-emerald-800'
    case 'error':
      return 'bg-coral-soft text-coral-hover'
    case 'warning':
      return 'bg-[#FBF1DF] text-[#9E6520]'
    default:
      return 'bg-parchment text-emerald-800'
  }
}
</script>

<template>
  <div
    class="pointer-events-none fixed right-5 bottom-5 z-[60] flex w-[360px] max-w-[calc(100vw-2.5rem)] flex-col gap-2.5"
    aria-live="polite"
  >
    <TransitionGroup name="toast-slide" tag="div" class="relative flex flex-col gap-2.5">
      <div
        v-for="item in toastStore.toasts"
        :key="item.id"
        class="pointer-events-auto flex items-start gap-3 rounded-2xl border border-stone bg-surface/95 p-3.5 shadow-[0_14px_34px_-12px_rgba(14,59,53,0.2)] backdrop-blur-md"
        @mouseenter="toastStore.pauseTimer(item.id)"
        @mouseleave="toastStore.resumeTimer(item.id)"
      >
        <div
          class="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl"
          :class="badgeClasses(item.type)"
        >
          <component :is="iconFor(item.type)" class="h-4 w-4" />
        </div>

        <div class="min-w-0 flex-1 pt-0.5">
          <p v-if="item.title" class="text-[13px] font-semibold leading-tight text-ink">
            {{ item.title }}
          </p>
          <p
            class="text-[13px] leading-snug text-ink-muted"
            :class="item.title ? 'mt-0.5' : 'font-medium text-ink'"
          >
            {{ item.message }}
          </p>
        </div>

        <button
          type="button"
          class="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-ink-muted transition-colors hover:bg-parchment hover:text-ink cursor-pointer"
          aria-label="Dismiss notification"
          @click="toastStore.dismiss(item.id)"
        >
          <X class="h-3.5 w-3.5" />
        </button>
      </div>
    </TransitionGroup>
  </div>
</template>
