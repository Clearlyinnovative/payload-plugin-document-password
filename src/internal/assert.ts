/**
 * Shared argument checks for public helpers.
 * Prefer throwing `TypeError` with a stable `Module.method: …` message.
 */

/**
 * Ensures `value` is a non-empty string.
 *
 * @param value - Candidate value.
 * @param label - Parameter name for the error message (e.g. `secret`).
 * @throws {TypeError} When value is missing or empty.
 */
export function assertNonEmptyString(
  value: unknown,
  label: string,
): asserts value is string {
  if (typeof value !== 'string' || value.length === 0) {
    throw new TypeError(`${label} must be a non-empty string`)
  }
}

/**
 * Ensures `value` is a finite number (optional integer constraint).
 *
 * @param value - Candidate value.
 * @param label - Parameter name for the error message.
 * @param options - Optional integer / positive constraints.
 * @throws {TypeError} When value is not a valid number.
 */
export function assertFiniteNumber(
  value: unknown,
  label: string,
  options: { integer?: boolean; positive?: boolean; nonNegative?: boolean } = {},
): asserts value is number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new TypeError(`${label} must be a finite number`)
  }
  if (options.integer === true && !Number.isInteger(value)) {
    throw new TypeError(`${label} must be an integer`)
  }
  if (options.positive === true && value <= 0) {
    throw new TypeError(`${label} must be a positive number`)
  }
  if (options.nonNegative === true && value < 0) {
    throw new TypeError(`${label} must be a non-negative number`)
  }
}

/**
 * Ensures `value` is a plain object (not null, not array).
 *
 * @param value - Candidate value.
 * @param label - Parameter name for the error message.
 * @throws {TypeError} When value is not a plain object.
 */
export function assertPlainObject(
  value: unknown,
  label: string,
): asserts value is Record<string, unknown> {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) {
    throw new TypeError(`${label} must be a plain object`)
  }
}

/**
 * Ensures `value` is an array of non-empty strings.
 *
 * @param value - Candidate value.
 * @param label - Parameter name for the error message.
 * @param options - When `nonEmpty` is true, the array itself must have length > 0.
 * @throws {TypeError} When value is not a valid string array.
 */
export function assertStringArray(
  value: unknown,
  label: string,
  options: { nonEmpty?: boolean } = {},
): asserts value is string[] {
  if (!Array.isArray(value)) {
    throw new TypeError(`${label} must be an array of strings`)
  }
  if (options.nonEmpty === true && value.length === 0) {
    throw new TypeError(`${label} must be a non-empty array`)
  }
  for (let i = 0; i < value.length; i += 1) {
    if (typeof value[i] !== 'string' || value[i]!.length === 0) {
      throw new TypeError(`${label}[${String(i)}] must be a non-empty string`)
    }
  }
}
