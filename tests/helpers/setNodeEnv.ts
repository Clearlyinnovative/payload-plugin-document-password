/**
 * Assigns `process.env.NODE_ENV` under newer `@types/node` (readonly ProcessEnv).
 *
 * @param value - Node environment string, or undefined to clear.
 */
export function setNodeEnv(value: string | undefined): void {
  ;(process.env as Record<string, string | undefined>)['NODE_ENV'] = value
}
