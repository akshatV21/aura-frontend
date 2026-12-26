<script setup>
import { ref } from 'vue'
import { onClickOutside } from '@vueuse/core'
import { Check, Laptop, MonitorSpeaker, RefreshCw } from 'lucide-vue-next'
import { playerApi } from '@/api/endpoints/player'
import { usePlayerStore } from '@/stores/player'
import { useRealtimeStore } from '@/stores/realtime'
import { useUiStore } from '@/stores/ui'

const player = usePlayerStore()
const realtime = useRealtimeStore()
const ui = useUiStore()

const popoverRef = ref(null)
const refreshing = ref(false)

onClickOutside(popoverRef, () => {
  if (ui.devicePopoverOpen) {
    ui.toggleDevicePopover(false)
  }
})

async function refreshDevices() {
  refreshing.value = true
  try {
    const res = await playerApi.getDevices()
    if (Array.isArray(res?.devices)) {
      realtime.setDevices(res.devices)
    }
  } finally {
    refreshing.value = false
  }
}

async function handleTransfer(targetId) {
  await player.transferToDevice(targetId)
  ui.toggleDevicePopover(false)
}
</script>

<template>
  <Transition name="panel-fade">
    <div
      v-if="ui.devicePopoverOpen"
      ref="popoverRef"
      class="absolute right-6 bottom-[98px] z-40 w-[310px] origin-bottom-right rounded-[22px] border border-stone bg-surface p-4 text-ink shadow-[0_22px_48px_-14px_rgba(11,45,40,0.34)]"
    >
      <div class="flex items-center justify-between gap-2 border-b border-stone/80 pb-3">
        <div class="flex items-center gap-2">
          <MonitorSpeaker class="h-4 w-4 text-emerald-800" />
          <h3 class="text-[13.5px] font-bold text-ink">Connect Devices</h3>
        </div>
        <button
          type="button"
          class="flex h-7 w-7 items-center justify-center rounded-lg text-ink-muted transition-colors hover:bg-parchment hover:text-ink cursor-pointer"
          aria-label="Refresh devices"
          @click="refreshDevices"
        >
          <RefreshCw class="h-3.5 w-3.5" :class="refreshing ? 'animate-spin' : ''" />
        </button>
      </div>

      <div class="mt-3 flex items-center justify-between rounded-xl bg-parchment/70 px-3 py-2 text-[11.5px]">
        <span class="text-ink-muted">Gateway WebSocket</span>
        <span class="inline-flex items-center gap-1.5 font-mono font-semibold text-emerald-800">
          <span
            class="h-2 w-2 rounded-full"
            :class="realtime.isConnected ? 'bg-mint' : 'bg-ochre'"
          />
          {{ realtime.isConnected ? 'Connected' : realtime.status }}
        </span>
      </div>

      <div class="mt-3 space-y-1.5 max-h-[240px] overflow-y-auto">
        <button
          v-for="device in realtime.devices"
          :key="device.id"
          type="button"
          class="flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2.5 text-left transition-colors cursor-pointer"
          :class="
            device.id === player.activeDeviceId || (device.id === realtime.deviceId && player.isActiveDevice)
              ? 'bg-mint-soft/80 text-emerald-900'
              : 'hover:bg-parchment/70 text-ink'
          "
          @click="handleTransfer(device.id)"
        >
          <div class="flex min-w-0 items-center gap-2.5">
            <Laptop class="h-4 w-4 shrink-0 text-emerald-800" />
            <div class="min-w-0">
              <p class="truncate text-[13px] font-semibold">
                {{ device.name || 'Aura Player' }}
              </p>
              <p class="font-mono text-[10.5px] text-ink-muted">
                {{ device.id === realtime.deviceId ? 'This browser' : 'Remote session' }}
              </p>
            </div>
          </div>

          <Check
            v-if="device.id === player.activeDeviceId || (device.id === realtime.deviceId && player.isActiveDevice)"
            class="h-4 w-4 shrink-0 text-emerald-800"
          />
        </button>

        <div
          v-if="realtime.devices.length === 0"
          class="rounded-xl border border-dashed border-stone px-3 py-5 text-center text-[12px] text-ink-muted"
        >
          Only this browser is currently registered.
        </div>
      </div>
    </div>
  </Transition>
</template>
