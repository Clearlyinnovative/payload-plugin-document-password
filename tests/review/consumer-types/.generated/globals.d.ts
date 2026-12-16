// Free variables doc fragments may assume (declared, not invented API).
declare const payload: import('payload').Payload
declare const id: string
declare const password: string
declare const request: Request
declare const token: string
declare const doc: { id: number | string; passwordProtection: { version: number } }
declare const router: { refresh(): void }
