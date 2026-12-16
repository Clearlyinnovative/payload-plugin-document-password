import { hashPassword } from '../crypto/hash.js'
import type { DocumentPasswordPluginOptions } from '../contract.js'
import { DOCUMENT_PASSWORD_INTERNAL_CONTEXT } from '../endpoints/payloadHandlers.js'
import { isPrivilegedUnlockUser } from '../hooks/whitelist.js'

/**
 * Existing stored password-protection values used by {@link applyPasswordWrite}.
 */
export type PasswordWriteExisting = {
  /** Current encoded hash, or null when unset. */
  hash: string | null
  /** Current password version (monotonic). */
  version: number
  /** Whether protection is currently enabled. */
  enabled?: boolean
}

/**
 * Arguments for applying a password write without Payload runtime.
 */
export type ApplyPasswordWriteArgs = {
  /** Prior stored protection state. */
  existing: PasswordWriteExisting
  /**
   * Incoming password write.
   * - non-empty string: hash, bump version, enable (unless `enabled` overrides)
   * - `""` or `null`: clear hash, set enabled false, bump version
   * - `undefined`: leave hash/version unchanged
   */
  password: string | null | undefined
  /** Optional explicit enabled flag when not clearing. */
  enabled?: boolean
}

/**
 * Result of applying a password write.
 */
export type PasswordWriteResult = {
  /** Encoded hash after the write, or null when cleared/unset. */
  hash: string | null
  /** Version after the write (bumped on set/clear). */
  version: number
  /** Whether protection is enabled after the write. */
  enabled: boolean
}

/**
 * Minimal structural Field shape compatible with Payload field configs.
 * Local interfaces avoid a hard dependency on the optional `payload` peer.
 */
export type FieldAccessArgs = Record<string, unknown>

/**
 * Field-level access control functions.
 */
export type FieldAccess = {
  /** Read access; hash field must always deny. */
  read?: (args: FieldAccessArgs) => boolean | Promise<boolean>
  /** Create access. */
  create?: (args: FieldAccessArgs) => boolean | Promise<boolean>
  /** Update access. */
  update?: (args: FieldAccessArgs) => boolean | Promise<boolean>
}

/**
 * beforeChange hook args for the virtual password field (structural).
 */
export type PasswordBeforeChangeArgs = {
  /** Incoming password value from the write. */
  value: unknown
  /** Sibling data within the passwordProtection group (mutated in place). */
  siblingData: Record<string, unknown>
  /** Prior sibling data when updating an existing document. */
  previousSiblingData?: Record<string, unknown>
}

/**
 * Structural Payload-like field definition used by this plugin.
 */
export type PluginField = {
  /** Field name. */
  name: string
  /** Payload field type string. */
  type: string
  /** Nested fields for group types. */
  fields?: PluginField[]
  /** Default value. */
  defaultValue?: boolean | number | string | null
  /** Access control. */
  access?: FieldAccess
  /** Virtual fields are not persisted as-is. */
  virtual?: boolean
  /** Admin UI hints (including group-level `description` and custom components). */
  admin?: {
    hidden?: boolean
    readOnly?: boolean
    description?: string
    disableListColumn?: boolean
    components?: {
      Field?: string
      Cell?: string
    }
  }
  /** Field hooks. */
  hooks?: {
    beforeChange?: Array<
      (args: PasswordBeforeChangeArgs) => unknown | Promise<unknown>
    >
    beforeValidate?: Array<
      (args: PasswordBeforeValidateArgs) => unknown | Promise<unknown>
    >
    afterRead?: Array<
      (args: { siblingData?: Record<string, unknown>; value?: unknown }) => unknown
    >
  }
}

/**
 * Always denies read access to the stored hash field.
 * Use as `access.read` so the hash is never exposed via field access.
 *
 * @returns Always `false`.
 */
export function canReadHashField(): boolean {
  return false
}

/**
 * Applies a password write to stored protection state.
 *
 * Policy:
 * - non-empty `password`: hash via {@link hashPassword}, bump version, enable
 * - `password` `""` or `null`: clear hash, set enabled false, bump version
 * - `password` `undefined`: leave hash and version unchanged
 *
 * @param args - Existing state plus optional password/enabled write.
 * @returns Updated `{ hash, version, enabled }` (never includes plaintext).
 */
export async function applyPasswordWrite(
  args: ApplyPasswordWriteArgs,
): Promise<PasswordWriteResult> {
  const { existing, password } = args
  const priorEnabled = existing.enabled ?? false

  if (password === undefined) {
    const enabled =
      args.enabled !== undefined ? args.enabled : priorEnabled
    return {
      hash: existing.hash,
      version: existing.version,
      enabled,
    }
  }

  // Clear policy: empty string or null removes the secret and disables protection.
  if (password === null || password === '') {
    return {
      hash: null,
      version: existing.version + 1,
      enabled: false,
    }
  }

  const hashed = await hashPassword(password)
  const enabled = args.enabled !== undefined ? args.enabled : true
  return {
    hash: hashed,
    version: existing.version + 1,
    enabled,
  }
}

