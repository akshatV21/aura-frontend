<script setup>
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { Disc3, Plus, Sparkles, X } from 'lucide-vue-next'
import { catalogApi } from '@/api/endpoints/catalog'
import AuraImage from '@/components/media/AuraImage.vue'
import StudioAlbumEditor from '@/components/studio/StudioAlbumEditor.vue'
import StudioArtistsTab from '@/components/studio/StudioArtistsTab.vue'
import AuraButton from '@/components/ui/AuraButton.vue'
import AuraSpinner from '@/components/ui/AuraSpinner.vue'
import { useToastStore } from '@/stores/toast'

const toast = useToastStore()

const activeTab = ref('releases') // 'releases' | 'artists'

const draftsLoading = ref(true)
const drafts = ref([])
const artists = ref([])
const genres = ref([])

const selectedArtistFilter = ref('')
const artistReleases = ref([])
const artistReleasesLoading = ref(false)
const selectedAlbumId = ref('')

// Create Album Modal
const createOpen = ref(false)
const creatingAlbum = ref(false)
const createForm = reactive({
  artistId: '',
  title: '',
  type: 'album',
  label: '',
  genreIds: [],
})

const displayedAlbums = computed(() => {
  if (selectedArtistFilter.value) {
    return artistReleases.value
  }
  return drafts.value
})

async function loadWorkspace() {
  draftsLoading.value = true
  try {
    const [draftRes, artistsRes, genresRes] = await Promise.all([
      catalogApi.listDraftAlbums({ limit: 30, silent: true }),
      catalogApi.getArtists({ limit: 50, silent: true }),
      catalogApi.getGenres({ silent: true }),
    ])
    drafts.value = draftRes?.albums || []
    artists.value = artistsRes?.artists || []
    genres.value = genresRes?.genres || []

    if (!createForm.artistId && artists.value.length > 0) {
      createForm.artistId = artists.value[0].id
    }
    if (!selectedAlbumId.value && drafts.value.length > 0) {
      selectedAlbumId.value = drafts.value[0].id
    }
  } catch (err) {
    toast.error(err?.message || 'Unable to load Creator Studio.')
  } finally {
    draftsLoading.value = false
  }
}

watch(selectedArtistFilter, async artistId => {
  if (!artistId) {
    artistReleases.value = []
    return
  }
  artistReleasesLoading.value = true
  try {
    const res = await catalogApi.getArtistAlbums(artistId, {
      includeDrafts: true,
      limit: 30,
      silent: true,
    })
    artistReleases.value = res?.albums || []
  } catch {
    artistReleases.value = []
  } finally {
    artistReleasesLoading.value = false
  }
})

function toggleCreateGenre(genreId) {
  if (createForm.genreIds.includes(genreId)) {
    createForm.genreIds = createForm.genreIds.filter(id => id !== genreId)
  } else {
    createForm.genreIds = [...createForm.genreIds, genreId]
  }
}

async function handleCreateAlbum() {
  if (!createForm.artistId || !createForm.title.trim()) {
    toast.error('Choose an artist and enter a release title.')
    return
  }
  creatingAlbum.value = true
  try {
    const res = await catalogApi.createAlbum({
      artistId: createForm.artistId,
      title: createForm.title.trim(),
      type: createForm.type,
      label: createForm.label.trim() || undefined,
      genreIds: createForm.genreIds.length > 0 ? createForm.genreIds : undefined,
    })
    const created = res?.album
    if (created) {
      drafts.value = [created, ...drafts.value]
      if (selectedArtistFilter.value === created.artistId) {
        artistReleases.value = [created, ...artistReleases.value]
      }
      selectedAlbumId.value = created.id
      createOpen.value = false
      createForm.title = ''
      createForm.label = ''
      createForm.genreIds = []
      toast.success(`Draft release "${created.title}" created.`)
    }
  } catch (err) {
    toast.error(err?.message || 'Unable to create release.')
  } finally {
    creatingAlbum.value = false
  }
}

function handleAlbumUpdated(updated) {
  if (!updated?.id) return
  if (updated.status === 'published') {
    drafts.value = drafts.value.filter(a => a.id !== updated.id)
  } else {
    const exists = drafts.value.some(a => a.id === updated.id)
    drafts.value = exists
      ? drafts.value.map(a => (a.id === updated.id ? { ...a, ...updated } : a))
      : [updated, ...drafts.value]
  }
  artistReleases.value = artistReleases.value.map(a => (a.id === updated.id ? { ...a, ...updated } : a))
}

function handleAlbumDeleted(deletedId) {
  drafts.value = drafts.value.filter(a => a.id !== deletedId)
  artistReleases.value = artistReleases.value.filter(a => a.id !== deletedId)
  if (selectedAlbumId.value === deletedId) {
    selectedAlbumId.value = displayedAlbums.value[0]?.id || ''
  }
}

