# Password-protect a single page in Payload CMS 3 (full walkthrough)

YouTube walkthrough of `@clearlyinnovative/payload-plugin-document-password`.
Generated from `video/scenes.mjs` by `video/build.mjs`: edit the scenes, not this file.

- Runtime: 6:57 at 1920x1080, 30 fps
- Narration: recorded voiceover (`voiceover/recording.m4a`, cuts in `video/voice.mjs`), 1032 words. No captions are burned into the picture; the lines below are what the voiceover says.
- Screenshots: `screenshots/` (real captures from a throwaway demo app). Code cards show real captured output from `evidence/`, shortened with "…".

## YouTube

**Title:** Password-protect a single page in Payload CMS 3 (full walkthrough)

**Description:**

```
Lock one document in Payload CMS 3 without locking the whole collection. This walkthrough shows the admin panel, the visitor's lock screen, unlock cookies, editor access, share links, field encryption, public fields, drafts and versions, rate limiting, Next.js gated loaders and the security doctor.

Why we built this: Payload's access control is per-user login, with no built-in way to put one shared password on a single document for visitors without an account. An older password plugin was built for Payload 0.x, not Payload 3. Site-wide gates (basic auth, whole-deployment or static-file protection) don't lock one CMS document, and a front-end-only lock leaves the content readable through REST and GraphQL. This plugin enforces the lock in Payload itself: REST, GraphQL, the Local API, versions, relationships and populated joins, with a 400 on filtering by hidden fields.

Install: npm install @clearlyinnovative/payload-plugin-document-password
(or: pnpm add @clearlyinnovative/payload-plugin-document-password)
npm: https://www.npmjs.com/package/@clearlyinnovative/payload-plugin-document-password

Requires Node.js 20+ and Payload 3. Media and file URLs are not protected.

Chapters
0:00 Intro
0:14 Developer setup
0:44 Locking a page
1:54 What visitors see
2:41 Editors and share links
3:39 Encryption and public fields
4:31 Drafts, versions, rate limits
5:16 Next.js and the doctor
6:00 Known limits
6:18 Why we built this

Questions or a demo: info@clearlyinnovative.com
```

**Tags:** Payload CMS, PayloadCMS 3, password protect page, headless CMS, Next.js, document password, Payload plugin, access control, content embargo, share links, TypeScript

**Thumbnail:** `thumbnail.png`

## Storyboard

#### Scene 1 (0:00 to 0:04, 4.0 s)

- Visual: Animated opening screen. One locked page between two public ones: "Lock one page, not your whole site".
- Callouts: none
- Voiceover:
  1. Your announcement is written, but it's not public yet.

#### Scene 2 (0:04 to 0:09, 5.7 s)

- Visual: Code card: With this plugin, an anonymous API request gets only a stub
- Callouts: highlight row(s) 2, 3 at beat 1
- Voiceover:
  1. And a lock only in your front end leaves the content readable through the API.

```
GET /api/pages/2
200  { "id": 2, "passwordProtected": true,
       "slug": "atlas-2-launch", "title": "" }
```

#### Scene 3 (0:09 to 0:14, 4.9 s)

- Visual: `screenshots/16-site-password-typed.png`. The password goes in and the full announcement appears (screenshots/17-site-unlocked.png).
- Callouts: none
- Voiceover:
  1. This plugin for Payload CMS 3 puts a password on that page while the others stay open.

### Chapter 1: Developer setup

0:14: title card (2.5 s, no voiceover)

#### Scene 4 (0:17 to 0:34, 17.1 s)

- Visual: Code card: payload.config.ts (the demo site)
- Callouts: highlight row(s) 2 at beat 1; highlight row(s) 3 at beat 2; highlight row(s) 4, 5, 6, 7 at beat 3
- Voiceover:
  1. Setup starts in your Payload config. Choose which collections can be locked.
  2. List your trusted origins. They're required: with an empty list, unlocking is refused.
  3. Field encryption, public fields, and share links are optional.
  4. We'll walk through each one of these.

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

