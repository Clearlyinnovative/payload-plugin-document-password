import { describe, expect, it } from 'vitest'
import {
  hashPassword,
  isHashedSecret,
  verifyPassword,
} from '../../src/crypto/hash.js'

describe('hashPassword / verifyPassword / isHashedSecret', () => {
  it('hash is not plaintext and does not equal the password', async () => {
    const password = 'correct horse battery staple'
    const stored = await hashPassword(password)

    expect(stored).not.toBe(password)
    expect(stored.includes(password)).toBe(false)
    expect(isHashedSecret(stored)).toBe(true)
  })

  it('verify succeeds for the correct password', async () => {
    const password = 's3cret-pass'
    const stored = await hashPassword(password)

    await expect(verifyPassword(password, stored)).resolves.toBe(true)
  })

  it('verify fails for the wrong password', async () => {
    const stored = await hashPassword('right-password')

    await expect(verifyPassword('wrong-password', stored)).resolves.toBe(false)
  })

  it('verify fails for malformed stored hash without throwing', async () => {
    await expect(verifyPassword('any', '')).resolves.toBe(false)
    await expect(verifyPassword('any', 'not-a-hash')).resolves.toBe(false)
    await expect(verifyPassword('any', 'scrypt-v1$onlyone')).resolves.toBe(false)
    await expect(verifyPassword('any', 'scrypt-v1$$$')).resolves.toBe(false)
    await expect(
      verifyPassword('any', 'scrypt-v1$!!!notb64!!!$!!!notb64!!!'),
    ).resolves.toBe(false)
  })

  it('two hashes of the same password differ (random salt)', async () => {
    const password = 'same-password'
    const a = await hashPassword(password)
    const b = await hashPassword(password)

    expect(a).not.toBe(b)
    await expect(verifyPassword(password, a)).resolves.toBe(true)
    await expect(verifyPassword(password, b)).resolves.toBe(true)
  })

  it('isHashedSecret is true for produced hashes and false for plaintext', () => {
    expect(isHashedSecret('plaintext-secret')).toBe(false)
    expect(isHashedSecret('')).toBe(false)
    expect(isHashedSecret('bcrypt$something')).toBe(false)
  })

  it('isHashedSecret is true only for this module encoded format after hashing', async () => {
    const stored = await hashPassword('format-check')
    expect(isHashedSecret(stored)).toBe(true)
    expect(stored.startsWith('scrypt-v1$')).toBe(true)
  })
})
