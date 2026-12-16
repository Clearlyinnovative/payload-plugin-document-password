# Client (`/client`)

Peer: `react` (optional).

| Export | Role |
| --- | --- |
| `UnlockForm` | Password form → POST unlock |
| `useDocumentUnlock` | React hook state machine |
| `createDocumentUnlockController` | Framework-agnostic controller |

## `UnlockForm` props

Extends unlock options:

| Prop | Notes |
| --- | --- |
| `collection` | Required |
| `id` | Required |
| `apiBase?` | API prefix if not `/api` |
| `onUnlocked?` | Callback after success |
| `submitLabel?` | Default `Unlock` |
| `placeholder?` | Default `Password` |
| `className?` | Form class |

## `useDocumentUnlock` / controller state

| Field | Meaning |
| --- | --- |
| `pending` | Request in flight |
| `error` | Last error message |
| `unlocked` | Success flag |
| `unlock(password)` | Trigger attempt |

Always call unlock endpoints with cookies included (`credentials: 'include'` in fetch).
