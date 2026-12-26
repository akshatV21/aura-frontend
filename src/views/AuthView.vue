<script setup>
import { computed, onMounted, reactive, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ArrowRight, Eye, EyeOff, Lock, User, UserCheck } from 'lucide-vue-next'
import { authApi } from '@/api/endpoints/auth'
import AuraButton from '@/components/ui/AuraButton.vue'
import AuraLogo from '@/components/ui/AuraLogo.vue'
import { useAuthStore } from '@/stores/auth'
import { useToastStore } from '@/stores/toast'

const route = useRoute()
const router = useRouter()
const auth = useAuthStore()
const toast = useToastStore()

const mode = ref('login') // 'login' | 'register'
const showPassword = ref(false)
const formError = ref('')
const gatewayStatus = ref('checking') // 'checking' | 'online' | 'offline'

const form = reactive({
  username: '',
  displayName: '',
  password: '',
})

const touched = reactive({
  username: false,
  displayName: false,
  password: false,
})

const USERNAME_PATTERN = /^[a-z0-9_.-]+$/

const usernameError = computed(() => {
  if (!touched.username) return ''
  const val = form.username.trim().toLowerCase()
  if (!val) return 'Username is required.'
  if (mode.value === 'register') {
    if (val.length < 3 || val.length > 30) return 'Use 3 to 30 characters.'
    if (!USERNAME_PATTERN.test(val)) return 'Only lowercase letters, numbers, dots, underscores, or hyphens.'
  }
  return ''
})

const displayNameError = computed(() => {
  if (mode.value !== 'register' || !touched.displayName) return ''
  const val = form.displayName.trim()
  if (val.length > 50) return 'Display name must be 50 characters or fewer.'
  return ''
})

const passwordError = computed(() => {
  if (!touched.password) return ''
  if (!form.password) return 'Password is required.'
  if (mode.value === 'register' && form.password.length < 8) {
    return 'Password must be at least 8 characters.'
  }
  return ''
})

const canSubmit = computed(() => {
  if (auth.isSubmitting) return false
  const u = form.username.trim().toLowerCase()
  if (!u || !form.password) return false
  if (mode.value === 'register') {
    if (u.length < 3 || u.length > 30 || !USERNAME_PATTERN.test(u)) return false
    if (form.password.length < 8) return false
    if (form.displayName.trim().length > 50) return false
  }
  return true
})

function switchMode(nextMode) {
  if (mode.value === nextMode) return
  mode.value = nextMode
  formError.value = ''
  touched.username = false
  touched.displayName = false
  touched.password = false
}

async function handleSubmit() {
  touched.username = true
  touched.displayName = true
  touched.password = true
  formError.value = ''

  if (usernameError.value || displayNameError.value || passwordError.value || !canSubmit.value) {
    return
  }

  try {
    if (mode.value === 'login') {
      const signedIn = await auth.login({
        username: form.username,
        password: form.password,
      })
      toast.success(`Welcome back, ${signedIn.displayName}.`)
    } else {
      const created = await auth.register({
        username: form.username,
        password: form.password,
        displayName: form.displayName,
      })
      toast.success(`Account ready for ${created.displayName}.`, 'Welcome to Aura')
    }

    const redirect = typeof route.query.redirect === 'string' && route.query.redirect.startsWith('/')
      ? route.query.redirect
      : '/'
    await router.replace(redirect)
  } catch (err) {
    formError.value = err?.message || 'Authentication failed. Please try again.'
  }
}

onMounted(async () => {
  try {
    await authApi.checkHealth()
    gatewayStatus.value = 'online'
  } catch {
    gatewayStatus.value = 'offline'
  }
})
</script>

