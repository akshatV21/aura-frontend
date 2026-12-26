<script setup>
import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import {
  Camera,
  Check,
  GripVertical,
  Heart,
  ListMusic,
  Pause,
  Pencil,
  Play,
  Plus,
  Search,
  Shuffle,
  Trash2,
  UserPlus,
  Users,
  X,
} from 'lucide-vue-next'
import { catalogApi } from '@/api/endpoints/catalog'
import { extractImageExtension, mediaApi, uploadFileToSignedUrl } from '@/api/endpoints/media'
import { playlistsApi } from '@/api/endpoints/playlists'
import { usersApi } from '@/api/endpoints/users'
import { runOptimistic } from '@/api/optimistic'
import AuraImage from '@/components/media/AuraImage.vue'
import TrackRow from '@/components/media/TrackRow.vue'
import PlaylistModal from '@/components/overlays/PlaylistModal.vue'
import AuraButton from '@/components/ui/AuraButton.vue'
import AuraSpinner from '@/components/ui/AuraSpinner.vue'
import SkeletonTrackList from '@/components/ui/SkeletonTrackList.vue'
import { usePreviewUrl } from '@/composables/usePreviewUrl'
import { useLibraryStore } from '@/stores/library'
import { usePlayerStore } from '@/stores/player'
import { useToastStore } from '@/stores/toast'
import { formatArtists, formatDuration } from '@/utils/format'

const route = useRoute()
const router = useRouter()
const library = useLibraryStore()
const player = usePlayerStore()
const toast = useToastStore()

const loading = ref(true)
const error = ref('')
const playlist = ref(null)

// Edit & Delete
const editOpen = ref(false)
const editSaving = ref(false)
const confirmDelete = ref(false)
const deleting = ref(false)

// Cover upload
const coverInputRef = ref(null)
const { previewUrl: coverPreview, setFile: setCoverPreview, clearPreview: clearCoverPreview } = usePreviewUrl()
const coverUploading = ref(false)
const coverProgress = ref(0)

// Drag and drop state
const draggedIndex = ref(null)
const dropTargetIndex = ref(null)

// Inline track search to add tracks
const showAddTracks = ref(false)
const addQuery = ref('')
const addSearching = ref(false)
const addResults = ref([])
let addSearchTimer = null

// Collaborators modal
const collabOpen = ref(false)
const collabQuery = ref('')
const collabSearching = ref(false)
const collabResults = ref([])
let collabTimer = null

const isPlayingThis = computed(() => {
  return Boolean(
    playlist.value &&
      player.isPlaying &&
      player.contextType === 'playlist' &&
      player.contextId === playlist.value.id,
  )
})

const heroStyle = computed(() => {
  const color = playlist.value?.color
  if (!color) return {}
  return {
    backgroundImage: `radial-gradient(58% 90% at 15% 15%, ${color}40 0%, transparent 65%), radial-gradient(64% 72% at 92% 8%, rgba(238, 107, 71, 0.24) 0%, transparent 68%), linear-gradient(155deg, #104F47 0%, #0E3B35 54%, #0B2D28 100%)`,
  }
})

async function fetchPlaylist(id) {
  if (!id) return
  loading.value = true
  error.value = ''
  confirmDelete.value = false
  clearCoverPreview()

  try {
    const res = await playlistsApi.getById(id, { silent: true })
    playlist.value = res?.playlist || null
  } catch (err) {
    error.value = err?.message || 'Unable to load playlist.'
    playlist.value = null
  } finally {
    loading.value = false
  }
}

function playFromIndex(idx = 0) {
  const entries = playlist.value?.tracks || []
  if (!entries.length) return
  const chosen = entries[idx]?.track
  if (!chosen) return
  player.playTrack(chosen, {
    contextType: 'playlist',
    contextId: playlist.value.id,
    queue: entries.slice(idx + 1).map(e => e.track.id),
  })
}

function playShuffled() {
  const entries = [...(playlist.value?.tracks || [])].sort(() => Math.random() - 0.5)
  if (!entries.length) return
  player.playTrack(entries[0].track, {
    contextType: 'playlist',
    contextId: playlist.value.id,
    queue: entries.slice(1).map(e => e.track.id),
  })
}

