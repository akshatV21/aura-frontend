<script setup>
import { onMounted, ref } from 'vue'
import { ArrowRight, Disc3, GripVertical, Heart, ListMusic, Mic2, Plus } from 'lucide-vue-next'
import { catalogApi } from '@/api/endpoints/catalog'
import { libraryApi } from '@/api/endpoints/library'
import MediaCard from '@/components/media/MediaCard.vue'
import AuraButton from '@/components/ui/AuraButton.vue'
import SkeletonGrid from '@/components/ui/SkeletonGrid.vue'
import { useLibraryStore } from '@/stores/library'
import { usePlayerStore } from '@/stores/player'
import { useUiStore } from '@/stores/ui'
import { formatReleaseType } from '@/utils/format'

const library = useLibraryStore()
const player = usePlayerStore()
const ui = useUiStore()

const activeTab = ref('all') // 'all' | 'playlists' | 'albums' | 'artists'

const savedAlbums = ref([])
const albumsCursor = ref(null)
const albumsLoading = ref(true)
const albumsLoadingMore = ref(false)

const followedArtists = ref([])
const artistsCursor = ref(null)
const artistsLoading = ref(true)
const artistsLoadingMore = ref(false)

async function loadSavedAlbums(reset = true) {
  if (reset) {
    albumsLoading.value = true
    albumsCursor.value = null
  } else {
    albumsLoadingMore.value = true
  }

  try {
    const res = await libraryApi.getSavedAlbums({
      limit: 20,
      cursor: reset ? undefined : albumsCursor.value,
      silent: true,
    })
    const incoming = (res?.albums || []).map(row => row.album).filter(Boolean)
    const combined = reset ? incoming : [...savedAlbums.value, ...incoming]
    savedAlbums.value = library.applyCollectionOrder('albums', combined)
    albumsCursor.value = res?.cursor || null
  } catch {
    if (reset) savedAlbums.value = []
  } finally {
    albumsLoading.value = false
    albumsLoadingMore.value = false
  }
}

async function loadFollowedArtists(reset = true) {
  if (reset) {
    artistsLoading.value = true
    artistsCursor.value = null
  } else {
    artistsLoadingMore.value = true
  }

  try {
    const res = await libraryApi.getFollowedArtists({
      limit: 20,
      cursor: reset ? undefined : artistsCursor.value,
      silent: true,
    })
    const incoming = (res?.artists || []).map(row => row.artist).filter(Boolean)
    const combined = reset ? incoming : [...followedArtists.value, ...incoming]
    followedArtists.value = library.applyCollectionOrder('artists', combined)
    artistsCursor.value = res?.cursor || null
  } catch {
    if (reset) followedArtists.value = []
  } finally {
    artistsLoading.value = false
    artistsLoadingMore.value = false
  }
}

// Section-scoped drag-and-drop card reordering
const dragState = ref({ section: null, fromIdx: null, overIdx: null })
let suppressClickUntil = 0

function onCardDragStart(section, idx, event) {
  dragState.value = { section, fromIdx: idx, overIdx: idx }
  if (event?.dataTransfer) {
    event.dataTransfer.effectAllowed = 'move'
    event.dataTransfer.setData('text/plain', `${section}:${idx}`)
  }
}

function onCardDragOver(section, idx, event) {
  if (dragState.value.section !== section || dragState.value.fromIdx === null) return
  event.preventDefault()
  dragState.value.overIdx = idx
}

function onCardDrop(section, targetIdx, event) {
  if (dragState.value.section !== section) return
  event.preventDefault()
  const fromIdx = dragState.value.fromIdx
  dragState.value = { section: null, fromIdx: null, overIdx: null }
  suppressClickUntil = Date.now() + 180

  if (fromIdx === null || fromIdx === targetIdx) return

  const listRef =
    section === 'playlists'
      ? [...library.playlists]
      : section === 'albums'
        ? [...savedAlbums.value]
        : [...followedArtists.value]

  if (fromIdx < 0 || targetIdx < 0 || fromIdx >= listRef.length || targetIdx >= listRef.length) return
  const [moved] = listRef.splice(fromIdx, 1)
  listRef.splice(targetIdx, 0, moved)

  if (section === 'albums') savedAlbums.value = listRef
  else if (section === 'artists') followedArtists.value = listRef

  library.setCollectionOrder(
    section,
    listRef.map(item => item.id),
  )
}

