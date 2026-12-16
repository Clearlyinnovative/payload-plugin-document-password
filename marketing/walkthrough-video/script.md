# Password-protect a single page in Payload CMS 3 (full walkthrough)

YouTube walkthrough of `@clearlyinnovative/payload-plugin-document-password` 0.1.2.
Generated from `video/scenes.mjs` by `video/build.mjs`: edit the scenes, not this file.

- Runtime: 6:34 at 1920x1080, 30 fps
- Narration: synthetic draft (macOS `say`, voice Samantha), 975 words. The voiceover lines below are ready for a human read; captions are burned in.
- Screenshots: `screenshots/` (real captures from a throwaway demo app). Code cards show real captured output from `evidence/`, shortened with "…".
- Before publishing: replace `[CONTACT-URL]`.

## YouTube

**Title:** Password-protect a single page in Payload CMS 3 (full walkthrough)

**Description:**

```
Lock one document in Payload CMS 3 without locking the whole collection. This walkthrough shows the admin panel, the visitor's lock screen, unlock cookies, editor access, share links, field encryption, public fields, drafts and versions, rate limiting, Next.js gated loaders and the security doctor.

Plugin: @clearlyinnovative/payload-plugin-document-password 0.1.2 (not yet published to npm).
Requires Node.js 20+ and Payload 3. Media and file URLs are not protected.
Narration is a synthetic voice.

Chapters
0:00 Intro
0:14 Developer setup
0:46 Locking a page
1:58 What visitors see
2:49 Editors and share links
3:48 Encryption and public fields
4:39 Drafts, versions, rate limits
5:26 Next.js and the doctor
6:07 Limits and next steps

Questions or a demo: [CONTACT-URL]
```

**Tags:** Payload CMS, PayloadCMS 3, password protect page, headless CMS, Next.js, document password, Payload plugin, access control, content embargo, share links, TypeScript

**Thumbnail:** `thumbnail.png`

## Storyboard

#### Scene 1 (0:00 to 0:14, 14.5 s)

- Visual: `screenshots/13-site-newsroom.png`. Public newsroom: two open pages, one protected page showing only its slug.
- Callouts: highlight box "Locked" at line 2
- Voiceover:
  1. Your announcement is written, but it is not public yet.
  2. This plugin for Payload CMS 3 puts a password on that one page, while the others stay open.
  3. Here is every key feature, from the admin panel to what your visitors see.

### Chapter 1: Developer setup

0:14: title card (2.5 s, no voiceover)

#### Scene 2 (0:16 to 0:33, 16.5 s)

- Visual: Code card: payload.config.ts (the demo site)
- Callouts: highlight row(s) 2 at line 1; highlight row(s) 3 at line 2; highlight row(s) 4, 5, 6, 7 at line 3
- Voiceover:
  1. Setup starts in your Payload config: choose which collections can be locked.
  2. List your trusted origins. They are required: with an empty list, unlocking is refused.
  3. Field encryption, public fields and share links are optional. We will see each one.

```
documentPasswordPlugin({
  collections: ['pages'],
  trustedOrigins: ['http://localhost:3217'],
  encryptFields: ['embargoNotes'],
  publicFields: ['slug'],
  enableShareLinks: true,
  shareLinkExpiration: 3600,
})
```

#### Scene 3 (0:33 to 0:46, 13.1 s)

- Visual: Code card: Terminal
- Callouts: highlight row(s) 2, 3 at line 1; highlight row(s) 6, 7 at line 2
- Voiceover:
  1. The package is not on npm yet, and the source is private for now. You install it from a tarball.
  2. Then regenerate the import map, so the admin can load the password panel, and regenerate your types.

```
# not on npm yet: install from a tarball
npm install && npm pack       # in the plugin repo
npm install ../…/clearlyinnovative-payload-plugin-document-password-0.1.2.tgz

# then, in your app
npx payload generate:importmap
npx payload generate:types
```

### Chapter 2: Locking a page

0:46: title card (2.5 s, no voiceover)

#### Scene 4 (0:49 to 0:56, 7.4 s)

- Visual: `screenshots/01-admin-pages-list.png`. Admin list of the pages collection.
- Callouts: highlight box at line 1
- Voiceover:
  1. In the admin, open the page you want to protect. Here, it is the Atlas 2.0 launch announcement.

#### Scene 5 (0:56 to 1:02, 5.7 s)

- Visual: `screenshots/03-admin-panel-off.png`. Edit view with the Document password panel, not yet protected.
- Callouts: highlight box "Document password panel" at line 1
- Voiceover:
  1. Below your own fields is the Document password panel. The plugin adds it for you.

#### Scene 6 (1:02 to 1:07, 5.2 s)

