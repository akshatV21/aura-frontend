<script setup>
import { ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { onClickOutside } from '@vueuse/core'
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  LogOut,
  MonitorSpeaker,
  Search,
  Settings,
  SlidersHorizontal,
  User,
  Users,
  X,
} from 'lucide-vue-next'
import AuraImage from '@/components/media/AuraImage.vue'
import { useAuthStore } from '@/stores/auth'
import { useRealtimeStore } from '@/stores/realtime'
import { useUiStore } from '@/stores/ui'

const route = useRoute()
const router = useRouter()
const auth = useAuthStore()
const realtime = useRealtimeStore()
const ui = useUiStore()

const searchInputRef = ref(null)
const menuRef = ref(null)
const menuOpen = ref(false)

onClickOutside(menuRef, () => {
  menuOpen.value = false
})

function handleSearchSubmit() {
  const q = ui.searchQuery.trim()
  router.push(q ? { path: '/search', query: { q } } : '/search')
}

function handleSearchInput() {
  if (route.path === '/search') {
    const q = ui.searchQuery.trim()
    router.replace(q ? { path: '/search', query: { q } } : '/search')
  }
}

function clearSearch() {
  ui.searchQuery = ''
  if (route.path === '/search') {
    router.replace('/search')
  }
  searchInputRef.value?.focus()
}

function goBack() {
  router.back()
}

function goForward() {
  router.forward()
}

function openFriends() {
  realtime.markFriendsRead()
  ui.toggleDrawer('friends')
}

defineExpose({
  searchInputRef,
})
</script>

