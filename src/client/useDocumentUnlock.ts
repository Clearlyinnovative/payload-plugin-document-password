/**
 * Browser unlock controller for password-protected documents.
 *
 * Framework-agnostic — React hosts use {@link useDocumentUnlock} from
 * `useDocumentUnlockReact.ts` / the `./client` entry.
 */

/**
 * Options for {@link createDocumentUnlockController}.
 */
export type UseDocumentUnlockOptions = {
  /** Collection slug (e.g. `pages`). */
  collection: string
  /** Document id. */
  id: string | number
  /**
   * API base path prefix. Default `/api`.
   * Unlock posts to `${apiBase}/${collection}/${id}/unlock`.
   */
  apiBase?: string
  /** Called after a successful unlock (before optional host refetch). */
  onUnlocked?: () => void | Promise<void>
}

/**
 * Mutable unlock UI state held by the controller.
 */
export type DocumentUnlockState = {
  /** True while the unlock request is in flight. */
  pending: boolean
  /** Last error message from the unlock endpoint, if any. */
  error: string | null
  /** True after a successful unlock in this controller instance. */
  unlocked: boolean
}

/**
 * Framework-agnostic unlock controller (used by the React hook).
 *
 * @param options - Collection, id, callbacks.
 * @returns Controllers for unlock + live state object.
 */
export function createDocumentUnlockController(
  options: UseDocumentUnlockOptions,
): {
  state: DocumentUnlockState
  unlock: (password: string) => Promise<boolean>
  resetError: () => void
} {
  if (typeof options.collection !== 'string' || options.collection.length === 0) {
    throw new TypeError('collection must be a non-empty string')
  }
  if (options.id === undefined || options.id === null || options.id === '') {
    throw new TypeError('id is required')
  }

  const apiBase = options.apiBase ?? '/api'
  const state: DocumentUnlockState = {
    pending: false,
    error: null,
    unlocked: false,
  }

  /**
   * POSTs the password to the collection unlock endpoint with credentials.
   *
   * @param password - Document password.
   * @returns True when unlock succeeded.
   */
  async function unlock(password: string): Promise<boolean> {
    if (typeof password !== 'string') {
      state.error = 'Unlock failed'
      return false
    }
    state.pending = true
    state.error = null
    try {
      const res = await fetch(
        `${apiBase}/${options.collection}/${String(options.id)}/unlock`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'include',
          body: JSON.stringify({ password }),
        },
      )
      if (!res.ok) {
        const data = (await res.json().catch(() => null)) as {
          error?: string
        } | null
        state.error =
          typeof data?.error === 'string' ? data.error : 'Unlock failed'
        state.pending = false
        return false
      }
      state.unlocked = true
      state.pending = false
      if (options.onUnlocked !== undefined) {
        await options.onUnlocked()
      }
      return true
    } catch {
      state.error = 'Unlock failed'
      state.pending = false
      return false
    }
  }

  return {
    state,
    unlock,
    resetError: () => {
      state.error = null
    },
  }
}
