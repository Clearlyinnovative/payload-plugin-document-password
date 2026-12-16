# Admin UI

## Why

Editors need a clear lock control (enable + confirm password), not only raw Payload fields. The plugin registers that UI on the `passwordProtection` group automatically.

You only need this page to **customize**, add a list badge elsewhere, or **opt out**.

## Default (no wiring)

After install, regenerate the Payload import map so the admin can resolve the package components:

```bash
npx payload generate:importmap
```

Then open a document in admin — you get the document password panel (checkbox, new password, confirm, apply), then **Save** the document. Payload hides most columns by default when a collection has several fields, so the badge is not visible until you open the list view's **Columns** control and enable **Password Protection > Enabled**. That column renders the **Protected** badge (`passwordProtection.enabled` Cell).

The password inputs in the panel carry accessible labels.

**Custom `whitelistUsers`.** A custom function replaces the default whitelist, so an admin it does not cover sees locked stubs in the panel and cannot turn protection off with a plain save. Wrap your predicate in `createWhitelistUsers` (see [Configuration](/guide/configuration#whitelist-semantics)).

![Document password admin panel](/screenshots/admin-password-panel.png)

![Full edit view with Document password panel](/screenshots/admin-edit-page.png)

## Customize / replace

The stock panel is `PasswordProtectionField` from `@clearlyinnovative/payload-plugin-document-password/admin`. To replace it, override the group’s `admin.components.Field` in your collection after the plugin runs, or fork the controlled `PasswordProtectionAdmin` into your own Field.

## Opt out

If you want Payload’s stock group fields instead, after the plugin runs, find the `passwordProtection` group on each opted-in collection and delete `admin.components` (Field / Cell). There is no `adminUI: false` option yet.

## Standalone helpers

| Export | When to use |
| --- | --- |
| `PasswordProtectionAdmin` | Embed the same form outside Payload fields |
| `PasswordLockBadge` | Custom list / dashboard cells |
| `PasswordProtectionField` | Default Payload Field (already registered) |
| `PasswordLockCell` | Default list Cell (already registered) |

See [API → Admin](/api/admin).
