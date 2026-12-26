<script setup>
import { onMounted, reactive, ref, watch } from 'vue'
import {
  Camera,
  Check,
  ExternalLink,
  ImagePlus,
  Mic2,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-vue-next'
import { catalogApi } from '@/api/endpoints/catalog'
import { extractImageExtension, mediaApi, uploadFileToSignedUrl } from '@/api/endpoints/media'
import { runOptimistic } from '@/api/optimistic'
import AuraImage from '@/components/media/AuraImage.vue'
import AuraButton from '@/components/ui/AuraButton.vue'
import AuraSpinner from '@/components/ui/AuraSpinner.vue'
import { usePreviewUrl } from '@/composables/usePreviewUrl'
import { useToastStore } from '@/stores/toast'
import { formatCount } from '@/utils/format'

const emit = defineEmits(['artists-changed'])
const toast = useToastStore()

const loading = ref(true)
const artists = ref([])
const query = ref('')
let searchTimer = null

const selectedArtist = ref(null)
const detailLoading = ref(false)
const editForm = reactive({ name: '', slug: '', bio: '' })
const savingEdit = ref(false)
const confirmDeleteId = ref(null)

// Create modal
const createOpen = ref(false)
const creating = ref(false)
const createForm = reactive({ name: '', slug: '', bio: '' })

// Media uploads
const avatarInputRef = ref(null)
const bannerInputRef = ref(null)
const { previewUrl: avatarPreview, setFile: setAvatarPreview, clearPreview: clearAvatarPreview } = usePreviewUrl()
const { previewUrl: bannerPreview, setFile: setBannerPreview, clearPreview: clearBannerPreview } = usePreviewUrl()
const avatarProgress = ref(0)
const bannerProgress = ref(0)
const uploadingAvatar = ref(false)
const uploadingBanner = ref(false)

async function loadArtists(q = '') {
  loading.value = true
  try {
    const res = await catalogApi.getArtists({ q: q.trim() || undefined, limit: 40, silent: true })
    artists.value = res?.artists || []
    if (!selectedArtist.value && artists.value.length > 0) {
      await selectArtist(artists.value[0])
    }
  } catch {
    artists.value = []
  } finally {
    loading.value = false
  }
}

async function selectArtist(artist) {
  if (!artist?.slug) return
  detailLoading.value = true
  confirmDeleteId.value = null
  clearAvatarPreview()
  clearBannerPreview()
  try {
    const res = await catalogApi.getArtistDetail(artist.slug, { silent: true })
    const full = res?.artist || artist
    selectedArtist.value = full
    editForm.name = full.name || ''
    editForm.slug = full.slug || ''
    editForm.bio = full.bio || ''
  } catch {
    selectedArtist.value = artist
    editForm.name = artist.name || ''
    editForm.slug = artist.slug || ''
    editForm.bio = ''
  } finally {
    detailLoading.value = false
  }
}

watch(query, val => {
  if (searchTimer) clearTimeout(searchTimer)
  searchTimer = setTimeout(() => {
    loadArtists(val)
  }, 220)
})

async function handleCreateArtist() {
  if (!createForm.name.trim()) {
    toast.error('Artist name is required.')
    return
  }
  creating.value = true
  try {
    const res = await catalogApi.createArtist({
      name: createForm.name.trim(),
      slug: createForm.slug.trim(),
      bio: createForm.bio.trim(),
    })
    const created = res?.artist
    if (created) {
      artists.value = [created, ...artists.value]
      createOpen.value = false
      createForm.name = ''
      createForm.slug = ''
      createForm.bio = ''
      await selectArtist(created)
      emit('artists-changed', artists.value)
      toast.success(`Created artist "${created.name}".`)
    }
  } catch (err) {
    toast.error(err?.message || 'Unable to create artist.')
  } finally {
    creating.value = false
  }
}

async function handleSaveArtist() {
  if (!selectedArtist.value || !editForm.name.trim()) return
  savingEdit.value = true
  try {
    const res = await catalogApi.updateArtist(selectedArtist.value.id, {
      name: editForm.name.trim(),
      slug: editForm.slug.trim() || undefined,
      bio: editForm.bio.trim(),
    })
    const updated = res?.artist
    if (updated) {
      selectedArtist.value = { ...selectedArtist.value, ...updated }
      artists.value = artists.value.map(a => (a.id === updated.id ? { ...a, ...updated } : a))
      emit('artists-changed', artists.value)
      toast.success('Artist details saved.')
    }
  } catch (err) {
    toast.error(err?.message || 'Unable to update artist.')
  } finally {
    savingEdit.value = false
  }
}

async function handleDeleteArtist(artist) {
  await runOptimistic({
    swallowError: true,
    apply() {
      const prev = [...artists.value]
      const prevSelected = selectedArtist.value
      artists.value = prev.filter(a => a.id !== artist.id)
      if (selectedArtist.value?.id === artist.id) {
        selectedArtist.value = artists.value[0] || null
      }
      confirmDeleteId.value = null
      return { prev, prevSelected }
    },
    request() {
      return catalogApi.deleteArtist(artist.id)
    },
    rollback(snap) {
      artists.value = snap.prev
      selectedArtist.value = snap.prevSelected
    },
    onSuccess() {
      emit('artists-changed', artists.value)
      toast.info(`Deleted artist "${artist.name}".`)
    },
    onError(err) {
      toast.error(err?.message || 'Unable to delete artist.')
    },
  })
}

async function handleImageUpload(kind, event) {
  const file = event.target.files?.[0]
  event.target.value = ''
  if (!file || !selectedArtist.value) return

  const artistId = selectedArtist.value.id
  const artistSlug = selectedArtist.value.slug
  const isBanner = kind === 'artist_banner'

  try {
    const ext = extractImageExtension(file)
    if (isBanner) {
      setBannerPreview(file)
      uploadingBanner.value = true
      bannerProgress.value = 5
    } else {
      setAvatarPreview(file)
      uploadingAvatar.value = true
      avatarProgress.value = 5
    }

    const { upload } = await mediaApi.getCatalogUploadUrl({
      kind,
      targetId: artistId,
      ext,
    })

    await uploadFileToSignedUrl(upload.signedUrl, file, pct => {
      if (isBanner) bannerProgress.value = pct
      else avatarProgress.value = pct
    })

    await mediaApi.confirmCatalogImageUploaded({
      kind,
      targetId: artistId,
      path: upload.path,
    })

    toast.success(`${isBanner ? 'Banner' : 'Avatar'} uploaded — processing WebP...`)

    setTimeout(() => {
      catalogApi.getArtistDetail(artistSlug, { silent: true }).then(res => {
        if (res?.artist && selectedArtist.value?.id === artistId) {
          selectedArtist.value = { ...selectedArtist.value, ...res.artist }
          artists.value = artists.value.map(a => (a.id === artistId ? { ...a, ...res.artist } : a))
          if (isBanner) clearBannerPreview()
          else clearAvatarPreview()
        }
      }).catch(() => {})
    }, 2600)
  } catch (err) {
    if (isBanner) clearBannerPreview()
    else clearAvatarPreview()
    toast.error(err?.message || 'Image upload failed.')
  } finally {
    if (isBanner) {
      uploadingBanner.value = false
      bannerProgress.value = 0
    } else {
      uploadingAvatar.value = false
      avatarProgress.value = 0
    }
  }
}

onMounted(() => {
  loadArtists()
})
</script>

<template>
  <div class="grid grid-cols-1 gap-6 lg:grid-cols-12">
    <!-- Left Column: Artist List -->
    <section class="aura-card rounded-[24px] p-5 lg:col-span-4 space-y-4">
      <div class="flex items-center justify-between gap-2">
        <h2 class="text-[16px] font-bold text-ink">Artists</h2>
        <AuraButton variant="coral" size="sm" @click="createOpen = true">
          <Plus class="h-3.5 w-3.5" />
          <span>New Artist</span>
        </AuraButton>
      </div>

      <div class="relative">
        <Search class="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-ink-muted" />
        <input
          v-model="query"
          type="text"
          placeholder="Filter artists..."
          class="h-10 w-full rounded-full border border-stone bg-surface pr-4 pl-10 text-[13px] text-ink focus:border-emerald-800 focus:outline-none"
        >
      </div>

      <div v-if="loading" class="flex justify-center py-10">
        <AuraSpinner size="md" />
      </div>

      <div v-else-if="artists.length === 0" class="py-10 text-center text-[13px] text-ink-muted">
        No artists found. Create your first artist above.
      </div>

      <div v-else class="max-h-[520px] space-y-1.5 overflow-y-auto pr-1 aura-scroll-stable">
        <button
          v-for="artist in artists"
          :key="artist.id"
          type="button"
          class="flex w-full items-center gap-3 rounded-2xl p-2.5 text-left transition-colors cursor-pointer"
          :class="
            selectedArtist?.id === artist.id
              ? 'bg-emerald-900 text-ivory'
              : 'hover:bg-parchment/75 text-ink'
          "
          @click="selectArtist(artist)"
        >
          <div class="h-10 w-10 shrink-0">
            <AuraImage
              :src="artist.avatar || ''"
              size="sm"
              :fill="true"
              :blurhash="artist.blurhash || ''"
              :dominant-color="artist.color || ''"
              rounded="rounded-full"
              :alt="artist.name"
            >
              <template #fallback>
                <Mic2 class="h-4 w-4 text-emerald-800/70" />
              </template>
            </AuraImage>
          </div>
          <div class="min-w-0 flex-1">
            <p class="truncate text-[13.5px] font-semibold">{{ artist.name }}</p>
            <p
              class="truncate font-mono text-[11px]"
              :class="selectedArtist?.id === artist.id ? 'text-sage' : 'text-ink-muted'"
            >
              /{{ artist.slug }}
            </p>
          </div>
        </button>
      </div>
    </section>

    <!-- Right Column: Artist Inspector & Media Uploads -->
    <section class="aura-card rounded-[24px] p-6 lg:col-span-8">
      <div v-if="detailLoading" class="flex h-72 items-center justify-center">
        <AuraSpinner size="md" />
      </div>

      <div v-else-if="!selectedArtist" class="flex h-72 flex-col items-center justify-center text-center">
        <Mic2 class="h-8 w-8 text-taupe" />
        <p class="mt-2.5 text-[15px] font-bold text-ink">Select an artist</p>
        <p class="mt-1 text-[13px] text-ink-muted">Edit bio, upload avatar/banner, or manage metadata.</p>
      </div>

      <div v-else class="space-y-6">
        <!-- Banner + Avatar Preview -->
        <div class="relative overflow-hidden rounded-[22px] border border-stone bg-emerald-950">
          <div class="relative h-40 w-full">
            <AuraImage
              v-if="bannerPreview || selectedArtist.banner"
              :src="bannerPreview || selectedArtist.banner"
              kind="banner"
              size="md"
              :fill="true"
              rounded="rounded-none"
              :alt="`${selectedArtist.name} banner`"
            />
            <div v-else class="aura-emerald-hero h-full w-full" />

            <input
              ref="bannerInputRef"
              type="file"
              accept="image/jpeg,image/png,image/webp,image/avif"
              class="hidden"
              @change="handleImageUpload('artist_banner', $event)"
            >

            <button
              type="button"
              class="absolute top-3 right-3 z-20 inline-flex items-center gap-1.5 rounded-full bg-surface/90 px-3 py-1.5 text-[12px] font-semibold text-ink shadow-sm transition-colors hover:bg-surface cursor-pointer"
              @click="bannerInputRef?.click()"
            >
              <AuraSpinner v-if="uploadingBanner" size="sm" />
              <ImagePlus v-else class="h-3.5 w-3.5" />
              <span>{{ uploadingBanner ? `Banner ${bannerProgress}%` : 'Upload Banner' }}</span>
            </button>
          </div>

          <div class="flex flex-wrap items-end justify-between gap-4 bg-surface px-5 pt-3 pb-4">
            <div class="flex items-end gap-4">
              <div class="group relative -mt-12 h-22 w-22 shrink-0 overflow-hidden rounded-full border-4 border-surface bg-parchment shadow-md">
                <AuraImage
                  :src="avatarPreview || selectedArtist.avatar || ''"
                  size="md"
                  :fill="true"
                  rounded="rounded-full"
                  :alt="selectedArtist.name"
                >
                  <template #fallback>
                    <Mic2 class="h-7 w-7 text-emerald-800/70" />
                  </template>
                </AuraImage>

                <input
                  ref="avatarInputRef"
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/avif"
                  class="hidden"
                  @change="handleImageUpload('artist_avatar', $event)"
                >

                <button
                  type="button"
                  class="absolute inset-0 z-20 flex flex-col items-center justify-center bg-emerald-950/75 text-ivory opacity-0 transition-opacity group-hover:opacity-100 cursor-pointer"
                  :class="uploadingAvatar ? 'opacity-100' : ''"
                  @click="avatarInputRef?.click()"
                >
                  <AuraSpinner v-if="uploadingAvatar" size="sm" />
                  <Camera v-else class="h-4.5 w-4.5" />
                  <span v-if="uploadingAvatar" class="mt-0.5 font-mono text-[10px]">{{ avatarProgress }}%</span>
                </button>
              </div>

              <div>
                <h3 class="text-[20px] font-bold text-ink">{{ selectedArtist.name }}</h3>
                <p class="text-[12.5px] text-ink-muted tabular-nums">
                  {{ formatCount(selectedArtist.monthlyListeners ?? 0) }} monthly listeners ·
                  {{ formatCount(selectedArtist.followerCount ?? 0) }} followers
                </p>
              </div>
            </div>

            <div class="flex items-center gap-2">
              <router-link
                :to="`/artist/${selectedArtist.slug}`"
                class="inline-flex h-9 items-center gap-1.5 rounded-xl border border-stone bg-surface px-3 text-[12.5px] font-semibold text-ink hover:bg-parchment"
              >
                <ExternalLink class="h-3.5 w-3.5" />
                <span>Public Page</span>
              </router-link>

              <AuraButton
                v-if="confirmDeleteId !== selectedArtist.id"
                variant="ghost"
                size="sm"
                @click="confirmDeleteId = selectedArtist.id"
              >
                <Trash2 class="h-3.5 w-3.5 text-coral-hover" />
              </AuraButton>
              <div v-else class="inline-flex items-center gap-1.5 rounded-xl bg-coral-soft px-2.5 py-1 text-[12px] font-semibold text-coral-hover">
                <span>Delete?</span>
                <button type="button" class="underline cursor-pointer" @click="handleDeleteArtist(selectedArtist)">Yes</button>
                <button type="button" class="text-ink-muted cursor-pointer" @click="confirmDeleteId = null">No</button>
              </div>
            </div>
          </div>
        </div>

        <!-- Edit Form -->
        <form class="space-y-4" @submit.prevent="handleSaveArtist">
          <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label class="block text-[12.5px] font-semibold text-ink">Artist Name</label>
              <input
                v-model="editForm.name"
                type="text"
                maxlength="100"
                class="mt-1.5 h-10.5 w-full rounded-[14px] border border-stone bg-surface px-3.5 text-[14px] focus:border-emerald-800 focus:outline-none"
              >
            </div>
            <div>
              <label class="block text-[12.5px] font-semibold text-ink">Slug</label>
              <input
                v-model="editForm.slug"
                type="text"
                maxlength="100"
                class="mt-1.5 h-10.5 w-full rounded-[14px] border border-stone bg-surface px-3.5 font-mono text-[13px] focus:border-emerald-800 focus:outline-none"
              >
            </div>
          </div>

          <div>
            <label class="block text-[12.5px] font-semibold text-ink">Bio</label>
            <textarea
              v-model="editForm.bio"
              rows="3"
              maxlength="2000"
              placeholder="Artist story, influences, studio notes..."
              class="mt-1.5 w-full resize-none rounded-[14px] border border-stone bg-surface px-3.5 py-2.5 text-[13.5px] focus:border-emerald-800 focus:outline-none"
            />
          </div>

          <AuraButton type="submit" variant="emerald" size="md" :loading="savingEdit">
            <Check class="h-4 w-4" />
            <span>Save Artist</span>
          </AuraButton>
        </form>
      </div>
    </section>

    <!-- New Artist Modal -->
    <Teleport to="body">
      <Transition name="fade">
        <div
          v-if="createOpen"
          class="fixed inset-0 z-50 flex items-center justify-center bg-ink/40 px-4 backdrop-blur-xs"
          @click.self="createOpen = false"
        >
          <div class="w-full max-w-[440px] rounded-[28px] border border-stone bg-surface p-7 text-ink shadow-2xl">
            <div class="flex items-center justify-between">
              <h2 class="text-[20px] font-bold">New Artist</h2>
              <button
                type="button"
                class="flex h-8 w-8 items-center justify-center rounded-full text-ink-muted hover:bg-parchment cursor-pointer"
                @click="createOpen = false"
              >
                <X class="h-4 w-4" />
              </button>
            </div>

            <form class="mt-5 space-y-4" @submit.prevent="handleCreateArtist">
              <div>
                <label class="block text-[12.5px] font-semibold">Name</label>
                <input
                  v-model="createForm.name"
                  type="text"
                  maxlength="100"
                  placeholder="e.g. Midnight Loom"
                  class="mt-1.5 h-10.5 w-full rounded-[14px] border border-stone bg-surface px-3.5 text-[14px] focus:border-emerald-800 focus:outline-none"
                >
              </div>
              <div>
                <label class="block text-[12.5px] font-semibold">Slug <span class="font-normal text-ink-muted">(optional)</span></label>
                <input
                  v-model="createForm.slug"
                  type="text"
                  maxlength="100"
                  placeholder="midnight-loom"
                  class="mt-1.5 h-10.5 w-full rounded-[14px] border border-stone bg-surface px-3.5 font-mono text-[13px] focus:border-emerald-800 focus:outline-none"
                >
              </div>
              <div>
                <label class="block text-[12.5px] font-semibold">Bio <span class="font-normal text-ink-muted">(optional)</span></label>
                <textarea
                  v-model="createForm.bio"
                  rows="3"
                  maxlength="2000"
                  class="mt-1.5 w-full resize-none rounded-[14px] border border-stone bg-surface px-3.5 py-2.5 text-[13.5px] focus:border-emerald-800 focus:outline-none"
                />
              </div>

              <div class="flex justify-end gap-2 pt-2">
                <AuraButton variant="secondary" size="md" @click="createOpen = false">Cancel</AuraButton>
                <AuraButton type="submit" variant="coral" size="md" :loading="creating">Create Artist</AuraButton>
              </div>
            </form>
          </div>
        </div>
      </Transition>
    </Teleport>
  </div>
</template>
