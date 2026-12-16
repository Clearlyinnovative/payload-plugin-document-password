/** Shape of a create-payload-app generated payload-types.ts (trimmed). */
export interface Config {
  auth: { users: UserAuthOperations }
  collections: {
    users: User
    pages: Page
    'payload-preferences': { id: number }
  }
  collectionsJoins: {}
  collectionsSelect: {
    users: Record<string, true>
    pages: Record<string, true>
    'payload-preferences': Record<string, true>
  }
  db: { defaultIDType: number }
  globals: {}
  globalsSelect: {}
  locale: null
  user: User & { collection: 'users' }
  jobs: { tasks: unknown; workflows: unknown }
}
export interface UserAuthOperations {
  forgotPassword: { email: string; password: string }
  login: { email: string; password: string }
  registerFirstUser: { email: string; password: string }
  unlock: { email: string; password: string }
}
export interface User { id: number; email: string; updatedAt: string; createdAt: string }
export interface Page {
  id: number
  title: string
  body?: string | null
  // Shape emitted by `payload generate:types` for a protected collection
  // (verified against a fresh create-payload-app, Payload 3.96).
  passwordProtection?: {
    enabled?: boolean | null
    hash?: string | null
    version?: number | null
    password?: string | null
  }
  passwordProtected?: boolean | null
  updatedAt: string
  createdAt: string
}
declare module 'payload' {
  export interface GeneratedTypes extends Config {}
}
