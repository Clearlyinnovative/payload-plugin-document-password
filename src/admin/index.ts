'use client'

/**
 * Admin UI components for document password protection.
 *
 * The plugin registers {@link PasswordProtectionField} on the
 * `passwordProtection` group automatically. Hosts regenerate the Payload
 * import map after installing (`payload generate:importmap`).
 */
export {
  PasswordLockBadge,
  PasswordProtectionAdmin,
  type PasswordProtectionAdminProps,
  type PasswordProtectionAdminValue,
} from './PasswordProtectionAdmin.js'
export {
  PasswordProtectionField,
  type PasswordProtectionFieldProps,
} from './PasswordProtectionField.js'
export {
  PasswordLockCell,
  type PasswordLockCellProps,
} from './PasswordLockCell.js'

/**
 * Component path string Payload resolves via the import map.
 * Used by {@link createPasswordProtectionFields}.
 */
export const PASSWORD_PROTECTION_FIELD_PATH =
  '@clearlyinnovative/payload-plugin-document-password/admin#PasswordProtectionField' as const

/**
 * List Cell path for the enabled checkbox column.
 */
export const PASSWORD_LOCK_CELL_PATH =
  '@clearlyinnovative/payload-plugin-document-password/admin#PasswordLockCell' as const