<template>
  <header class="relative z-30 flex h-16 shrink-0 items-center justify-between gap-4 border-b border-stone/70 bg-ivory/90 px-6 backdrop-blur-md">
    <!-- History Arrows + Search Pill -->
    <div class="flex min-w-0 flex-1 items-center gap-3">
      <div class="flex items-center gap-1.5">
        <button
          type="button"
          class="flex h-9 w-9 items-center justify-center rounded-full border border-stone bg-surface text-ink-muted transition-colors hover:bg-parchment hover:text-ink cursor-pointer"
          aria-label="Go back"
          @click="goBack"
        >
          <ChevronLeft class="h-4 w-4" />
        </button>
        <button
          type="button"
          class="flex h-9 w-9 items-center justify-center rounded-full border border-stone bg-surface text-ink-muted transition-colors hover:bg-parchment hover:text-ink cursor-pointer"
          aria-label="Go forward"
          @click="goForward"
        >
          <ChevronRight class="h-4 w-4" />
        </button>
      </div>

      <!-- Minta Search Pill -->
      <form class="relative w-full max-w-[440px]" @submit.prevent="handleSearchSubmit">
        <Search class="pointer-events-none absolute top-1/2 left-4 h-4 w-4 -translate-y-1/2 text-ink-muted" />
        <input
          ref="searchInputRef"
          v-model="ui.searchQuery"
          type="text"
          autocomplete="off"
          spellcheck="false"
          placeholder="Search tracks, albums, artists..."
          class="h-10.5 w-full rounded-full border border-stone bg-surface pr-24 pl-10.5 text-[13.5px] text-ink placeholder:text-taupe/75 shadow-[0_1px_2px_rgba(20,43,39,0.03)] transition-colors focus:border-emerald-800 focus:outline-none focus:ring-4 focus:ring-emerald-800/10"
          @input="handleSearchInput"
        >
        <div class="absolute top-1/2 right-1.5 flex -translate-y-1/2 items-center gap-1.5">
          <button
            v-if="ui.searchQuery"
            type="button"
            class="flex h-6.5 w-6.5 items-center justify-center rounded-full text-ink-muted transition-colors hover:bg-parchment hover:text-ink cursor-pointer"
            aria-label="Clear search"
            @click="clearSearch"
          >
            <X class="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            class="hidden rounded-md border border-stone bg-parchment/75 px-1.5 py-0.5 font-mono text-[10px] text-taupe transition-colors hover:border-taupe/50 hover:text-ink sm:inline-block cursor-pointer"
            title="Open Command Palette (⌘K)"
            @click="ui.toggleCommandPalette(true)"
          >
            ⌘K
          </button>
          <button
            type="button"
            class="flex h-7.5 w-7.5 items-center justify-center rounded-full bg-mint-soft text-emerald-800 transition-colors hover:bg-[#CEE9E4] cursor-pointer"
            title="Explore genres"
            aria-label="Explore genres"
            @click="router.push('/explore')"
          >
            <SlidersHorizontal class="h-3.5 w-3.5" />
          </button>
        </div>
      </form>
    </div>

    <!-- Right Controls: Connect Status, Friends Drawer, User Menu -->
    <div class="flex items-center gap-2.5">
      <!-- Live Socket.IO Connect Pill -->
      <button
        type="button"
        class="hidden h-9 items-center gap-2 rounded-full border border-stone bg-surface px-3 text-[12px] font-medium text-ink transition-colors hover:bg-parchment/80 md:inline-flex cursor-pointer"
        title="Connected playback devices"
        @click="ui.toggleDevicePopover()"
      >
        <span
          class="h-2 w-2 rounded-full transition-colors duration-300"
          :class="{
            'bg-mint shadow-[0_0_8px_rgba(75,195,181,0.75)]': realtime.isConnected,
            'bg-ochre animate-pulse': realtime.status === 'connecting',
            'bg-taupe/50': realtime.status === 'disconnected',
          }"
        />
        <MonitorSpeaker class="h-3.5 w-3.5 text-ink-muted" />
        <span class="tabular-nums text-ink-muted">
          {{ realtime.devices.length || 1 }}
        </span>
      </button>

      <!-- Friends / Activity Drawer Toggle -->
      <button
        type="button"
        class="relative flex h-9 w-9 items-center justify-center rounded-full border transition-colors cursor-pointer"
        :class="
          ui.drawerOpen && ui.drawerTab === 'friends'
            ? 'border-emerald-900 bg-emerald-900 text-ivory'
            : 'border-stone bg-surface text-ink-muted hover:bg-parchment hover:text-ink'
        "
        title="Friend Activity & Queue"
        aria-label="Friend Activity"
        @click="openFriends"
      >
        <Users class="h-4 w-4" />
        <span
          v-if="realtime.unreadFriendCount > 0"
          class="absolute -top-0.5 -right-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-coral px-1 font-mono text-[9.5px] font-bold text-white"
        >
          {{ realtime.unreadFriendCount > 9 ? '9+' : realtime.unreadFriendCount }}
        </span>
      </button>

      <!-- User Account Menu -->
      <div ref="menuRef" class="relative z-40">
        <button
          type="button"
          class="flex h-9 items-center gap-2 rounded-full border border-stone bg-surface py-1 pr-2.5 pl-1 transition-colors hover:bg-parchment/75 cursor-pointer"
          @click="menuOpen = !menuOpen"
        >
          <div class="h-7 w-7 shrink-0 overflow-hidden rounded-full">
            <AuraImage
              :src="auth.user?.avatar || ''"
              size="sm"
              :fill="true"
              rounded="rounded-full"
              :fallback-text="auth.initials"
              alt="User avatar"
            />
          </div>
          <span class="hidden max-w-[120px] truncate text-[13px] font-semibold text-ink sm:inline">
            {{ auth.user?.displayName }}
          </span>
          <ChevronDown
            class="h-3.5 w-3.5 text-ink-muted transition-transform duration-150"
            :class="menuOpen ? 'rotate-180' : ''"
          />
        </button>

        <Transition name="panel-fade">
          <div
            v-if="menuOpen"
            class="absolute right-0 z-50 mt-2 w-56 origin-top-right rounded-2xl border border-stone bg-surface p-1.5 shadow-[0_20px_44px_-12px_rgba(14,59,53,0.26)]"
          >
            <div class="border-b border-stone/80 px-3 py-2.5">
              <p class="truncate text-[13px] font-bold text-ink">{{ auth.user?.displayName }}</p>
              <p class="truncate font-mono text-[11px] text-ink-muted">
                @{{ auth.user?.username }} · {{ auth.user?.role }}
              </p>
            </div>

            <button
              v-if="auth.user?.username"
              type="button"
              class="mt-1 flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-[13px] font-medium text-ink transition-colors hover:bg-parchment cursor-pointer"
              @click="menuOpen = false; router.push(`/user/${auth.user.username}`)"
            >
              <User class="h-4 w-4 text-ink-muted" />
              <span>My Profile</span>
            </button>

            <button
              type="button"
              class="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-[13px] font-medium text-ink transition-colors hover:bg-parchment cursor-pointer"
              @click="menuOpen = false; router.push('/settings')"
            >
              <Settings class="h-4 w-4 text-ink-muted" />
              <span>Settings &amp; Sessions</span>
            </button>

            <button
              type="button"
              class="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-[13px] font-medium text-coral-hover transition-colors hover:bg-coral-soft/70 cursor-pointer"
              @click="menuOpen = false; auth.logout()"
            >
              <LogOut class="h-4 w-4" />
              <span>Sign out</span>
            </button>
          </div>
        </Transition>
      </div>
    </div>
  </header>
</template>