/**
 * Whitelist predicate used to decide whether an `enabled: false` write may
 * disable protection. Mirrors `documentPasswordPlugin({ whitelistUsers })`.
 */
export type PasswordWriteWhitelist = NonNullable<DocumentPasswordPluginOptions['whitelistUsers']>

/**
 * Options for {@link createPasswordProtectionFields}.
 */
export type CreatePasswordProtectionFieldsOptions = {
  /**
   * Same predicate as the plugin `whitelistUsers` option. Only whitelisted
   * users may disable protection with `enabled: false` alone. Defaults to
   * {@link isPrivilegedUnlockUser}.
   */
  whitelistUsers?: PasswordWriteWhitelist
}

/**
 * Structural args of the field-level beforeValidate hook for `password`.
 */
export type PasswordBeforeValidateArgs = {
  /** Incoming password value (undefined when the key was not sent). */
  value: unknown
  /** The `passwordProtection` group data (mutated in place). */
  siblingData: Record<string, unknown>
  /** Prior group doc supplied by Payload (may be a redacted stub). */
  previousSiblingDoc?: Record<string, unknown>
  /** Prior document supplied by Payload (may be a redacted stub). */
  originalDoc?: Record<string, unknown>
  /** Collection config (only `slug` is used). */
  collection?: { slug?: string } | null
  /** Request context (server-only; carries the internal-context marker). */
  context?: Record<string, unknown>
  /** Request (user, payload, translation). */
  req?: {
    user?: unknown
    payloadAPI?: unknown
    context?: Record<string, unknown>
    payload?: { db?: { findOne?: (args: Record<string, unknown>) => Promise<unknown> } }
    t?: unknown
  }
}

/**
 * Reads the stored protection state straight from the database adapter so a
 * redacted `originalDoc` (afterRead gate stub) cannot hide the real hash.
 */
async function loadStoredState(
  args: PasswordBeforeValidateArgs,
): Promise<{ doc: Record<string, unknown>; pp: Record<string, unknown> }> {
  const { originalDoc, collection, req, previousSiblingDoc } = args
  const id = originalDoc?.['id']
  const slug = collection?.slug
  const findOne = req?.payload?.db?.findOne
  if (id !== undefined && id !== null && typeof slug === 'string' && typeof findOne === 'function') {
    try {
      const raw = await findOne.call(req?.payload?.db, {
        collection: slug,
        where: { id: { equals: id } },
        req,
      })
      if (raw !== null && typeof raw === 'object') {
        const doc = raw as Record<string, unknown>
        const pp = doc['passwordProtection']
        return {
          doc,
          pp: pp !== null && typeof pp === 'object' ? (pp as Record<string, unknown>) : {},
        }
      }
    } catch {
      // fall through to the hook-supplied copies
    }
  }
  const fallback =
    previousSiblingDoc ??
    (originalDoc?.['passwordProtection'] as Record<string, unknown> | undefined) ??
    {}
  return { doc: originalDoc ?? {}, pp: fallback }
}

/**
 * Builds the beforeValidate hook that makes protection writes server-controlled.
 *
 * - `hash` and `version` sent by the client (top level, nested, admin form)
 *   are discarded; they are recomputed from the stored values.
 * - Only an explicit `password` key changes the secret: a non-empty string
 *   sets+enables+bumps the version; `''`/`null` clears+disables+bumps.
 * - `enabled: true` without a stored hash or password throws a 400
 *   ValidationError. `enabled: false` alone is honoured only for whitelisted
 *   users (the admin form sends it when it was fed a locked stub).
 *
 * @param options - Optional whitelist predicate.
 * @returns Payload field `beforeValidate` hook.
 */
