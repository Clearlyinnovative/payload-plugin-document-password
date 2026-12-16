# Pitch video: "Just this one page"

- **Title:** Just This One Page
- **Audience:** Agency owner or dev lead who builds Payload sites for clients
- **Angle:** The client wants one page private before launch; what it takes to hand-roll that safely
- **Hook:** A generic client message: "Can just this one page stay private until launch?"
- **CTA:** Ask for a demo or early access at [CONTACT-URL]
- **Runtime:** 1:48

## Timed script

| Time | Voiceover | On-screen text |
| --- | --- | --- |
| 0:00-0:07 | Your client has one request. Keep just this page private until launch. | Just this one page. |
| 0:07-0:18 | A password box sounds like an afternoon. Then come the places that page can slip out. | "Just a password box" / Where can it slip out? |
| 0:18-0:38 | Server code can fetch it and skip your check. A search filter can hint at hidden text. A password in a cookie can be copied. Old cookies can outlive a password change. And without a limit, guessing never stops. | Hand-rolled pitfalls to check: Server reads / Search filters / Password in cookie / Stale cookies / Unlimited guesses |
| 0:38-0:48 | The document password plugin for Payload locks one document. The rest of the collection stays public. | payload-plugin-document-password / Per document, not per collection |
| 0:48-0:59 | Your developer opts a collection in once. After that, an editor opens a page, sets a password, and saves. | Opt in once / Set password, Apply, Save |
| 0:59-1:12 | Public API reads get a stub, not the content. The right password sets a signed cookie, and the page opens. Your admins still see it. | Locked: stub only / Unlocked: signed cookie / Admins: full access (default rules) |
| 1:12-1:27 | Passwords are stored as hashes. Changing one invalidates old cookies. Unlock attempts are limited per document. Public filters on hidden fields are refused. On your server-rendered pages, load through the gated loaders. | scrypt hashes / New password, old cookies invalid / Attempt limit per document / Hidden-field filters: 400 / Server pages: gated loaders |
| 1:27-1:39 | Know the limits. Uploaded file URLs are not gated. Nothing unlocks on a timer. On launch day, an editor switches protection off. | Media and file URLs: not gated / No scheduled release |
| 1:39-1:48 | Building on Payload for a client? Ask us for a demo or early access. | Ask for a demo or early access / [CONTACT-URL] / Not on npm yet |

## Storyboard

All UI other than the supplied screenshot is a generic mockup in motion graphics. No third-party names or logos.

### Scene 1 (7 s)
- **Visual:** A plain chat bubble labelled "Client" types in. Behind it, a grid of generic page cards; one card gets a padlock outline.
- **On-screen text:** "Can just this one page stay private until launch?" then "Just this one page."
- **VO:** "Your client has one request. Keep just this page private until launch."
- **Transition:** The marked card zooms to fill the frame.

### Scene 2 (11 s)
- **Visual:** A simple password box mockup drawn on the card. The camera pulls back and unlabelled lines branch from the page to several endpoints.
- **On-screen text:** "Just a password box" then "Where can it slip out?"
- **VO:** "A password box sounds like an afternoon. Then come the places that page can slip out."
- **Transition:** The branch lines become rows of a checklist.

### Scene 3 (20 s)
- **Visual:** Heading, then five rows appear one at a time, each with a small abstract animation: a code call going around a gate; a search bar returning a match for a hidden word; a cookie jar showing a readable password; an old cookie still opening a door; an attempt counter climbing.
- **On-screen text:** "Hand-rolled pitfalls to check" / "Server reads" / "Search filters" / "Password in cookie" / "Stale cookies" / "Unlimited guesses"
- **VO:** "Server code can fetch it and skip your check. A search filter can hint at hidden text. A password in a cookie can be copied. Old cookies can outlive a password change. And without a limit, guessing never stops."
- **Transition:** The checklist slides away to a clean title card.

### Scene 4 (10 s)
- **Visual:** Plugin name types in. Three document cards labelled "Doc A", "Doc B", "Doc C"; only Doc B locks, A and C stay marked "Public".
- **On-screen text:** "payload-plugin-document-password" / "Per document, not per collection"
- **VO:** "The document password plugin for Payload locks one document. The rest of the collection stays public."
- **Transition:** Doc B flips into a code window.

### Scene 5 (11 s)
- **Visual:** First 4 s: code window.
  ```ts
  documentPasswordPlugin({
    collections: ['pages'],
    trustedOrigins: ['https://your.app'],
  })
  ```
  Then 7 s: `docs/public/screenshots/admin-edit-page.png`, cropped to the top 660 px so the development badge at bottom left is out of frame. Zoom to the "Document password" panel; highlight the checkbox, password fields, "Apply protection settings", then "Save".
- **On-screen text:** "Opt in once" then "Set password, Apply, Save"
- **VO:** "Your developer opts a collection in once. After that, an editor opens a page, sets a password, and saves."
- **Transition:** Wipe from the admin view to a visitor view.