<template>
  <div class="flex min-h-screen flex-col items-center justify-center bg-ivory px-6 py-10">
    <div class="w-full max-w-[420px]">
      <div class="mb-7 flex justify-center">
        <AuraLogo size="lg" tone="light" />
      </div>

      <section class="aura-card rounded-[28px] p-8">
        <div class="text-center">
          <h1 class="text-[24px] font-bold tracking-[-0.025em] text-ink">
            {{ mode === 'login' ? 'Sign in to Aura' : 'Create your account' }}
          </h1>
          <p class="mt-1.5 text-[13.5px] leading-relaxed text-ink-muted">
            {{
              mode === 'login'
                ? 'Synced playback, library, and playlists.'
                : 'Build playlists and explore the catalog.'
            }}
          </p>
        </div>

        <!-- Tactile Segmented Switcher -->
        <div class="mt-6 grid grid-cols-2 rounded-2xl border border-stone bg-parchment/75 p-1">
          <button
            type="button"
            class="h-9.5 rounded-[12px] text-[13.5px] font-semibold transition-all duration-200 cursor-pointer"
            :class="
              mode === 'login'
                ? 'bg-emerald-900 text-ivory shadow-sm'
                : 'text-ink-muted hover:text-ink'
            "
            @click="switchMode('login')"
          >
            Sign in
          </button>
          <button
            type="button"
            class="h-9.5 rounded-[12px] text-[13.5px] font-semibold transition-all duration-200 cursor-pointer"
            :class="
              mode === 'register'
                ? 'bg-emerald-900 text-ivory shadow-sm'
                : 'text-ink-muted hover:text-ink'
            "
            @click="switchMode('register')"
          >
            Create account
          </button>
        </div>

        <form class="mt-6 space-y-4" novalidate @submit.prevent="handleSubmit">
          <div>
            <label for="aura-username" class="block text-[12.5px] font-semibold text-ink">
              Username
            </label>
            <div class="relative mt-1.5">
              <User class="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-ink-muted" />
              <input
                id="aura-username"
                v-model="form.username"
                type="text"
                autocomplete="username"
                autocapitalize="none"
                spellcheck="false"
                placeholder="e.g. akshat"
                class="h-11 w-full rounded-[14px] border bg-surface pr-4 pl-10 text-[14px] text-ink placeholder:text-taupe/70 transition-colors focus:outline-none focus:ring-4"
                :class="
                  usernameError
                    ? 'border-coral focus:border-coral focus:ring-coral/15'
                    : 'border-stone focus:border-emerald-800 focus:ring-emerald-800/10'
                "
                @blur="touched.username = true"
              >
            </div>
            <p v-if="usernameError" class="mt-1.5 text-[12px] leading-snug font-medium text-coral-hover">
              {{ usernameError }}
            </p>
          </div>

          <div v-if="mode === 'register'">
            <label for="aura-display-name" class="block text-[12.5px] font-semibold text-ink">
              Display name <span class="font-normal text-ink-muted">(optional)</span>
            </label>
            <div class="relative mt-1.5">
              <UserCheck class="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-ink-muted" />
              <input
                id="aura-display-name"
                v-model="form.displayName"
                type="text"
                autocomplete="name"
                placeholder="How friends see you"
                class="h-11 w-full rounded-[14px] border bg-surface pr-4 pl-10 text-[14px] text-ink placeholder:text-taupe/70 transition-colors focus:outline-none focus:ring-4"
                :class="
                  displayNameError
                    ? 'border-coral focus:border-coral focus:ring-coral/15'
                    : 'border-stone focus:border-emerald-800 focus:ring-emerald-800/10'
                "
                @blur="touched.displayName = true"
              >
            </div>
            <p v-if="displayNameError" class="mt-1.5 text-[12px] leading-snug font-medium text-coral-hover">
              {{ displayNameError }}
            </p>
          </div>

          <div>
            <label for="aura-password" class="block text-[12.5px] font-semibold text-ink">
              Password
            </label>
            <div class="relative mt-1.5">
              <Lock class="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-ink-muted" />
              <input
                id="aura-password"
                v-model="form.password"
                :type="showPassword ? 'text' : 'password'"
                :autocomplete="mode === 'login' ? 'current-password' : 'new-password'"
                placeholder="••••••••"
                class="h-11 w-full rounded-[14px] border bg-surface pr-11 pl-10 text-[14px] text-ink placeholder:text-taupe/70 transition-colors focus:outline-none focus:ring-4"
                :class="
                  passwordError
                    ? 'border-coral focus:border-coral focus:ring-coral/15'
                    : 'border-stone focus:border-emerald-800 focus:ring-emerald-800/10'
                "
                @blur="touched.password = true"
              >
              <button
                type="button"
                class="absolute top-1/2 right-2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-lg text-ink-muted transition-colors hover:bg-parchment hover:text-ink cursor-pointer"
                :aria-label="showPassword ? 'Hide password' : 'Show password'"
                @click="showPassword = !showPassword"
              >
                <EyeOff v-if="showPassword" class="h-4 w-4" />
                <Eye v-else class="h-4 w-4" />
              </button>
            </div>
            <p v-if="passwordError" class="mt-1.5 text-[12px] leading-snug font-medium text-coral-hover">
              {{ passwordError }}
            </p>
          </div>

          <Transition name="fade">
            <div
              v-if="formError"
              class="rounded-2xl border border-coral/30 bg-coral-soft/85 px-4 py-3 text-[13px] font-medium text-coral-hover"
              role="alert"
            >
              {{ formError }}
            </div>
          </Transition>

          <div class="pt-1">
            <AuraButton
              type="submit"
              variant="coral"
              size="lg"
              block
              :loading="auth.isSubmitting"
              :disabled="!canSubmit && (touched.username || touched.password)"
            >
              <span>{{ mode === 'login' ? 'Sign in' : 'Create account' }}</span>
              <ArrowRight class="h-4 w-4" />
            </AuraButton>
          </div>
        </form>

        <div class="mt-6 flex items-center justify-center gap-2 border-t border-stone pt-4 text-[11px] text-ink-muted">
          <span
            class="h-1.5 w-1.5 rounded-full transition-colors duration-300"
            :class="{
              'bg-ochre animate-pulse': gatewayStatus === 'checking',
              'bg-mint': gatewayStatus === 'online',
              'bg-coral': gatewayStatus === 'offline',
            }"
          />
          <span class="font-mono uppercase tracking-wider text-taupe">
            {{
              gatewayStatus === 'online'
                ? 'Gateway Connected'
                : gatewayStatus === 'checking'
                  ? 'Connecting...'
                  : 'Gateway Offline'
            }}
          </span>
        </div>
      </section>
    </div>
  </div>
</template>
