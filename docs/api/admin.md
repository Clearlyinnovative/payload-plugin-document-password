# Admin (`/admin`)

The plugin registers these on the injected `passwordProtection` fields. Hosts must run `payload generate:importmap` after install.

| Export | Role |
| --- | --- |
| `PasswordProtectionField` | Default group Field (enable + confirm password) |
| `PasswordLockCell` | List Cell → **Protected** badge |
| `PasswordProtectionAdmin` | Controlled form (used inside the Field) |
| `PasswordLockBadge` | Badge element for custom UIs |
| `PASSWORD_PROTECTION_FIELD_PATH` | Import-map path string for the Field |
| `PASSWORD_LOCK_CELL_PATH` | Import-map path string for the Cell |

Optional peer: `@payloadcms/ui` (for `useField` inside `PasswordProtectionField`).

Recipe: [Admin UI](/recipes/admin).
