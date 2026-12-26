import { computed, ref, watch } from 'vue'
import { defineStore } from 'pinia'
import { libraryApi } from '@/api/endpoints/library'
import { playlistsApi } from '@/api/endpoints/playlists'
import { runOptimistic } from '@/api/optimistic'
import { formatReleaseType } from '@/utils/format'
import { useAuthStore } from './auth'
import { useToastStore } from './toast'

const ORDER_STORAGE_PREFIX = 'aura.library.order.'

function createEmptyOrder() {
  return { sidebar: [], playlists: [], albums: [], artists: [] }
}

function readStoredOrder(userId) {
  if (!userId) return createEmptyOrder()
  try {
    const raw = window.localStorage.getItem(`${ORDER_STORAGE_PREFIX}${userId}`)
    if (!raw) return createEmptyOrder()
    const parsed = JSON.parse(raw)
    return {
      sidebar: Array.isArray(parsed?.sidebar) ? parsed.sidebar : [],
      playlists: Array.isArray(parsed?.playlists) ? parsed.playlists : [],
      albums: Array.isArray(parsed?.albums) ? parsed.albums : [],
      artists: Array.isArray(parsed?.artists) ? parsed.artists : [],
    }
  } catch {
    return createEmptyOrder()
  }
}

function writeStoredOrder(userId, order) {
  if (!userId) return
  try {
    window.localStorage.setItem(`${ORDER_STORAGE_PREFIX}${userId}`, JSON.stringify(order))
  } catch {}
}

function applyOrder(items, orderedKeys, getKey) {
  if (!Array.isArray(items) || items.length === 0 || !Array.isArray(orderedKeys) || orderedKeys.length === 0) {
    return items
  }
  const indexMap = new Map()
  orderedKeys.forEach((key, idx) => indexMap.set(key, idx))

  const unpinned = []
  const pinned = []
  for (const item of items) {
    const key = getKey(item)
    if (key && indexMap.has(key)) {
      pinned.push({ item, idx: indexMap.get(key) })
    } else {
      unpinned.push(item)
    }
  }
  pinned.sort((a, b) => a.idx - b.idx)
  return [...unpinned, ...pinned.map(entry => entry.item)]
}

export function sidebarEntryKey(entry) {
  return entry?.kind && entry?.item?.id ? `${entry.kind}:${entry.item.id}` : ''
}

