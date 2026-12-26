export function formatDuration(ms) {
  if (!Number.isFinite(ms) || ms <= 0) return '0:00'
  const totalSeconds = Math.floor(ms / 1000)
  const hours = Math.floor(totalSeconds / 3600)
  const minutes = Math.floor((totalSeconds % 3600) / 60)
  const seconds = totalSeconds % 60

  if (hours > 0) {
    return `${hours}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`
  }
  return `${minutes}:${String(seconds).padStart(2, '0')}`
}

export function formatArtists(track) {
  if (!track) return 'Unknown Artist'
  const list = track.artists
  if (Array.isArray(list) && list.length > 0) {
    const names = list
      .map(item => item?.artist?.name || item?.name)
      .filter(Boolean)
    if (names.length > 0) return names.join(', ')
  }
  if (track.album?.artist?.name) return track.album.artist.name
  return 'Unknown Artist'
}

export function formatRelativeTime(iso) {
  if (!iso) return 'Just now'
  const ts = typeof iso === 'number' ? iso : new Date(iso).getTime()
  if (!Number.isFinite(ts)) return ''
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000))
  if (diffSec < 45) return 'Just now'
  const diffMin = Math.floor(diffSec / 60)
  if (diffMin < 60) return `${diffMin}m ago`
  const diffHr = Math.floor(diffMin / 60)
  if (diffHr < 24) return `${diffHr}h ago`
  const diffDay = Math.floor(diffHr / 24)
  return `${diffDay}d ago`
}

export function formatCount(value) {
  const num = Number(value)
  if (!Number.isFinite(num) || num <= 0) return '0'
  if (num >= 1_000_000) return `${(num / 1_000_000).toFixed(1).replace(/\.0$/, '')}M`
  if (num >= 1_000) return `${(num / 1_000).toFixed(1).replace(/\.0$/, '')}K`
  return new Intl.NumberFormat('en-US').format(num)
}

export function formatYear(iso) {
  if (!iso) return ''
  const d = new Date(iso)
  return Number.isNaN(d.getTime()) ? '' : String(d.getFullYear())
}

const RELEASE_TYPE_LABELS = {
  single: 'Single',
  ep: 'EP',
  compilation: 'Compilation',
  album: 'Album',
}

export function formatReleaseType(type) {
  return RELEASE_TYPE_LABELS[String(type || '').toLowerCase()] || 'Album'
}

