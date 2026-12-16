# Script 3: The read paths

- **Audience:** security-minded CTO of a company running a Payload application
- **Angle:** a password box is easy; the read paths are the hard part. Limits are stated openly.
- **Hook:** "Your page asks for a password. Does your API?"
- **CTA:** Request a walkthrough at [CONTACT-URL]. The visitor gets a conversation and walkthrough of the plugin against their read paths.

## Timed script

| Time | Voiceover | On-screen text |
| --- | --- | --- |
| 0:00-0:09 | Your page asks for a password. But does your API? The password box is the easy part. | Your page asks for a password. Does your API? |
| 0:09-0:21 | This plugin adds per-document passwords to Payload 3. Opt a collection in; editors lock just the documents that need it. | Per-document passwords for Payload 3 / Not collection-wide |
| 0:21-0:33 | A public read of a locked document returns a stub, not the content. REST, GraphQL, and populated relationships pass through the same gate. | Locked read = stub / Fields you mark public stay visible |
| 0:33-0:47 | Queries are a quieter leak. Filter on hidden text, watch what matches, and you learn it. Here, public readers get a 400 for anything outside a short allowlist. | Queries can leak what reads hide / 400, not silently ignored |
| 0:47-1:00 | Unprivileged readers get version history stubbed, and an unlock cookie never opens it. Responses carrying protected documents are marked private, no-store. Keep them out of shared caches. | History stays stubbed / Do not cache at a CDN |
| 1:00-1:17 | Then there is the path your own code opens. Payload's Local API skips access control by default. On visitor-facing routes, use the plugin's gated loaders. A doctor command helps find misses. It's a heuristic, not proof. | Local API: use gated loaders / Doctor = heuristic aid, not proof |
| 1:17-1:29 | Passwords are stored as scrypt hashes. Unlock cookies are signed, expire, and die when the password changes. Attempts are rate limited per document. | scrypt hashes / Signed cookies / Per-document rate limit / Trusted origins required |
| 1:29-1:49 | Now the limits. Media and file URLs are not gated. At-rest encryption is optional, for listed top-level text fields only. Anyone can burn a document's unlock attempts and temporarily block real visitors. A leaked Payload secret forges unlock tokens. | Stated limits / Media and file URLs: not gated / Encryption: opt-in, listed top-level string fields / Rate limit: can be used to block unlocks / Leaked secret: tokens can be forged |
| 1:49-1:59 | It's not on a public registry yet. Request a walkthrough, and bring your trickiest read path. | Request a walkthrough: [CONTACT-URL] / @clearlyinnovative/payload-plugin-document-password / Not yet on a public registry |

## Storyboard

### Scene 1 (9 s)
- **Visual:** Dark frame. A generic password box types in dots and clicks shut. The camera pulls back: behind it, unlabeled arrows run from a document card to four chips (REST, GraphQL, Local API, Versions), each marked with a question mark.
- **On-screen text:** Your page asks for a password. Does your API?
- **VO:** Your page asks for a password. But does your API? The password box is the easy part.
- **Transition:** Zoom into the document card.

### Scene 2 (12 s)
- **Visual:** Screenshot docs/public/screenshots/admin-edit-page.png, cropped to the top 660 px (removes the badge in the lower left corner). Highlight ring on the Document password panel. Then three small document cards, only the middle one gets a lock.
- **On-screen text:** Per-document passwords for Payload 3 / Not collection-wide
- **VO:** This plugin adds per-document passwords to Payload 3. Opt a collection in; editors lock just the documents that need it.
- **Transition:** The locked card slides to center.

### Scene 3 (12 s)
- **Visual:** Code card: a public GET of a locked page returns { "id": 1, "title": "", "passwordProtected": true }. Three incoming lines (REST, GraphQL, populated relationship) meet at one gate shape before the card.
- **On-screen text:** Locked read = stub / Fields you mark public stay visible
- **VO:** A public read of a locked document returns a stub, not the content. REST, GraphQL, and populated relationships pass through the same gate.
- **Transition:** Gate shape morphs into a query bar.

### Scene 4 (14 s)
- **Visual:** Query bar types GET /api/pages?where[body][contains]=secret. Response card: 400, Password-protected content: filtering on "body" is not allowed. Below, the allowlist as chips: id, createdAt, updatedAt, _status, passwordProtection.enabled, your publicFields.
- **On-screen text:** Queries can leak what reads hide / 400, not silently ignored
- **VO:** Queries are a quieter leak. Filter on hidden text, watch what matches, and you learn it. Here, public readers get a 400 for anything outside a short allowlist.
- **Transition:** Response card flips to a version stack.