function handleArtistsChanged(updatedList) {
  artists.value = updatedList
  if (!createForm.artistId && updatedList.length > 0) {
    createForm.artistId = updatedList[0].id
  }
}

onMounted(() => {
  loadWorkspace()
})
</script>

<template>
  <div class="mx-auto max-w-[1260px] space-y-7 pb-10">
    <!-- Header + Segmented Tabs -->
    <div class="flex flex-wrap items-end justify-between gap-4">
      <div>
        <p class="aura-eyebrow flex items-center gap-1.5 text-taupe">
          <Sparkles class="h-3.5 w-3.5 text-coral" />
          <span>Catalog Management</span>
        </p>
        <h1 class="mt-1 text-[32px] font-bold tracking-[-0.03em] text-ink">
          Creator Studio
        </h1>
      </div>

      <div class="inline-flex rounded-2xl border border-stone bg-parchment/75 p-1">
        <button
          type="button"
          class="rounded-xl px-4 py-2 text-[13px] font-semibold transition-colors cursor-pointer"
          :class="
            activeTab === 'releases'
              ? 'bg-emerald-900 text-ivory shadow-xs'
              : 'text-ink-muted hover:text-ink'
          "
          @click="activeTab = 'releases'"
        >
          Releases &amp; Uploads
        </button>
        <button
          type="button"
          class="rounded-xl px-4 py-2 text-[13px] font-semibold transition-colors cursor-pointer"
          :class="
            activeTab === 'artists'
              ? 'bg-emerald-900 text-ivory shadow-xs'
              : 'text-ink-muted hover:text-ink'
          "
          @click="activeTab = 'artists'"
        >
          Artists
        </button>
      </div>
    </div>

    <!-- TAB 1: RELEASES & UPLOADS -->
    <div v-if="activeTab === 'releases'" class="grid grid-cols-1 gap-6 lg:grid-cols-12">
      <!-- Left Rail: Release Selector -->
      <section class="aura-card rounded-[24px] p-5 lg:col-span-4 space-y-4">
        <div class="flex items-center justify-between gap-2">
          <h2 class="text-[16px] font-bold text-ink">Releases</h2>
          <AuraButton variant="coral" size="sm" @click="createOpen = true">
            <Plus class="h-3.5 w-3.5" />
            <span>New Release</span>
          </AuraButton>
        </div>

        <div>
          <label class="block text-[11.5px] font-semibold text-ink-muted">Filter</label>
          <select
            v-model="selectedArtistFilter"
            class="mt-1 h-10 w-full rounded-xl border border-stone bg-surface px-3 text-[13px] text-ink focus:border-emerald-800 focus:outline-none"
          >
            <option value="">All Draft Albums ({{ drafts.length }})</option>
            <option v-for="a in artists" :key="a.id" :value="a.id">
              {{ a.name }} (Drafts &amp; Published)
            </option>
          </select>
        </div>

        <div v-if="draftsLoading || artistReleasesLoading" class="flex justify-center py-10">
          <AuraSpinner size="md" />
        </div>

        <div v-else-if="displayedAlbums.length === 0" class="py-10 text-center text-[13px] text-ink-muted">
          {{ selectedArtistFilter ? 'No releases for this artist yet.' : 'No draft albums right now.' }}
        </div>

        <div v-else class="max-h-[560px] space-y-1.5 overflow-y-auto pr-1 aura-scroll-stable">
          <button
            v-for="item in displayedAlbums"
            :key="item.id"
            type="button"
            class="flex w-full items-center gap-3 rounded-2xl p-2.5 text-left transition-colors cursor-pointer"
            :class="
              selectedAlbumId === item.id
                ? 'bg-emerald-900 text-ivory'
                : 'hover:bg-parchment/75 text-ink'
            "
            @click="selectedAlbumId = item.id"
          >
            <div class="h-11 w-11 shrink-0">
              <AuraImage
                :src="item.cover || ''"
                size="sm"
                :fill="true"
                :blurhash="item.blurhash || ''"
                :dominant-color="item.color || ''"
                rounded="rounded-xl"
                :alt="item.title"
              >
                <template #fallback>
                  <Disc3 class="h-4.5 w-4.5 text-emerald-800/70" />
                </template>
              </AuraImage>
            </div>
            <div class="min-w-0 flex-1">
              <p class="truncate text-[13.5px] font-semibold">{{ item.title }}</p>
              <div class="mt-0.5 flex items-center gap-2 text-[11px]">
                <span
                  class="rounded-full px-1.5 py-0.5 font-mono text-[9.5px] uppercase"
                  :class="
                    item.status === 'published'
                      ? 'bg-mint/25 text-mint'
                      : selectedAlbumId === item.id
                        ? 'bg-white/15 text-ivory'
                        : 'bg-parchment-deep text-taupe'
                  "
                >
                  {{ item.status || 'draft' }}
                </span>
                <span :class="selectedAlbumId === item.id ? 'text-sage' : 'text-ink-muted'">
                  {{ item.trackCount ?? 0 }} tracks
                </span>
              </div>
            </div>
          </button>
        </div>
      </section>

      <!-- Right Area: Album & Audio Editor -->
      <div class="lg:col-span-8">
        <StudioAlbumEditor
          :album-id="selectedAlbumId"
          @album-updated="handleAlbumUpdated"
          @album-deleted="handleAlbumDeleted"
        />
      </div>
    </div>

    <!-- TAB 2: ARTISTS -->
    <StudioArtistsTab v-else @artists-changed="handleArtistsChanged" />

    <!-- New Release Modal -->
    <Teleport to="body">
      <Transition name="fade">
        <div
          v-if="createOpen"
          class="fixed inset-0 z-50 flex items-center justify-center bg-ink/40 px-4 backdrop-blur-xs"
          @click.self="createOpen = false"
        >
          <div class="w-full max-w-[480px] rounded-[28px] border border-stone bg-surface p-7 text-ink shadow-2xl">
            <div class="flex items-center justify-between">
              <div>
                <p class="aura-eyebrow text-taupe">Draft Release</p>
                <h2 class="mt-1 text-[21px] font-bold">New Album / Single</h2>
              </div>
              <button
                type="button"
                class="flex h-8 w-8 items-center justify-center rounded-full text-ink-muted hover:bg-parchment cursor-pointer"
                @click="createOpen = false"
              >
                <X class="h-4 w-4" />
              </button>
            </div>

            <form class="mt-5 space-y-4" @submit.prevent="handleCreateAlbum">
              <div v-if="artists.length === 0" class="rounded-2xl bg-coral-soft p-3.5 text-[13px] text-coral-hover">
                Create an artist in the Artists tab before creating a release.
              </div>

              <div>
                <label class="block text-[12.5px] font-semibold">Primary Artist</label>
                <select
                  v-model="createForm.artistId"
                  class="mt-1.5 h-10.5 w-full rounded-[14px] border border-stone bg-surface px-3.5 text-[14px] focus:border-emerald-800 focus:outline-none"
                >
                  <option v-for="a in artists" :key="a.id" :value="a.id">{{ a.name }}</option>
                </select>
              </div>

              <div class="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div class="sm:col-span-2">
                  <label class="block text-[12.5px] font-semibold">Release Title</label>
                  <input
                    v-model="createForm.title"
                    type="text"
                    maxlength="200"
                    placeholder="e.g. Glass Horizons"
                    class="mt-1.5 h-10.5 w-full rounded-[14px] border border-stone bg-surface px-3.5 text-[14px] focus:border-emerald-800 focus:outline-none"
                  >
                </div>
                <div>
                  <label class="block text-[12.5px] font-semibold">Type</label>
                  <select
                    v-model="createForm.type"
                    class="mt-1.5 h-10.5 w-full rounded-[14px] border border-stone bg-surface px-3 text-[14px] focus:border-emerald-800 focus:outline-none"
                  >
                    <option value="album">Album</option>
                    <option value="ep">EP</option>
                    <option value="single">Single</option>
                    <option value="compilation">Compilation</option>
                  </select>
                </div>
              </div>

              <div>
                <label class="block text-[12.5px] font-semibold">Label <span class="font-normal text-ink-muted">(optional)</span></label>
                <input
                  v-model="createForm.label"
                  type="text"
                  maxlength="120"
                  placeholder="Aura Studio"
                  class="mt-1.5 h-10.5 w-full rounded-[14px] border border-stone bg-surface px-3.5 text-[14px] focus:border-emerald-800 focus:outline-none"
                >
              </div>

              <div v-if="genres.length > 0">
                <span class="block text-[12.5px] font-semibold">Genres</span>
                <div class="mt-1.5 flex max-h-28 flex-wrap gap-1.5 overflow-y-auto">
                  <button
                    v-for="g in genres"
                    :key="g.id"
                    type="button"
                    class="rounded-full px-3 py-1 text-[11.5px] font-semibold transition-colors cursor-pointer"
                    :class="
                      createForm.genreIds.includes(g.id)
                        ? 'bg-emerald-900 text-ivory'
                        : 'border border-stone bg-parchment/60 text-ink-muted hover:text-ink'
                    "
                    @click="toggleCreateGenre(g.id)"
                  >
                    {{ g.name }}
                  </button>
                </div>
              </div>

              <div class="flex justify-end gap-2 pt-2">
                <AuraButton variant="secondary" size="md" @click="createOpen = false">Cancel</AuraButton>
                <AuraButton
                  type="submit"
                  variant="coral"
                  size="md"
                  :loading="creatingAlbum"
                  :disabled="artists.length === 0"
                >
                  Create Draft
                </AuraButton>
              </div>
            </form>
          </div>
        </div>
      </Transition>
    </Teleport>
  </div>
</template>
