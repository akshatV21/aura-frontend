import { watch } from 'vue'
import { resolveImageUrl } from '@/api/mediaUrl'
import { usePlayerStore } from '@/stores/player'
import { formatArtists } from '@/utils/format'

export function useMediaSession() {
  if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return

  const player = usePlayerStore()
  const ms = navigator.mediaSession

  ms.setActionHandler('play', () => player.play())
  ms.setActionHandler('pause', () => player.pause())
  ms.setActionHandler('previoustrack', () => player.previous())
  ms.setActionHandler('nexttrack', () => player.next())
  try {
    ms.setActionHandler('seekto', details => {
      if (typeof details.seekTime === 'number') {
        player.seek(details.seekTime * 1000)
      }
    })
  } catch {}

  watch(
    () => player.currentTrack,
    track => {
      if (!track) {
        ms.metadata = null
        return
      }

      const artwork = []
      const cover = track.album?.cover
      if (cover) {
        const sm = resolveImageUrl(cover, 'sm')
        const md = resolveImageUrl(cover, 'md')
        const lg = resolveImageUrl(cover, 'lg')
        if (sm) artwork.push({ src: sm, sizes: '64x64', type: 'image/webp' })
        if (md) artwork.push({ src: md, sizes: '300x300', type: 'image/webp' })
        if (lg) artwork.push({ src: lg, sizes: '640x640', type: 'image/webp' })
      }

      ms.metadata = new MediaMetadata({
        title: track.title || 'Aura Track',
        artist: formatArtists(track),
        album: track.album?.title || 'Aura',
        artwork,
      })
    },
    { immediate: true },
  )

  watch(
    () => player.isPlaying,
    playing => {
      ms.playbackState = playing ? 'playing' : 'paused'
    },
    { immediate: true },
  )
}
