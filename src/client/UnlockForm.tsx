'use client'

/**
 * Minimal password unlock form for public frontends.
 */
import { useMemo, useState, type FormEvent, type ReactElement } from 'react'
import {
  createDocumentUnlockController,
  type UseDocumentUnlockOptions,
} from './useDocumentUnlock.js'

/**
 * Props for {@link UnlockForm}.
 */
export type UnlockFormProps = UseDocumentUnlockOptions & {
  /** Submit button label. */
  submitLabel?: string
  /** Password field placeholder. */
  placeholder?: string
  /** Optional className on the form. */
  className?: string
}

/**
 * Renders a password form that POSTs to the document unlock endpoint.
 *
 * @param props - Collection, id, labels.
 * @returns Unlock form element.
 */
export function UnlockForm(props: UnlockFormProps): ReactElement {
  const {
    collection,
    id,
    apiBase,
    onUnlocked,
    submitLabel = 'Unlock',
    placeholder = 'Password',
    className,
  } = props
  const controller = useMemo(
    () =>
      createDocumentUnlockController({
        collection,
        id,
        ...(apiBase !== undefined ? { apiBase } : {}),
        ...(onUnlocked !== undefined ? { onUnlocked } : {}),
      }),
    [collection, id, apiBase, onUnlocked],
  )
  const [password, setPassword] = useState('')
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [unlocked, setUnlocked] = useState(false)

  /**
   * @param event - Form submit.
   */
  async function onSubmit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault()
    setPending(true)
    setError(null)
    const ok = await controller.unlock(password)
    setPending(controller.state.pending)
    setError(controller.state.error)
    setUnlocked(controller.state.unlocked)
    if (ok) {
      setPassword('')
    }
    setPending(false)
  }

  if (unlocked) {
    return (
      <p className={className} data-document-password-unlocked="">
        Unlocked
      </p>
    )
  }

  return (
    <form className={className} onSubmit={onSubmit} data-document-password-form="">
      <label>
        <span className="sr-only">Document password</span>
        <input
          type="password"
          name="password"
          autoComplete="current-password"
          placeholder={placeholder}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          disabled={pending}
          required
        />
      </label>
      <button type="submit" disabled={pending || password.length === 0}>
        {pending ? 'Unlocking…' : submitLabel}
      </button>
      {error !== null ? (
        <p role="alert" data-document-password-error="">
          {error}
        </p>
      ) : null}
    </form>
  )
}