#### Scene 5 (0:34 to 0:44, 10.4 s)

- Visual: Code card: Terminal
- Callouts: highlight row(s) 2, 4 at beat 1; highlight row(s) 7, 8 at beat 2
- Voiceover:
  1. Install the plugin from npm, using npm or pnpm.
  2. Then regenerate the import map so the admin can load the password panel, and regenerate your types.

```
# install from npm
npm install @clearlyinnovative/payload-plugin-document-password
# or
pnpm add @clearlyinnovative/payload-plugin-document-password

# then, in your app
npx payload generate:importmap
npx payload generate:types
```

### Chapter 2: Locking a page

0:44: title card (2.5 s, no voiceover)

#### Scene 6 (0:47 to 0:54, 7.5 s)

- Visual: `screenshots/01-admin-pages-list.png`. Admin list of the pages collection.
- Callouts: highlight box at beat 1
- Voiceover:
  1. In the admin, open a page you want to protect.
  2. Here it is, the Atlas 2.0 launch announcement.

#### Scene 7 (0:54 to 0:59, 4.6 s)

- Visual: `screenshots/03-admin-panel-off.png`. Edit view with the Document password panel, not yet protected.
- Callouts: highlight box "Document password panel" at beat 1
- Voiceover:
  1. Below your own field is the Document password panel.
  2. The plugin adds this for you.

#### Scene 8 (0:59 to 1:05, 6.0 s)

- Visual: `screenshots/04-admin-panel-ticked.png`. Checkbox ticked; New password and Confirm password fields appear.
- Callouts: highlight box "1. Tick" at beat 1
- Voiceover:
  1. Tick Password protect this document, and the two password fields appear.

#### Scene 9 (1:05 to 1:09, 4.6 s)

- Visual: `screenshots/05-admin-mismatch.png`. Confirmation mismatch error.
- Callouts: highlight box at beat 1
- Voiceover:
  1. You have to type the password twice. If the two do not match, the panel will tell you.

#### Scene 10 (1:09 to 1:15, 5.4 s)

- Visual: `screenshots/06-admin-password-filled.png`. Both fields filled, Apply protection settings highlighted.
- Callouts: highlight box "2. Type and confirm" at beat 1; highlight box "3. Apply" at beat 2
- Voiceover:
  1. Enter it, confirm it,
  2. and then click Apply protection settings.

#### Scene 11 (1:15 to 1:22, 7.3 s)

- Visual: `screenshots/07-admin-applied.png`. Publish changes button becomes active.
- Callouts: highlight box "4. Publish" at beat 1
- Voiceover:
  1. Apply only fills in the form. Nothing changes till you save the document.
  2. Here, publish the changes.

#### Scene 12 (1:22 to 1:27, 5.3 s)

- Visual: `screenshots/08-admin-saved.png`. Updated successfully toast.
- Callouts: highlight box at beat 1
- Voiceover:
  1. Saved. The password is stored as a salted scrypt hash, never in plain text.

#### Scene 13 (1:27 to 1:36, 8.7 s)

- Visual: `screenshots/10-admin-list-protected.png`. List view with the Password Protection > Enabled column switched on.
- Callouts: highlight box "Columns" at beat 1; highlight box "Switch this on" at beat 1; highlight box "Protected" at beat 2
- Voiceover:
  1. To see which pages are locked, open Columns and switch on Password Protection, Enabled.
  2. Locked pages get a protection badge.

#### Scene 14 (1:36 to 1:54, 18.0 s)

- Visual: `screenshots/06-admin-password-filled.png`. Same panel, used to set a new password on a locked page.
- Callouts: highlight box "Set a new password" at beat 1
- Voiceover:
  1. To change the password, type a new one and save.
  2. To keep the current one, leave the fields blank and just save.
  3. A new password ends access for everyone who unlocked the old one.
  4. To remove protection, untick the box, apply, and save.

### Chapter 3: What visitors see

1:54: title card (2.5 s, no voiceover)

#### Scene 15 (1:57 to 2:07, 10.9 s)