### Scene 6 (13 s)
- **Visual:** Left, an API response card: `{ "id": 1, "title": "", "passwordProtected": true }`. Center, a generic unlock form fills with dots and submits; a cookie chip labelled "signed" appears. Right, the page content fades in. A small "Admin" badge shows the full page without the form.
- **On-screen text:** "Locked: stub only" / "Unlocked: signed cookie" / "Admins: full access (default rules)"
- **VO:** "Public API reads get a stub, not the content. The right password sets a signed cookie, and the page opens. Your admins still see it."
- **Transition:** The cookie chip expands into a row of control tiles.

### Scene 7 (15 s)
- **Visual:** Five tiles light up in VO order. The last tile shows:
  ```ts
  const page = await findPasswordGatedByID({
    payload,
    collection: 'pages',
    id,
    cookies: request.headers.get('cookie') ?? undefined,
  })
  ```
- **On-screen text:** "scrypt hashes" / "New password, old cookies invalid" / "Attempt limit per document" / "Hidden-field filters: 400" / "Server pages: gated loaders". Footnote: "A shared per-document limit means others can use up a page's attempts. Running several instances? Use the shared rate limiter."
- **VO:** "Passwords are stored as hashes. Changing one invalidates old cookies. Unlock attempts are limited per document. Public filters on hidden fields are refused. On your server-rendered pages, load through the gated loaders."
- **Transition:** Tiles fold into a single card headed "Limits".

### Scene 8 (12 s)
- **Visual:** Limits card. An image-file icon with an open link; a calendar with a crossed-out timer; then an editor cursor unticks "Password protect this document", applies and saves, and the padlock opens.
- **On-screen text:** "Media and file URLs: not gated" / "No scheduled release". Footnote: "Using encryptFields? Turning protection off does not decrypt stored values. Decrypt and re-save them."
- **VO:** "Know the limits. Uploaded file URLs are not gated. Nothing unlocks on a timer. On launch day, an editor switches protection off."
- **Transition:** The opened page card shrinks into the end card.

### Scene 9 (9 s)
- **Visual:** End card: plugin name, contact line, small status line. Hold.
- **On-screen text:** "Ask for a demo or early access" / "[CONTACT-URL]" / "Not on npm yet"
- **VO:** "Building on Payload for a client? Ask us for a demo or early access."
- **Transition:** Fade out.

## Totals

- **Total runtime:** 108 s (1:48)
- **VO word count:** 195

| Scene | Duration (s) | Words | Words per second |
| --- | --- | --- | --- |
| 1 | 7 | 12 | 1.71 |
| 2 | 11 | 16 | 1.45 |
| 3 | 20 | 39 | 1.95 |
| 4 | 10 | 16 | 1.60 |
| 5 | 11 | 19 | 1.73 |
| 6 | 13 | 25 | 1.92 |
| 7 | 15 | 32 | 2.13 |
| 8 | 12 | 22 | 1.83 |
| 9 | 9 | 14 | 1.56 |

## Claim sources

| Claim | Source |
| --- | --- |
| Payload plugin; lock a specific document; rest of the collection stays public | README.md; docs/guide/introduction.md |
| Developer opts a collection in once; `trustedOrigins` required; config snippet | README.md (Usage); docs/guide/configuration.md |
| Editor sets password in the admin panel, applies, saves | README.md (How to lock); docs/recipes/admin.md |
| Public reads of a locked document return a stub; required text fields are `''` | README.md (Public unlock flow); docs/guide/unlock-flow.md |
| Correct password sets a signed (HMAC) cookie, then the full document is returned | docs/guide/unlock-flow.md; docs/security/index.md |
| Admins still read locked documents under the default whitelist | docs/security/index.md (Whitelist rules); docs/guide/configuration.md |
| Passwords stored as scrypt hashes | docs/security/index.md (Hashing) |
| Password change invalidates old cookies | docs/guide/unlock-flow.md; docs/security/index.md (Version invalidation) |
| Unlock attempts rate limited per document; others can use up attempts; shared limiter for several instances | docs/security/index.md (Read path, writes and rate limits); docs/recipes/redis.md |
| Unprivileged filters on non-allowed fields answer 400 | README.md (Querying protected collections); docs/security/index.md |
| Server-rendered and Local API reads need gated loaders; loader snippet | README.md (Local API); docs/guide/nextjs.md |
| Media and file URLs are not gated | docs/guide/introduction.md (Known limits); docs/security/index.md (Non-goals) |
| No timed or scheduled unlock: no such option is documented; protection is turned off by a whitelisted user or server code | docs/guide/configuration.md (options, Whitelist semantics); docs/security/index.md |
| Turning protection off does not rewrite `encryptFields` ciphertext | docs/recipes/encrypt-fields.md |
| Not published to npm yet | README.md (Install) |
