# Voiceover script: Payload document password walkthrough

Read-aloud version of `script.md`: only the narration, in order, with each scene's time slot and what is on screen. Times are for the current 6:58 cut (synthetic voice at about 185 words per minute). Title cards have no voiceover; leave about 2.5 s of silence there.

### Scene 1 (0:00 to 0:13, 14.0 s)
*On screen: `screenshots/13-site-newsroom.png`. Public newsroom: two open pages, one protected page showing only its slug.*

Your announcement is written, but it is not public yet.

This plugin for Payload CMS 3 puts a password on that one page, while the others stay open.

Here is every key feature, from the admin panel to what your visitors see.

## Chapter 1: Why we built this

### Scene 2 (0:16 to 0:38, 21.8 s)
*On screen: List card: Payload access control: per-user login / Older plugin: built for Payload 0.x / Site-wide gates: a whole site or static file / Front-end-only lock: API still readable*

Doesn't this already exist? Payload's access control is per user login, with no built-in shared password for one document.

An older plugin was built for Payload 0.x, not Payload 3.

Site-wide gates, like basic auth, lock a whole site or a static file.

And a lock only in your front end leaves the content readable through the API.

### Scene 3 (0:38 to 0:50, 12.2 s)
*On screen: List card: REST, GraphQL and the Local API / Versions, relationships and populated joins / 400 on filtering by hidden fields / Hashed passwords and signed unlock cookies / Encryption, share links, editors, rate limits*

This plugin enforces the lock inside Payload itself, across its APIs, versions and relationships.

It also brings hashed passwords, share links and more. Here is how it works.

## Chapter 2: Developer setup

### Scene 4 (0:52 to 1:08, 16.0 s)
*On screen: Code card: payload.config.ts (the demo site)*

Setup starts in your Payload config: choose which collections can be locked.

List your trusted origins. They are required: with an empty list, unlocking is refused.

Field encryption, public fields and share links are optional. We will see each one.

### Scene 5 (1:08 to 1:20, 11.2 s)
*On screen: Code card: Terminal*

Install the plugin from npm, using npm or pnpm.

Then regenerate the import map, so the admin can load the password panel, and regenerate your types.

## Chapter 3: Locking a page

### Scene 6 (1:22 to 1:29, 7.2 s)
*On screen: `screenshots/01-admin-pages-list.png`. Admin list of the pages collection.*

In the admin, open the page you want to protect. Here, it is the Atlas 2.0 launch announcement.

### Scene 7 (1:29 to 1:35, 5.5 s)
*On screen: `screenshots/03-admin-panel-off.png`. Edit view with the Document password panel, not yet protected.*

Below your own fields is the Document password panel. The plugin adds it for you.

### Scene 8 (1:35 to 1:40, 5.1 s)
*On screen: `screenshots/04-admin-panel-ticked.png`. Checkbox ticked; New password and Confirm password fields appear.*

Tick Password protect this document, and two password fields appear.

### Scene 9 (1:40 to 1:46, 6.0 s)
*On screen: `screenshots/05-admin-mismatch.png`. Confirmation mismatch error.*

You have to type the password twice. If the two do not match, the panel tells you.

### Scene 10 (1:46 to 1:51, 4.9 s)
*On screen: `screenshots/06-admin-password-filled.png`. Both fields filled, Apply protection settings highlighted.*

Enter it, confirm it,

and click Apply protection settings.

### Scene 11 (1:51 to 1:58, 7.0 s)
*On screen: `screenshots/07-admin-applied.png`. Publish changes button becomes active.*

Apply only fills in the form. Nothing changes until you save the document: here, Publish changes.

### Scene 12 (1:58 to 2:04, 6.0 s)
*On screen: `screenshots/08-admin-saved.png`. Updated successfully toast.*

Saved. The password is stored as a salted scrypt hash, never as plain text.

### Scene 13 (2:04 to 2:13, 8.8 s)
*On screen: `screenshots/10-admin-list-protected.png`. List view with the Password Protection > Enabled column switched on.*

To see which pages are locked, open Columns and switch on Password Protection, Enabled.

Locked pages get a Protected badge.

### Scene 14 (2:13 to 2:29, 16.7 s)
*On screen: `screenshots/06-admin-password-filled.png`. Same panel, used to set a new password on a locked page.*

To change the password, type a new one, apply, and save. To keep the current one, leave the fields blank and just save.

A new password ends access for everyone who unlocked with the old one. To remove protection, untick the box, apply, and save.

## Chapter 4: What visitors see

### Scene 15 (2:32 to 2:43, 11.6 s)
*On screen: `screenshots/14-site-lock-screen.png`. Public lock screen.*

Now the public site. A visitor who opens the page gets a lock screen instead of the content.

The password form ships with the plugin. The page around it, and its styling, are yours.

### Scene 16 (2:43 to 2:56, 12.2 s)
*On screen: `screenshots/15-site-wrong-password.png`. Wrong password: Invalid password.*

A wrong password gets a plain answer: Invalid password.

The unlock endpoint gives the same answer for a public or missing page, so it cannot be used to find out which pages exist or are locked.

### Scene 17 (2:56 to 2:59, 3.5 s)
*On screen: `screenshots/16-site-password-typed.png`. Correct password typed.*

With the right password, click Unlock.

### Scene 18 (2:59 to 3:07, 8.2 s)
*On screen: `screenshots/17-site-unlocked.png`. Full announcement, including embargo notes.*

The page refreshes, and the full announcement is there.

That includes the embargo notes, which are encrypted in the database.

### Scene 19 (3:07 to 3:19, 11.9 s)
*On screen: Code card: Response to POST /api/pages/2/unlock (dev server)*