- Visual: `screenshots/04-admin-panel-ticked.png`. Checkbox ticked; New password and Confirm password fields appear.
- Callouts: highlight box "1. Tick" at line 1
- Voiceover:
  1. Tick Password protect this document, and two password fields appear.

#### Scene 7 (1:07 to 1:13, 6.1 s)

- Visual: `screenshots/05-admin-mismatch.png`. Confirmation mismatch error.
- Callouts: highlight box at line 1
- Voiceover:
  1. You have to type the password twice. If the two do not match, the panel tells you.

#### Scene 8 (1:13 to 1:18, 5.0 s)

- Visual: `screenshots/06-admin-password-filled.png`. Both fields filled, Apply protection settings highlighted.
- Callouts: highlight box "2. Type and confirm" at line 1; highlight box "3. Apply" at line 2
- Voiceover:
  1. Enter it, confirm it,
  2. and click Apply protection settings.

#### Scene 9 (1:18 to 1:25, 7.3 s)

- Visual: `screenshots/07-admin-applied.png`. Publish changes button becomes active.
- Callouts: highlight box "4. Publish" at line 1
- Voiceover:
  1. Apply only fills in the form. Nothing changes until you save the document: here, Publish changes.

#### Scene 10 (1:25 to 1:31, 6.2 s)

- Visual: `screenshots/08-admin-saved.png`. Updated successfully toast.
- Callouts: highlight box at line 1
- Voiceover:
  1. Saved. The password is stored as a salted scrypt hash, never as plain text.

#### Scene 11 (1:31 to 1:41, 9.1 s)

- Visual: `screenshots/10-admin-list-protected.png`. List view with the Password Protection > Enabled column switched on.
- Callouts: highlight box "Columns" at line 1; highlight box "Switch this on" at line 1; highlight box "Protected" at line 2
- Voiceover:
  1. To see which pages are locked, open Columns and switch on Password Protection, Enabled.
  2. Locked pages get a Protected badge.

#### Scene 12 (1:41 to 1:58, 17.3 s)

- Visual: `screenshots/06-admin-password-filled.png`. Same panel, used to set a new password on a locked page.
- Callouts: highlight box "Set a new password" at line 1
- Voiceover:
  1. To change the password, type a new one, apply, and save. To keep the current one, leave the fields blank and just save.
  2. A new password ends access for everyone who unlocked with the old one. To remove protection, untick the box, apply, and save.

### Chapter 3: What visitors see

1:58: title card (2.5 s, no voiceover)

#### Scene 13 (2:00 to 2:12, 11.9 s)

- Visual: `screenshots/14-site-lock-screen.png`. Public lock screen.
- Callouts: highlight box "UnlockForm from the plugin" at line 2
- Voiceover:
  1. Now the public site. A visitor who opens the page gets a lock screen instead of the content.
  2. The password form ships with the plugin. The page around it, and its styling, are yours.

#### Scene 14 (2:12 to 2:25, 12.5 s)

- Visual: `screenshots/15-site-wrong-password.png`. Wrong password: Invalid password.
- Callouts: highlight box at line 1
- Voiceover:
  1. A wrong password gets a plain answer: Invalid password.
  2. The unlock endpoint gives the same answer for a public or missing page, so it cannot be used to find out which pages exist or are locked.

#### Scene 15 (2:25 to 2:28, 3.5 s)

- Visual: `screenshots/16-site-password-typed.png`. Correct password typed.
- Callouts: highlight box at line 1
- Voiceover:
  1. With the right password, click Unlock.

#### Scene 16 (2:28 to 2:37, 8.4 s)

- Visual: `screenshots/17-site-unlocked.png`. Full announcement, including embargo notes.
- Callouts: highlight box "Decrypted for this visitor" at line 2
- Voiceover:
  1. The page refreshes, and the full announcement is there.
  2. That includes the embargo notes, which are encrypted in the database.

#### Scene 17 (2:37 to 2:49, 12.2 s)

- Visual: Code card: Response to POST /api/pages/2/unlock (dev server)
- Callouts: highlight row(s) 3 at line 1; highlight row(s) 4 at line 2
- Voiceover:
  1. Unlocking sets a signed cookie for that one document. It never contains the password.
  2. JavaScript cannot read it, and by default it lasts two hours. In production it is also marked Secure.

```
200  { "ok": true }

Set-Cookie: payload-pp.pages.2=eyJ0eXAiOiJ1…;
  Max-Age=7200; Path=/; HttpOnly; SameSite=Lax

# Secure is added when NODE_ENV=production
```

### Chapter 4: Editors and share links

2:49: title card (2.5 s, no voiceover)

#### Scene 18 (2:51 to 3:10, 18.8 s)

