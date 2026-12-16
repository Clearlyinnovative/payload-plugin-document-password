/**
 * Next.js / RSC helpers that forward cookies into gated Local API loads.
 *
 * These wrappers do not import `next/headers` — pass `cookies()` (or any
 * `{ getAll() }` store) from the caller so the package stays optional-peer clean.
 */
import {
  findPasswordGated,
  findPasswordGatedByID,
  type FindPasswordGatedBaseArgs,
  type PasswordGatedPayload,
} from '../helpers/findPasswordGated.js'
import { assertPlainObject } from '../internal/assert.js'

/**
 * Minimal Next.js cookies() / request cookie bag.
 */
export type NextCookiesLike = {
  /** Some runtimes expose a Cookie header via toString(). */
  toString?: () => string
  /** App Router `cookies().getAll()`. */
  getAll?: () => Array<{ name: string; value: string }>
}

/**
 * Reads the Cookie header from Next.js `cookies()` or a Headers-like object.
 *
 * @param cookies - Next cookies store.
 * @returns Cookie header string (may be empty).
 */
export function cookieHeaderFromNext(cookies: NextCookiesLike): string {
  assertPlainObject(cookies, 'cookies')
  // Prefer getAll — Next `cookies()` RequestCookies toString is not a Cookie header.
  if (typeof cookies.getAll === 'function') {
    const all = cookies.getAll()
    if (all.length > 0) {
      return all.map((c) => `${c.name}=${c.value}`).join('; ')
    }
  }
  if (typeof cookies.toString === 'function') {
    const asString = cookies.toString()
    if (asString.length > 0 && asString.includes('=')) {
      return asString
    }
  }
  return ''
}

/**
 * Loads one gated document using cookies from a Next request/cookies() store.
 *
 * @param args - Payload, collection, id, plus Next cookies.
 * @returns Gated document or stub.
 */
export async function withPasswordGateByID(
  args: Omit<FindPasswordGatedBaseArgs, 'cookies'> & {
    id: string | number
    /** Next.js `cookies()` result or `{ getAll() }`. */
    nextCookies: NextCookiesLike
  },
): Promise<Record<string, unknown>> {
  assertPlainObject(args, 'withPasswordGateByID args')
  const cookies = cookieHeaderFromNext(args.nextCookies)
  return findPasswordGatedByID({
    payload: args.payload,
    collection: args.collection,
    id: args.id,
    ...(cookies.length > 0 ? { cookies } : {}),
    ...(args.cookiePrefix !== undefined ? { cookiePrefix: args.cookiePrefix } : {}),
    ...(args.user !== undefined ? { user: args.user } : {}),
    ...(args.whitelistUsers !== undefined
      ? { whitelistUsers: args.whitelistUsers }
      : {}),
    ...(args.depth !== undefined ? { depth: args.depth } : {}),
    ...(args.draft !== undefined ? { draft: args.draft } : {}),
  })
}

/**
 * Loads a gated list using Next cookies.
 *
 * @param args - Find args plus Next cookies.
 * @returns Find result with gated `docs`.
 */
export async function withPasswordGateFind(
  args: Omit<FindPasswordGatedBaseArgs, 'cookies'> & {
    nextCookies: NextCookiesLike
    where?: unknown
    limit?: number
  },
): Promise<{ docs: Record<string, unknown>[]; [k: string]: unknown }> {
  assertPlainObject(args, 'withPasswordGateFind args')
  const cookies = cookieHeaderFromNext(args.nextCookies)
  return findPasswordGated({
    payload: args.payload,
    collection: args.collection,
    ...(cookies.length > 0 ? { cookies } : {}),
    ...(args.cookiePrefix !== undefined ? { cookiePrefix: args.cookiePrefix } : {}),
    ...(args.user !== undefined ? { user: args.user } : {}),
    ...(args.whitelistUsers !== undefined
      ? { whitelistUsers: args.whitelistUsers }
      : {}),
    ...(args.depth !== undefined ? { depth: args.depth } : {}),
    ...(args.draft !== undefined ? { draft: args.draft } : {}),
    ...(args.where !== undefined ? { where: args.where } : {}),
    ...(args.limit !== undefined ? { limit: args.limit } : {}),
  })
}

export type { PasswordGatedPayload }
