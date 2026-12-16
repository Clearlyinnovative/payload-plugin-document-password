# Share links API

| Export | Role |
| --- | --- |
| `createShareLink(args)` | Mint a redeem URL with signed `token` query param |
| `verifyShareToken(token, secret, expected)` | `true` when token matches binding + version + exp |

### `createShareLink` args

| Arg | Notes |
| --- | --- |
| `collection` | Slug |
| `id` | Document id string |
| `version` | Password version |
| `secret` | The runtime secret: pass `req.payload.secret`, **not** `config.secret` |
| `ttlSeconds` | Link lifetime in seconds. Required; a positive **integer** of at most 30 days (2592000, `MAX_TOKEN_TTL_SECONDS`), otherwise it throws. Validate any value you accept from a request before passing it. Use your `shareLinkExpiration` convention, e.g. `3600` |
| `redeemUrl` | Base redeem path or absolute URL |
| `nowSeconds?` | Optional clock for tests |

Plugin option `shareLinkExpiration` is **not** applied automatically; it is a mint-side convention only (validated at init as a positive integer of at most 2592000).

Redeem (`GET /:id/share/redeem`) does not check `Origin`: it is a capability link opened by navigation, and the token is the credential.

Share tokens are purpose-bound (`typ: 'share'`): they only redeem at the share endpoint and cannot be used as unlock cookies. Redeeming sets an unlock cookie whose `Max-Age` is exactly the remaining lifetime of the link, so the cookie never outlives the link. Only mint links for callers who pass `isPrivilegedUnlockUser({ user: req.user })`.

### `verifyShareToken`

Third argument is `{ collection, id, version }` — must match the document’s current password version.

Recipe: [Share links](/recipes/share-links).