### Scene 5 (13 s)
- **Visual:** A stack of version cards, each turning into a stub as a public reader touches it; a cookie icon bounces off. Then a response header block: Cache-Control: private, no-store / Vary: Cookie.
- **On-screen text:** History stays stubbed / Do not cache at a CDN
- **VO:** Unprivileged readers get version history stubbed, and an unlock cookie never opens it. Responses carrying protected documents are marked private, no-store. Keep them out of shared caches.
- **Transition:** Header block scrolls up into a code editor.

### Scene 6 (17 s)
- **Visual:** Code editor: const gated = await findPasswordGatedByID({ payload, collection: 'pages', id, cookies: request.headers.get('cookie') ?? undefined }). The label overrideAccess: true appears above a plain findByID, then the gated call replaces it. Then a terminal line: document-password-doctor . with a magnifier sweeping file rows.
- **On-screen text:** Local API: use gated loaders / Doctor = heuristic aid, not proof
- **VO:** Then there is the path your own code opens. Payload's Local API skips access control by default. On visitor-facing routes, use the plugin's gated loaders. A doctor command helps find misses. It's a heuristic, not proof.
- **Transition:** Editor collapses into three tiles.

### Scene 7 (12 s)
- **Visual:** Three tiles light in turn: a scrambled hash string; a cookie tagged collection, id, version, exp, which cracks when the version number ticks up; an attempt counter on a single document that stops at 5.
- **On-screen text:** scrypt hashes / Signed cookies / Per-document rate limit / Trusted origins required
- **VO:** Passwords are stored as scrypt hashes. Unlock cookies are signed, expire, and die when the password changes. Attempts are rate limited per document.
- **Transition:** Tiles fade; plain background.

### Scene 8 (20 s)
- **Visual:** Plain list headed Stated limits. Each line appears as it is spoken and stays on screen. No icons that suggest a fix.
- **On-screen text:** Stated limits / Media and file URLs: not gated / Encryption: opt-in, listed top-level string fields / Rate limit: can be used to block unlocks / Leaked secret: tokens can be forged
- **VO:** Now the limits. Media and file URLs are not gated. At-rest encryption is optional, for listed top-level text fields only. Anyone can burn a document's unlock attempts and temporarily block real visitors. A leaked Payload secret forges unlock tokens.
- **Transition:** List slides left, leaving space for the end card.

### Scene 9 (10 s)
- **Visual:** End card: package name, button shape with Request a walkthrough, [CONTACT-URL] beneath. Small status line.
- **On-screen text:** Request a walkthrough: [CONTACT-URL] / @clearlyinnovative/payload-plugin-document-password / Not yet on a public registry
- **VO:** It's not on a public registry yet. Request a walkthrough, and bring your trickiest read path.
- **Transition:** Hold, then fade out.

## Runtime and word count

- Total runtime: 1:59 (119 s)
- Voiceover: 229 words, 1.92 words/second overall

| Scene | Words | Seconds | Words/s |
| --- | --- | --- | --- |
| 1 | 17 | 9 | 1.89 |
| 2 | 20 | 12 | 1.67 |
| 3 | 23 | 12 | 1.92 |
| 4 | 28 | 14 | 2.00 |
| 5 | 27 | 13 | 2.08 |
| 6 | 36 | 17 | 2.12 |
| 7 | 23 | 12 | 1.92 |
| 8 | 39 | 20 | 1.95 |
| 9 | 16 | 10 | 1.60 |

## Claim sources

| Claim | Source |
| --- | --- |
| Per-document, not collection-wide; opt collections in; editors lock a document in admin; Payload 3 | docs/guide/introduction.md, README.md |
| Admin Document password panel | docs/recipes/admin.md, docs/public/screenshots/admin-edit-page.png |
| Locked read returns a stub; required text fields are empty; public fields stay visible | README.md, docs/guide/unlock-flow.md |
| REST, GraphQL and population are gated by afterRead | README.md, docs/security/index.md |
| Disallowed public filters answer 400, are not silently dropped; allowlist; error message | docs/security/index.md, docs/guide/configuration.md |
| Versions stubbed for unprivileged readers; unlock cookie never unlocks history | docs/security/index.md |
| Cache-Control: private, no-store and Vary: Cookie; no CDN caching | docs/security/index.md, docs/guide/nextjs.md |
| Local API defaults to overrideAccess: true; use gated loaders | README.md, docs/security/index.md |
| findPasswordGatedByID snippet | README.md |
| Doctor is a heuristic aid, not proof | docs/guide/doctor.md |
| scrypt hashes; HMAC-signed cookie bound to collection, id, version, expiry; password change invalidates | docs/security/index.md |
| Per-document rate limit, default 5 attempts per window; trusted origins required | docs/security/index.md |
| Media and file URLs not gated; leaked secret forges tokens | docs/security/index.md |
| encryptFields is optional, listed top-level string fields only | docs/recipes/encrypt-fields.md |
| Attempts can be exhausted to block real visitors | docs/security/index.md, docs/recipes/redis.md |
| Not yet published to a public registry | README.md |