async function handleEditSubmit(payload) {
  if (!playlist.value) return
  editSaving.value = true
  try {
    const res = await playlistsApi.update(playlist.value.id, payload)
    if (res?.playlist) {
      playlist.value = { ...playlist.value, ...res.playlist }
      library.updatePlaylistInSidebar(res.playlist)
      toast.success('Playlist updated.')
    }
    editOpen.value = false
  } catch (err) {
    toast.error(err?.message || 'Could not update playlist.')
  } finally {
    editSaving.value = false
  }
}

async function handleDeletePlaylist() {
  if (!playlist.value) return
  const id = playlist.value.id
  deleting.value = true
  try {
    await playlistsApi.remove(id)
    library.removePlaylistFromSidebar(id)
    toast.success('Playlist deleted.')
    await router.replace('/library')
  } catch (err) {
    toast.error(err?.message || 'Failed to delete playlist.')
    deleting.value = false
  }
}

async function handleToggleFollow() {
  if (!playlist.value) return
  const target = !playlist.value.isFollowing
  await runOptimistic({
    swallowError: true,
    apply() {
      const prev = { isFollowing: playlist.value.isFollowing, followerCount: playlist.value.followerCount }
      playlist.value.isFollowing = target
      playlist.value.followerCount = Math.max(0, (playlist.value.followerCount || 0) + (target ? 1 : -1))
      return prev
    },
    request() {
      return target ? playlistsApi.follow(playlist.value.id) : playlistsApi.unfollow(playlist.value.id)
    },
    rollback(prev) {
      playlist.value.isFollowing = prev.isFollowing
      playlist.value.followerCount = prev.followerCount
    },
    onSuccess() {
      library.fetchSidebar()
      toast.success(target ? 'Playlist added to Library.' : 'Unfollowed playlist.')
    },
    onError(err) {
      toast.error(err?.message || 'Unable to update follow state.')
    },
  })
}

async function handleCoverSelected(event) {
  const file = event.target.files?.[0]
  event.target.value = ''
  if (!file || !playlist.value) return

  try {
    const ext = extractImageExtension(file)
    setCoverPreview(file)
    coverUploading.value = true
    coverProgress.value = 5

    const { upload } = await mediaApi.getPlaylistCoverUploadUrl(playlist.value.id, ext)
    await uploadFileToSignedUrl(upload.signedUrl, file, pct => {
      coverProgress.value = pct
    })
    await mediaApi.confirmPlaylistCoverUploaded(playlist.value.id, upload.path)
    toast.success('Playlist cover uploaded — processing WebP variants...')

    setTimeout(() => {
      if (playlist.value?.id) {
        playlistsApi.getById(playlist.value.id, { silent: true }).then(res => {
          if (res?.playlist?.cover) {
            playlist.value = { ...playlist.value, ...res.playlist }
            library.updatePlaylistInSidebar(res.playlist)
            clearCoverPreview()
          }
        }).catch(() => {})
      }
    }, 2500)
  } catch (err) {
    clearCoverPreview()
    toast.error(err?.message || 'Cover upload failed.')
  } finally {
    coverUploading.value = false
    coverProgress.value = 0
  }
}

// Drag-and-drop O(1) fractional index reordering
function onDragStart(idx, event) {
  if (!playlist.value?.canEditTracks) return
  draggedIndex.value = idx
  if (event?.dataTransfer) {
    event.dataTransfer.effectAllowed = 'move'
    event.dataTransfer.setData('text/plain', String(idx))
  }
}

function onDragOver(idx, event) {
  if (draggedIndex.value === null) return
  event.preventDefault()
  dropTargetIndex.value = idx
}

function onDragEnd() {
  draggedIndex.value = null
  dropTargetIndex.value = null
}

async function onDrop(targetIdx) {
  const fromIdx = draggedIndex.value
  draggedIndex.value = null
  dropTargetIndex.value = null

  if (fromIdx === null || fromIdx === targetIdx || !playlist.value?.canEditTracks) return

  const entries = [...playlist.value.tracks]
  const [moved] = entries.splice(fromIdx, 1)
  entries.splice(targetIdx, 0, moved)

  const beforeId = entries[targetIdx - 1]?.id || undefined
  const afterId = entries[targetIdx + 1]?.id || undefined

  await runOptimistic({
    swallowError: true,
    apply() {
      const prev = [...playlist.value.tracks]
      playlist.value.tracks = entries
      return prev
    },
    request() {
      return playlistsApi.reorderTrack(playlist.value.id, moved.id, { beforeId, afterId })
    },
    rollback(prev) {
      playlist.value.tracks = prev
    },
    onSuccess(res) {
      if (res?.entry?.position) {
        const target = playlist.value.tracks.find(e => e.id === moved.id)
        if (target) target.position = res.entry.position
      }
    },
    onError(err) {
      toast.error(err?.message || 'Failed to reorder track.')
    },
  })
}

