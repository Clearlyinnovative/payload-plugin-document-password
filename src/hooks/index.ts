/**
 * Hook exports for document password protection.
 */
export {
  DEFAULT_COOKIE_PREFIX,
  defaultWhitelistUsers,
  gateDocumentAfterRead,
  gateDocumentsAfterRead,
  gateDocumentTree,
  hasValidUnlock,
  type GateDocumentAfterReadArgs,
  type HasValidUnlockArgs,
  type WhitelistUsersArgs,
} from './afterReadGate.js'
export {
  createBeforeOperationGateHook,
  forcePasswordProtectionSelect,
  markResponsePrivate,
  stripPasswordProtectionIfNotSelected,
  STRIP_PASSWORD_PROTECTION_CONTEXT,
  type BeforeOperationGateArgs,
} from './beforeOperationGate.js'
export {
  createWhitelistUsers,
  isPrivilegedUnlockUser,
} from './whitelist.js'
export {
  createEncryptBeforeChangeHook,
  type EncryptBeforeChangeHookArgs,
} from './encryptBeforeChange.js'
export {
  disallowedQueryMessage,
  isPublicQueryPath,
} from '../internal/queryPolicy.js'