- Visual: `screenshots/14-site-lock-screen.png`. Public lock screen.
- Callouts: highlight box "UnlockForm from the plugin" at beat 2
- Voiceover:
  1. Now the public site. A visitor opens the page and gets a lock screen instead of the content.
  2. The password form ships with the plugin. The page around it is your styling.

#### Scene 16 (2:07 to 2:20, 12.8 s)

- Visual: `screenshots/15-site-wrong-password.png`. Wrong password: Invalid password.
- Callouts: highlight box at beat 1
- Voiceover:
  1. A wrong password gets a plain answer: Invalid password.
  2. The unlock endpoint gives the same answer for a public or missing page,
  3. so it cannot be used to find out which pages exist or are locked.

#### Scene 17 (2:20 to 2:23, 3.1 s)

- Visual: `screenshots/16-site-password-typed.png`. Correct password typed.
- Callouts: highlight box at beat 1
- Voiceover:
  1. With the right password, click Unlock.

#### Scene 18 (2:23 to 2:30, 6.9 s)

- Visual: `screenshots/17-site-unlocked.png`. Full announcement, including embargo notes.
- Callouts: highlight box "Decrypted for this visitor" at beat 2
- Voiceover:
  1. The page refreshes, and the full announcement is there.
  2. That includes the embargo notes, which are encrypted in the database.

#### Scene 19 (2:30 to 2:41, 11.1 s)

- Visual: Code card: Response to POST /api/pages/2/unlock (dev server)
- Callouts: highlight row(s) 3 at beat 1; highlight row(s) 4 at beat 2
- Voiceover:
  1. Unlocking sets a signed cookie for that one document. It never contains the password.
  2. JavaScript cannot read it, and by default it lasts for two hours. In production it is also marked Secure.

```
200  { "ok": true }

Set-Cookie: payload-pp.pages.2=eyJ0eXAiOiJ1…;
  Max-Age=7200; Path=/; HttpOnly; SameSite=Lax

# Secure is added when NODE_ENV=production
```

### Chapter 4: Editors and share links

2:41: title card (2.5 s, no voiceover)

#### Scene 20 (2:44 to 3:03, 19.0 s)

- Visual: `screenshots/18-site-signed-in-editor.png`. Same public URL while signed in as the admin.
- Callouts: highlight box "No password needed" at beat 1
- Voiceover:
  1. Signed-in editors and admins do not need the password.
  2. By default, that means admin roles, accounts flagged canUpdate,
  3. and everyone in the users collection, so do not use that collection for public sign-ups.
  4. You can add your own rule. Wrap it with createWhitelistUsers to keep the default ones.

#### Scene 21 (3:03 to 3:22, 18.9 s)

- Visual: Code card: POST /api/pages/2/share/mint  (adapted from the docs recipe)
- Callouts: highlight row(s) 2, 3 at beat 2; highlight row(s) 6 at beat 3
- Voiceover:
  1. For a client or a journalist, share links give temporary access without handing out the password.
  2. They're off by default. Your developer adds two small routes:
  3. one creates a link, and one opens it on your site.
  4. Restrict that step to privileged users. Here's anonymous request is refused.

```
# signed in as admin, sending { "ttlSeconds": 3600 }
200  { "url": "http://localhost:3217/pages/2/preview?token=eyJ0eXAiOiJz…",
       "expiresInSeconds": 3600 }

# anonymous request
403  { "error": "Forbidden" }
```

#### Scene 22 (3:22 to 3:33, 11.0 s)

- Visual: `screenshots/19-site-share-link.png`. A fresh browser opens the share link and lands on the unlocked page.
- Callouts: highlight box "Via share link" at beat 1
- Voiceover:
  1. The reviewer opens the link and lands on the page, already unlocked.
  2. Treat it like a key. Anyone holding a link can use it until it expires or the password changes.

#### Scene 23 (3:33 to 3:39, 6.4 s)

