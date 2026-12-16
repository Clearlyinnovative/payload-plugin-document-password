# Comparison matrix

The right-hand column lists weaknesses that simple password-protection approaches commonly have, as a checklist of what this plugin was designed to avoid. It is **not** a measurement of any specific plugin: the old `payload-plugin-password-protection@0.0.2` was not tested for this comparison, so check its own README and source for facts about it.

| Concern | This plugin | Common weakness in simple approaches |
| --- | --- | --- |
| Password at rest | Hashed (scrypt, versioned scheme) | Often plaintext or weak |
| Unlock cookie | Signed HMAC token with `collection`, `id`, `version`, `exp` | Often the plaintext password in a cookie |
| Auth bypass | No `Boolean(user)` bypass; whitelist is capability-based | Often any logged-in user saw locked content |
| Password change | Version bump invalidates old cookies | Cookies often stayed valid |
| Hash field | Field access denies public read of the hash | Hash/secret often exposed |
| Unlock abuse | Per-document rate limit + required Origin/CSRF allow-list | Often missing |
| Local API | Explicit gated helpers + doctor | Easy to leak via `overrideAccess: true` |
| Multi-instance | Redis rate limiter adapter | Usually single-process memory only |

Full threat model: [Security](/security/). Migration steps: [Migration](/migration).
