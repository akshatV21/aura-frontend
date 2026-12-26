<script setup>
import { onMounted, reactive, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import {
  Camera,
  Check,
  Keyboard,
  KeyRound,
  Laptop,
  LogOut,
  RefreshCw,
  Sliders,
  Trash2,
  UserCog,
} from 'lucide-vue-next'
import { authApi } from '@/api/endpoints/auth'
import { extractImageExtension, mediaApi, uploadFileToSignedUrl } from '@/api/endpoints/media'
import { runOptimistic } from '@/api/optimistic'
import AuraImage from '@/components/media/AuraImage.vue'
import AuraButton from '@/components/ui/AuraButton.vue'
import AuraSpinner from '@/components/ui/AuraSpinner.vue'
import { usePreviewUrl } from '@/composables/usePreviewUrl'
import { useAuthStore } from '@/stores/auth'
import { usePlayerStore } from '@/stores/player'
import { useToastStore } from '@/stores/toast'

const router = useRouter()
const auth = useAuthStore()
const player = usePlayerStore()
const toast = useToastStore()

// Profile & Avatar
const displayNameDraft = ref(auth.user?.displayName || '')
const savingName = ref(false)
const avatarInputRef = ref(null)
const { previewUrl: avatarPreview, setFile: setAvatarPreview, clearPreview: clearAvatarPreview } = usePreviewUrl()
const avatarUploading = ref(false)
const avatarProgress = ref(0)

const shortcuts = [
  { keys: 'Space', label: 'Play / Pause' },
  { keys: '← / →', label: 'Seek -5s / +5s' },
  { keys: 'Shift + ←/→', label: 'Seek -15s / +15s' },
  { keys: '↑ / ↓', label: 'Volume +5 / -5' },
  { keys: 'M', label: 'Mute / Unmute' },
  { keys: 'S', label: 'Toggle Shuffle' },
  { keys: 'R', label: 'Cycle Repeat' },
  { keys: 'Q', label: 'Toggle Queue Drawer' },
  { keys: '⌘K', label: 'Command Palette' },
  { keys: '/', label: 'Focus Search Bar' },
]

// Password
const pwdForm = reactive({
  currentPassword: '',
  newPassword: '',
})
const changingPwd = ref(false)

// Sessions
const sessions = ref([])
const sessionsLoading = ref(true)
const revokingId = ref(null)

watch(
  () => auth.user?.displayName,
  val => {
    if (typeof val === 'string' && !savingName.value) {
      displayNameDraft.value = val
    }
  },
  { immediate: true },
)

async function handleSaveName() {
  const trimmed = displayNameDraft.value.trim()
  if (!trimmed || trimmed === auth.user?.displayName) return
  savingName.value = true
  try {
    await auth.updateDisplayName(trimmed)
  } finally {
    savingName.value = false
  }
}

async function handleAvatarSelected(event) {
  const file = event.target.files?.[0]
  event.target.value = ''
  if (!file) return

  try {
    const ext = extractImageExtension(file)
    setAvatarPreview(file)
    avatarUploading.value = true
    avatarProgress.value = 5

    const { upload } = await mediaApi.getAvatarUploadUrl(ext)
    await uploadFileToSignedUrl(upload.signedUrl, file, pct => {
      avatarProgress.value = pct
    })
    await mediaApi.confirmAvatarUploaded(upload.path)
    toast.success('Avatar uploaded — processing WebP variants...')

    setTimeout(() => {
      authApi.getMe({ silent: true }).then(res => {
        if (res?.user) {
          auth.user = res.user
          clearAvatarPreview()
        }
      }).catch(() => {})
    }, 2500)
  } catch (err) {
    clearAvatarPreview()
    toast.error(err?.message || 'Avatar upload failed.')
  } finally {
    avatarUploading.value = false
    avatarProgress.value = 0
  }
}

async function handleChangePassword() {
  if (!pwdForm.currentPassword || pwdForm.newPassword.length < 8) {
    toast.error('Enter your current password and a new password (8+ characters).')
    return
  }
  changingPwd.value = true
  try {
    await authApi.changePassword({
      currentPassword: pwdForm.currentPassword,
      newPassword: pwdForm.newPassword,
    })
    toast.success('Password updated. Please sign in again.')
    pwdForm.currentPassword = ''
    pwdForm.newPassword = ''
    await auth.logout()
  } catch (err) {
    toast.error(err?.message || 'Unable to change password.')
  } finally {
    changingPwd.value = false
  }
}

async function loadSessions() {
  sessionsLoading.value = true
  try {
    const res = await authApi.listSessions({ silent: true })
    sessions.value = res?.sessions || []
  } catch {
    sessions.value = []
  } finally {
    sessionsLoading.value = false
  }
}

async function handleRevokeSession(sessionId) {
  revokingId.value = sessionId
  await runOptimistic({
    swallowError: true,
    apply() {
      const prev = [...sessions.value]
      sessions.value = prev.filter(s => s.id !== sessionId)
      return prev
    },
    request() {
      return authApi.revokeSession(sessionId)
    },
    rollback(prev) {
      sessions.value = prev
    },
    onSuccess() {
      toast.success('Session revoked.')
    },
    onError(err) {
      toast.error(err?.message || 'Could not revoke session.')
    },
  })
  revokingId.value = null
}

function formatDate(iso) {
  if (!iso) return 'Just now'
  try {
    return new Intl.DateTimeFormat('en-US', {
      month: 'short',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    }).format(new Date(iso))
  } catch {
    return iso
  }
}

onMounted(() => {
  loadSessions()
})
</script>

<template>
  <div class="mx-auto max-w-[1040px] space-y-7 pb-10">
    <div class="flex flex-wrap items-end justify-between gap-4">
      <div>
        <p class="aura-eyebrow text-taupe">Account &amp; Audio</p>
        <h1 class="mt-1 text-[32px] font-bold tracking-[-0.03em] text-ink">
          Settings &amp; Sessions
        </h1>
      </div>

      <AuraButton
        v-if="auth.user?.username"
        variant="secondary"
        size="sm"
        @click="router.push(`/user/${auth.user.username}`)"
      >
        View Public Profile
      </AuraButton>
    </div>

    <div class="grid grid-cols-1 gap-6 lg:grid-cols-12">
      <!-- Profile & Avatar -->
      <section class="aura-card rounded-[26px] p-6 lg:col-span-6">
        <div class="flex items-center gap-2.5">
          <div class="flex h-9 w-9 items-center justify-center rounded-xl bg-coral-soft text-coral-hover">
            <UserCog class="h-4.5 w-4.5" />
          </div>
          <div>
            <h2 class="text-[16px] font-bold text-ink">Profile &amp; Avatar</h2>
            <p class="text-[12.5px] text-ink-muted">Direct WebP upload + optimistic name sync</p>
          </div>
        </div>

        <div class="mt-6 flex items-center gap-5">
          <div class="group relative h-20 w-20 shrink-0 overflow-hidden rounded-full border border-stone">
            <AuraImage
              :src="avatarPreview || auth.user?.avatar || ''"
              size="md"
              :fill="true"
              rounded="rounded-full"
              :fallback-text="auth.initials"
              alt="Your avatar"
            />
            <input
              ref="avatarInputRef"
              type="file"
              accept="image/jpeg,image/png,image/webp,image/avif"
              class="hidden"
              @change="handleAvatarSelected"
            >
            <button
              type="button"
              class="absolute inset-0 z-20 flex items-center justify-center bg-emerald-950/70 text-ivory opacity-0 transition-opacity group-hover:opacity-100 cursor-pointer"
              :class="avatarUploading ? 'opacity-100' : ''"
              @click="avatarInputRef?.click()"
            >
              <AuraSpinner v-if="avatarUploading" size="sm" />
              <Camera v-else class="h-5 w-5" />
            </button>
          </div>

          <div class="space-y-1.5">
            <AuraButton variant="secondary" size="sm" :loading="avatarUploading" @click="avatarInputRef?.click()">
              {{ avatarUploading ? `Uploading ${avatarProgress}%` : 'Upload new avatar' }}
            </AuraButton>
            <p class="text-[11.5px] text-ink-muted">JPG, PNG, WebP, or AVIF up to 8000px.</p>
          </div>
        </div>

        <form class="mt-6 space-y-4" @submit.prevent="handleSaveName">
          <div>
            <label for="settings-display-name" class="block text-[12.5px] font-semibold text-ink">
              Display name
            </label>
            <input
              id="settings-display-name"
              v-model="displayNameDraft"
              type="text"
              maxlength="50"
              class="mt-1.5 h-11 w-full rounded-[14px] border border-stone bg-surface px-3.5 text-[14px] text-ink focus:border-emerald-800 focus:outline-none focus:ring-4 focus:ring-emerald-800/10"
            >
          </div>

          <AuraButton
            type="submit"
            variant="emerald"
            size="sm"
            :loading="savingName"
            :disabled="!displayNameDraft.trim() || displayNameDraft.trim() === auth.user?.displayName"
          >
            <Check class="h-3.5 w-3.5" />
            <span>Save display name</span>
          </AuraButton>
        </form>
      </section>

      <!-- Audio & Security -->
      <div class="space-y-6 lg:col-span-6">
        <section class="aura-card rounded-[26px] p-6">
          <div class="flex items-center justify-between">
            <div class="flex items-center gap-2.5">
              <div class="flex h-9 w-9 items-center justify-center rounded-xl bg-mint-soft text-emerald-800">
                <Sliders class="h-4.5 w-4.5" />
              </div>
              <div>
                <h2 class="text-[16px] font-bold text-ink">Playback Normalization</h2>
                <p class="text-[12.5px] text-ink-muted">Match perceived loudness to -14 LUFS</p>
              </div>
            </div>

            <button
              type="button"
              role="switch"
              :aria-checked="player.normalizationEnabled"
              class="relative h-6 w-11 shrink-0 rounded-full transition-colors cursor-pointer"
              :class="player.normalizationEnabled ? 'bg-coral' : 'bg-stone'"
              @click="player.toggleNormalization()"
            >
              <span
                class="block h-5 w-5 translate-y-0.5 rounded-full bg-white shadow-xs transition-transform"
                :class="player.normalizationEnabled ? 'translate-x-5.5' : 'translate-x-0.5'"
              />
            </button>
          </div>
        </section>

        <section class="aura-card rounded-[26px] p-6">
          <div class="flex items-center gap-2.5">
            <div class="flex h-9 w-9 items-center justify-center rounded-xl bg-parchment text-ink">
              <KeyRound class="h-4.5 w-4.5" />
            </div>
            <div>
              <h2 class="text-[16px] font-bold text-ink">Change Password</h2>
              <p class="text-[12.5px] text-ink-muted">Revokes active sessions upon update</p>
            </div>
          </div>

          <form class="mt-4 space-y-3" @submit.prevent="handleChangePassword">
            <input
              v-model="pwdForm.currentPassword"
              type="password"
              autocomplete="current-password"
              placeholder="Current password"
              class="h-10.5 w-full rounded-[14px] border border-stone bg-surface px-3.5 text-[13.5px] focus:border-emerald-800 focus:outline-none"
            >
            <input
              v-model="pwdForm.newPassword"
              type="password"
              autocomplete="new-password"
              placeholder="New password (8+ characters)"
              class="h-10.5 w-full rounded-[14px] border border-stone bg-surface px-3.5 text-[13.5px] focus:border-emerald-800 focus:outline-none"
            >
            <AuraButton type="submit" variant="secondary" size="sm" :loading="changingPwd">
              Update password
            </AuraButton>
          </form>
        </section>
      </div>
    </div>

    <!-- Active Sessions -->
    <section class="aura-card rounded-[26px] p-6">
      <div class="flex flex-wrap items-center justify-between gap-3">
        <div class="flex items-center gap-2.5">
          <div class="flex h-9 w-9 items-center justify-center rounded-xl bg-mint-soft text-emerald-800">
            <Laptop class="h-4.5 w-4.5" />
          </div>
          <div>
            <h2 class="text-[16px] font-bold text-ink">Active Sessions</h2>
            <p class="text-[12.5px] text-ink-muted">Rotating refresh token families signed into your account</p>
          </div>
        </div>

        <div class="flex items-center gap-2">
          <AuraButton variant="ghost" size="sm" :disabled="sessionsLoading" @click="loadSessions">
            <RefreshCw class="h-3.5 w-3.5" :class="sessionsLoading ? 'animate-spin' : ''" />
            <span>Refresh</span>
          </AuraButton>

          <AuraButton variant="secondary" size="sm" @click="auth.logout({ all: true })">
            <LogOut class="h-3.5 w-3.5 text-coral-hover" />
            <span>Sign out all devices</span>
          </AuraButton>
        </div>
      </div>

      <div class="mt-5">
        <div
          v-if="sessionsLoading"
          class="flex h-28 items-center justify-center gap-2.5 rounded-2xl border border-dashed border-stone bg-parchment/40 text-[13px] text-ink-muted"
        >
          <AuraSpinner size="sm" />
          <span>Loading active sessions...</span>
        </div>

        <div
          v-else-if="sessions.length === 0"
          class="flex h-24 items-center justify-center rounded-2xl border border-dashed border-stone bg-parchment/40 text-[13px] text-ink-muted"
        >
          No active sessions found.
        </div>

        <div v-else class="grid grid-cols-1 gap-2.5 md:grid-cols-2">
          <div
            v-for="session in sessions"
            :key="session.id"
            class="flex items-center justify-between gap-4 rounded-2xl border border-stone bg-parchment/45 px-4 py-3"
          >
            <div class="min-w-0">
              <p class="truncate text-[13.5px] font-semibold text-ink">
                {{ session.userAgent || 'Aura Desktop Browser' }}
              </p>
              <p class="mt-0.5 font-mono text-[11px] text-ink-muted tabular-nums">
                Last used {{ formatDate(session.lastUsedAt) }}
                <span v-if="session.ip"> · {{ session.ip }}</span>
              </p>
            </div>

            <AuraButton
              variant="ghost"
              size="sm"
              :loading="revokingId === session.id"
              @click="handleRevokeSession(session.id)"
            >
              <Trash2 class="h-3.5 w-3.5 text-coral-hover" />
              <span class="text-coral-hover">Revoke</span>
            </AuraButton>
          </div>
        </div>
      </div>
    </section>

    <!-- Keyboard Shortcuts Reference -->
    <section class="aura-card rounded-[26px] p-6">
      <div class="flex items-center gap-2.5">
        <div class="flex h-9 w-9 items-center justify-center rounded-xl bg-parchment text-ink">
          <Keyboard class="h-4.5 w-4.5" />
        </div>
        <div>
          <h2 class="text-[16px] font-bold text-ink">Keyboard Shortcuts</h2>
          <p class="text-[12.5px] text-ink-muted">Desktop playback &amp; navigation controls</p>
        </div>
      </div>

      <div class="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
        <div
          v-for="item in shortcuts"
          :key="item.keys"
          class="flex items-center justify-between rounded-2xl border border-stone bg-parchment/45 px-3.5 py-2.5"
        >
          <span class="text-[13px] font-medium text-ink">{{ item.label }}</span>
          <kbd class="rounded-lg border border-stone bg-surface px-2 py-0.5 font-mono text-[11px] font-semibold text-emerald-900">
            {{ item.keys }}
          </kbd>
        </div>
      </div>
    </section>
  </div>
</template>
