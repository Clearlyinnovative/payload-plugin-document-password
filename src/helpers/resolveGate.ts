/**
 * Internal: resolves the gate policy for the loader helpers by merging
 * caller-passed values with the plugin's resolved options, and gates documents
 * (async-whitelist aware, nested populated docs included).
 */
import type { DocumentPasswordPluginOptions } from '../contract.js'
import {
  DEFAULT_COOKIE_PREFIX,
  defaultWhitelistUsers,
  gateDocumentTree,
  type WhitelistUsersArgs,
} from '../hooks/afterReadGate.js'
import { readResolvedOptions, type ResolvedDocumentPasswordOptions } from '../internal/resolvedOptions.js'

/** Whitelist predicate accepted by the helpers (sync or async). */
export type HelperWhitelistUsers = (args: WhitelistUsersArgs) => boolean | Promise<boolean>

/** Effective gate policy. */
export type EffectiveGatePolicy = {
  cookiePrefix: string
  whitelistUsers: HelperWhitelistUsers
  encryptFields: string[]
  /** Plugin publicFields (kept on stubs), when the plugin is installed. */
  publicFields?: readonly string[]
  /** Plugin per-collection required stub fields, when the plugin is installed. */
  requiredStubFields?: ResolvedDocumentPasswordOptions['requiredStubFields']
}

/**
 * Merges caller args with plugin-resolved options (caller wins).
 *
 * @param payload - Payload-like instance (may carry `config.custom`).
 * @param caller - Caller-passed overrides.
 * @returns Effective policy.
 */
export function resolveGatePolicy(
  payload: unknown,
  caller: {
    cookiePrefix?: string | undefined
    whitelistUsers?: HelperWhitelistUsers | undefined
    encryptFields?: string[] | undefined
  },
): EffectiveGatePolicy {
  const resolved = readResolvedOptions(payload)
  const configured = resolved?.whitelistUsers as
    | DocumentPasswordPluginOptions['whitelistUsers']
    | undefined
  return {
    cookiePrefix: caller.cookiePrefix ?? resolved?.cookiePrefix ?? DEFAULT_COOKIE_PREFIX,
    whitelistUsers: caller.whitelistUsers ?? (configured as HelperWhitelistUsers | undefined) ?? defaultWhitelistUsers,
    encryptFields: caller.encryptFields ?? (resolved?.encryptFields ? [...resolved.encryptFields] : []),
    // Same stub shape as the collection hook (public fields kept, honest shape).
    ...(resolved?.publicFields !== undefined ? { publicFields: resolved.publicFields } : {}),
    ...(resolved?.requiredStubFields !== undefined ? { requiredStubFields: resolved.requiredStubFields } : {}),
  }
}

/**
 * Gates one loaded document (and populated nested protected docs).
 * Fails closed when a whitelist returns anything but `true`.
 *
 * @param args - Doc, collection, secret, visitor and policy.
 * @returns Full sanitized (decrypted) doc, or a stub.
 */
export async function gateWithPolicy(args: {
  doc: Record<string, unknown> & { id: string | number }
  collection: string
  secret: string
  cookies?: string | undefined
  user?: unknown
  policy: EffectiveGatePolicy
}): Promise<Record<string, unknown>> {
  const { doc, collection, secret, cookies, user, policy } = args
  const allowed = (await policy.whitelistUsers({ user, doc, collection })) === true
  return gateDocumentTree({
    doc,
    collection,
    secret,
    cookieHeader: cookies ?? null,
    cookiePrefix: policy.cookiePrefix,
    user,
    // Pre-evaluated so async whitelists work with the sync gate (as the hook does).
    whitelistUsers: () => allowed,
    ...(policy.encryptFields.length > 0 ? { encryptFields: policy.encryptFields } : {}),
    ...(policy.publicFields !== undefined ? { publicFields: policy.publicFields } : {}),
    ...(policy.requiredStubFields !== undefined ? { requiredStubFields: policy.requiredStubFields } : {}),
  })
}
