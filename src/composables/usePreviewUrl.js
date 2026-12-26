import { onUnmounted, ref } from 'vue'

/**
 * Manages a temporary `URL.createObjectURL` preview string and guarantees
 * revocation on replacement or component unmount.
 */
export function usePreviewUrl() {
  const previewUrl = ref('')

  function revoke() {
    if (previewUrl.value) {
      URL.revokeObjectURL(previewUrl.value)
      previewUrl.value = ''
    }
  }

  function setFile(file) {
    revoke()
    if (file) {
      previewUrl.value = URL.createObjectURL(file)
    }
    return previewUrl.value
  }

  onUnmounted(revoke)

  return {
    previewUrl,
    setFile,
    clearPreview: revoke,
  }
}
