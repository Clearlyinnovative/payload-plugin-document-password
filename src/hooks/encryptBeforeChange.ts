/**
 * beforeChange hook: encrypt configured fields when password protection is enabled.
 */

import { encryptDocumentFields } from '../crypto/fieldCrypto.js'

/**
 * Arguments for {@link createEncryptBeforeChangeHook}.
 */
export type EncryptBeforeChangeHookArgs = {
  /** Top-level field names to encrypt at rest. */
  encryptFields: string[]
  /** Fallback secret when req.payload.secret is missing. */
  configSecret?: string
}

/**
 * Builds a collection beforeChange hook that encrypts `encryptFields` when
 * `passwordProtection.enabled` is true. Leaves plaintext when protection is off.
 *
 * @param args - Field list and optional config secret.
 * @returns Payload-compatible beforeChange hook.
 */
export function createEncryptBeforeChangeHook(args: EncryptBeforeChangeHookArgs): (hookArgs: {
  data: Record<string, unknown>
  req?: { payload?: { secret?: string } }
  originalDoc?: Record<string, unknown>
}) => Record<string, unknown> {
  if (!Array.isArray(args.encryptFields)) {
    throw new TypeError('encryptFields must be an array of strings')
  }
  const { encryptFields, configSecret } = args

  /**
   * @param hookArgs - Incoming write data and request.
   * @returns Data with encrypted fields when locked.
   */
  return function encryptBeforeChange(hookArgs: {
    data: Record<string, unknown>
    req?: { payload?: { secret?: string } }
    originalDoc?: Record<string, unknown>
  }): Record<string, unknown> {
    const { data, req, originalDoc } = hookArgs
    const secret =
      (typeof req?.payload?.secret === 'string' && req.payload.secret.length > 0
        ? req.payload.secret
        : undefined) ??
      (typeof configSecret === 'string' && configSecret.length > 0 ? configSecret : '')
    if (secret.length === 0 || encryptFields.length === 0) {
      return data
    }

    const pp = data['passwordProtection']
    const enabledFromData =
      pp !== null &&
      typeof pp === 'object' &&
      !Array.isArray(pp) &&
      (pp as Record<string, unknown>)['enabled'] === true
    const priorPp = originalDoc?.['passwordProtection']
    const enabledFromPrior =
      priorPp !== null &&
      typeof priorPp === 'object' &&
      !Array.isArray(priorPp) &&
      (priorPp as Record<string, unknown>)['enabled'] === true
    const enabled = enabledFromData || (pp === undefined && enabledFromPrior)

    if (!enabled) {
      return data
    }

    return encryptDocumentFields(data, encryptFields, secret)
  }
}