function createPasswordWriteHook(
  options: CreatePasswordProtectionFieldsOptions,
): (args: PasswordBeforeValidateArgs) => Promise<undefined> {
  return async function passwordBeforeValidate(args) {
    const { value, siblingData, req } = args
    const stored = await loadStoredState(args)

    // M-2: setting or clearing the secret is a privileged write. Trusted
    // server code (Local API without a user, or the plugin's internal
    // context) is allowed; everyone else must be whitelisted.
    if (value !== undefined) {
      const internal =
        args.context?.[DOCUMENT_PASSWORD_INTERNAL_CONTEXT] === true ||
        req?.context?.[DOCUMENT_PASSWORD_INTERNAL_CONTEXT] === true
      const trustedServer =
        req?.payloadAPI === 'local' && (req.user === undefined || req.user === null)
      if (!internal && !trustedServer) {
        const allowed =
          options.whitelistUsers !== undefined
            ? await options.whitelistUsers({
                user: req?.user,
                doc: stored.doc,
                collection: args.collection?.slug ?? '',
              })
            : isPrivilegedUnlockUser({ user: req?.user, doc: stored.doc })
        if (allowed !== true) {
          const { Forbidden } = await import('payload')
          throw new Forbidden(req?.t as never)
        }
      }
    }
    const priorHash =
      typeof stored.pp['hash'] === 'string' && stored.pp['hash'].length > 0
        ? stored.pp['hash']
        : null
    const rawVersion = stored.pp['version']
    const priorVersion =
      typeof rawVersion === 'number' && Number.isFinite(rawVersion) && rawVersion >= 0
        ? rawVersion
        : 0
    const priorEnabled = stored.pp['enabled'] === true

    const enabledRequested =
      typeof siblingData['enabled'] === 'boolean' ? siblingData['enabled'] : undefined

    let hash: string | null = priorHash
    let version = priorVersion
    let enabled = priorEnabled

    if (typeof value === 'string' && value.length > 0) {
      const next = await applyPasswordWrite({
        existing: { hash: priorHash, version: priorVersion, enabled: priorEnabled },
        password: value,
      })
      hash = next.hash
      version = next.version
      enabled = true
    } else if (value === null || value === '') {
      hash = null
      version = priorVersion + 1
      enabled = false
    } else if (enabledRequested === true) {
      if (priorHash === null) {
        const { ValidationError } = await import('payload')
        throw new ValidationError(
          {
            errors: [
              {
                message: 'A password is required to enable password protection.',
                path: 'passwordProtection.password',
              },
            ],
          } as never,
          req?.t as never,
        )
      }
      enabled = true
    } else if (enabledRequested === false && priorEnabled) {
      const whitelisted =
        options.whitelistUsers !== undefined
          ? await options.whitelistUsers({
              user: req?.user,
              doc: stored.doc,
              collection: args.collection?.slug ?? '',
            })
          : isPrivilegedUnlockUser({ user: req?.user, doc: stored.doc })
      if (whitelisted === true) {
        enabled = false
        version = priorVersion + 1
      }
    }

    siblingData['hash'] = hash
    siblingData['version'] = version
    siblingData['enabled'] = enabled
    // Plaintext never reaches the database.
    delete siblingData['password']
    return undefined
  }
}

/**
 * beforeChange hook for the virtual write-only password field. The real work
 * happens in beforeValidate (so collection hooks such as field encryption see
 * the final state); this only guarantees plaintext is never persisted.
 *
 * @returns Always `null`.
 */
function passwordBeforeChange(): null {
  return null
}

/**
 * Builds Payload-compatible field configs for per-document password protection.
 *
 * Group shape:
 * - `enabled` boolean
 * - `hash` string|null with `access.read` always false
 * - `version` number (default 0)
 * - virtual write-only `password` that hashes on beforeChange
 *
 * Also adds a read-only virtual `passwordProtected` checkbox so GraphQL can
 * select it (true on locked stubs, false on full documents).
 *
 * @param options - Optional `whitelistUsers` predicate (same as plugin option).
 * @returns Field array suitable for spreading into a collection `fields` list.
 */
export function createPasswordProtectionFields(
  options: CreatePasswordProtectionFieldsOptions = {},
): PluginField[] {
  return [
    {
      name: 'passwordProtection',
      type: 'group',
      admin: {
        description:
          'Lock this document for public readers. Editors with admin/update rights still see it. Use the UnlockForm / unlock endpoint for visitors.',
        components: {
          Field:
            '@clearlyinnovative/payload-plugin-document-password/admin#PasswordProtectionField',
        },
      },
      fields: [
        {
          name: 'enabled',
          type: 'checkbox',
          defaultValue: false,
          admin: {
            // Shown via PasswordProtectionField; Cell badge in list views.
            components: {
              Cell:
                '@clearlyinnovative/payload-plugin-document-password/admin#PasswordLockCell',
            },
          },
        },
        {
          name: 'hash',
          type: 'text',
          defaultValue: null,
          access: {
            read: () => canReadHashField(),
            // Server-controlled: derived in the password beforeValidate hook.
            create: () => false,
            update: () => false,
          },
          admin: {
            hidden: true,
            readOnly: true,
            disableListColumn: true,
          },
        },
        {
          name: 'version',
          type: 'number',
          defaultValue: 0,
          access: {
            // Server-controlled: derived in the password beforeValidate hook.
            create: () => false,
            update: () => false,
          },
          admin: {
            hidden: true,
            readOnly: true,
            disableListColumn: true,
          },
        },
        {
          name: 'password',
          type: 'text',
          virtual: true,
          admin: {
            // Edited via PasswordProtectionField (confirm + apply).
            hidden: true,
            disableListColumn: true,
          },
          hooks: {
            beforeValidate: [createPasswordWriteHook(options)],
            beforeChange: [passwordBeforeChange],
          },
        },
      ],
    },
    {
      name: 'passwordProtected',
      type: 'checkbox',
      virtual: true,
      admin: {
        hidden: true,
        readOnly: true,
        disableListColumn: true,
      },
      hooks: {
        // The afterRead gate sets `true` on stubs afterwards; full documents are false.
        afterRead: [
          ({ siblingData }) => siblingData?.['passwordProtected'] === true,
        ],
      },
    },
  ]
}
