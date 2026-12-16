import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto'

/**
 * Versioned storage prefix for scrypt-derived password hashes.
 * Format: `scrypt-v1$<salt_b64>$<hash_b64>`
 */
export const HASH_SCHEME_PREFIX = 'scrypt-v1' as const

/** Salt length in bytes for scrypt. */
const SALT_BYTES = 16

/** Derived key length in bytes. */
const KEY_BYTES = 32

/**
 * scrypt cost parameters (N, r, p).
 * N=16384, r=8, p=1 matches common Node defaults and resists offline guessing.
 */
const SCRYPT_N = 16384
const SCRYPT_R = 8
const SCRYPT_P = 1

/**
 * Encoded secret pattern: scheme$salt_b64$hash_b64 (exactly three `$`-separated parts after scheme).
 */
const HASHED_SECRET_PATTERN =
  /^scrypt-v1\$([A-Za-z0-9+/]+={0,2})\$([A-Za-z0-9+/]+={0,2})$/

/**
 * Returns whether `value` matches this module's versioned encoded hash format.
 *
 * @param value - Candidate stored secret string.
 * @returns True only for `scrypt-v1$<salt_b64>$<hash_b64>`.
 */
export function isHashedSecret(value: string): boolean {
  if (typeof value !== 'string' || value.length === 0) {
    return false
  }
  const match = HASHED_SECRET_PATTERN.exec(value)
  if (!match) {
    return false
  }
  const saltB64 = match[1]
  const hashB64 = match[2]
  if (saltB64 === undefined || hashB64 === undefined) {
    return false
  }
  try {
    const salt = Buffer.from(saltB64, 'base64')
    const hash = Buffer.from(hashB64, 'base64')
    return salt.length === SALT_BYTES && hash.length === KEY_BYTES
  } catch {
    return false
  }
}

/**
 * Hashes a password with Node `crypto.scrypt` and a random salt.
 * Never returns or embeds the plaintext password.
 *
 * Stored format: `scrypt-v1$<salt_b64>$<hash_b64>`
 *
 * @param password - Plaintext password to hash.
 * @returns Encoded hash string suitable for durable storage.
 */
export async function hashPassword(password: string): Promise<string> {
  if (typeof password !== 'string') {
    throw new TypeError('password must be a string')
  }
  const salt = randomBytes(SALT_BYTES)
  const derived = await deriveKey(password, salt)
  return `${HASH_SCHEME_PREFIX}$${salt.toString('base64')}$${derived.toString('base64')}`
}

/**
 * Verifies a plaintext password against a stored encoded hash.
 * Uses a constant-time comparison when the stored value is well-formed.
 * Returns false for wrong passwords and for malformed/unsupported stored values;
 * does not throw for authentication failures.
 *
 * @param password - Candidate plaintext password.
 * @param storedHash - Value previously returned by {@link hashPassword}.
 * @returns True only when the password matches the stored hash.
 */
export async function verifyPassword(
  password: string,
  storedHash: string,
): Promise<boolean> {
  if (typeof password !== 'string' || typeof storedHash !== 'string') {
    return false
  }
  if (!isHashedSecret(storedHash)) {
    return false
  }

  const parts = storedHash.split('$')
  // scrypt-v1 / salt_b64 / hash_b64
  if (parts.length !== 3) {
    return false
  }
  const saltB64 = parts[1]
  const expectedB64 = parts[2]
  if (saltB64 === undefined || expectedB64 === undefined) {
    return false
  }

  let salt: Buffer
  let expected: Buffer
  try {
    salt = Buffer.from(saltB64, 'base64')
    expected = Buffer.from(expectedB64, 'base64')
  } catch {
    return false
  }

  if (salt.length !== SALT_BYTES || expected.length !== KEY_BYTES) {
    return false
  }

  try {
    const actual = await deriveKey(password, salt)
    if (actual.length !== expected.length) {
      return false
    }
    return timingSafeEqual(actual, expected)
  } catch {
    return false
  }
}

/**
 * Derives a fixed-length key from password and salt via scrypt.
 *
 * @param password - Plaintext password.
 * @param salt - Random salt bytes.
 * @returns Derived key buffer of {@link KEY_BYTES} length.
 */
async function deriveKey(password: string, salt: Buffer): Promise<Buffer> {
  // Use the callback form so scrypt options type-check under @types/node.
  return await new Promise<Buffer>((resolve, reject) => {
    scrypt(
      password,
      salt,
      KEY_BYTES,
      {
        N: SCRYPT_N,
        r: SCRYPT_R,
        p: SCRYPT_P,
        maxmem: 64 * 1024 * 1024,
      },
      (error, derivedKey) => {
        if (error) {
          reject(error)
          return
        }
        resolve(Buffer.from(derivedKey))
      },
    )
  })
}
