// Single source for the video AND script.md. Edit here, then: npm run build
// lines: spoken + captioned sentences. A string, or [caption, spoken] when `say` needs help.
// marks: highlight boxes in screenshot pixels [x, y, w, h]; `at` = line index where it appears.
// focus: region the camera drifts towards, same coordinates.

export const chapters = [
  'Intro',
  'Developer setup',
  'Locking a page',
  'What visitors see',
  'Editors and share links',
  'Encryption and public fields',
  'Drafts, versions, rate limits',
  'Next.js and the doctor',
  'Known limits',
  'Why we built this',
]

export const scenes = [
  // intro
  {
    ch: 0, id: 'hook-problem', type: 'opener',
    visual: 'One locked page between two public ones: "Lock one page, not your whole site".',
    lines: ["Your announcement is written, but it's not public yet."],
  },
  {
    ch: 0, id: 'hook-api', type: 'code', heading: 'With this plugin, an anonymous API request gets only a stub',
    code: [
      'GET /api/pages/2',
      '200  { "id": 2, "passwordProtected": true,',
      '       "slug": "atlas-2-launch", "title": "" }',
    ],
    hi: [{ rows: [1, 2], at: 0 }],
    lines: ["And a lock only in your front end leaves the content readable through the API."],
  },
  {
    ch: 0, id: 'hook-plugin', type: 'shot', img: '16-site-password-typed', then: '17-site-unlocked', focus: [380, 150, 1160, 780],
    visual: 'The password goes in and the full announcement appears (screenshots/17-site-unlocked.png).',
    lines: ["This plugin for Payload CMS 3 puts a password on that page while the others stay open."],
  },
  // setup
  {
    ch: 1, id: 'config', type: 'code', heading: 'payload.config.ts (the demo site)',
    code: [
      "documentPasswordPlugin({",
      "  collections: ['pages'],",
      "  trustedOrigins: ['http://localhost:3217'],",
      "  encryptFields: ['embargoNotes'],",
      "  publicFields: ['slug'],",
      "  enableShareLinks: true,",
      "  shareLinkExpiration: 3600,",
      "})",
    ],
    hi: [{ rows: [1], at: 0 }, { rows: [2], at: 1 }, { rows: [3, 4, 5, 6], at: 2 }],
    lines: [
      'Setup starts in your Payload config: choose which collections can be locked.',
      'List your trusted origins. They are required: with an empty list, unlocking is refused.',
      'Field encryption, public fields and share links are optional. We will see each one.',
    ],
  },
  {
    ch: 1, id: 'install', type: 'code', heading: 'Terminal',
    code: [
      '# install from npm',
      'npm install @clearlyinnovative/payload-plugin-document-password',
      '# or',
      'pnpm add @clearlyinnovative/payload-plugin-document-password',
      '',
      '# then, in your app',
      'npx payload generate:importmap',
      'npx payload generate:types',
    ],
    hi: [{ rows: [1, 3], at: 0 }, { rows: [6, 7], at: 1 }],
    lines: [
      'Install the plugin from npm, using npm or pnpm.',
      'Then regenerate the import map, so the admin can load the password panel, and regenerate your types.',
    ],
  },
  // admin
  {
    ch: 2, id: 'pages-list', type: 'shot', img: '01-admin-pages-list',
    visual: 'Admin list of the pages collection.',
    focus: [40, 250, 1300, 300],
    marks: [{ box: [90, 414, 1200, 66], at: 0 }],
    lines: ['In the admin, open the page you want to protect. Here, it is the Atlas 2.0 launch announcement.'],
  },
  {
    ch: 2, id: 'panel', type: 'shot', img: '03-admin-panel-off', focus: [40, 640, 1100, 380],
    visual: 'Edit view with the Document password panel, not yet protected.',
    marks: [{ box: [90, 765, 1000, 225], align: 'end', label: 'Document password panel', at: 0 }],
    lines: ['Below your own fields is the Document password panel. The plugin adds it for you.'],
  },
  {
    ch: 2, id: 'tick', type: 'shot', img: '04-admin-panel-ticked', focus: [90, 582, 900, 420],
    visual: 'Checkbox ticked; New password and Confirm password fields appear.',
    marks: [{ box: [111, 692, 429, 30], label: '1. Tick', side: 'right', at: 0 }],
    lines: ['Tick Password protect this document, and two password fields appear.'],
  },
  {
    ch: 2, id: 'mismatch', type: 'shot', img: '05-admin-mismatch', focus: [90, 560, 900, 420],
    visual: 'Confirmation mismatch error.',
    marks: [{ box: [111, 875, 429, 30], at: 0 }],
    lines: ['You have to type the password twice. If the two do not match, the panel tells you.'],
  },
  {
    ch: 2, id: 'apply', type: 'shot', img: '06-admin-password-filled', focus: [90, 600, 900, 420],
    visual: 'Both fields filled, Apply protection settings highlighted.',
    marks: [{ box: [111, 692, 429, 277], label: '2. Type and confirm', side: 'right', at: 0 }, { box: [111, 918, 264, 52], label: '3. Apply', side: 'right', at: 1 }],
    lines: ['Enter it, confirm it,', 'and click Apply protection settings.'],
  },
  {
    ch: 2, id: 'publish', type: 'shot', img: '07-admin-applied', focus: [700, 0, 1220, 700],
    visual: 'Publish changes button becomes active.',
    marks: [{ box: [1579, 17, 188, 48], label: '4. Publish', at: 0 }],
    lines: ['Apply only fills in the form. Nothing changes until you save the document: here, Publish changes.'],
  },
  {
    ch: 2, id: 'saved', type: 'shot', img: '08-admin-saved', focus: [700, 560, 1220, 520],
    visual: 'Updated successfully toast.',
    marks: [{ box: [1341, 955, 534, 80], at: 0 }],
    lines: ['Saved. The password is stored as a salted scrypt hash, never as plain text.'],
    say: ['Saved. The password is stored as a salted S-crypt hash, never as plain text.'],
  },
  {
    ch: 2, id: 'list-badge', type: 'shot', img: '10-admin-list-protected', focus: [620, 150, 1200, 500],
    visual: 'List view with the Password Protection > Enabled column switched on.',
    marks: [{ box: [1570, 183, 118, 36], label: 'Columns', at: 0 }, { box: [806, 282, 324, 36], label: 'Switch this on', at: 0 }, { box: [1279, 543, 93, 39], label: 'Protected', at: 1 }],
    lines: ['To see which pages are locked, open Columns and switch on Password Protection, Enabled.', 'Locked pages get a Protected badge.'],
  },
  {
    ch: 2, id: 'change', type: 'shot', img: '06-admin-password-filled', focus: [90, 600, 900, 420],
    visual: 'Same panel, used to set a new password on a locked page.',
    marks: [{ box: [111, 692, 429, 277], label: 'Set a new password', side: 'right', at: 0 }],
    lines: [
      'To change the password, type a new one, apply, and save. To keep the current one, leave the fields blank and just save.',
      'A new password ends access for everyone who unlocked with the old one. To remove protection, untick the box, apply, and save.',
    ],
  },
  // visitor
  {
    ch: 3, id: 'lock', type: 'shot', img: '14-site-lock-screen', focus: [460, 140, 1000, 700],
    visual: 'Public lock screen.',
    marks: [{ box: [672, 556, 576, 188], label: 'UnlockForm from the plugin', side: 'right', at: 1 }],
    lines: [
      'Now the public site. A visitor who opens the page gets a lock screen instead of the content.',
      'The password form ships with the plugin. The page around it, and its styling, are yours.',
    ],
  },
  {
    ch: 3, id: 'wrong', type: 'shot', img: '15-site-wrong-password', focus: [460, 200, 1000, 700],
    visual: 'Wrong password: Invalid password.',
    marks: [{ box: [672, 763, 576, 68], at: 0 }],
    lines: [
      'A wrong password gets a plain answer: Invalid password.',
      'The unlock endpoint gives the same answer for a public or missing page, so it cannot be used to find out which pages exist or are locked.',
    ],
  },
  {
    ch: 3, id: 'typed', type: 'shot', img: '16-site-password-typed', focus: [460, 200, 1000, 700],
    visual: 'Correct password typed.',
    marks: [{ box: [672, 662, 576, 82], at: 0 }],
    lines: ['With the right password, click Unlock.'],
  },
  {
    ch: 3, id: 'unlocked', type: 'shot', img: '17-site-unlocked', focus: [380, 150, 1160, 780],
    visual: 'Full announcement, including embargo notes.',
    marks: [{ box: [498, 655, 924, 172], label: 'Decrypted for this visitor', side: 'below', at: 1 }],
    lines: ['The page refreshes, and the full announcement is there.', 'That includes the embargo notes, which are encrypted in the database.'],
  },
  {
    ch: 3, id: 'cookie', type: 'code', heading: 'Response to POST /api/pages/2/unlock (dev server)',
    code: [
      '200  { "ok": true }',
      '',
      'Set-Cookie: payload-pp.pages.2=eyJ0eXAiOiJ1…;',
      '  Max-Age=7200; Path=/; HttpOnly; SameSite=Lax',
      '',
      '# Secure is added when NODE_ENV=production',
    ],
    hi: [{ rows: [2], at: 0 }, { rows: [3], at: 1 }],
    lines: [
      'Unlocking sets a signed cookie for that one document. It never contains the password.',
      'JavaScript cannot read it, and by default it lasts two hours. In production it is also marked Secure.',
    ],
  },
  // editors + share
  {
    ch: 4, id: 'editor', type: 'shot', img: '18-site-signed-in-editor', focus: [380, 150, 1160, 780],
    visual: 'Same public URL while signed in as the admin.',
    marks: [{ box: [1081, 235, 341, 43], label: 'No password needed', at: 0 }],
    lines: [
      'Signed-in editors and admins do not need the password.',
      'By default, that means admin roles, accounts flagged canUpdate, and everyone in the users collection, so do not use that collection for public sign-ups.',
      'You can add your own rule; wrap it with createWhitelistUsers to keep the default ones.',
    ],
  },
  {
    ch: 4, id: 'mint', type: 'code', heading: 'POST /api/pages/2/share/mint  (adapted from the docs recipe)',
    code: [
      '# signed in as admin, sending { "ttlSeconds": 3600 }',
      '200  { "url": "http://localhost:3217/pages/2/preview?token=eyJ0eXAiOiJz…",',
      '       "expiresInSeconds": 3600 }',
      '',
      '# anonymous request',
      '403  { "error": "Forbidden" }',
    ],
    hi: [{ rows: [1, 2], at: 1 }, { rows: [5], at: 2 }],
    lines: [
      'For a client or a journalist, share links give temporary access without handing out the password.',
      'They are off by default. Your developer adds two small routes: one creates the link, and one opens it on your site.',
      'Restrict that step to privileged users. Here, an anonymous request is refused.',
    ],
  },
  {
    ch: 4, id: 'share', type: 'shot', img: '19-site-share-link',
    visual: 'A fresh browser opens the share link and lands on the unlocked page.',
    marks: [{ box: [426, 175, 1068, 712], label: 'Via share link', side: 'right', at: 0 }],
    lines: [
      'The reviewer opens the link and lands on the page, already unlocked.',
      'Treat it like a key: anyone holding the link can use it until it expires or the password changes.',
    ],
  },
  {
    ch: 4, id: 'revoked', type: 'shot', img: '20-site-locked-again', focus: [460, 140, 1000, 700],
    visual: 'After the password was changed, the earlier visitor is locked out again.',
    marks: [{ box: [600, 175, 720, 629], label: 'Password changed', side: 'right', at: 0 }],
    lines: ['And after a password change, the earlier visitor sees the lock screen again. The old share link now fails too.'],
  },
  // data
  {
    ch: 5, id: 'admin-decrypted', type: 'shot', img: '09-admin-locked-reload', focus: [40, 300, 1100, 600],
    visual: 'Admin shows the embargo notes in plain text on a locked page.',
    marks: [{ box: [90, 495, 900, 57], align: 'end', label: 'Readable to editors', at: 0 }],
    lines: ['With encryptFields, listed text fields are encrypted when a page is locked. Editors still read them normally in the admin.'],
    say: ['With encrypt fields, listed text fields are encrypted when a page is locked. Editors still read them normally in the admin.'],
  },
  {
    ch: 5, id: 'db', type: 'code', heading: 'The same row, read straight from the SQLite database',
    code: [
      'embargo_notes =',
      '  enc-v1$0UTOb7bV8IR4Q70z$GisL7n4a7vbt8hnhjAImaA$W…',
      '',
      'password_protection_hash =',
      '  scrypt-v1$kzI0AMjNQ9gGlbP9na…',
    ],
    hi: [{ rows: [0, 1], at: 0 }],
    lines: [
      'In the database, the current copy is ciphertext. But versions saved before you locked the page still hold the plain text.',
      'This covers top-level text fields only. If you add encryption to pages that are already locked, save them again from the admin.',
    ],
  },
  {
    ch: 5, id: 'public-fields', type: 'shot', img: '13-site-newsroom', focus: [380, 250, 1160, 560],
    visual: 'Newsroom list: the locked page shows its slug, not its title.',
    marks: [{ box: [1212, 472, 243, 43], label: 'slug stays visible', at: 0 }],
    lines: ['publicFields does the opposite. The slug stays visible, even while the rest of the page is locked.'],
    say: ['Public fields does the opposite. The slug stays visible, even while the rest of the page is locked.'],
  },
  {
    ch: 5, id: 'stub', type: 'code', heading: 'Anonymous REST requests (real responses)',
    code: [
      'GET /api/pages/2',
      '200  { "id": 2, "passwordProtected": true,',
      '       "slug": "atlas-2-launch", "title": "" }',
      '',
      'GET /api/pages?where[body][contains]=Atlas',
      '400  Password-protected content: filtering on "body"',
      '     is not allowed. …',
    ],
    hi: [{ rows: [1, 2], at: 0 }, { rows: [4, 5, 6], at: 1 }],
    lines: [
      'The API returns a stub: the id, a passwordProtected flag, your public fields, and required text fields left empty.',
      'Searching hidden content is refused with a 400, so a query cannot be used to guess what is inside. Make sure anything you list as public really is public.',
    ],
  },
  // versions + rate limit
  {
    ch: 6, id: 'versions', type: 'shot', img: '11-admin-versions',
    visual: 'Admin Versions tab of the locked page.',
    marks: [{ box: [90, 209, 1740, 225], at: 0 }],
    lines: ['Drafts and versions work as usual. Editors see the full history in the Versions tab.'],
  },
  {
    ch: 6, id: 'version-diff', type: 'shot', img: '12-admin-version-detail', focus: [0, 300, 1440, 620],
    visual: 'Version comparison: Enabled false to true, Version 0 to 1.',
    marks: [{ box: [90, 488, 1290, 100], align: 'end', label: 'Protection switched on', at: 0 }],
    lines: ['The comparison even shows when protection was switched on.'],
  },
  {
    ch: 6, id: 'versions-public', type: 'code', heading: 'Anonymous GET /api/pages/versions  (demo only: public version reads switched on)',
    code: [
      '# saved while locked',
      '{ "passwordProtected": true, "slug": "atlas-2-launch", "title": "" }',
      '',
      '# saved BEFORE the page was locked',
      '{ "title": "Atlas 2.0 launch announcement",',
      '  "body": "Today we are introducing Atlas 2.0: …",',
      '  "embargoNotes": "Do not share before 3 March, …", … }',
    ],
    hi: [{ rows: [0, 1], at: 0 }, { rows: [3, 4, 5, 6], at: 1 }],
    lines: [
      'If someone without rights can read versions, locked ones come back as stubs, and the unlock cookie never opens history.',
      'One important detail: a version saved before the page was locked is returned as saved, embargo notes included, because it was public then. So control who can read versions.',
    ],
  },
  {
    ch: 6, id: 'rate', type: 'shot', img: '21-site-rate-limited', focus: [460, 200, 1000, 700],
    visual: 'Sixth wrong attempt: Too many unlock attempts.',
    marks: [{ box: [672, 763, 576, 68], label: '429 + Retry-After', side: 'right', at: 0 }],
    lines: [
      'Unlock attempts are rate limited: by default, five per minute for each document.',
      'The limit is per page, not per visitor, so someone who keeps guessing can keep real readers locked out.',
      'If you run more than one server, use the Redis rate limiter.',
    ],
  },
  // next + doctor
  {
    ch: 7, id: 'loader', type: 'code', heading: 'app/(frontend)/pages/[id]/page.tsx  (excerpt)',
    code: [
      'const { user } = await payload.auth({ headers: await headers() })',
      'const doc = await withPasswordGateByID({',
      "  payload, collection: 'pages', id,",
      '  nextCookies: await cookies(),',
      '  ...(user ? { user } : {}),',
      '})   // full page also maps NotFound to notFound()',
      '',
      'if (doc.passwordProtected === true) {',
      '  return <UnlockClient collection="pages" id={id} />',
      '}',
    ],
    hi: [{ rows: [1, 2, 3, 4, 5], at: 1 }, { rows: [7, 8, 9], at: 2 }],
    lines: [
      "Under the hood, don't call Payload's Local API directly on public pages: it cannot see the visitor's unlock cookie.",
      'Use a gated loader such as withPasswordGateByID. It reads the cookie and the signed-in user, and decrypts for allowed readers.',
      'If the result is locked, render the unlock form. And never cache these responses at a CDN.',
    ],
    say: [
      "Under the hood, don't call Payload's Local API directly on public pages: it cannot see the visitor's unlock cookie.",
      'Use a gated loader, such as with password gate by I D. It reads the cookie and the signed-in user, and decrypts for allowed readers.',
      'If the result is locked, render the unlock form. And never cache these responses at a C D N.',
    ],
  },
  {
    ch: 7, id: 'doctor-fail', type: 'code', heading: 'npx document-password-doctor .   (with a deliberately unsafe route added)',
    code: [
      'FAIL  C-UNGATED-PATH (src/app/(frontend)/api-preview/route.ts)',
      '      Collection "pages": code loads/returns docs without a',
      '      gated loader … — locked content may leak',
      'FAIL  C-PUBLIC-SURFACE (src/app/(frontend)/api-preview/route.ts)',
      '…',
      'Summary: 11 PASS, 5 WARN, 3 FAIL',
      'doctor failed',
    ],
    hi: [{ rows: [0, 1, 2, 3], at: 1 }],
    lines: [
      'The included doctor script audits your app for mistakes like this.',
      'We added a route that returns a page without a gated loader, and it fails the check.',
    ],
  },
  {
    ch: 7, id: 'doctor-pass', type: 'code', heading: 'npx document-password-doctor .   (route removed)',
    code: [
      'PASS  C-GATED-PATH (src/app/(frontend)/page.tsx)',
      'PASS  C-GATED-PATH (src/app/(frontend)/pages/[id]/page.tsx)',
      '…',
      'PASS  C-COL-SECURE-PATHS',
      'WARN  R-MEDIA: media/file URLs are not gated …',
      '…',
      'Summary: 12 PASS, 5 WARN, 0 FAIL',
      'doctor passed',
    ],
    hi: [{ rows: [6, 7], at: 0 }],
    lines: ['Remove it, and the app passes. The doctor reads your source code, so it is a helpful aid, not proof of security.'],
  },
  // limits
  {
    ch: 8, id: 'limits', type: 'list', heading: 'Know the limits',
    items: ['Images and file URLs are NOT locked', 'No scheduled release: you unlock by saving', 'A leaked payload secret lets tokens be forged'],
    hi: [{ rows: [0], at: 0 }, { rows: [1], at: 1 }, { rows: [2], at: 2 }],
    lines: [
      'Before you rely on it, know the limits. Media and file URLs are not protected.',
      'Nothing unlocks on a schedule: on launch day, someone unticks the box and saves.',
      'And keep your Payload secret safe, because whoever has it can forge unlock tokens.',
    ],
  },
  // why
  {
    ch: 9, id: 'why-gap', type: 'list', heading: "Doesn't this already exist?",
    items: ['Payload access control: per-user login', 'Older plugin: built for Payload 0.x', 'Site-wide gates: a whole site or static file'],
    hi: [{ rows: [0], at: 0 }, { rows: [1], at: 1 }, { rows: [2], at: 2 }],
    lines: [
      "Doesn't this already exist? Payload's access control is per user login, with no built-in shared password for one document.",
      'An older plugin was built for Payload 0.x, not Payload 3.',
      'Site-wide gates, like basic auth, lock a whole site or a static file.',
    ],
    say: [
      "Doesn't this already exist? Payload's access control is per user login, with no built-in shared password for one document.",
      'An older plugin was built for Payload zero point x, not Payload 3.',
    ],
  },
  {
    ch: 9, id: 'why-adds', type: 'list', heading: 'What this plugin adds: the lock is enforced in Payload',
    items: ['REST, GraphQL and the Local API', 'Versions, relationships and populated joins', '400 on filtering by hidden fields', 'Hashed passwords and signed unlock cookies', 'Encryption, share links, editors, rate limits'],
    hi: [{ rows: [0, 1, 2], at: 0 }, { rows: [3, 4], at: 1 }],
    lines: [
      'This plugin enforces the lock inside Payload itself, across its APIs, versions and relationships.',
      'It also brings hashed passwords, share links and more.',
    ],
  },
  {
    ch: 9, id: 'end', type: 'end',
    lines: ['One page, one password, and the rest of your site stays open. To learn more, use the link in the description.'],
  },
]