- Visual: `screenshots/20-site-locked-again.png`. After the password was changed, the earlier visitor is locked out again.
- Callouts: highlight box "Password changed" at beat 1
- Voiceover:
  1. And after a password change, the earlier visitor sees the lock screen again.
  2. The old share link now fails too.

### Chapter 5: Encryption and public fields

3:39: title card (2.5 s, no voiceover)

#### Scene 24 (3:42 to 3:49, 6.8 s)

- Visual: `screenshots/09-admin-locked-reload.png`. Admin shows the embargo notes in plain text on a locked page.
- Callouts: highlight box "Readable to editors" at beat 1
- Voiceover:
  1. With encryptFields, listed text fields are encrypted when the page is locked.
  2. Editors can still read them normally in the admin.

#### Scene 25 (3:49 to 4:06, 17.5 s)

- Visual: Code card: The same row, read straight from the SQLite database
- Callouts: highlight row(s) 1, 2 at beat 1
- Voiceover:
  1. In the database, the current copy is ciphertext.
  2. But versions saved before you lock the page still hold the plain text.
  3. This covers top-level fields only. If you add encryption to pages that are already locked, save them again from the admin.

```
embargo_notes =
  enc-v1$0UTOb7bV8IR4Q70z$GisL7n4a7vbt8hnhjAImaA$W…

password_protection_hash =
  scrypt-v1$kzI0AMjNQ9gGlbP9na…
```

#### Scene 26 (4:06 to 4:12, 6.1 s)

- Visual: `screenshots/13-site-newsroom.png`. Newsroom list: the locked page shows its slug, not its title.
- Callouts: highlight box "slug stays visible" at beat 1
- Voiceover:
  1. publicFields does the opposite.
  2. The slug stays visible, even while the rest of the page is locked.

#### Scene 27 (4:12 to 4:31, 19.3 s)

- Visual: Code card: Anonymous REST requests (real responses)
- Callouts: highlight row(s) 2, 3 at beat 1; highlight row(s) 5, 6, 7 at beat 2
- Voiceover:
  1. The API returns a stub: the id, a passwordProtected flag, your public fields, and required text fields left empty.
  2. Searching hidden content is refused with a 400 error, so a query cannot be used to guess what's inside.
  3. Make sure anything you really list as public really is public.

```
GET /api/pages/2
200  { "id": 2, "passwordProtected": true,
       "slug": "atlas-2-launch", "title": "" }

GET /api/pages?where[body][contains]=Atlas
400  Password-protected content: filtering on "body"
     is not allowed. …
```

### Chapter 6: Drafts, versions, rate limits

4:31: title card (2.5 s, no voiceover)

#### Scene 28 (4:34 to 4:39, 4.9 s)

- Visual: `screenshots/11-admin-versions.png`. Admin Versions tab of the locked page.
- Callouts: highlight box at beat 1
- Voiceover:
  1. Drafts and versions work as usual. Editors see the full history in the Versions tab.

#### Scene 29 (4:39 to 4:42, 3.4 s)

- Visual: `screenshots/12-admin-version-detail.png`. Version comparison: Enabled false to true, Version 0 to 1.
- Callouts: highlight box "Protection switched on" at beat 1
- Voiceover:
  1. The comparison even shows when protection was switched on.

#### Scene 30 (4:42 to 5:00, 17.9 s)

- Visual: Code card: Anonymous GET /api/pages/versions  (demo only: public version reads switched on)
- Callouts: highlight row(s) 1, 2 at beat 1; highlight row(s) 4, 5, 6, 7 at beat 2
- Voiceover:
  1. If someone without rights can read versions, locked ones come back as stubs, and the unlock cookie never opens history.
  2. One important detail.
  3. A version saved before the page was locked is returned as saved, embargo notes included, because it was public then,
  4. so control who can read versions.

```
# saved while locked
{ "passwordProtected": true, "slug": "atlas-2-launch", "title": "" }

# saved BEFORE the page was locked
{ "title": "Atlas 2.0 launch announcement",
  "body": "Today we are introducing Atlas 2.0: …",
  "embargoNotes": "Do not share before 3 March, …", … }
```