- Visual: `screenshots/18-site-signed-in-editor.png`. Same public URL while signed in as the admin.
- Callouts: highlight box "No password needed" at line 1
- Voiceover:
  1. Signed-in editors and admins do not need the password.
  2. By default, that means admin roles, accounts flagged canUpdate, and everyone in the users collection, so do not use that collection for public sign-ups.
  3. You can add your own rule; wrap it with createWhitelistUsers to keep the default ones.

#### Scene 19 (3:10 to 3:29, 19.3 s)

- Visual: Code card: POST /api/pages/2/share/mint  (adapted from the docs recipe)
- Callouts: highlight row(s) 2, 3 at line 2; highlight row(s) 6 at line 3
- Voiceover:
  1. For a client or a journalist, share links give temporary access without handing out the password.
  2. They are off by default. Your developer adds two small routes: one creates the link, and one opens it on your site.
  3. Restrict that step to privileged users. Here, an anonymous request is refused.

```
# signed in as admin, sending { "ttlSeconds": 3600 }
200  { "url": "http://localhost:3217/pages/2/preview?token=eyJ0eXAiOiJz…",
       "expiresInSeconds": 3600 }

# anonymous request
403  { "error": "Forbidden" }
```

#### Scene 20 (3:29 to 3:40, 10.8 s)

- Visual: `screenshots/19-site-share-link.png`. A fresh browser opens the share link and lands on the unlocked page.
- Callouts: highlight box "Via share link" at line 1
- Voiceover:
  1. The reviewer opens the link and lands on the page, already unlocked.
  2. Treat it like a key: anyone holding the link can use it until it expires or the password changes.

#### Scene 21 (3:40 to 3:48, 7.7 s)

- Visual: `screenshots/20-site-locked-again.png`. After the password was changed, the earlier visitor is locked out again.
- Callouts: highlight box "Password changed" at line 1
- Voiceover:
  1. And after a password change, the earlier visitor sees the lock screen again. The old share link now fails too.

### Chapter 5: Encryption and public fields

3:48: title card (2.5 s, no voiceover)

#### Scene 22 (3:50 to 3:58, 7.9 s)

- Visual: `screenshots/09-admin-locked-reload.png`. Admin shows the embargo notes in plain text on a locked page.
- Callouts: highlight box "Readable to editors" at line 1
- Voiceover:
  1. With encryptFields, listed text fields are encrypted when a page is locked. Editors still read them normally in the admin.

#### Scene 23 (3:58 to 4:14, 15.9 s)

- Visual: Code card: The same row, read straight from the SQLite database
- Callouts: highlight row(s) 1, 2 at line 1
- Voiceover:
  1. In the database, the current copy is ciphertext. But versions saved before you locked the page still hold the plain text.
  2. This covers top-level text fields only. If you add encryption to pages that are already locked, save them again from the admin.

```
embargo_notes =
  enc-v1$0UTOb7bV8IR4Q70z$GisL7n4a7vbt8hnhjAImaA$W…

password_protection_hash =
  scrypt-v1$kzI0AMjNQ9gGlbP9na…
```

#### Scene 24 (4:14 to 4:21, 6.7 s)

- Visual: `screenshots/13-site-newsroom.png`. Newsroom list: the locked page shows its slug, not its title.
- Callouts: highlight box "slug stays visible" at line 1
- Voiceover:
  1. publicFields does the opposite. The slug stays visible, even while the rest of the page is locked.

#### Scene 25 (4:21 to 4:39, 18.3 s)

- Visual: Code card: Anonymous REST requests (real responses)
- Callouts: highlight row(s) 2, 3 at line 1; highlight row(s) 5, 6, 7 at line 2
- Voiceover:
  1. The API returns a stub: the id, a passwordProtected flag, your public fields, and required text fields left empty.
  2. Searching hidden content is refused with a 400, so a query cannot be used to guess what is inside. Make sure anything you list as public really is public.

```
GET /api/pages/2
200  { "id": 2, "passwordProtected": true,
       "slug": "atlas-2-launch", "title": "" }

GET /api/pages?where[body][contains]=Atlas
400  Password-protected content: filtering on "body"
     is not allowed. …
```

### Chapter 6: Drafts, versions, rate limits

4:39: title card (2.5 s, no voiceover)

#### Scene 26 (4:42 to 4:47, 5.7 s)

- Visual: `screenshots/11-admin-versions.png`. Admin Versions tab of the locked page.
- Callouts: highlight box at line 1
- Voiceover:
  1. Drafts and versions work as usual. Editors see the full history in the Versions tab.

#### Scene 27 (4:47 to 4:52, 4.4 s)

- Visual: `screenshots/12-admin-version-detail.png`. Version comparison: Enabled false to true, Version 0 to 1.
- Callouts: highlight box "Protection switched on" at line 1
- Voiceover:
  1. The comparison even shows when protection was switched on.

