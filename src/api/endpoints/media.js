import { api } from '../client'

const ALLOWED_IMAGE_EXTS = ['jpg', 'jpeg', 'png', 'webp', 'avif']
const ALLOWED_AUDIO_EXTS = ['mp3', 'wav', 'flac', 'm4a', 'aac', 'ogg', 'opus']

export function extractImageExtension(file) {
  const nameExt = file?.name?.split('.').pop()?.toLowerCase() || ''
  if (ALLOWED_IMAGE_EXTS.includes(nameExt)) return nameExt
  const mimeMap = {
    'image/jpeg': 'jpg',
    'image/png': 'png',
    'image/webp': 'webp',
    'image/avif': 'avif',
  }
  const fromMime = mimeMap[file?.type]
  if (fromMime) return fromMime
  throw new Error('Please choose a JPG, PNG, WebP, or AVIF image.')
}

export function extractAudioExtension(file) {
  const nameExt = file?.name?.split('.').pop()?.toLowerCase() || ''
  if (ALLOWED_AUDIO_EXTS.includes(nameExt)) return nameExt
  const mimeMap = {
    'audio/mpeg': 'mp3',
    'audio/mp3': 'mp3',
    'audio/wav': 'wav',
    'audio/x-wav': 'wav',
    'audio/wave': 'wav',
    'audio/flac': 'flac',
    'audio/x-flac': 'flac',
    'audio/mp4': 'm4a',
    'audio/x-m4a': 'm4a',
    'audio/aac': 'aac',
    'audio/ogg': 'ogg',
    'audio/opus': 'opus',
  }
  const fromMime = mimeMap[file?.type]
  if (fromMime) return fromMime
  throw new Error('Unsupported audio format. Use MP3, WAV, FLAC, M4A, AAC, OGG, or OPUS.')
}

export function uploadFileToSignedUrl(signedUrl, file, onProgress) {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest()
    xhr.open('PUT', signedUrl, true)
    xhr.setRequestHeader('Content-Type', file.type || 'application/octet-stream')

    xhr.upload.addEventListener('progress', event => {
      if (event.lengthComputable && onProgress) {
        onProgress(Math.round((event.loaded / event.total) * 100))
      }
    })

    xhr.addEventListener('load', () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        onProgress?.(100)
        resolve()
      } else {
        reject(new Error(`Upload failed with status ${xhr.status}.`))
      }
    })

    xhr.addEventListener('error', () => {
      reject(new Error('Network error during file upload.'))
    })

    xhr.send(file)
  })
}

export const mediaApi = {
  getAvatarUploadUrl(ext) {
    return api.post('/api/media/avatar/upload-url', { ext })
  },

  confirmAvatarUploaded(path) {
    return api.post('/api/media/avatar/uploaded', { path })
  },

  getPlaylistCoverUploadUrl(playlistId, ext) {
    return api.post('/api/media/playlists/cover/upload-url', { ext }, { params: { playlistId } })
  },

  confirmPlaylistCoverUploaded(playlistId, path) {
    return api.post('/api/media/playlists/cover/uploaded', { path }, { params: { playlistId } })
  },

  getCatalogUploadUrl({ kind, targetId, ext }) {
    return api.post('/api/media/upload-url', { kind, targetId, ext })
  },

  confirmTrackUploaded(trackId, path) {
    return api.post('/api/media/tracks/uploaded', { path }, { params: { trackId } })
  },

  confirmCatalogImageUploaded({ kind, targetId, path }) {
    return api.post('/api/media/images/uploaded', { kind, targetId, path })
  },
}
