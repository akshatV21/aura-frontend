const rawSupabaseUrl = import.meta.env.VITE_SUPABASE_URL || ''
const supabaseUrl = rawSupabaseUrl.replace(/\/+$/, '')

/**
 * Resolve an Aura media storage prefix (`processed/{kind}/{hash}`) or full URL
 * into a public WebP URL from Supabase Storage's `images` bucket.
 */
export function resolveImageUrl(prefixOrUrl, size = 'md') {
  if (!prefixOrUrl) return null

  if (
    prefixOrUrl.startsWith('http://') ||
    prefixOrUrl.startsWith('https://') ||
    prefixOrUrl.startsWith('data:') ||
    prefixOrUrl.startsWith('blob:')
  ) {
    return prefixOrUrl
  }

  if (!supabaseUrl) return null
  const cleanPrefix = prefixOrUrl.replace(/^\/+/, '')
  return `${supabaseUrl}/storage/v1/object/public/images/${cleanPrefix}-${size}.webp`
}

/**
 * Resolve an artist banner storage prefix (`md`: 1280x400, `lg`: 2560x800).
 */
export function resolveBannerUrl(prefixOrUrl, size = 'md') {
  const validSize = size === 'lg' ? 'lg' : 'md'
  return resolveImageUrl(prefixOrUrl, validSize)
}