async function handleRemoveEntry(entry) {
  if (!playlist.value?.canEditTracks) return
  await runOptimistic({
    swallowError: true,
    apply() {
      const prevTracks = [...playlist.value.tracks]
      const prevCount = playlist.value.trackCount
      const prevDuration = playlist.value.durationMs
      playlist.value.tracks = prevTracks.filter(e => e.id !== entry.id)
      playlist.value.trackCount = Math.max(0, prevCount - 1)
      playlist.value.durationMs = Math.max(0, prevDuration - (entry.track?.durationMs || 0))
      return { prevTracks, prevCount, prevDuration }
    },
    request() {
      return playlistsApi.removeTrack(playlist.value.id, entry.id)
    },
    rollback(prev) {
      playlist.value.tracks = prev.prevTracks
      playlist.value.trackCount = prev.prevCount
      playlist.value.durationMs = prev.prevDuration
    },
    onSuccess(res) {
      if (typeof res?.trackCount === 'number') playlist.value.trackCount = res.trackCount
      if (typeof res?.durationMs === 'number') playlist.value.durationMs = res.durationMs
      library.updatePlaylistInSidebar(playlist.value)
      toast.info('Removed track from playlist.')
    },
    onError(err) {
      toast.error(err?.message || 'Failed to remove track.')
    },
  })
}

watch(addQuery, val => {
  if (addSearchTimer) clearTimeout(addSearchTimer)
  const q = val.trim()
  if (!q) {
    addResults.value = []
    return
  }
  addSearching.value = true
  addSearchTimer = setTimeout(async () => {
    try {
      const res = await catalogApi.search({ q, type: 'tracks', limit: 6, silent: true })
      addResults.value = res?.tracks || []
    } catch {
      addResults.value = []
    } finally {
      addSearching.value = false
    }
  }, 220)
})

async function handleAddTrackToThis(track) {
  if (!playlist.value) return
  try {
    const res = await playlistsApi.addTracks(playlist.value.id, [track.id])
    const createdEntry = res?.entries?.[0]
    playlist.value.tracks.push({
      id: createdEntry?.id || `temp-${Date.now()}`,
      position: createdEntry?.position || 'z',
      addedAt: createdEntry?.addedAt || new Date().toISOString(),
      track,
    })
    playlist.value.trackCount = res?.trackCount ?? playlist.value.tracks.length
    playlist.value.durationMs = res?.durationMs ?? (playlist.value.durationMs + (track.durationMs || 0))
    library.updatePlaylistInSidebar(playlist.value)
    toast.success(`Added "${track.title}"`)
  } catch (err) {
    toast.error(err?.message || 'Could not add track.')
  }
}

watch(collabQuery, val => {
  if (collabTimer) clearTimeout(collabTimer)
  const q = val.trim()
  if (!q) {
    collabResults.value = []
    return
  }
  collabSearching.value = true
  collabTimer = setTimeout(async () => {
    try {
      const res = await usersApi.searchUsers(q, { silent: true })
      collabResults.value = res?.users || []
    } catch {
      collabResults.value = []
    } finally {
      collabSearching.value = false
    }
  }, 220)
})

async function handleAddCollaborator(user) {
  if (!playlist.value) return
  await runOptimistic({
    swallowError: true,
    apply() {
      const prev = [...(playlist.value.collaborators || [])]
      if (!prev.some(c => c.id === user.id)) {
        playlist.value.collaborators = [...prev, user]
        playlist.value.collaborative = true
      }
      return prev
    },
    request() {
      return playlistsApi.addCollaborator(playlist.value.id, user.id)
    },
    rollback(prev) {
      playlist.value.collaborators = prev
    },
    onSuccess() {
      toast.success(`Added ${user.displayName} as collaborator.`)
    },
    onError(err) {
      toast.error(err?.message || 'Unable to add collaborator.')
    },
  })
}

