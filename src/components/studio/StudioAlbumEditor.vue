<script setup>
import { computed, onMounted, onUnmounted, reactive, ref, watch } from 'vue'
import {
  AlertTriangle,
  Camera,
  Check,
  CheckCircle2,
  Disc3,
  ExternalLink,
  FileAudio,
  Pause,
  Pencil,
  Play,
  Plus,
  Rocket,
  RotateCcw,
  Trash2,
  Upload,
} from 'lucide-vue-next'
import { catalogApi } from '@/api/endpoints/catalog'
import {
  extractAudioExtension,
  extractImageExtension,
  mediaApi,
  uploadFileToSignedUrl,
} from '@/api/endpoints/media'
import { runOptimistic } from '@/api/optimistic'
import AuraImage from '@/components/media/AuraImage.vue'
import AuraButton from '@/components/ui/AuraButton.vue'
import AuraSpinner from '@/components/ui/AuraSpinner.vue'
import { usePreviewUrl } from '@/composables/usePreviewUrl'
import { usePlayerStore } from '@/stores/player'
import { useRealtimeStore } from '@/stores/realtime'
import { useToastStore } from '@/stores/toast'
import { formatDuration } from '@/utils/format'

const props = defineProps({
  albumId: {
    type: String,
    default: '',
  },
})

const emit = defineEmits(['album-updated', 'album-deleted'])

const player = usePlayerStore()
const realtime = useRealtimeStore()
const toast = useToastStore()

const loading = ref(false)
const album = ref(null)
const allGenres = ref([])

// Metadata editing
const metaForm = reactive({
  title: '',
  type: 'album',
  releaseDate: '',
  label: '',
  genreIds: [],
})
const savingMeta = ref(false)
const publishing = ref(false)
const confirmDeleteAlbum = ref(false)

// Cover upload
const coverInputRef = ref(null)
const { previewUrl: coverPreview, setFile: setCoverPreview, clearPreview: clearCoverPreview } = usePreviewUrl()
const coverUploading = ref(false)
const coverProgress = ref(0)

// Manual add track
const newTrackForm = reactive({
  title: '',
  discNumber: 1,
  trackNumber: 1,
  explicit: false,
})
const addingTrack = ref(false)

// Inline edit track
const editingTrackId = ref(null)
const editingTrackTitle = ref('')

// Bulk dropzone + per-track upload progress
const bulkInputRef = ref(null)
const singleAudioInputRef = ref(null)
const uploadTargetTrackId = ref(null)
const dropActive = ref(false)
const uploadProgress = ref({}) // { [trackId]: number }

let unsubReady = null
let unsubFailed = null

const readyCount = computed(() => {
  return (album.value?.tracks || []).filter(t => t.status === 'ready').length
})

const canPublish = computed(() => {
  const tracks = album.value?.tracks || []
  return Boolean(
    album.value &&
      album.value.status === 'draft' &&
      tracks.length > 0 &&
      tracks.every(t => t.status === 'ready'),
  )
})

async function loadAlbum(id) {
  if (!id) {
    album.value = null
    return
  }
  loading.value = true
  confirmDeleteAlbum.value = false
  clearCoverPreview()

  try {
    const res = await catalogApi.getAlbum(id, { silent: true })
    const fetched = res?.album || null
    album.value = fetched
    if (fetched) {
      metaForm.title = fetched.title || ''
      metaForm.type = fetched.type || 'album'
      metaForm.releaseDate = fetched.releaseDate ? String(fetched.releaseDate).slice(0, 10) : ''
      metaForm.label = fetched.label || ''
      metaForm.genreIds = (fetched.genres || []).map(g => g.id)
      newTrackForm.trackNumber = (fetched.tracks?.length || 0) + 1
    }
  } catch (err) {
    toast.error(err?.message || 'Unable to load album.')
    album.value = null
  } finally {
    loading.value = false
  }
}

function toggleGenre(genreId) {
  if (metaForm.genreIds.includes(genreId)) {
    metaForm.genreIds = metaForm.genreIds.filter(id => id !== genreId)
  } else {
    metaForm.genreIds = [...metaForm.genreIds, genreId]
  }
}