Unlocking sets a signed cookie for that one document. It never contains the password.

JavaScript cannot read it, and by default it lasts two hours. In production it is also marked Secure.

## Chapter 5: Editors and share links

### Scene 20 (3:22 to 3:40, 18.1 s)
*On screen: `screenshots/18-site-signed-in-editor.png`. Same public URL while signed in as the admin.*

Signed-in editors and admins do not need the password.

By default, that means admin roles, accounts flagged canUpdate, and everyone in the users collection, so do not use that collection for public sign-ups.

You can add your own rule; wrap it with createWhitelistUsers to keep the default ones.

### Scene 21 (3:40 to 3:58, 18.6 s)
*On screen: Code card: POST /api/pages/2/share/mint  (adapted from the docs recipe)*

For a client or a journalist, share links give temporary access without handing out the password.

They are off by default. Your developer adds two small routes: one creates the link, and one opens it on your site.

Restrict that step to privileged users. Here, an anonymous request is refused.

### Scene 22 (3:58 to 4:09, 10.5 s)
*On screen: `screenshots/19-site-share-link.png`. A fresh browser opens the share link and lands on the unlocked page.*

The reviewer opens the link and lands on the page, already unlocked.

Treat it like a key: anyone holding the link can use it until it expires or the password changes.

### Scene 23 (4:09 to 4:16, 7.4 s)
*On screen: `screenshots/20-site-locked-again.png`. After the password was changed, the earlier visitor is locked out again.*

And after a password change, the earlier visitor sees the lock screen again. The old share link now fails too.

## Chapter 6: Encryption and public fields

### Scene 24 (4:19 to 4:26, 7.7 s)
*On screen: `screenshots/09-admin-locked-reload.png`. Admin shows the embargo notes in plain text on a locked page.*

With encryptFields, listed text fields are encrypted when a page is locked. Editors still read them normally in the admin.

### Scene 25 (4:26 to 4:42, 15.4 s)
*On screen: Code card: The same row, read straight from the SQLite database*

In the database, the current copy is ciphertext. But versions saved before you locked the page still hold the plain text.

This covers top-level text fields only. If you add encryption to pages that are already locked, save them again from the admin.

### Scene 26 (4:42 to 4:48, 6.5 s)
*On screen: `screenshots/13-site-newsroom.png`. Newsroom list: the locked page shows its slug, not its title.*

publicFields does the opposite. The slug stays visible, even while the rest of the page is locked.

### Scene 27 (4:48 to 5:06, 17.7 s)
*On screen: Code card: Anonymous REST requests (real responses)*

The API returns a stub: the id, a passwordProtected flag, your public fields, and required text fields left empty.

Searching hidden content is refused with a 400, so a query cannot be used to guess what is inside. Make sure anything you list as public really is public.

## Chapter 7: Drafts, versions, rate limits

### Scene 28 (5:09 to 5:14, 5.5 s)
*On screen: `screenshots/11-admin-versions.png`. Admin Versions tab of the locked page.*

Drafts and versions work as usual. Editors see the full history in the Versions tab.

### Scene 29 (5:14 to 5:18, 4.2 s)
*On screen: `screenshots/12-admin-version-detail.png`. Version comparison: Enabled false to true, Version 0 to 1.*

The comparison even shows when protection was switched on.

### Scene 30 (5:18 to 5:36, 17.9 s)
*On screen: Code card: Anonymous GET /api/pages/versions  (demo only: public version reads switched on)*

If someone without rights can read versions, locked ones come back as stubs, and the unlock cookie never opens history.

One important detail: a version saved before the page was locked is returned as saved, embargo notes included, because it was public then. So control who can read versions.

### Scene 31 (5:36 to 5:52, 15.3 s)
*On screen: `screenshots/21-site-rate-limited.png`. Sixth wrong attempt: Too many unlock attempts.*

Unlock attempts are rate limited: by default, five per minute for each document.

The limit is per page, not per visitor, so someone who keeps guessing can keep real readers locked out.

If you run more than one server, use the Redis rate limiter.

## Chapter 8: Next.js and the doctor

### Scene 32 (5:54 to 6:15, 20.7 s)
*On screen: Code card: app/(frontend)/pages/[id]/page.tsx  (excerpt)*

Under the hood, don't call Payload's Local API directly on public pages: it cannot see the visitor's unlock cookie.

Use a gated loader such as withPasswordGateByID. It reads the cookie and the signed-in user, and decrypts for allowed readers.

If the result is locked, render the unlock form. And never cache these responses at a CDN.

### Scene 33 (6:15 to 6:24, 9.0 s)
*On screen: Code card: npx document-password-doctor .   (with a deliberately unsafe route added)*

The included doctor script audits your app for mistakes like this.

We added a route that returns a page without a gated loader, and it fails the check.

### Scene 34 (6:24 to 6:32, 7.8 s)
*On screen: Code card: npx document-password-doctor .   (route removed)*

Remove it, and the app passes. The doctor reads your source code, so it is a helpful aid, not proof of security.

## Chapter 9: Limits and next steps

### Scene 35 (6:34 to 6:50, 16.0 s)
*On screen: List card: Images and file URLs are NOT locked / No scheduled release: you unlock by saving / A leaked payload secret lets tokens be forged*

Before you rely on it, know the limits. Media and file URLs are not protected.

Nothing unlocks on a schedule: on launch day, someone unticks the box and saves.

And keep your Payload secret safe, because whoever has it can forge unlock tokens.

### Scene 36 (6:50 to 6:58, 7.7 s)
*On screen: End card with npm page and contact link*

One page, one password, and the rest of your site stays open. To learn more, use the link in the description.
