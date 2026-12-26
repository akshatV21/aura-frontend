/**
 * Execute a UI state mutation optimistically, rolling back cleanly if the
 * underlying API request rejects.
 */
export async function runOptimistic({
  apply,
  request,
  rollback,
  onSuccess,
  onError,
  swallowError = false,
}) {
  const snapshot = apply ? apply() : undefined

  try {
    const result = await request()
    if (onSuccess) {
      await onSuccess(result, snapshot)
    }
    return result
  } catch (error) {
    if (rollback) {
      rollback(snapshot, error)
    }
    if (onError) {
      onError(error, snapshot)
    }
    if (swallowError) {
      return { ok: false, error }
    }
    throw error
  }
}