#### Scene 28 (4:52 to 5:10, 18.5 s)

- Visual: Code card: Anonymous GET /api/pages/versions  (demo only: public version reads switched on)
- Callouts: highlight row(s) 1, 2 at line 1; highlight row(s) 4, 5, 6, 7 at line 2
- Voiceover:
  1. If someone without rights can read versions, locked ones come back as stubs, and the unlock cookie never opens history.
  2. One important detail: a version saved before the page was locked is returned as saved, embargo notes included, because it was public then. So control who can read versions.

```
# saved while locked
{ "passwordProtected": true, "slug": "atlas-2-launch", "title": "" }

# saved BEFORE the page was locked
{ "title": "Atlas 2.0 launch announcement",
  "body": "Today we are introducing Atlas 2.0: …",
  "embargoNotes": "Do not share before 3 March, …", … }
```

#### Scene 29 (5:10 to 5:26, 15.8 s)

- Visual: `screenshots/21-site-rate-limited.png`. Sixth wrong attempt: Too many unlock attempts.
- Callouts: highlight box "429 + Retry-After" at line 1
- Voiceover:
  1. Unlock attempts are rate limited: by default, five per minute for each document.
  2. The limit is per page, not per visitor, so someone who keeps guessing can keep real readers locked out.
  3. If you run more than one server, use the Redis rate limiter.

### Chapter 7: Next.js and the doctor

5:26: title card (2.5 s, no voiceover)

#### Scene 30 (5:29 to 5:50, 21.4 s)

- Visual: Code card: app/(frontend)/pages/[id]/page.tsx  (excerpt)
- Callouts: highlight row(s) 2, 3, 4, 5, 6 at line 2; highlight row(s) 8, 9, 10 at line 3
- Voiceover:
  1. Under the hood, don't call Payload's Local API directly on public pages: it cannot see the visitor's unlock cookie.
  2. Use a gated loader such as withPasswordGateByID. It reads the cookie and the signed-in user, and decrypts for allowed readers.
  3. If the result is locked, render the unlock form. And never cache these responses at a CDN.

```
const { user } = await payload.auth({ headers: await headers() })
const doc = await withPasswordGateByID({
  payload, collection: 'pages', id,
  nextCookies: await cookies(),
  ...(user ? { user } : {}),
})   // full page also maps NotFound to notFound()

if (doc.passwordProtected === true) {
  return <UnlockClient collection="pages" id={id} />
}
```

#### Scene 31 (5:50 to 5:59, 9.3 s)

- Visual: Code card: npx document-password-doctor .   (with a deliberately unsafe route added)
- Callouts: highlight row(s) 1, 2, 3, 4 at line 2
- Voiceover:
  1. The included doctor script audits your app for mistakes like this.
  2. We added a route that returns a page without a gated loader, and it fails the check.

```
FAIL  C-UNGATED-PATH (src/app/(frontend)/api-preview/route.ts)
      Collection "pages": code loads/returns docs without a
      gated loader … — locked content may leak
FAIL  C-PUBLIC-SURFACE (src/app/(frontend)/api-preview/route.ts)
…
Summary: 11 PASS, 5 WARN, 3 FAIL
doctor failed
```

#### Scene 32 (5:59 to 6:07, 8.0 s)

- Visual: Code card: npx document-password-doctor .   (route removed)
- Callouts: highlight row(s) 7, 8 at line 1
- Voiceover:
  1. Remove it, and the app passes. The doctor reads your source code, so it is a helpful aid, not proof of security.

```
PASS  C-GATED-PATH (src/app/(frontend)/page.tsx)
PASS  C-GATED-PATH (src/app/(frontend)/pages/[id]/page.tsx)
…
PASS  C-COL-SECURE-PATHS
WARN  R-MEDIA: media/file URLs are not gated …
…
Summary: 12 PASS, 5 WARN, 0 FAIL
doctor passed
```

### Chapter 8: Limits and next steps

6:07: title card (2.5 s, no voiceover)

#### Scene 33 (6:10 to 6:26, 16.6 s)

- Visual: List card: Images and file URLs are NOT locked / No scheduled release: you unlock by saving / A leaked payload secret lets tokens be forged / Not on npm yet
- Callouts: highlight row(s) 1 at line 1; highlight row(s) 2 at line 2; highlight row(s) 3 at line 3
- Voiceover:
  1. Before you rely on it, know the limits. Media and file URLs are not protected.
  2. Nothing unlocks on a schedule: on launch day, someone unticks the box and saves.
  3. And keep your Payload secret safe, because whoever has it can forge unlock tokens.

#### Scene 34 (6:26 to 6:34, 7.9 s)

- Visual: End card with contact link
- Callouts: none
- Voiceover:
  1. One page, one password, and the rest of your site stays open. To learn more, use the link in the description.
