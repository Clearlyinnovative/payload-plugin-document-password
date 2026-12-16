/**
 * Resolved plugin options, stored on the sanitized Payload config so code that
 * only has a `payload` instance (the gated loader helpers, Next.js helpers) can
 * apply the same policy as the collection hooks: decryption of `encryptFields`,
 * the configured `whitelistUsers`, the cookie prefix and `publicFields`.
 *
 * The plugin writes it to `config.custom[DOCUMENT_PASSWORD_CONFIG_KEY]`.
 */
import type { DocumentPasswordPluginOptions } from '../contract.js'

/** Key under `config.custom` where the plugin stores its resolved options. */
export const DOCUMENT_PASSWORD_CONFIG_KEY = 'documentPasswordPlugin' as const

/** A field a locked stub must include, with the minimal GraphQL-valid empty value. */
export type StubField = { name: string; empty: '' | never[] }

/** Options resolved at plugin init (defaults applied). */
export type ResolvedDocumentPasswordOptions = {
  /** Protected collection slugs. */
  collections: readonly string[]
  /** Unlock cookie prefix (default `payload-pp`). */
  cookiePrefix: string
  /** Field names encrypted at rest. */
  encryptFields: readonly string[]
  /** Field names unprivileged readers may filter/sort on and see on stubs. */
  publicFields: readonly string[]
  /**
   * Per protected collection: top-level fields a locked stub must carry as empty
   * values so GraphQL non-null types still resolve (required text fields as `''`,
   * required arrays/blocks as `[]`).
   */
  requiredStubFields: Readonly<Record<string, readonly StubField[]>>
  /** Raw `config.secret` (used to derive the field-encryption key). */
  configSecret: string | undefined
  /** Configured whitelist predicate, if any (else the default policy applies). */
  whitelistUsers: DocumentPasswordPluginOptions['whitelistUsers'] | undefined
}

/**
 * Reads the plugin's resolved options from a Payload instance or config.
 *
 * @param source - A Payload instance (`{ config }`) or a sanitized config.
 * @returns The resolved options, or undefined when the plugin is not installed.
 */
export function readResolvedOptions(source: unknown): ResolvedDocumentPasswordOptions | undefined {
  if (source === null || typeof source !== 'object') return undefined
  const s = source as { config?: unknown; custom?: unknown }
  const config = (s.config !== undefined && typeof s.config === 'object' ? s.config : s) as { custom?: unknown }
  const custom = config.custom
  if (custom === null || typeof custom !== 'object') return undefined
  const value = (custom as Record<string, unknown>)[DOCUMENT_PASSWORD_CONFIG_KEY]
  return value !== null && typeof value === 'object' ? (value as ResolvedDocumentPasswordOptions) : undefined
}
