'use client'

/**
 * Payload admin Field for the `passwordProtection` group.
 * Wired by the plugin via `admin.components.Field` — no host import-map hand-wiring.
 */
import { useField } from '@payloadcms/ui'
import type { ReactElement } from 'react'

import {
  PasswordProtectionAdmin,
  type PasswordProtectionAdminValue,
} from './PasswordProtectionAdmin.js'

/**
 * Props Payload passes into a custom group Field component.
 */
export type PasswordProtectionFieldProps = {
  /** Field path, e.g. `passwordProtection`. */
  path?: string
}

/**
 * Renders {@link PasswordProtectionAdmin} bound to Payload form state.
 *
 * @param props - Payload field props (uses `path`).
 * @returns Admin field element.
 */
export function PasswordProtectionField(
  props: PasswordProtectionFieldProps,
): ReactElement {
  const path = typeof props.path === 'string' && props.path.length > 0
    ? props.path
    : 'passwordProtection'

  const { value: enabled, setValue: setEnabled } = useField<boolean>({
    path: `${path}.enabled`,
  })
  const { setValue: setPassword } = useField<string | null>({
    path: `${path}.password`,
  })

  /**
   * Writes enable + optional password into the Payload form.
   *
   * @param next - Values from {@link PasswordProtectionAdmin}.
   */
  function onChange(next: PasswordProtectionAdminValue): void {
    setEnabled(next.enabled)
    if (!next.enabled) {
      // Empty string clears the stored password via beforeChange.
      setPassword('')
      return
    }
    if (next.password.length > 0) {
      setPassword(next.password)
    }
  }

  return (
    <div
      className="document-password-field"
      style={{
        display: 'grid',
        gap: '0.75rem',
        padding: '1rem',
        border: '1px solid var(--theme-elevation-150, #d9dee7)',
        borderRadius: '4px',
        background: 'var(--theme-elevation-50, #f7f8fa)',
      }}
    >
      <div style={{ fontWeight: 600 }}>Document password</div>
      <p style={{ margin: 0, fontSize: '0.875rem', opacity: 0.85 }}>
        Lock this document for public readers. Leave the password blank when saving
        to keep the current password. Confirm is required when setting a new one.
      </p>
      <PasswordProtectionAdmin
        enabled={Boolean(enabled)}
        onChange={onChange}
        className="document-password-admin-form"
      />
    </div>
  )
}
