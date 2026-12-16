'use client'

/**
 * Lightweight admin UI for per-document password protection.
 *
 * Works without `@payloadcms/ui` — hosts wire this into a custom admin field
 * or embed it beside the default `passwordProtection` group fields.
 */
import { useId, useState, type ReactElement } from 'react'

/**
 * Controlled values emitted by {@link PasswordProtectionAdmin}.
 */
export type PasswordProtectionAdminValue = {
  /** Whether protection should be enabled. */
  enabled: boolean
  /** Write-only password (empty = leave unchanged / clear when disabling). */
  password: string
}

/**
 * Props for {@link PasswordProtectionAdmin}.
 */
export type PasswordProtectionAdminProps = {
  /** Current enabled flag from the form. */
  enabled: boolean
  /** Called when enabled or password draft should be applied. */
  onChange: (next: PasswordProtectionAdminValue) => void
  /** Optional className on the form. */
  className?: string
}

/**
 * Admin panel: enable lock + set password (with confirm).
 *
 * @param props - Enabled flag and change handler.
 * @returns Admin UI element.
 */
export function PasswordProtectionAdmin(
  props: PasswordProtectionAdminProps,
): ReactElement {
  if (typeof props.onChange !== 'function') {
    throw new TypeError('onChange must be a function')
  }

  const { enabled, onChange, className } = props
  const baseId = useId()
  const passwordId = `${baseId}-password`
  const confirmId = `${baseId}-confirm`
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [error, setError] = useState<string | null>(null)

  /**
   * Validates confirm + emits `onChange`.
   * Uses a button (not a nested `<form>`) so it can live inside Payload's edit form.
   */
  function onApply(): void {
    if (!enabled) {
      onChange({ enabled: false, password: '' })
      setError(null)
      return
    }
    if (password.length === 0) {
      setError('Enter a password to lock this document.')
      return
    }
    if (password !== confirm) {
      setError('Password confirmation does not match.')
      return
    }
    onChange({ enabled: true, password })
    setError(null)
    setPassword('')
    setConfirm('')
  }

  return (
    <div
      className={className}
      data-document-password-admin=""
      style={{ display: 'grid', gap: '0.65rem', maxWidth: '22rem' }}
    >
      <label style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
        <input
          type="checkbox"
          checked={enabled}
          onChange={(e) =>
            onChange({ enabled: e.target.checked, password: '' })
          }
        />
        Password protect this document
      </label>
      {enabled ? (
        <>
          <label htmlFor={passwordId} style={{ display: 'grid', gap: '0.25rem' }}>
            New password
            <input
              id={passwordId}
              type="password"
              autoComplete="new-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              style={{ padding: '0.4rem 0.5rem' }}
            />
          </label>
          <label htmlFor={confirmId} style={{ display: 'grid', gap: '0.25rem' }}>
            Confirm password
            <input
              id={confirmId}
              type="password"
              autoComplete="new-password"
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
              style={{ padding: '0.4rem 0.5rem' }}
            />
          </label>
        </>
      ) : null}
      {error !== null ? (
        <p role="alert" style={{ margin: 0, color: '#b42318' }}>
          {error}
        </p>
      ) : null}
      <button
        type="button"
        onClick={onApply}
        style={{ justifySelf: 'start', padding: '0.4rem 0.75rem' }}
      >
        Apply protection settings
      </button>
    </div>
  )
}

/**
 * Lock badge for list views / custom cells.
 *
 * @param props - Whether the document is protected.
 * @returns Badge element, or `null` when not protected.
 */
export function PasswordLockBadge(props: {
  enabled: boolean
  className?: string
}): ReactElement | null {
  if (!props.enabled) {
    return null
  }
  return (
    <span
      className={props.className}
      data-document-password-badge=""
      style={{
        display: 'inline-block',
        padding: '0.15rem 0.45rem',
        borderRadius: '3px',
        fontSize: '0.75rem',
        fontWeight: 600,
        background: '#fff4e5',
        color: '#8a4b08',
        border: '1px solid #f5d0a9',
      }}
    >
      Protected
    </span>
  )
}