#### Scene 31 (5:00 to 5:16, 15.8 s)

- Visual: `screenshots/21-site-rate-limited.png`. Sixth wrong attempt: Too many unlock attempts.
- Callouts: highlight box "429 + Retry-After" at beat 1
- Voiceover:
  1. Unlock attempts are rate limited: by default, five per minute for each document.
  2. The limit is per page, not per visitor, so someone who keeps guessing can keep real users locked out.
  3. If you run more than one server, use Redis as a rate limiter.

### Chapter 7: Next.js and the doctor

5:16: title card (2.5 s, no voiceover)

#### Scene 32 (5:18 to 5:43, 24.1 s)

- Visual: Code card: app/(frontend)/pages/[id]/page.tsx  (excerpt)
- Callouts: highlight row(s) 2, 3, 4, 5, 6 at beat 2; highlight row(s) 8, 9, 10 at beat 3
- Voiceover:
  1. Under the hood, don't call Payload's Local API directly on public pages: it cannot see the visitor's unlock cookie.
  2. Use a gated loader, such as withPasswordGateByID.
  3. It reads the cookie and the signed-in user, and decrypts for allowed readers.
  4. If the result is locked, render the unlock form. And never cache these responses at a CDN.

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

#### Scene 33 (5:43 to 5:53, 9.9 s)

- Visual: Code card: npx document-password-doctor .   (with a deliberately unsafe route added)
- Callouts: highlight row(s) 1, 2, 3, 4 at beat 2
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

#### Scene 34 (5:53 to 6:00, 7.3 s)

- Visual: Code card: npx document-password-doctor .   (route removed)
- Callouts: highlight row(s) 7, 8 at beat 1
- Voiceover:
  1. Remove it, and the app passes.
  2. The doctor reads your source code, so it is a helpful aid, not proof of security.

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

### Chapter 8: Known limits

6:00: title card (2.5 s, no voiceover)

#### Scene 35 (6:02 to 6:18, 15.7 s)

- Visual: List card: Images and file URLs are NOT locked / No scheduled release: you unlock by saving / A leaked payload secret lets tokens be forged
- Callouts: highlight row(s) 1 at beat 1; highlight row(s) 2 at beat 2; highlight row(s) 3 at beat 3
- Voiceover:
  1. Before you rely on it, know the limits. Media and URL files are not protected.
  2. Nothing unlocks on a schedule: on launch day, someone unticks the box and saves.
  3. And keep your Payload secret safe, because whoever has it can forge unlock tokens.

### Chapter 9: Why we built this

6:18: title card (2.5 s, no voiceover)

#### Scene 36 (6:21 to 6:39, 18.1 s)

- Visual: List card: Payload access control: per-user login / Older plugin: built for Payload 0.x / Site-wide gates: a whole site or static file
- Callouts: highlight row(s) 1 at beat 1; highlight row(s) 2 at beat 2; highlight row(s) 3 at beat 3
- Voiceover:
  1. Doesn't this exist already? Nope.
  2. Payload's access control is per user login, with no built-in shared password for one document.
  3. An older plugin was built for Payload 0.x, but not Payload 3.
  4. Site-wide gates, like basic auth, lock a whole site or static file.

#### Scene 37 (6:39 to 6:51, 12.5 s)

- Visual: List card: REST, GraphQL and the Local API / Versions, relationships and populated joins / 400 on filtering by hidden fields / Hashed passwords and signed unlock cookies / Encryption, share links, editors, rate limits
- Callouts: highlight row(s) 1, 2, 3 at beat 1; highlight row(s) 4, 5 at beat 2
- Voiceover:
  1. This plugin enforces the lock inside Payload itself, across its APIs, versions, and relationships.
  2. It also brings hashed passwords, share links, and more.

#### Scene 38 (6:51 to 6:57, 6.0 s)

- Visual: End card with npm page and contact link
- Callouts: none
- Voiceover:
  1. One page, one password, and the rest of your site stays open.
  2. To learn more, use the link in the description.