function onCardDragEnd() {
  dragState.value = { section: null, fromIdx: null, overIdx: null }
  suppressClickUntil = Date.now() + 180
}

function onCardClickCapture(event) {
  if (Date.now() < suppressClickUntil) {
    event.preventDefault()
    event.stopPropagation()
  }
}

async function playAlbum(album) {
  try {
    const res = await catalogApi.getAlbum(album.id, { silent: true })
    const tracks = (res?.album?.tracks || []).filter(t => t.status === 'ready')
    if (!tracks.length) return
    player.playTrack({ ...tracks[0], album: res.album }, {
      contextType: 'album',
      contextId: album.id,
      queue: tracks.slice(1).map(t => t.id),
    })
  } catch {}
}

onMounted(() => {
  if (!library.loaded) library.fetchSidebar()
  loadSavedAlbums(true)
  loadFollowedArtists(true)
})
</script>

<template>
  <div class="mx-auto max-w-[1220px] space-y-8 pb-10">
    <!-- Header + New Playlist CTA -->
    <div class="flex flex-wrap items-end justify-between gap-4">
      <div>
        <p class="aura-eyebrow text-taupe">Personal Collection</p>
        <h1 class="mt-1.5 text-[32px] font-bold tracking-[-0.03em] text-ink">
          Your Library
        </h1>
      </div>

      <AuraButton variant="coral" size="md" @click="ui.toggleCreatePlaylistModal(true)">
        <Plus class="h-4 w-4" />
        <span>New Playlist</span>
      </AuraButton>
    </div>

    <!-- Filter Pills -->
    <div class="flex flex-wrap items-center gap-2">
      <button
        v-for="tab in [
          { id: 'all', label: 'All' },
          { id: 'playlists', label: 'Playlists' },
          { id: 'albums', label: 'Saved Releases' },
          { id: 'artists', label: 'Followed Artists' },
        ]"
        :key="tab.id"
        type="button"
        class="rounded-full px-4 py-2 text-[13px] font-semibold transition-all cursor-pointer"
        :class="
          activeTab === tab.id
            ? 'bg-emerald-900 text-ivory shadow-xs'
            : 'border border-stone bg-surface text-ink-muted hover:text-ink'
        "
        @click="activeTab = tab.id"
      >
        {{ tab.label }}
      </button>
    </div>

    <!-- Pinned Liked Songs Card (All tab) -->
    <router-link
      v-if="activeTab === 'all'"
      to="/liked"
      class="aura-emerald-hero group flex items-center justify-between rounded-[26px] p-6 text-ivory transition-transform hover:-translate-y-0.5"
    >
      <div class="flex items-center gap-5">
        <div class="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-coral to-tangerine text-white shadow-lg">
          <Heart class="h-7 w-7 fill-current" />
        </div>
        <div>
          <p class="aura-eyebrow text-mint">Collection</p>
          <h2 class="mt-1 text-[24px] font-bold tracking-tight text-ivory">Liked Songs</h2>
          <p class="mt-0.5 text-[13.5px] text-sage tabular-nums">
            {{ library.likedTracksCount }} saved {{ library.likedTracksCount === 1 ? 'track' : 'tracks' }}
          </p>
        </div>
      </div>

      <span class="flex h-10 w-10 items-center justify-center rounded-full bg-white/12 text-ivory transition-transform group-hover:translate-x-1">
        <ArrowRight class="h-4.5 w-4.5" />
      </span>
    </router-link>

    <!-- Playlists Section -->
    <section v-if="activeTab === 'all' || activeTab === 'playlists'" class="space-y-4">
      <div class="flex items-center justify-between gap-3">
        <div class="flex items-center gap-3">
          <h2 class="text-[20px] font-bold tracking-[-0.02em] text-ink">Playlists</h2>
          <span v-if="library.playlists.length > 1" class="text-[12px] text-taupe">
            Drag cards to reorder
          </span>
        </div>
        <span class="font-mono text-[12px] text-taupe tabular-nums">{{ library.playlists.length }}</span>
      </div>

      <div
        v-if="library.playlists.length === 0"
        class="aura-card flex flex-col items-center rounded-[24px] px-6 py-10 text-center"
      >
        <ListMusic class="h-7 w-7 text-taupe" />
        <p class="mt-2.5 text-[15px] font-bold text-ink">No playlists yet</p>
        <p class="mt-1 text-[13px] text-ink-muted">Create your first playlist to sequence tracks.</p>
      </div>

      <div v-else class="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
        <div
          v-for="(pl, idx) in library.playlists"
          :key="pl.id"
          draggable="true"
          class="group/drag relative rounded-[22px] transition-opacity select-none cursor-grab active:cursor-grabbing"
          :class="[
            dragState.section === 'playlists' && dragState.fromIdx === idx ? 'opacity-45' : 'opacity-100',
            dragState.section === 'playlists' && dragState.overIdx === idx && dragState.fromIdx !== idx
              ? 'ring-2 ring-coral/70'
              : '',
          ]"
          @dragstart="onCardDragStart('playlists', idx, $event)"
          @dragover="onCardDragOver('playlists', idx, $event)"
          @drop="onCardDrop('playlists', idx, $event)"
          @dragend="onCardDragEnd"
          @click.capture="onCardClickCapture"
        >
          <span
            v-if="library.playlists.length > 1"
            class="pointer-events-none absolute top-5 right-5 z-20 flex h-7 w-7 items-center justify-center rounded-full bg-surface/90 text-ink-muted opacity-0 shadow-xs backdrop-blur-xs transition-opacity group-hover/drag:opacity-100"
            aria-hidden="true"
          >
            <GripVertical class="h-3.5 w-3.5" />
          </span>
          <MediaCard
            :title="pl.name"
            :subtitle="`${pl.trackCount ?? 0} tracks · ${pl.owner?.displayName || pl.owner?.username || 'You'}`"
            :image="pl.cover || ''"
            :blurhash="pl.blurhash || ''"
            :color="pl.color || ''"
            :badge="pl.collaborative ? 'Collab' : pl.visibility === 'private' ? 'Private' : ''"
            kind="playlist"
            :playable="false"
            :to="`/playlist/${pl.id}`"
          />
        </div>
      </div>
    </section>

    <!-- Saved Releases Section -->
    <section v-if="activeTab === 'all' || activeTab === 'albums'" class="space-y-4">
      <div class="flex items-center justify-between gap-3">
        <div class="flex items-center gap-3">
          <h2 class="text-[20px] font-bold tracking-[-0.02em] text-ink">Saved Releases</h2>
          <span v-if="savedAlbums.length > 1" class="text-[12px] text-taupe">
            Drag cards to reorder
          </span>
        </div>
        <span v-if="savedAlbums.length > 0" class="font-mono text-[12px] text-taupe tabular-nums">
          {{ savedAlbums.length }}
        </span>
      </div>

      <SkeletonGrid v-if="albumsLoading" :count="5" />

      <div
        v-else-if="savedAlbums.length === 0"
        class="aura-card flex flex-col items-center rounded-[24px] px-6 py-10 text-center"
      >
        <Disc3 class="h-7 w-7 text-taupe" />
        <p class="mt-2.5 text-[15px] font-bold text-ink">No saved releases yet</p>
        <p class="mt-1 text-[13px] text-ink-muted">Save albums, EPs, or singles you love from Explore or release pages.</p>
      </div>

      <template v-else>
        <div class="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
          <div
            v-for="(album, idx) in savedAlbums"
            :key="album.id"
            draggable="true"
            class="group/drag relative rounded-[22px] transition-opacity select-none cursor-grab active:cursor-grabbing"
            :class="[
              dragState.section === 'albums' && dragState.fromIdx === idx ? 'opacity-45' : 'opacity-100',
              dragState.section === 'albums' && dragState.overIdx === idx && dragState.fromIdx !== idx
                ? 'ring-2 ring-coral/70'
                : '',
            ]"
            @dragstart="onCardDragStart('albums', idx, $event)"
            @dragover="onCardDragOver('albums', idx, $event)"
            @drop="onCardDrop('albums', idx, $event)"
            @dragend="onCardDragEnd"
            @click.capture="onCardClickCapture"
          >
            <span
              v-if="savedAlbums.length > 1"
              class="pointer-events-none absolute top-5 right-5 z-20 flex h-7 w-7 items-center justify-center rounded-full bg-surface/90 text-ink-muted opacity-0 shadow-xs backdrop-blur-xs transition-opacity group-hover/drag:opacity-100"
              aria-hidden="true"
            >
              <GripVertical class="h-3.5 w-3.5" />
            </span>
            <MediaCard
              :title="album.title"
              :subtitle="album.artist?.name || 'Artist'"
              :image="album.cover || ''"
              :blurhash="album.blurhash || ''"
              :color="album.color || ''"
              :badge="album.type && album.type !== 'album' ? formatReleaseType(album.type) : ''"
              kind="album"
              :to="`/album/${album.id}`"
              @play="playAlbum(album)"
            />
          </div>
        </div>

        <div v-if="albumsCursor && activeTab === 'albums'" class="flex justify-center pt-2">
          <AuraButton variant="secondary" size="md" :loading="albumsLoadingMore" @click="loadSavedAlbums(false)">
            Load more releases
          </AuraButton>
        </div>
      </template>
    </section>

    <!-- Followed Artists Section -->
    <section v-if="activeTab === 'all' || activeTab === 'artists'" class="space-y-4">
      <div class="flex items-center justify-between gap-3">
        <div class="flex items-center gap-3">
          <h2 class="text-[20px] font-bold tracking-[-0.02em] text-ink">Followed Artists</h2>
          <span v-if="followedArtists.length > 1" class="text-[12px] text-taupe">
            Drag cards to reorder
          </span>
        </div>
        <span v-if="followedArtists.length > 0" class="font-mono text-[12px] text-taupe tabular-nums">
          {{ followedArtists.length }}
        </span>
      </div>

      <SkeletonGrid v-if="artistsLoading" :count="5" />

      <div
        v-else-if="followedArtists.length === 0"
        class="aura-card flex flex-col items-center rounded-[24px] px-6 py-10 text-center"
      >
        <Mic2 class="h-7 w-7 text-taupe" />
        <p class="mt-2.5 text-[15px] font-bold text-ink">Not following any artists yet</p>
        <p class="mt-1 text-[13px] text-ink-muted">Follow artists to keep them pinned to your Library.</p>
      </div>

      <template v-else>
        <div class="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
          <div
            v-for="(artist, idx) in followedArtists"
            :key="artist.id"
            draggable="true"
            class="group/drag relative rounded-[22px] transition-opacity select-none cursor-grab active:cursor-grabbing"
            :class="[
              dragState.section === 'artists' && dragState.fromIdx === idx ? 'opacity-45' : 'opacity-100',
              dragState.section === 'artists' && dragState.overIdx === idx && dragState.fromIdx !== idx
                ? 'ring-2 ring-coral/70'
                : '',
            ]"
            @dragstart="onCardDragStart('artists', idx, $event)"
            @dragover="onCardDragOver('artists', idx, $event)"
            @drop="onCardDrop('artists', idx, $event)"
            @dragend="onCardDragEnd"
            @click.capture="onCardClickCapture"
          >
            <span
              v-if="followedArtists.length > 1"
              class="pointer-events-none absolute top-5 right-5 z-20 flex h-7 w-7 items-center justify-center rounded-full bg-surface/90 text-ink-muted opacity-0 shadow-xs backdrop-blur-xs transition-opacity group-hover/drag:opacity-100"
              aria-hidden="true"
            >
              <GripVertical class="h-3.5 w-3.5" />
            </span>
            <MediaCard
              :title="artist.name"
              subtitle="Artist"
              :image="artist.avatar || ''"
              :blurhash="artist.blurhash || ''"
              :color="artist.color || ''"
              kind="artist"
              :playable="false"
              :to="`/artist/${artist.slug}`"
            />
          </div>
        </div>

        <div v-if="artistsCursor && activeTab === 'artists'" class="flex justify-center pt-2">
          <AuraButton variant="secondary" size="md" :loading="artistsLoadingMore" @click="loadFollowedArtists(false)">
            Load more artists
          </AuraButton>
        </div>
      </template>
    </section>
  </div>
</template>