async function handleSaveMeta() {
  if (!album.value || !metaForm.title.trim()) return
  savingMeta.value = true
  try {
    const payload = {
      title: metaForm.title.trim(),
      type: metaForm.type,
      label: metaForm.label.trim() || undefined,
      genreIds: metaForm.genreIds,
    }
    if (metaForm.releaseDate) {
      payload.releaseDate = new Date(`${metaForm.releaseDate}T00:00:00.000Z`).toISOString()
    }
    const res = await catalogApi.updateAlbum(album.value.id, payload)
    if (res?.album) {
      album.value = { ...album.value, ...res.album }
      emit('album-updated', album.value)
      toast.success('Release metadata saved.')
    }
  } catch (err) {
    toast.error(err?.message || 'Failed to save metadata.')
  } finally {
    savingMeta.value = false
  }
}

async function handlePublishToggle() {
  if (!album.value) return
  publishing.value = true
  try {
    const isDraft = album.value.status === 'draft'
    const res = isDraft
      ? await catalogApi.publishAlbum(album.value.id)
      : await catalogApi.unpublishAlbum(album.value.id)
    if (res?.album) {
      album.value = { ...album.value, ...res.album }
      emit('album-updated', album.value)
      toast.success(isDraft ? 'Album published to Aura catalog!' : 'Album reverted to draft.')
    }
  } catch (err) {
    toast.error(err?.message || 'Unable to update album status.')
  } finally {
    publishing.value = false
  }
}

async function handleDeleteAlbum() {
  if (!album.value) return
  const deletedId = album.value.id
  try {
    await catalogApi.deleteAlbum(deletedId)
    toast.info('Album deleted.')
    emit('album-deleted', deletedId)
  } catch (err) {
    toast.error(err?.message || 'Could not delete album.')
  }
}

async function handleCoverSelected(event) {
  const file = event.target.files?.[0]
  event.target.value = ''
  if (!file || !album.value) return

  const targetAlbumId = album.value.id
  try {
    const ext = extractImageExtension(file)
    setCoverPreview(file)
    coverUploading.value = true
    coverProgress.value = 5

    const { upload } = await mediaApi.getCatalogUploadUrl({
      kind: 'album_cover',
      targetId: targetAlbumId,
      ext,
    })

    await uploadFileToSignedUrl(upload.signedUrl, file, pct => {
      coverProgress.value = pct
    })

    await mediaApi.confirmCatalogImageUploaded({
      kind: 'album_cover',
      targetId: targetAlbumId,
      path: upload.path,
    })

    toast.success('Album cover uploaded — processing WebP variants...')
    setTimeout(() => {
      catalogApi.getAlbum(targetAlbumId, { silent: true }).then(res => {
        if (res?.album?.cover && album.value?.id === targetAlbumId) {
          album.value = { ...album.value, ...res.album }
          clearCoverPreview()
          emit('album-updated', album.value)
        }
      }).catch(() => {})
    }, 2600)
  } catch (err) {
    clearCoverPreview()
    toast.error(err?.message || 'Cover upload failed.')
  } finally {
    coverUploading.value = false
    coverProgress.value = 0
  }
}

async function handleAddManualTrack() {
  if (!album.value || !newTrackForm.title.trim()) return
  addingTrack.value = true
  try {
    const res = await catalogApi.createTrack(album.value.id, {
      title: newTrackForm.title.trim(),
      discNumber: Number(newTrackForm.discNumber) || 1,
      trackNumber: Number(newTrackForm.trackNumber) || 1,
      explicit: Boolean(newTrackForm.explicit),
    })
    if (res?.track) {
      album.value.tracks = [...(album.value.tracks || []), res.track]
      newTrackForm.title = ''
      newTrackForm.trackNumber = (album.value.tracks?.length || 0) + 1
      newTrackForm.explicit = false
      toast.success(`Added "${res.track.title}". Upload audio to transcode.`)
    }
  } catch (err) {
    toast.error(err?.message || 'Unable to add track.')
  } finally {
    addingTrack.value = false
  }
}

function cleanFilenameToTitle(filename) {
  const withoutExt = filename.replace(/\.[^.]+$/, '')
  const withoutLeadingTrackNum = withoutExt.replace(/^\d+[\s._-]+/, '')
  return (withoutLeadingTrackNum || withoutExt).replace(/[_]+/g, ' ').trim().slice(0, 200) || 'Untitled Track'
}

