<script setup>
import { onMounted } from 'vue'
import { useOnline } from '@vueuse/core'
import { WifiOff } from 'lucide-vue-next'
import AuraLogo from '@/components/ui/AuraLogo.vue'
import AuraSpinner from '@/components/ui/AuraSpinner.vue'
import GlobalProgressBar from '@/components/ui/GlobalProgressBar.vue'
import ToastStack from '@/components/ui/ToastStack.vue'
import { useAuthStore } from '@/stores/auth'

const auth = useAuthStore()
const online = useOnline()

onMounted(() => {
  if (!auth.initialized) {
    auth.bootstrap()
  }
})
</script>

<template>
  <GlobalProgressBar />

  <Transition name="fade">
    <div
      v-if="!online"
      class="pointer-events-none fixed bottom-24 left-1/2 z-[60] flex -translate-x-1/2 items-center gap-2 rounded-full border border-ochre/45 bg-[#FBF1DF] px-4 py-1.5 text-[12.5px] font-semibold text-[#8E5718] shadow-md"
      role="status"
    >
      <WifiOff class="h-3.5 w-3.5" />
      <span>You are offline — reconnecting when network returns</span>
    </div>
  </Transition>

  <Transition name="fade" mode="out-in">
    <div
      v-if="!auth.initialized"
      key="boot"
      class="flex min-h-screen flex-col items-center justify-center gap-5 bg-ivory"
    >
      <AuraLogo size="lg" tone="light" />
      <div class="flex items-center gap-2.5 text-[13px] font-medium text-ink-muted">
        <AuraSpinner size="sm" />
        <span>Preparing your studio...</span>
      </div>
    </div>

    <div v-else key="ready" class="min-h-screen">
      <RouterView v-slot="{ Component, route }">
        <Transition name="page-fade" mode="out-in">
          <component :is="Component" :key="route.meta?.shellKey || 'app'" />
        </Transition>
      </RouterView>
    </div>
  </Transition>

  <ToastStack />
</template>
