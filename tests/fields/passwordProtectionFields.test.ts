import { describe, expect, it } from 'vitest'
import { isHashedSecret, verifyPassword } from '../../src/crypto/hash.js'
import {
  applyPasswordWrite,
  canReadHashField,
  createPasswordProtectionFields,
} from '../../src/fields/passwordProtectionFields.js'

describe('applyPasswordWrite', () => {
  it('setting a password hashes it and does not keep plaintext', async () => {
    const password = 'correct-horse-battery'
    const result = await applyPasswordWrite({
      existing: { hash: null, version: 0, enabled: false },
      password,
    })

    expect(result.hash).not.toBeNull()
    expect(result.hash).not.toBe(password)
    expect(result.hash?.includes(password)).toBe(false)
    expect(isHashedSecret(result.hash as string)).toBe(true)
    await expect(verifyPassword(password, result.hash as string)).resolves.toBe(true)
    expect(result.enabled).toBe(true)
  })

  it('version bumps on password change', async () => {
    const first = await applyPasswordWrite({
      existing: { hash: null, version: 0 },
      password: 'first-secret',
    })
    expect(first.version).toBe(1)

    const second = await applyPasswordWrite({
      existing: { hash: first.hash, version: first.version, enabled: true },
      password: 'second-secret',
    })
    expect(second.version).toBe(2)
    expect(second.hash).not.toBe(first.hash)
  })

  it('undefined password leaves hash unchanged and does not bump version', async () => {
    const existingHash = 'scrypt-v1$keep$me'
    const result = await applyPasswordWrite({
      existing: { hash: existingHash, version: 3, enabled: true },
      password: undefined,
    })

    expect(result.hash).toBe(existingHash)
    expect(result.version).toBe(3)
    expect(result.enabled).toBe(true)
  })

  it('password "" clears hash, sets enabled false, and bumps version', async () => {
    const result = await applyPasswordWrite({
      existing: { hash: 'scrypt-v1$salt$hash', version: 4, enabled: true },
      password: '',
    })

    expect(result.hash).toBeNull()
    expect(result.enabled).toBe(false)
    expect(result.version).toBe(5)
  })

  it('password null clears hash, sets enabled false, and bumps version', async () => {
    const result = await applyPasswordWrite({
      existing: { hash: 'scrypt-v1$salt$hash', version: 1, enabled: true },
      password: null,
    })

    expect(result.hash).toBeNull()
    expect(result.enabled).toBe(false)
    expect(result.version).toBe(2)
  })
})

describe('canReadHashField', () => {
  it('returns false', () => {
    expect(canReadHashField()).toBe(false)
  })
})

describe('createPasswordProtectionFields', () => {
  it('includes hash access.read that returns false', () => {
    const fields = createPasswordProtectionFields()
    const group = fields.find((field) => field.name === 'passwordProtection')
    expect(group).toBeDefined()
    expect(group?.type).toBe('group')
    expect(Array.isArray(group?.fields)).toBe(true)

    const hashField = group?.fields?.find((field) => field.name === 'hash')
    expect(hashField).toBeDefined()
    expect(typeof hashField?.access?.read).toBe('function')
    expect(hashField?.access?.read?.({} as never)).toBe(false)
  })

  it('defines enabled, hash, version, and virtual password fields', () => {
    const fields = createPasswordProtectionFields()
    const group = fields.find((field) => field.name === 'passwordProtection')
    const names = group?.fields?.map((field) => field.name) ?? []

    expect(names).toContain('enabled')
    expect(names).toContain('hash')
    expect(names).toContain('version')
    expect(names).toContain('password')

    const versionField = group?.fields?.find((field) => field.name === 'version')
    expect(versionField?.defaultValue).toBe(0)

    const passwordField = group?.fields?.find((field) => field.name === 'password')
    expect(passwordField?.virtual).toBe(true)
    expect(passwordField?.hooks?.beforeChange?.length).toBeGreaterThan(0)
  })

  it('registers admin Field and list Cell component paths', () => {
    const fields = createPasswordProtectionFields()
    const group = fields.find((field) => field.name === 'passwordProtection')
    expect(group?.admin?.components?.Field).toBe(
      '@clearlyinnovative/payload-plugin-document-password/admin#PasswordProtectionField',
    )
    const enabled = group?.fields?.find((field) => field.name === 'enabled')
    expect(enabled?.admin?.components?.Cell).toBe(
      '@clearlyinnovative/payload-plugin-document-password/admin#PasswordLockCell',
    )
  })
})