async function uploadAudioForTrack(track, file) {
  if (!track?.id || !file) return
  try {
    const ext = extractAudioExtension(file)
    uploadProgress.value = { ...uploadProgress.value, [track.id]: 3 }

    const { upload } = await mediaApi.getCatalogUploadUrl({
      kind: 'audio',
      targetId: track.id,
      ext,
    })

    await uploadFileToSignedUrl(upload.signedUrl, file, pct => {
      uploadProgress.value = { ...uploadProgress.value, [track.id]: pct }
    })

    await mediaApi.confirmTrackUploaded(track.id, upload.path)
    const nextProgress = { ...uploadProgress.value }
    delete nextProgress[track.id]
    uploadProgress.value = nextProgress

    if (album.value?.tracks) {
      album.value.tracks = album.value.tracks.map(t =>
        t.id === track.id ? { ...t, status: 'processing', failureReason: null } : t,
      )
    }
    toast.info(`"${track.title}" uploaded — FFmpeg HLS transcoding started.`)
  } catch (err) {
    const nextProgress = { ...uploadProgress.value }
    delete nextProgress[track.id]
    uploadProgress.value = nextProgress
    toast.error(err?.message || `Audio upload failed for "${track.title}".`)
  }
}

async function handleBulkFiles(fileList) {
  if (!album.value || !fileList?.length) return
  const files = Array.from(fileList)
  let nextTrackNum = Math.max(0, ...(album.value.tracks || []).map(t => t.trackNumber || 0)) + 1

  for (const file of files) {
    try {
      extractAudioExtension(file)
    } catch (err) {
      toast.error(`${file.name}: ${err.message}`)
      continue
    }

    try {
      const title = cleanFilenameToTitle(file.name)
      const res = await catalogApi.createTrack(album.value.id, {
        title,
        discNumber: 1,
        trackNumber: nextTrackNum,
        explicit: false,
      })
      nextTrackNum += 1
      if (res?.track) {
        album.value.tracks = [...(album.value.tracks || []), res.track]
        uploadAudioForTrack(res.track, file)
      }
    } catch (err) {
      toast.error(`Failed creating track for ${file.name}: ${err?.message || 'Error'}`)
    }
  }
  newTrackForm.trackNumber = nextTrackNum
}

function triggerSingleAudioUpload(trackId) {
  uploadTargetTrackId.value = trackId
  singleAudioInputRef.value?.click()
}

function handleSingleAudioSelected(event) {
  const file = event.target.files?.[0]
  event.target.value = ''
  const targetId = uploadTargetTrackId.value
  uploadTargetTrackId.value = null
  if (!file || !targetId || !album.value) return
  const track = album.value.tracks?.find(t => t.id === targetId)
  if (track) uploadAudioForTrack(track, file)
}

function startEditTrack(track) {
  editingTrackId.value = track.id
  editingTrackTitle.value = track.title
}

async function saveEditTrack(track) {
  const trimmed = editingTrackTitle.value.trim()
  editingTrackId.value = null
  if (!trimmed || trimmed === track.title) return

  await runOptimistic({
    swallowError: true,
    apply() {
      const prev = track.title
      track.title = trimmed
      return prev
    },
    request() {
      return catalogApi.updateTrack(track.id, { title: trimmed })
    },
    rollback(prev) {
      track.title = prev
    },
    onError(err) {
      toast.error(err?.message || 'Failed to update track title.')
    },
  })
}

async function handleDeleteTrack(track) {
  if (!album.value) return
  await runOptimistic({
    swallowError: true,
    apply() {
      const prev = [...(album.value.tracks || [])]
      album.value.tracks = prev.filter(t => t.id !== track.id)
      return prev
    },
    request() {
      return catalogApi.deleteTrack(track.id)
    },
    rollback(prev) {
      album.value.tracks = prev
    },
    onSuccess() {
      emit('album-updated', album.value)
      toast.info(`Deleted "${track.title}".`)
    },
    onError(err) {
      toast.error(err?.message || 'Failed to delete track.')
    },
  })
}

function previewPlayTrack(track) {
  if (!album.value || track.status !== 'ready') return
  if (player.currentTrackId === track.id) {
    player.togglePlay()
    return
  }
  player.playTrack({
    ...track,
    album: {
      id: album.value.id,
      title: album.value.title,
      slug: album.value.slug,
      cover: album.value.cover,
      blurhash: album.value.blurhash,
      color: album.value.color,
    },
  })
}

watch(
  () => props.albumId,
  id => {
    loadAlbum(id)
  },
  { immediate: true },
)

