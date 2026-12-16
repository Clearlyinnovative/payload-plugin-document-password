# Next.js (`/next`)

Does **not** import `next/headers` — pass `cookies()` from the caller.

| Export | Role |
| --- | --- |
| `withPasswordGateByID` | Gated `findByID` using Next cookies |
| `withPasswordGateFind` | Gated `find` (use it for slug lookups) |
| `cookieHeaderFromNext` | Serialize `cookies()` / `getAll()` to Cookie header |

```ts
import { withPasswordGateByID } from '@clearlyinnovative/payload-plugin-document-password/next'
import { cookies } from 'next/headers'

const doc = await withPasswordGateByID({
  payload,
  collection: 'pages',
  id,
  nextCookies: await cookies(),
})
```

Both wrappers take the same options as the [find helpers](/api/helpers): they decrypt `encryptFields` for unlocked or whitelisted visitors, default to the plugin-configured `whitelistUsers` and `cookiePrefix`, and accept an async `whitelistUsers`. A missing id throws Payload's `NotFound`; map only that to `notFound()`.

Guide: [Next.js & Local API](/guide/nextjs).
