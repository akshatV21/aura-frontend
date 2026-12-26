<script setup>
import { onMounted, reactive, ref, watch } from 'vue'
import { LogOut, Plus, Search, Shield, Tag, Trash2, Users } from 'lucide-vue-next'
import { adminApi } from '@/api/endpoints/admin'
import { catalogApi } from '@/api/endpoints/catalog'
import { runOptimistic } from '@/api/optimistic'
import AuraImage from '@/components/media/AuraImage.vue'
import AuraButton from '@/components/ui/AuraButton.vue'
import AuraSpinner from '@/components/ui/AuraSpinner.vue'
import { useAuthStore } from '@/stores/auth'
import { useToastStore } from '@/stores/toast'

const auth = useAuthStore()
const toast = useToastStore()

const activeTab = ref('users') // 'users' | 'genres'

// Users state
const usersLoading = ref(true)
const usersLoadingMore = ref(false)
const users = ref([])
const usersCursor = ref(null)
const userQuery = ref('')
const roleFilter = ref('') // '' | 'admin' | 'uploader' | 'user'
const revokingUserId = ref(null)
let userSearchTimer = null

// Genres state
const genresLoading = ref(true)
const genres = ref([])
const genreForm = reactive({ name: '', slug: '' })
const creatingGenre = ref(false)

async function loadUsers(reset = true) {
  if (reset) {
    usersLoading.value = true
    usersCursor.value = null
  } else {
    usersLoadingMore.value = true
  }

  try {
    const res = await adminApi.listUsers({
      q: userQuery.value.trim() || undefined,
      role: roleFilter.value || undefined,
      limit: 20,
      cursor: reset ? undefined : usersCursor.value,
      silent: true,
    })
    const incoming = res?.users || []
    users.value = reset ? incoming : [...users.value, ...incoming]
    usersCursor.value = res?.cursor || null
  } catch (err) {
    toast.error(err?.message || 'Unable to load users.')
  } finally {
    usersLoading.value = false
    usersLoadingMore.value = false
  }
}

watch([userQuery, roleFilter], () => {
  if (userSearchTimer) clearTimeout(userSearchTimer)
  userSearchTimer = setTimeout(() => {
    loadUsers(true)
  }, 220)
})

async function handleRoleChange(targetUser, nextRole) {
  if (!targetUser || targetUser.role === nextRole) return

  await runOptimistic({
    swallowError: true,
    apply() {
      const prev = targetUser.role
      targetUser.role = nextRole
      return prev
    },
    request() {
      return adminApi.updateUserRole(targetUser.id, nextRole)
    },
    rollback(prev) {
      targetUser.role = prev
    },
    onSuccess() {
      toast.success(`Updated @${targetUser.username} to ${nextRole}.`)
    },
    onError(err) {
      toast.error(err?.message || 'Unable to update role.')
    },
  })
}

async function handleRevokeSessions(targetUser) {
  revokingUserId.value = targetUser.id
  try {
    const res = await adminApi.revokeUserSessions(targetUser.id)
    const count = res?.revokedCount ?? 0
    toast.success(`Revoked ${count} active session${count === 1 ? '' : 's'} for @${targetUser.username}.`)
  } catch (err) {
    toast.error(err?.message || 'Unable to revoke user sessions.')
  } finally {
    revokingUserId.value = null
  }
}

async function loadGenres() {
  genresLoading.value = true
  try {
    const res = await catalogApi.getGenres({ silent: true })
    genres.value = res?.genres || []
  } catch {
    genres.value = []
  } finally {
    genresLoading.value = false
  }
}

async function handleCreateGenre() {
  if (!genreForm.name.trim()) {
    toast.error('Genre name is required.')
    return
  }
  creatingGenre.value = true
  try {
    const res = await catalogApi.createGenre({
      name: genreForm.name.trim(),
      slug: genreForm.slug.trim(),
    })
    if (res?.genre) {
      genres.value = [...genres.value, res.genre].sort((a, b) => a.name.localeCompare(b.name))
      genreForm.name = ''
      genreForm.slug = ''
      toast.success(`Created genre "${res.genre.name}".`)
    }
  } catch (err) {
    toast.error(err?.message || 'Unable to create genre.')
  } finally {
    creatingGenre.value = false
  }
}