onMounted(async () => {
  try {
    const res = await catalogApi.getGenres({ silent: true })
    allGenres.value = res?.genres || []
  } catch {}

  unsubReady = realtime.onTrackReady(payload => {
    if (!album.value || payload?.albumId !== album.value.id) return
    const target = album.value.tracks?.find(t => t.id === payload.trackId)
    if (target) {
      target.status = 'ready'
      target.durationMs = payload.durationMs ?? target.durationMs
      target.loudness = payload.loudness ?? target.loudness
      target.failureReason = null
      toast.success(`"${target.title}" is ready to stream!`)
      emit('album-updated', album.value)
    }
  })

  unsubFailed = realtime.onTrackFailed(payload => {
    if (!album.value || payload?.albumId !== album.value.id) return
    const target = album.value.tracks?.find(t => t.id === payload.trackId)
    if (target) {
      target.status = 'failed'
      target.failureReason = payload.reason || 'Audio processing failed.'
      toast.error(`"${target.title}" failed transcoding: ${target.failureReason}`)
    }
  })
})

onUnmounted(() => {
  unsubReady?.()
  unsubFailed?.()
})
</script>

<template>
  <div class="aura-card rounded-[24px] p-6">
    <div v-if="loading" class="flex h-80 items-center justify-center">
      <AuraSpinner size="md" />
    </div>

    <div v-else-if="!album" class="flex h-80 flex-col items-center justify-center text-center">
      <Disc3 class="h-9 w-9 text-taupe" />
      <p class="mt-3 text-[16px] font-bold text-ink">Select or create a release</p>
      <p class="mt-1 max-w-[360px] text-[13px] text-ink-muted">
        Manage cover artwork, drop audio files for FFmpeg HLS transcoding, preview draft tracks, and publish to Aura.
      </p>
    </div>

    <div v-else class="space-y-7">
      <!-- Album Top Header + Cover Upload -->
      <div class="flex flex-col gap-6 border-b border-stone pb-6 sm:flex-row sm:items-start">
        <div class="group relative h-40 w-40 shrink-0 overflow-hidden rounded-[20px] border border-stone bg-parchment shadow-sm">
          <AuraImage
            :src="coverPreview || album.cover || ''"
            size="md"
            :fill="true"
            :blurhash="album.blurhash || ''"
            :dominant-color="album.color || ''"
            rounded="rounded-none"
            :alt="album.title"
          >
            <template #fallback>
              <Disc3 class="h-10 w-10 text-emerald-800/60" />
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
            type="button"
            class="absolute inset-0 z-20 flex flex-col items-center justify-center gap-1 bg-emerald-950/75 text-ivory opacity-0 transition-opacity group-hover:opacity-100 cursor-pointer"
            :class="coverUploading ? 'opacity-100' : ''"
            @click="coverInputRef?.click()"
          >
            <AuraSpinner v-if="coverUploading" size="md" />
            <Camera v-else class="h-5 w-5" />
            <span class="text-[11.5px] font-semibold">
              {{ coverUploading ? `Uploading ${coverProgress}%` : 'Upload Cover' }}
            </span>
          </button>
        </div>

        <div class="min-w-0 flex-1 space-y-3">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <div class="flex items-center gap-2">
              <span
                class="rounded-full px-3 py-0.5 font-mono text-[11px] font-bold uppercase"
                :class="
                  album.status === 'published'
                    ? 'bg-mint-soft text-emerald-900'
                    : 'bg-[#FBF1DF] text-[#9E6520]'
                "
              >
                {{ album.status }}
              </span>
              <span class="font-mono text-[11.5px] text-taupe tabular-nums">
                {{ readyCount }}/{{ album.tracks?.length || 0 }} tracks ready
              </span>
            </div>

            <div class="flex items-center gap-2">
              <router-link
                v-if="album.status === 'published'"
                :to="`/album/${album.id}`"
                class="inline-flex h-8.5 items-center gap-1.5 rounded-xl border border-stone px-3 text-[12px] font-semibold text-ink hover:bg-parchment"
              >
                <ExternalLink class="h-3.5 w-3.5" />
                <span>View</span>
              </router-link>

              <AuraButton
                v-if="album.status === 'draft'"
                variant="coral"
                size="sm"
                :loading="publishing"
                :disabled="!canPublish"
                @click="handlePublishToggle"
              >
                <Rocket class="h-3.5 w-3.5" />
                <span>Publish Release</span>
              </AuraButton>

              <AuraButton
                v-else
                variant="secondary"
                size="sm"
                :loading="publishing"
                @click="handlePublishToggle"
              >
                <span>Revert to Draft</span>
              </AuraButton>
            </div>
          </div>

          <h2 class="text-[24px] font-bold tracking-tight text-ink">{{ album.title }}</h2>
          <p class="text-[13px] text-ink-muted">
            Artist: <strong class="text-ink">{{ album.artist?.name }}</strong>
          </p>

          <p
            v-if="album.status === 'draft' && !canPublish"
            class="text-[12px] text-taupe"
          >
            All tracks must finish FFmpeg HLS transcoding (`ready`) before publishing.
          </p>
        </div>
      </div>

      <!-- Editable Metadata Form -->
      <form class="space-y-4 border-b border-stone pb-6" @submit.prevent="handleSaveMeta">
        <div class="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
          <div class="sm:col-span-2">
            <label class="block text-[12px] font-semibold text-ink">Album Title</label>
            <input
              v-model="metaForm.title"
              type="text"
              maxlength="200"
              class="mt-1 h-10 w-full rounded-xl border border-stone bg-surface px-3 text-[13.5px] focus:border-emerald-800 focus:outline-none"
            >
          </div>
          <div>
            <label class="block text-[12px] font-semibold text-ink">Type</label>
            <select
              v-model="metaForm.type"
              class="mt-1 h-10 w-full rounded-xl border border-stone bg-surface px-3 text-[13.5px] focus:border-emerald-800 focus:outline-none"
            >
              <option value="album">Album</option>
              <option value="ep">EP</option>
              <option value="single">Single</option>
              <option value="compilation">Compilation</option>
            </select>
          </div>
          <div>
            <label class="block text-[12px] font-semibold text-ink">Release Date</label>
            <input
              v-model="metaForm.releaseDate"
              type="date"
              class="mt-1 h-10 w-full rounded-xl border border-stone bg-surface px-3 text-[13.5px] focus:border-emerald-800 focus:outline-none"
            >
          </div>
        </div>

        <div class="grid grid-cols-1 gap-4 lg:grid-cols-12 lg:items-end">
          <div class="lg:col-span-4">
            <label class="block text-[12px] font-semibold text-ink">Record Label</label>
            <input
              v-model="metaForm.label"
              type="text"
              maxlength="120"
              placeholder="Independent / Aura Records"
              class="mt-1 h-10 w-full rounded-xl border border-stone bg-surface px-3 text-[13.5px] focus:border-emerald-800 focus:outline-none"
            >
          </div>

          <div class="lg:col-span-8">
            <span class="block text-[12px] font-semibold text-ink">Genres</span>
            <div class="mt-1.5 flex flex-wrap gap-1.5">
              <button
                v-for="g in allGenres"
                :key="g.id"
                type="button"
                class="rounded-full px-3 py-1 text-[11.5px] font-semibold transition-colors cursor-pointer"
                :class="
                  metaForm.genreIds.includes(g.id)
                    ? 'bg-emerald-900 text-ivory'
                    : 'border border-stone bg-parchment/60 text-ink-muted hover:text-ink'
                "
                @click="toggleGenre(g.id)"
              >
                {{ g.name }}
              </button>
            </div>
          </div>
        </div>

        <div class="flex flex-wrap items-center justify-between gap-3 pt-1">
          <AuraButton type="submit" variant="emerald" size="sm" :loading="savingMeta">
            <Check class="h-3.5 w-3.5" />
            <span>Save Metadata</span>
          </AuraButton>

          <button
            v-if="!confirmDeleteAlbum"
            type="button"
            class="inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-[12.5px] font-semibold text-coral-hover hover:bg-coral-soft cursor-pointer"
            @click="confirmDeleteAlbum = true"
          >
            <Trash2 class="h-3.5 w-3.5" />
            <span>Delete Release</span>
          </button>
          <div v-else class="inline-flex items-center gap-2 rounded-xl bg-coral-soft px-3 py-1.5 text-[12.5px] font-semibold text-coral-hover">
            <span>Delete this album &amp; tracks?</span>
            <button type="button" class="underline cursor-pointer" @click="handleDeleteAlbum">Confirm</button>
            <button type="button" class="text-ink-muted cursor-pointer" @click="confirmDeleteAlbum = false">Cancel</button>
          </div>
        </div>
      </form>

      <!-- Bulk Audio Dropzone -->
      <div class="space-y-4">
        <div
          class="flex flex-col items-center justify-center rounded-[20px] border-2 border-dashed px-6 py-7 text-center transition-colors cursor-pointer"
          :class="
            dropActive
              ? 'border-coral bg-coral-soft/45'
              : 'border-stone bg-parchment/45 hover:border-emerald-800/45'
          "
          @dragover.prevent="dropActive = true"
          @dragleave="dropActive = false"
          @drop.prevent="dropActive = false; handleBulkFiles($event.dataTransfer?.files)"
          @click="bulkInputRef?.click()"
        >
          <input
            ref="bulkInputRef"
            type="file"
            multiple
            accept=".mp3,.wav,.flac,.m4a,.aac,.ogg,.opus,audio/*"
            class="hidden"
            @change="handleBulkFiles($event.target.files); $event.target.value = ''"
          >
          <FileAudio class="h-7 w-7 text-emerald-800" />
          <p class="mt-2 text-[14px] font-bold text-ink">Drop audio files here or click to browse</p>
          <p class="mt-0.5 text-[12px] text-ink-muted">
            Supports MP3, WAV, FLAC, M4A, AAC, OGG, OPUS · Auto-creates tracks &amp; transcodes to fMP4 HLS
          </p>
        </div>

        <!-- Manual Add Single Track -->
        <form
          class="flex flex-wrap items-end gap-2.5 rounded-2xl border border-stone bg-parchment/40 p-3"
          @submit.prevent="handleAddManualTrack"
        >
          <div class="min-w-[180px] flex-1">
            <label class="block text-[11px] font-semibold text-ink-muted">Track Title</label>
            <input
              v-model="newTrackForm.title"
              type="text"
              maxlength="200"
              placeholder="New track title..."
              class="mt-1 h-9.5 w-full rounded-xl border border-stone bg-surface px-3 text-[13px] focus:border-emerald-800 focus:outline-none"
            >
          </div>
          <div class="w-16">
            <label class="block text-[11px] font-semibold text-ink-muted">Disc</label>
            <input
              v-model.number="newTrackForm.discNumber"
              type="number"
              min="1"
              class="mt-1 h-9.5 w-full rounded-xl border border-stone bg-surface px-2.5 text-[13px] tabular-nums"
            >
          </div>
          <div class="w-16">
            <label class="block text-[11px] font-semibold text-ink-muted">No.</label>
            <input
              v-model.number="newTrackForm.trackNumber"
              type="number"
              min="1"
              class="mt-1 h-9.5 w-full rounded-xl border border-stone bg-surface px-2.5 text-[13px] tabular-nums"
            >
          </div>
          <label class="flex h-9.5 items-center gap-1.5 px-2 text-[12px] font-medium text-ink cursor-pointer">
            <input v-model="newTrackForm.explicit" type="checkbox" class="accent-coral">
            <span>Explicit</span>
          </label>
          <AuraButton type="submit" variant="secondary" size="sm" :loading="addingTrack">
            <Plus class="h-3.5 w-3.5" />
            <span>Add Track</span>
          </AuraButton>
        </form>
      </div>

      <!-- Track List with Live Transcode Status -->
      <div class="space-y-2">
        <input
          ref="singleAudioInputRef"
          type="file"
          accept=".mp3,.wav,.flac,.m4a,.aac,.ogg,.opus,audio/*"
          class="hidden"
          @change="handleSingleAudioSelected"
        >

        <div
          v-if="!album.tracks || album.tracks.length === 0"
          class="rounded-2xl border border-dashed border-stone py-8 text-center text-[13px] text-ink-muted"
        >
          No tracks on this release yet.
        </div>

        <div
          v-for="track in album.tracks || []"
          :key="track.id"
          class="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-stone bg-surface px-3.5 py-2.5"
        >
          <div class="flex min-w-0 flex-1 items-center gap-3">
            <!-- Draft Preview Play or Track Number -->
            <button
              v-if="track.status === 'ready'"
              type="button"
              class="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-coral text-white hover:bg-coral-hover cursor-pointer"
              title="Preview track"
              @click="previewPlayTrack(track)"
            >
              <Pause v-if="player.currentTrackId === track.id && player.isPlaying" class="h-3.5 w-3.5 fill-current" />
              <Play v-else class="ml-0.5 h-3.5 w-3.5 fill-current" />
            </button>
            <span
              v-else
              class="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-parchment font-mono text-[12px] font-semibold text-ink-muted tabular-nums"
            >
              {{ track.trackNumber }}
            </span>

            <div class="min-w-0 flex-1">
              <div v-if="editingTrackId === track.id" class="flex items-center gap-2">
                <input
                  v-model="editingTrackTitle"
                  type="text"
                  class="h-8 w-full max-w-[260px] rounded-lg border border-emerald-800 px-2.5 text-[13px] focus:outline-none"
                  @keyup.enter="saveEditTrack(track)"
                  @blur="saveEditTrack(track)"
                >
              </div>
              <div v-else class="flex items-center gap-2">
                <p class="truncate text-[13.5px] font-semibold text-ink">{{ track.title }}</p>
                <button
                  type="button"
                  class="text-taupe hover:text-ink cursor-pointer"
                  title="Rename track"
                  @click="startEditTrack(track)"
                >
                  <Pencil class="h-3 w-3" />
                </button>
              </div>

              <p v-if="track.status === 'failed' && track.failureReason" class="truncate text-[11.5px] text-coral-hover">
                {{ track.failureReason }}
              </p>
              <p v-else class="font-mono text-[11px] text-ink-muted tabular-nums">
                Disc {{ track.discNumber || 1 }} · #{{ track.trackNumber }}
                <span v-if="track.durationMs"> · {{ formatDuration(track.durationMs) }}</span>
                <span v-if="track.loudness !== null && track.loudness !== undefined"> · {{ track.loudness.toFixed(1) }} LUFS</span>
              </p>
            </div>
          </div>

          <!-- Status / Upload Controls -->
          <div class="flex items-center gap-2">
            <!-- Uploading Bar -->
            <div
              v-if="uploadProgress[track.id] !== undefined"
              class="flex items-center gap-2 rounded-full bg-parchment px-3 py-1"
            >
              <div class="h-1.5 w-20 overflow-hidden rounded-full bg-stone">
                <div
                  class="h-full rounded-full bg-coral transition-[width] duration-100"
                  :style="{ width: `${uploadProgress[track.id]}%` }"
                />
              </div>
              <span class="font-mono text-[11px] font-semibold text-ink tabular-nums">
                {{ uploadProgress[track.id] }}%
              </span>
            </div>

            <!-- Processing -->
            <span
              v-else-if="track.status === 'processing'"
              class="inline-flex items-center gap-1.5 rounded-full bg-mint-soft px-3 py-1 font-mono text-[11px] font-semibold text-emerald-900"
            >
              <AuraSpinner size="sm" />
              <span>Transcoding HLS</span>
            </span>

            <!-- Ready -->
            <span
              v-else-if="track.status === 'ready'"
              class="inline-flex items-center gap-1 rounded-full bg-mint-soft px-2.5 py-1 font-mono text-[11px] font-semibold text-emerald-900"
            >
              <CheckCircle2 class="h-3.5 w-3.5" />
              <span>Ready</span>
            </span>

            <!-- Failed -->
            <template v-else-if="track.status === 'failed'">
              <span class="inline-flex items-center gap-1 rounded-full bg-coral-soft px-2.5 py-1 font-mono text-[11px] font-semibold text-coral-hover">
                <AlertTriangle class="h-3.5 w-3.5" />
                <span>Failed</span>
              </span>
              <AuraButton variant="secondary" size="sm" @click="triggerSingleAudioUpload(track.id)">
                <RotateCcw class="h-3.5 w-3.5" />
                <span>Retry</span>
              </AuraButton>
            </template>

            <!-- Pending -->
            <AuraButton
              v-else
              variant="mint"
              size="sm"
              @click="triggerSingleAudioUpload(track.id)"
            >
              <Upload class="h-3.5 w-3.5" />
              <span>Upload Audio</span>
            </AuraButton>

            <button
              type="button"
              class="flex h-8 w-8 items-center justify-center rounded-full text-ink-muted transition-colors hover:bg-coral-soft hover:text-coral-hover cursor-pointer"
              title="Delete track"
              @click="handleDeleteTrack(track)"
            >
              <Trash2 class="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>