describe('password write hook (beforeValidate)', () => {
  const group = createPasswordProtectionFields().find((f) => f.name === 'passwordProtection')
  const hook = group?.fields?.find((f) => f.name === 'password')?.hooks?.beforeValidate?.[0]
  const stored = { hash: 'scrypt-v1$x', version: 4, enabled: true }

  it('ignores client hash/version and bumps from stored version on set', async () => {
    const siblingData: Record<string, unknown> = { hash: 'evil', version: 0, enabled: true }
    await hook?.({ value: 'new-password-1', siblingData, previousSiblingDoc: stored, req: { payloadAPI: 'local' } })
    expect(siblingData['version']).toBe(5)
    expect(String(siblingData['hash'])).toMatch(/^scrypt-v1\$/)
    expect(siblingData['password']).toBeUndefined()
  })

  it('keeps stored hash/version when no password intent', async () => {
    const siblingData: Record<string, unknown> = { hash: 'evil', version: 0 }
    await hook?.({ value: undefined, siblingData, previousSiblingDoc: stored })
    expect(siblingData).toMatchObject({ hash: 'scrypt-v1$x', version: 4, enabled: true })
  })

  it('rejects enabled:true without hash or password', async () => {
    await expect(
      hook?.({ value: undefined, siblingData: { enabled: true }, previousSiblingDoc: {} }),
    ).rejects.toThrow()
  })

  it('ignores enabled:false from a non-privileged user, honours it for a privileged one', async () => {
    const a: Record<string, unknown> = { enabled: false }
    await hook?.({ value: undefined, siblingData: a, previousSiblingDoc: stored, req: { user: { id: 1 } } })
    expect(a['enabled']).toBe(true)
    const b: Record<string, unknown> = { enabled: false }
    await hook?.({
      value: undefined,
      siblingData: b,
      previousSiblingDoc: stored,
      req: { user: { id: 1, collection: 'users' } },
    })
    expect(b).toMatchObject({ enabled: false, version: 5 })
  })

  it('clears with empty string and null', async () => {
    for (const v of ['', null]) {
      const s: Record<string, unknown> = {}
      await hook?.({ value: v, siblingData: s, previousSiblingDoc: stored, req: { payloadAPI: 'local' } })
      expect(s).toMatchObject({ hash: null, enabled: false, version: 5 })
    }
  })

  it('M-2: password writes need a whitelisted user or trusted server code', async () => {
    for (const value of ['pw-12345', '', null]) {
      await expect(
        hook?.({ value, siblingData: {}, previousSiblingDoc: stored, req: { user: { id: 1 }, payloadAPI: 'rest' } }),
      ).rejects.toThrow()
      await expect(hook?.({ value, siblingData: {}, previousSiblingDoc: stored })).rejects.toThrow()
    }
    const ok: Record<string, unknown> = {}
    await hook?.({ value: 'pw-12345', siblingData: ok, previousSiblingDoc: stored, req: { user: { id: 1, collection: 'users' } } })
    expect(ok['version']).toBe(5)
    const ctx: Record<string, unknown> = {}
    await hook?.({
      value: 'pw-12345',
      siblingData: ctx,
      previousSiblingDoc: stored,
      context: { documentPasswordInternal: true },
    })
    expect(ctx['version']).toBe(5)
  })

  it('adds a virtual passwordProtected checkbox', () => {
    const f = createPasswordProtectionFields().find((x) => x.name === 'passwordProtected')
    expect(f).toMatchObject({ type: 'checkbox', virtual: true })
  })
})
