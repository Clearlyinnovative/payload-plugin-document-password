/**
 * React hook wrapper around {@link createDocumentUnlockController}.
 */
import { useCallback, useMemo, useReducer } from 'react'
import {
  createDocumentUnlockController,
  type DocumentUnlockState,
  type UseDocumentUnlockOptions,
} from './useDocumentUnlock.js'

/**
 * React hook for unlocking a password-protected document.
 *
 * Re-renders when unlock state changes (`pending`, `error`, `unlocked`).
 *
 * @param options - Collection, id, optional apiBase / onUnlocked.
 * @returns State plus `unlock` / `resetError` actions.
 */
export function useDocumentUnlock(options: UseDocumentUnlockOptions): DocumentUnlockState & {
  unlock: (password: string) => Promise<boolean>
  resetError: () => void
} {
  const [, bump] = useReducer((n: number) => n + 1, 0)
  const controller = useMemo(
    () => createDocumentUnlockController(options),
    [options.collection, options.id, options.apiBase, options.onUnlocked],
  )

  const unlock = useCallback(
    async (password: string): Promise<boolean> => {
      const ok = await controller.unlock(password)
      bump()
      return ok
    },
    [controller],
  )

  const resetError = useCallback((): void => {
    controller.resetError()
    bump()
  }, [controller])

  return {
    pending: controller.state.pending,
    error: controller.state.error,
    unlocked: controller.state.unlocked,
    unlock,
    resetError,
  }
}