export const useLibraryStore = defineStore('library', () => {
  const sidebarItems = ref([])
  const likedTracksCount = ref(0)
  const likedTrackIds = ref(new Set())
  const savedAlbumIds = ref(new Set())
  const followedArtistIds = ref(new Set())
  const customOrder = ref(createEmptyOrder())
  const loading = ref(false)
  const loaded = ref(false)

  const auth = useAuthStore()
  watch(
    () => auth.user?.id,
    userId => {
      customOrder.value = readStoredOrder(userId)
      if (userId && sidebarItems.value.length > 0 && customOrder.value.sidebar.length > 0) {
        sidebarItems.value = applyOrder(sidebarItems.value, customOrder.value.sidebar, sidebarEntryKey)
      }
    },
    { immediate: true },
  )

  watch(
    () => auth.isAuthenticated,
    authed => {
      if (!authed) {
        sidebarItems.value = []
        likedTracksCount.value = 0
        likedTrackIds.value = new Set()
        savedAlbumIds.value = new Set()
        followedArtistIds.value = new Set()
        customOrder.value = createEmptyOrder()
        loaded.value = false
      }
    },
  )

  const playlists = computed(() => {
    const raw = sidebarItems.value.filter(entry => entry.kind === 'playlist').map(entry => entry.item)
    return applyOrder(raw, customOrder.value.playlists, item => item?.id)
  })

  function applyCollectionOrder(bucket, items, getKey = item => item?.id) {
    return applyOrder(items, customOrder.value[bucket], getKey)
  }

  function setCollectionOrder(bucket, orderedKeys) {
    if (!Object.prototype.hasOwnProperty.call(customOrder.value, bucket)) return
    const nextOrder = {
      ...customOrder.value,
      [bucket]: Array.isArray(orderedKeys) ? orderedKeys.filter(Boolean) : [],
    }
    customOrder.value = nextOrder
    writeStoredOrder(auth.user?.id, nextOrder)
  }

  function reorderSidebarItems(fromIdx, toIdx) {
    const list = [...sidebarItems.value]
    if (
      fromIdx === toIdx ||
      fromIdx < 0 ||
      toIdx < 0 ||
      fromIdx >= list.length ||
      toIdx >= list.length
    ) {
      return
    }
    const [moved] = list.splice(fromIdx, 1)
    list.splice(toIdx, 0, moved)
    sidebarItems.value = list
    setCollectionOrder('sidebar', list.map(sidebarEntryKey))
  }

  const editablePlaylists = computed(() => {
    const auth = useAuthStore()
    const myId = auth.user?.id
    return playlists.value.filter(
      pl => pl.owner?.id === myId || pl.ownerId === myId || pl.collaborative,
    )
  })

  async function fetchSidebar({ silent = true } = {}) {
    loading.value = true
    try {
      const data = await libraryApi.getSidebar({ silent })
      const items = Array.isArray(data?.items) ? data.items : []
      sidebarItems.value = applyOrder(items, customOrder.value.sidebar, sidebarEntryKey)
      likedTracksCount.value = Number(data?.likedTracksCount ?? 0)

      const nextAlbums = new Set(savedAlbumIds.value)
      const nextArtists = new Set(followedArtistIds.value)
      for (const entry of items) {
        if (entry.kind === 'album' && entry.item?.id) nextAlbums.add(entry.item.id)
        if (entry.kind === 'artist' && entry.item?.id) nextArtists.add(entry.item.id)
      }
      savedAlbumIds.value = nextAlbums
      followedArtistIds.value = nextArtists
      loaded.value = true
    } catch {
      // Keep previous sidebar state on transient error
    } finally {
      loading.value = false
    }
  }

  function isTrackLiked(trackId) {
    return Boolean(trackId && likedTrackIds.value.has(trackId))
  }

  function setTrackLikedCache(trackId, liked) {
    if (!trackId || typeof liked !== 'boolean') return
    const next = new Set(likedTrackIds.value)
    if (liked) next.add(trackId)
    else next.delete(trackId)
    likedTrackIds.value = next
  }

  function isAlbumSaved(albumId) {
    return Boolean(albumId && savedAlbumIds.value.has(albumId))
  }

  function setAlbumSavedCache(albumId, saved) {
    if (!albumId || typeof saved !== 'boolean') return
    const next = new Set(savedAlbumIds.value)
    if (saved) next.add(albumId)
    else next.delete(albumId)
    savedAlbumIds.value = next
  }

  function isArtistFollowed(artistId) {
    return Boolean(artistId && followedArtistIds.value.has(artistId))
  }

  function setArtistFollowedCache(artistId, following) {
    if (!artistId || typeof following !== 'boolean') return
    const next = new Set(followedArtistIds.value)
    if (following) next.add(artistId)
    else next.delete(artistId)
    followedArtistIds.value = next
  }

  async function createPlaylist(payload) {
    const auth = useAuthStore()
    const toast = useToastStore()
    const res = await playlistsApi.create(payload)
    const created = res?.playlist
    if (created) {
      const hydrated = {
        ...created,
        owner: auth.user
          ? { id: auth.user.id, username: auth.user.username, displayName: auth.user.displayName }
          : undefined,
      }
      sidebarItems.value = [
        { kind: 'playlist', sortAt: created.updatedAt || new Date().toISOString(), item: hydrated },
        ...sidebarItems.value,
      ]
      toast.success(`Created playlist "${created.name}".`)
    }
    return created
  }

  function updatePlaylistInSidebar(playlist) {
    if (!playlist?.id) return
    const idx = sidebarItems.value.findIndex(e => e.kind === 'playlist' && e.item?.id === playlist.id)
    if (idx !== -1) {
      const next = [...sidebarItems.value]
      next[idx] = {
        ...next[idx],
        sortAt: playlist.updatedAt || new Date().toISOString(),
        item: { ...next[idx].item, ...playlist },
      }
      sidebarItems.value = next
    } else {
      sidebarItems.value = [
        { kind: 'playlist', sortAt: playlist.updatedAt || new Date().toISOString(), item: playlist },
        ...sidebarItems.value,
      ]
    }
  }

  function removePlaylistFromSidebar(playlistId) {
    sidebarItems.value = sidebarItems.value.filter(
      e => !(e.kind === 'playlist' && e.item?.id === playlistId),
    )
  }

  async function addTrackToPlaylist(playlistId, track) {
    const trackId = typeof track === 'string' ? track : track?.id
    if (!playlistId || !trackId) return
    const toast = useToastStore()

    return runOptimistic({
      swallowError: true,
      apply() {
        const prev = [...sidebarItems.value]
        sidebarItems.value = sidebarItems.value.map(entry => {
          if (entry.kind === 'playlist' && entry.item?.id === playlistId) {
            return {
              ...entry,
              item: { ...entry.item, trackCount: (entry.item.trackCount || 0) + 1 },
            }
          }
          return entry
        })
        return prev
      },
      request() {
        return playlistsApi.addTracks(playlistId, [trackId])
      },
      rollback(prev) {
        sidebarItems.value = prev
      },
      onSuccess() {
        toast.success('Added track to playlist.')
      },
      onError(err) {
        toast.error(err?.message || 'Unable to add track to playlist.')
      },
    })
  }

  async function toggleLikeTrack(track) {
    const trackId = typeof track === 'string' ? track : track?.id
    if (!trackId) return

    const toast = useToastStore()
    const targetLiked = !isTrackLiked(trackId)

    return runOptimistic({
      swallowError: true,
      apply() {
        const prevSet = new Set(likedTrackIds.value)
        const prevCount = likedTracksCount.value
        const next = new Set(likedTrackIds.value)
        if (targetLiked) {
          next.add(trackId)
          likedTracksCount.value = prevCount + 1
        } else {
          next.delete(trackId)
          likedTracksCount.value = Math.max(0, prevCount - 1)
        }
        likedTrackIds.value = next
        return { prevSet, prevCount }
      },
      request() {
        return targetLiked ? libraryApi.likeTrack(trackId) : libraryApi.unlikeTrack(trackId)
      },
      rollback(snapshot) {
        likedTrackIds.value = snapshot.prevSet
        likedTracksCount.value = snapshot.prevCount
      },
      onSuccess() {
        toast.success(targetLiked ? 'Added to Liked Songs.' : 'Removed from Liked Songs.')
      },
      onError(err) {
        toast.error(err?.message || 'Could not update liked status.')
      },
    })
  }

  async function toggleSaveAlbum(album) {
    const albumId = typeof album === 'string' ? album : album?.id
    if (!albumId) return

    const toast = useToastStore()
    const targetSaved = !isAlbumSaved(albumId)

    return runOptimistic({
      swallowError: true,
      apply() {
        const prevSet = new Set(savedAlbumIds.value)
        const prevSidebar = [...sidebarItems.value]

        const next = new Set(savedAlbumIds.value)
        if (targetSaved) {
          next.add(albumId)
          if (typeof album === 'object' && album?.title && !prevSidebar.some(e => e.kind === 'album' && e.item?.id === albumId)) {
            sidebarItems.value = [
              { kind: 'album', sortAt: new Date().toISOString(), item: album },
              ...prevSidebar,
            ]
          }
        } else {
          next.delete(albumId)
          sidebarItems.value = prevSidebar.filter(e => !(e.kind === 'album' && e.item?.id === albumId))
        }
        savedAlbumIds.value = next
        return { prevSet, prevSidebar }
      },
      request() {
        return targetSaved ? libraryApi.saveAlbum(albumId) : libraryApi.unsaveAlbum(albumId)
      },
      rollback(snapshot) {
        savedAlbumIds.value = snapshot.prevSet
        sidebarItems.value = snapshot.prevSidebar
      },
      onSuccess() {
        const releaseLabel = formatReleaseType(typeof album === 'object' ? album?.type : undefined)
        toast.success(
          targetSaved
            ? `${releaseLabel} saved to Library.`
            : `Removed ${releaseLabel.toLowerCase()} from Library.`,
        )
      },
      onError(err) {
        toast.error(err?.message || 'Could not update saved album.')
      },
    })
  }

  async function toggleFollowArtist(artist) {
    const artistId = typeof artist === 'string' ? artist : artist?.id
    if (!artistId) return

    const toast = useToastStore()
    const targetFollow = !isArtistFollowed(artistId)

    return runOptimistic({
      swallowError: true,
      apply() {
        const prevSet = new Set(followedArtistIds.value)
        const prevSidebar = [...sidebarItems.value]

        const next = new Set(followedArtistIds.value)
        if (targetFollow) {
          next.add(artistId)
          if (typeof artist === 'object' && artist?.name && !prevSidebar.some(e => e.kind === 'artist' && e.item?.id === artistId)) {
            sidebarItems.value = [
              { kind: 'artist', sortAt: new Date().toISOString(), item: artist },
              ...prevSidebar,
            ]
          }
        } else {
          next.delete(artistId)
          sidebarItems.value = prevSidebar.filter(e => !(e.kind === 'artist' && e.item?.id === artistId))
        }
        followedArtistIds.value = next
        return { prevSet, prevSidebar }
      },
      request() {
        return targetFollow ? libraryApi.followArtist(artistId) : libraryApi.unfollowArtist(artistId)
      },
      rollback(snapshot) {
        followedArtistIds.value = snapshot.prevSet
        sidebarItems.value = snapshot.prevSidebar
      },
      onSuccess() {
        toast.success(targetFollow ? `Following ${artist?.name || 'artist'}.` : `Unfollowed ${artist?.name || 'artist'}.`)
      },
      onError(err) {
        toast.error(err?.message || 'Could not update follow status.')
      },
    })
  }

  return {
    sidebarItems,
    playlists,
    editablePlaylists,
    likedTracksCount,
    likedTrackIds,
    savedAlbumIds,
    followedArtistIds,
    loading,
    loaded,
    fetchSidebar,
    isTrackLiked,
    setTrackLikedCache,
    isAlbumSaved,
    setAlbumSavedCache,
    isArtistFollowed,
    setArtistFollowedCache,
    applyCollectionOrder,
    setCollectionOrder,
    reorderSidebarItems,
    createPlaylist,
    updatePlaylistInSidebar,
    removePlaylistFromSidebar,
    addTrackToPlaylist,
    toggleLikeTrack,
    toggleSaveAlbum,
    toggleFollowArtist,
  }
})
