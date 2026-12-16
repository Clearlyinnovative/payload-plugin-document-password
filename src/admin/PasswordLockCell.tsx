'use client'

/**
 * Payload list Cell showing whether a document is password-protected.
 */
import type { ReactElement } from 'react'

import { PasswordLockBadge } from './PasswordProtectionAdmin.js'

/**
 * Props Payload passes into a custom Cell component.
 */
export type PasswordLockCellProps = {
  /** Cell value when the column is the `enabled` field. */
  cellData?: unknown
  /** Full row document. */
  rowData?: {
    passwordProtection?: {
      enabled?: boolean | null
    } | null
  } | null
}

/**
 * List-view badge for locked documents.
 *
 * @param props - Payload cell props.
 * @returns Badge, or null when unlocked.
 */
export function PasswordLockCell(props: PasswordLockCellProps): ReactElement | null {
  const fromRow = props.rowData?.passwordProtection?.enabled
  const enabled =
    typeof fromRow === 'boolean'
      ? fromRow
      : typeof props.cellData === 'boolean'
        ? props.cellData
        : false
  return <PasswordLockBadge enabled={enabled} />
}