async function handleRemoveCollaborator(user) {
  if (!playlist.value) return
  await runOptimistic({
    swallowError: true,
    apply() {
      const prev = [...(playlist.value.collaborators || [])]
      playlist.value.collaborators = prev.filter(c => c.id !== user.id)
      return prev
    },
    request() {
      return playlistsApi.removeCollaborator(playlist.value.id, user.id)
    },
    rollback(prev) {
      playlist.value.collaborators = prev
    },
    onSuccess() {
      toast.info(`Removed ${user.displayName}.`)
    },
    onError(err) {
      toast.error(err?.message || 'Unable to remove collaborator.')
    },
  })
}

watch(
  () => route.params.playlistId,
  id => {
    if (typeof id === 'string') {
      fetchPlaylist(id)
    }
  },
  { immediate: true },
)
</script>

<template>
  <div class="mx-auto max-w-[1160px] space-y-7 pb-10">
    <!-- Loading -->
    <template v-if="loading">
      <div class="h-[250px] w-full animate-pulse rounded-[28px] bg-parchment" />
      <div class="aura-card rounded-[24px] p-4">
        <SkeletonTrackList :count="6" />
      </div>
    </template>

    <!-- Error -->
    <div v-else-if="error || !playlist" class="aura-card rounded-[24px] p-10 text-center">
      <p class="text-[16px] font-bold text-ink">{{ error || 'Playlist not found' }}</p>
      <AuraButton class="mt-4" variant="secondary" @click="router.push('/library')">
        Back to Library
      </AuraButton>
    </div>

    <!-- Loaded Playlist -->
    <template v-else>
      <section
        class="aura-emerald-hero relative overflow-hidden rounded-[28px] p-7 text-ivory lg:p-9"
        :style="heroStyle"
      >
        <div class="flex flex-col gap-7 sm:flex-row sm:items-end">
          <!-- Cover with Owner Upload Overlay -->
          <div class="group relative h-48 w-48 shrink-0 overflow-hidden rounded-[22px] border border-white/12 bg-white/8 p-1.5 shadow-2xl">
            <AuraImage
              :src="coverPreview || playlist.cover || ''"
              size="lg"
              :fill="true"
              :blurhash="playlist.blurhash || ''"
              :dominant-color="playlist.color || ''"
              rounded="rounded-[16px]"
              :alt="playlist.name"
            >
              <template #fallback>
                <ListMusic class="h-12 w-12 text-sage" />
              </template>
            </AuraImage>

            <input
              ref="coverInputRef"
              type="file"
              accept="image/jpeg,image/png,image/webp,image/avif"
              class="hidden"
              @change="handleCoverSelected"
            >

            <button
              v-if="playlist.isOwner"
              type="button"
              class="absolute inset-1.5 z-20 flex flex-col items-center justify-center gap-1.5 rounded-[16px] bg-emerald-950/75 text-ivory opacity-0 backdrop-blur-xs transition-opacity group-hover:opacity-100 cursor-pointer"
              :class="coverUploading ? 'opacity-100' : ''"
              @click="coverInputRef?.click()"
            >
              <AuraSpinner v-if="coverUploading" size="md" />
              <Camera v-else class="h-6 w-6" />
              <span class="text-[12px] font-semibold">
                {{ coverUploading ? `Uploading ${coverProgress}%` : 'Change cover' }}
              </span>
            </button>
          </div>

          <div class="min-w-0 flex-1 space-y-3">
            <div class="flex flex-wrap items-center gap-2">
              <span class="rounded-full bg-white/12 px-3 py-0.5 font-mono text-[11px] font-semibold text-mint uppercase">
                {{ playlist.visibility }}
              </span>
              <span
                v-if="playlist.collaborative"
                class="rounded-full bg-coral/25 px-3 py-0.5 font-mono text-[11px] font-semibold text-ivory uppercase"
              >
                Collaborative
              </span>
            </div>

            <h1 class="text-[32px] font-bold leading-tight tracking-[-0.03em] text-ivory lg:text-[40px]">
              {{ playlist.name }}
            </h1>

            <p v-if="playlist.description" class="max-w-[600px] text-[14px] text-sage/95">
              {{ playlist.description }}
            </p>

            <div class="flex flex-wrap items-center gap-2 text-[13.5px] text-sage">
              <router-link
                v-if="playlist.owner?.username"
                :to="`/user/${playlist.owner.username}`"
                class="font-bold text-ivory hover:underline"
              >
                {{ playlist.owner.displayName || playlist.owner.username }}
              </router-link>
              <span class="tabular-nums">· {{ playlist.trackCount }} tracks</span>
              <span v-if="playlist.durationMs" class="tabular-nums">· {{ formatDuration(playlist.durationMs) }}</span>
              <span class="tabular-nums">· {{ playlist.followerCount }} followers</span>
            </div>

            <!-- Action Row -->
            <div class="flex flex-wrap items-center gap-2.5 pt-2">
              <AuraButton
                variant="coral"
                size="md"
                :disabled="!playlist.tracks?.length"
                @click="isPlayingThis ? player.togglePlay() : playFromIndex(0)"
              >
                <Pause v-if="isPlayingThis" class="h-4 w-4 fill-current" />
                <Play v-else class="h-4 w-4 fill-current" />
                <span>{{ isPlayingThis ? 'Pause' : 'Play' }}</span>
              </AuraButton>

              <AuraButton
                variant="mint"
                size="md"
                :disabled="!playlist.tracks?.length"
                @click="playShuffled"
              >
                <Shuffle class="h-4 w-4" />
                <span>Shuffle</span>
              </AuraButton>

              <button
                v-if="!playlist.isOwner"
                type="button"
                class="inline-flex h-10.5 items-center gap-2 rounded-[14px] border border-white/20 px-4 text-[13.5px] font-semibold transition-colors cursor-pointer"
                :class="
                  playlist.isFollowing
                    ? 'bg-mint-soft text-emerald-950 border-mint'
                    : 'bg-white/10 text-ivory hover:bg-white/18'
                "
                @click="handleToggleFollow"
              >
                <Heart class="h-4 w-4" :class="playlist.isFollowing ? 'fill-current' : ''" />
                <span>{{ playlist.isFollowing ? 'Following' : 'Follow' }}</span>
              </button>

              <template v-if="playlist.isOwner">
                <button
                  type="button"
                  class="inline-flex h-10.5 items-center gap-2 rounded-[14px] border border-white/20 bg-white/10 px-3.5 text-[13px] font-semibold text-ivory transition-colors hover:bg-white/18 cursor-pointer"
                  @click="editOpen = true"
                >
                  <Pencil class="h-3.5 w-3.5" />
                  <span>Edit</span>
                </button>

                <button
                  type="button"
                  class="inline-flex h-10.5 items-center gap-2 rounded-[14px] border border-white/20 bg-white/10 px-3.5 text-[13px] font-semibold text-ivory transition-colors hover:bg-white/18 cursor-pointer"
                  @click="collabOpen = true"
                >
                  <Users class="h-3.5 w-3.5" />
                  <span>Collaborators ({{ playlist.collaborators?.length || 0 }})</span>
                </button>

                <button
                  v-if="!confirmDelete"
                  type="button"
                  class="inline-flex h-10.5 items-center gap-1.5 rounded-[14px] border border-white/15 bg-white/8 px-3.5 text-[13px] font-semibold text-coral-soft transition-colors hover:bg-coral/30 cursor-pointer"
                  @click="confirmDelete = true"
                >
                  <Trash2 class="h-3.5 w-3.5" />
                  <span>Delete</span>
                </button>

                <div v-else class="inline-flex items-center gap-1.5 rounded-[14px] bg-coral/90 px-3 py-1.5 text-[12.5px] font-semibold text-white">
                  <span>Confirm delete?</span>
                  <button
                    type="button"
                    class="rounded-lg bg-white px-2 py-0.5 text-coral-hover cursor-pointer"
                    :disabled="deleting"
                    @click="handleDeletePlaylist"
                  >
                    {{ deleting ? '...' : 'Yes' }}
                  </button>
                  <button
                    type="button"
                    class="rounded-lg px-2 py-0.5 text-white/90 hover:bg-white/15 cursor-pointer"
                    @click="confirmDelete = false"
                  >
                    No
                  </button>
                </div>
              </template>
            </div>
          </div>
        </div>
      </section>

      <!-- Track List (with O(1) Drag & Drop Reorder) -->
      <section class="aura-card rounded-[24px] p-4">
        <div
          v-if="playlist.canEditTracks && playlist.tracks?.length > 1"
          class="mb-2 flex items-center justify-between px-3 text-[12px] text-taupe"
        >
          <span>Drag rows using the grip handle to reorder tracks</span>
        </div>

        <div v-if="!playlist.tracks || playlist.tracks.length === 0" class="py-12 text-center">
          <ListMusic class="mx-auto h-7 w-7 text-taupe" />
          <p class="mt-2.5 text-[15px] font-bold text-ink">This playlist is empty</p>
          <p class="mt-1 text-[13px] text-ink-muted">
            {{ playlist.canEditTracks ? 'Search tracks below to start building this playlist.' : 'No tracks added yet.' }}
          </p>
        </div>

        <div v-else class="space-y-0.5">
          <div
            v-for="(entry, idx) in playlist.tracks"
            :key="entry.id"
            :draggable="playlist.canEditTracks"
            class="relative flex items-center rounded-2xl transition-opacity"
            :class="[
              draggedIndex === idx ? 'opacity-45' : 'opacity-100',
              dropTargetIndex === idx && draggedIndex !== idx ? 'ring-2 ring-coral/70' : '',
            ]"
            @dragstart="onDragStart(idx, $event)"
            @dragover="onDragOver(idx, $event)"
            @drop="onDrop(idx)"
            @dragend="onDragEnd"
          >
            <span
              v-if="playlist.canEditTracks"
              class="flex h-14 w-7 shrink-0 cursor-grab items-center justify-center text-taupe/70 hover:text-ink active:cursor-grabbing"
              title="Drag to reorder"
            >
              <GripVertical class="h-4 w-4" />
            </span>

            <div class="min-w-0 flex-1">
              <TrackRow
                :track="entry.track"
                :index="idx + 1"
                @play="playFromIndex(idx)"
              />
            </div>

            <button
              v-if="playlist.canEditTracks"
              type="button"
              class="mr-2 flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-ink-muted transition-colors hover:bg-coral-soft hover:text-coral-hover cursor-pointer"
              title="Remove from playlist"
              aria-label="Remove from playlist"
              @click="handleRemoveEntry(entry)"
            >
              <Trash2 class="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </section>

      <!-- Inline Add Tracks Panel -->
      <section v-if="playlist.canEditTracks" class="aura-card rounded-[24px] p-5">
        <div class="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p class="aura-eyebrow text-taupe">Curate</p>
            <h2 class="mt-0.5 text-[18px] font-bold text-ink">Add tracks to this playlist</h2>
          </div>

          <AuraButton
            v-if="!showAddTracks"
            variant="secondary"
            size="sm"
            @click="showAddTracks = true"
          >
            <Plus class="h-4 w-4" />
            <span>Find tracks</span>
          </AuraButton>
        </div>

        <div v-if="showAddTracks" class="mt-4 space-y-3">
          <div class="relative max-w-[420px]">
            <Search class="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-ink-muted" />
            <input
              v-model="addQuery"
              type="text"
              placeholder="Search tracks by title..."
              class="h-10.5 w-full rounded-full border border-stone bg-surface pr-10 pl-10 text-[13.5px] text-ink focus:border-emerald-800 focus:outline-none focus:ring-4 focus:ring-emerald-800/10"
            >
            <AuraSpinner v-if="addSearching" size="sm" class="absolute top-1/2 right-3.5 -translate-y-1/2" />
          </div>

          <div v-if="addResults.length > 0" class="space-y-1">
            <div
              v-for="track in addResults"
              :key="track.id"
              class="flex items-center justify-between gap-3 rounded-2xl px-3 py-2 hover:bg-parchment/60"
            >
              <div class="flex min-w-0 items-center gap-3">
                <div class="h-10 w-10 shrink-0">
                  <AuraImage :src="track.album?.cover || ''" size="sm" rounded="rounded-xl" :alt="track.title" />
                </div>
                <div class="min-w-0">
                  <p class="truncate text-[13.5px] font-semibold text-ink">{{ track.title }}</p>
                  <p class="truncate text-[12px] text-ink-muted">{{ formatArtists(track) }}</p>
                </div>
              </div>

              <AuraButton variant="mint" size="sm" @click="handleAddTrackToThis(track)">
                <Plus class="h-3.5 w-3.5" />
                <span>Add</span>
              </AuraButton>
            </div>
          </div>
        </div>
      </section>

      <!-- Edit Playlist Modal -->
      <PlaylistModal
        :open="editOpen"
        :playlist="playlist"
        :saving="editSaving"
        @close="editOpen = false"
        @submit="handleEditSubmit"
      />

      <!-- Collaborators Modal -->
      <Teleport to="body">
        <Transition name="fade">
          <div
            v-if="collabOpen"
            class="fixed inset-0 z-50 flex items-center justify-center bg-ink/40 px-4 backdrop-blur-xs"
            @click.self="collabOpen = false"
          >
            <div class="w-full max-w-[480px] rounded-[28px] border border-stone bg-surface p-7 text-ink shadow-2xl">
              <div class="flex items-center justify-between">
                <div>
                  <p class="aura-eyebrow text-taupe">Shared Editing</p>
                  <h2 class="mt-1 text-[21px] font-bold text-ink">Collaborators</h2>
                </div>
                <button
                  type="button"
                  class="flex h-9 w-9 items-center justify-center rounded-full text-ink-muted hover:bg-parchment cursor-pointer"
                  @click="collabOpen = false"
                >
                  <X class="h-4.5 w-4.5" />
                </button>
              </div>

              <div class="mt-4">
                <div class="relative">
                  <Search class="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-ink-muted" />
                  <input
                    v-model="collabQuery"
                    type="text"
                    placeholder="Search users to invite..."
                    class="h-10.5 w-full rounded-[14px] border border-stone bg-surface pr-10 pl-10 text-[13.5px] focus:border-emerald-800 focus:outline-none"
                  >
                  <AuraSpinner v-if="collabSearching" size="sm" class="absolute top-1/2 right-3.5 -translate-y-1/2" />
                </div>

                <div v-if="collabResults.length > 0" class="mt-2 max-h-40 space-y-1 overflow-y-auto rounded-2xl border border-stone bg-parchment/40 p-2">
                  <div
                    v-for="u in collabResults"
                    :key="u.id"
                    class="flex items-center justify-between gap-2 rounded-xl px-2.5 py-1.5 hover:bg-surface"
                  >
                    <div class="flex min-w-0 items-center gap-2.5">
                      <div class="h-8 w-8 shrink-0">
                        <AuraImage :src="u.avatar || ''" size="sm" :fill="true" rounded="rounded-full" :fallback-text="(u.displayName || u.username).slice(0,2).toUpperCase()" />
                      </div>
                      <div class="min-w-0">
                        <p class="truncate text-[13px] font-semibold">{{ u.displayName }}</p>
                        <p class="truncate font-mono text-[11px] text-ink-muted">@{{ u.username }}</p>
                      </div>
                    </div>

                    <button
                      v-if="playlist.collaborators?.some(c => c.id === u.id)"
                      type="button"
                      class="inline-flex items-center gap-1 rounded-full bg-mint-soft px-2.5 py-1 text-[11px] font-semibold text-emerald-900"
                    >
                      <Check class="h-3 w-3" /> Added
                    </button>
                    <AuraButton v-else variant="secondary" size="sm" @click="handleAddCollaborator(u)">
                      <UserPlus class="h-3.5 w-3.5" />
                      <span>Invite</span>
                    </AuraButton>
                  </div>
                </div>
              </div>

              <div class="mt-5 space-y-2">
                <p class="aura-eyebrow text-taupe">Current Collaborators</p>
                <div v-if="!playlist.collaborators?.length" class="rounded-2xl border border-dashed border-stone py-6 text-center text-[13px] text-ink-muted">
                  No collaborators added yet.
                </div>
                <div v-else class="space-y-1.5 max-h-48 overflow-y-auto">
                  <div
                    v-for="c in playlist.collaborators"
                    :key="c.id"
                    class="flex items-center justify-between rounded-2xl border border-stone bg-parchment/45 px-3 py-2"
                  >
                    <div class="flex items-center gap-2.5">
                      <div class="h-8 w-8 shrink-0">
                        <AuraImage :src="c.avatar || ''" size="sm" :fill="true" rounded="rounded-full" :fallback-text="(c.displayName || c.username).slice(0,2).toUpperCase()" />
                      </div>
                      <div>
                        <p class="text-[13px] font-semibold text-ink">{{ c.displayName }}</p>
                        <p class="font-mono text-[11px] text-ink-muted">@{{ c.username }}</p>
                      </div>
                    </div>

                    <button
                      type="button"
                      class="rounded-lg px-2.5 py-1 text-[12px] font-semibold text-coral-hover hover:bg-coral-soft cursor-pointer"
                      @click="handleRemoveCollaborator(c)"
                    >
                      Remove
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </Transition>
      </Teleport>
    </template>
  </div>
</template>