async function handleDeleteGenre(genre) {
  await runOptimistic({
    swallowError: true,
    apply() {
      const prev = [...genres.value]
      genres.value = prev.filter(g => g.id !== genre.id)
      return prev
    },
    request() {
      return catalogApi.deleteGenre(genre.id)
    },
    rollback(prev) {
      genres.value = prev
    },
    onSuccess() {
      toast.info(`Deleted genre "${genre.name}".`)
    },
    onError(err) {
      toast.error(err?.message || 'Unable to delete genre.')
    },
  })
}

function formatDate(iso) {
  if (!iso) return ''
  try {
    return new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', year: 'numeric' }).format(new Date(iso))
  } catch {
    return ''
  }
}

onMounted(() => {
  loadUsers(true)
  loadGenres()
})
</script>

<template>
  <div class="mx-auto max-w-[1200px] space-y-7 pb-10">
    <!-- Header -->
    <div class="flex flex-wrap items-end justify-between gap-4">
      <div>
        <p class="aura-eyebrow flex items-center gap-1.5 text-taupe">
          <Shield class="h-3.5 w-3.5 text-emerald-800" />
          <span>System Administration</span>
        </p>
        <h1 class="mt-1 text-[32px] font-bold tracking-[-0.03em] text-ink">
          Admin Console
        </h1>
      </div>

      <div class="inline-flex rounded-2xl border border-stone bg-parchment/75 p-1">
        <button
          type="button"
          class="inline-flex items-center gap-2 rounded-xl px-4 py-2 text-[13px] font-semibold transition-colors cursor-pointer"
          :class="
            activeTab === 'users'
              ? 'bg-emerald-900 text-ivory shadow-xs'
              : 'text-ink-muted hover:text-ink'
          "
          @click="activeTab = 'users'"
        >
          <Users class="h-4 w-4" />
          <span>Users &amp; Roles</span>
        </button>
        <button
          type="button"
          class="inline-flex items-center gap-2 rounded-xl px-4 py-2 text-[13px] font-semibold transition-colors cursor-pointer"
          :class="
            activeTab === 'genres'
              ? 'bg-emerald-900 text-ivory shadow-xs'
              : 'text-ink-muted hover:text-ink'
          "
          @click="activeTab = 'genres'"
        >
          <Tag class="h-4 w-4" />
          <span>Genres</span>
        </button>
      </div>
    </div>

    <!-- TAB 1: USERS & ROLES -->
    <section v-if="activeTab === 'users'" class="aura-card rounded-[24px] p-6 space-y-5">
      <div class="flex flex-wrap items-center justify-between gap-4">
        <div class="relative w-full max-w-[340px]">
          <Search class="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-ink-muted" />
          <input
            v-model="userQuery"
            type="text"
            placeholder="Search username or display name..."
            class="h-10 w-full rounded-full border border-stone bg-surface pr-4 pl-10 text-[13.5px] focus:border-emerald-800 focus:outline-none"
          >
        </div>

        <div class="flex flex-wrap items-center gap-1.5">
          <button
            v-for="r in [
              { id: '', label: 'All' },
              { id: 'admin', label: 'Admin' },
              { id: 'uploader', label: 'Uploader' },
              { id: 'user', label: 'Listener' },
            ]"
            :key="r.id"
            type="button"
            class="rounded-full px-3.5 py-1.5 text-[12px] font-semibold transition-colors cursor-pointer"
            :class="
              roleFilter === r.id
                ? 'bg-emerald-900 text-ivory'
                : 'border border-stone bg-parchment/60 text-ink-muted hover:text-ink'
            "
            @click="roleFilter = r.id"
          >
            {{ r.label }}
          </button>
        </div>
      </div>

      <div v-if="usersLoading" class="flex justify-center py-14">
        <AuraSpinner size="md" />
      </div>

      <div v-else-if="users.length === 0" class="py-12 text-center text-[13.5px] text-ink-muted">
        No users match your filter.
      </div>

      <div v-else class="space-y-2">
        <div
          v-for="u in users"
          :key="u.id"
          class="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-stone bg-parchment/40 px-4 py-3"
        >
          <div class="flex min-w-0 items-center gap-3.5">
            <div class="h-10 w-10 shrink-0">
              <AuraImage
                :src="u.avatar || ''"
                size="sm"
                :fill="true"
                rounded="rounded-full"
                :fallback-text="(u.displayName || u.username).slice(0, 2).toUpperCase()"
              />
            </div>
            <div class="min-w-0">
              <div class="flex items-center gap-2">
                <router-link
                  :to="`/user/${u.username}`"
                  class="truncate text-[14px] font-bold text-ink hover:underline"
                >
                  {{ u.displayName }}
                </router-link>
                <span
                  v-if="u.id === auth.user?.id"
                  class="rounded-full bg-mint-soft px-2 py-0.5 font-mono text-[10px] font-semibold text-emerald-900"
                >
                  You
                </span>
              </div>
              <p class="font-mono text-[11.5px] text-ink-muted">
                @{{ u.username }} · Joined {{ formatDate(u.createdAt) }}
              </p>
            </div>
          </div>

          <div class="flex items-center gap-3">
            <select
              :value="u.role"
              :disabled="u.id === auth.user?.id"
              aria-label="User role"
              class="h-9 rounded-xl border border-stone bg-surface px-3 text-[13px] font-semibold text-ink focus:border-emerald-800 focus:outline-none disabled:opacity-55"
              @change="handleRoleChange(u, $event.target.value)"
            >
              <option value="user">user</option>
              <option value="uploader">uploader</option>
              <option value="admin">admin</option>
            </select>

            <AuraButton
              variant="secondary"
              size="sm"
              :loading="revokingUserId === u.id"
              @click="handleRevokeSessions(u)"
            >
              <LogOut class="h-3.5 w-3.5 text-coral-hover" />
              <span>Revoke sessions</span>
            </AuraButton>
          </div>
        </div>

        <div v-if="usersCursor" class="flex justify-center pt-3">
          <AuraButton variant="secondary" size="md" :loading="usersLoadingMore" @click="loadUsers(false)">
            Load more users
          </AuraButton>
        </div>
      </div>
    </section>

    <!-- TAB 2: GENRES -->
    <section v-else class="space-y-6">
      <form
        class="aura-card flex flex-wrap items-end gap-3 rounded-[24px] p-5"
        @submit.prevent="handleCreateGenre"
      >
        <div class="min-w-[200px] flex-1">
          <label class="block text-[12px] font-semibold text-ink">Genre Name</label>
          <input
            v-model="genreForm.name"
            type="text"
            minlength="2"
            maxlength="40"
            placeholder="e.g. Synthwave"
            class="mt-1.5 h-10.5 w-full rounded-[14px] border border-stone bg-surface px-3.5 text-[14px] focus:border-emerald-800 focus:outline-none"
          >
        </div>
        <div class="min-w-[180px] flex-1">
          <label class="block text-[12px] font-semibold text-ink">Slug <span class="font-normal text-ink-muted">(optional)</span></label>
          <input
            v-model="genreForm.slug"
            type="text"
            maxlength="50"
            placeholder="synthwave"
            class="mt-1.5 h-10.5 w-full rounded-[14px] border border-stone bg-surface px-3.5 font-mono text-[13px] focus:border-emerald-800 focus:outline-none"
          >
        </div>
        <AuraButton type="submit" variant="coral" size="md" :loading="creatingGenre">
          <Plus class="h-4 w-4" />
          <span>Add Genre</span>
        </AuraButton>
      </form>

      <div v-if="genresLoading" class="flex justify-center py-12">
        <AuraSpinner size="md" />
      </div>

      <div v-else class="grid grid-cols-2 gap-3.5 sm:grid-cols-3 lg:grid-cols-4">
        <div
          v-for="g in genres"
          :key="g.id"
          class="aura-card flex items-center justify-between gap-3 rounded-2xl p-4"
        >
          <div class="min-w-0">
            <p class="truncate text-[15px] font-bold text-ink">{{ g.name }}</p>
            <p class="truncate font-mono text-[11px] text-taupe">/{{ g.slug }}</p>
          </div>

          <button
            type="button"
            class="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-ink-muted transition-colors hover:bg-coral-soft hover:text-coral-hover cursor-pointer"
            title="Delete genre"
            @click="handleDeleteGenre(g)"
          >
            <Trash2 class="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    </section>
  </div>
</template>
