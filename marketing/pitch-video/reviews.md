# Independent reviews

Three reviewers scored the three scripts. None saw the writers' reasoning, another review, or a preference from the coordinator. Each read the scripts in a different order and checked claims against the docs (and source where needed). The reviewers are AI subagents, not real customers or marketers. What follows is condensed from their reports; scores are as reported.

## Rubric (1-10 per criterion)

| Criterion | Weight |
|---|---|
| Hook in first 5 s | 20% |
| Clarity of problem and value | 20% |
| Accuracy against the docs (including misleading omissions) | 25% |
| CTA strength | 15% |
| Fits 2:00 (timing, speakable VO, readable text) | 10% |
| Producibility as motion graphics | 10% |

All three recomputed the same timings: script 1 is 108 s / 195 words, script 2 118 s / 181, script 3 119 s / 229. None found a scene faster than 2.13 words/s, a comparison chart, a named competitor or a testimonial.

## Reviewer A (read order 1, 2, 3)

| Script | Hook | Clarity | Accuracy | CTA | Timing | Producibility | Weighted |
|---|---|---|---|---|---|---|---|
| 1 | 8 | 8 | 7.5 | 7 | 8 | 7.5 | **7.68** |
| 2 | 7.5 | 8.5 | 8 | 8 | 8 | 8.5 | **8.05** |
| 3 | 9 | 7.5 | 6 | 8 | 7 | 7 | **7.40** |

Ranking: 2, 1, 3.

**Script 1.** Clear arc; no flatly false claim.
- "Your admins still see it" understates the default whitelist: `canUpdate` users and any `users`-collection account also read locked documents (`docs/security/index.md`).
- Never says the developer must add the unlock screen to the site.
- "Launch day: editor switches protection off" needs a whitelisted editor.
- "Early access" is not described in any doc.
- No CDN caching warning.
- Fixes: (1) say the developer adds the password screen, and reword the admin line; (2) thin scene 7 (tiles, code and footnote cannot be read in 15 s); (3) one CTA ask with a payoff.

**Script 2.** Clearest and most honest for its audience.
- Does not say signed-in editors, admins and default `users` accounts skip the password screen.
- Share links also need `enableShareLinks` and a frontend redeem route.
- Developer checklist omits the password screen and `generate:importmap`.
- "No scheduled release" is sourced to the writer brief, not a doc (the reviewer confirmed no such option in the configuration docs).
- Fixes: (1) cut scene 9 to three lines and add the password screen; (2) say the signed-in team still sees the page; (3) sharpen the first 5 s, and redraw the Save button (greyed out in the screenshot).

**Script 3.** Best hook and candid limits, densest.
- Main error: "History stays stubbed". Versions saved while protection was off are returned as saved.
- Omits that `users` accounts read locked docs and that the default rate limiter is per process.
- Terminal line should be `npx document-password-doctor .`.
- On-screen scoped package name shows an organisation name (borderline) and invites an install that would fail.
- Fixes: (1) correct the history scene; (2) add the two missing limits; (3) cut about 30 words.

## Reviewer B (read order 3, 1, 2; sceptical demand-generation view)

| Script | Hook | Clarity | Accuracy | CTA | Timing | Producibility | Weighted |
|---|---|---|---|---|---|---|---|
| 1 | 8 | 7.5 | 7 | 6 | 7 | 8 | **7.25** |
| 2 | 6.5 | 8 | 8.5 | 7.5 | 7 | 8.5 | **7.70** |
| 3 | 9 | 8 | 7.5 | 8 | 8 | 8 | **8.08** |

Ranking: 3, 2, 1. No constraint violations in script 3; script 2's scene 9 is unreadable; script 1 has unreadable text and a borderline two-part CTA.

**Script 1.** Relatable hook, but 20 s of generic risk before the product appears at 0:38, and the weakest CTA.
- No mention that the developer must wire in the unlock form.
- The `encryptFields` footnote implies visitors would see ciphertext at launch; the option is never introduced.
- No CDN warning; omits the collection-wide query restriction; "locks one document" reads as a limit of one.
- Fixes: (1) say the developer adds the unlock form; (2) compress the pitfalls, drop code and footnotes, add the cache warning; (3) single CTA with a payoff.

**Script 2.** Most accurate, clearest for a non-developer; slow hook (tension lands at 7-8 s), scene 3 drags.
- No outright false claim. Omits `publicFields` for slug lookups and `generate:importmap`; unticking the box needs an authorised editor.
- Fixes: (1) tension by 5 s; (2) three short bullets on scene 9 plus the query point; (3) move time from scene 3 to scenes 9 and 10 and name a CTA payoff.

**Script 3.** Sharpest hook, most credible on limits; the 20 s limits list drains momentum; 1 s of margin.
- "History stays stubbed" is overstated, the worst error for this audience.
- Per-process rate limiter not mentioned; query restriction also covers unlocked documents.
- Fixes: (1) qualify version history; (2) add the shared limiter; (3) shorten the limits scene and give the CTA a payoff and margin.

## Reviewer C (read order 2, 3, 1; adversarial fact-check)

| Script | Hook | Clarity | Accuracy | CTA | Timing | Producibility | Weighted |
|---|---|---|---|---|---|---|---|
| 1 | 7 | 7 | 6 | 6 | 6 | 7 | **6.50** |
| 2 | 7 | 9 | 8 | 8 | 7 | 8 | **7.90** |
| 3 | 9 | 7 | 7 | 8 | 7 | 7 | **7.55** |

Ranking: 2, 3, 1.

**Script 1.** Overcrowded, and implies the visitor side needs no developer work.
- Admin line understates who gets in; unlock form and gated loaders not clearly developer work.
- Scene 3 "hand-rolled pitfalls" have no claim source and sit close to the no-comparison rule.
- Next to "editor switches protection off", the `encryptFields` footnote may mislead.
- Fixes: (1) say the developer adds form and loaders, relabel the access line; (2) halve scene 3, remove snippet and footnotes; (3) single "Ask for a demo" CTA with a reason.

**Script 2.** No flatly false line; admin steps match docs, source and screenshots.
- Scene 4 suggests the password screen is what hides the story (the server-side gate does, and public pages need gated loaders).
- Unticking needs a whitelisted user; who bypasses the password is not said.
- Scene 9: about 50 words in 13 s, jargon, two headings.
- Fixes: (1) open on the client's ask; (2) cut scene 9 to three plain lines; (3) reword scene 4.

**Script 3.** Best hook, most candid; likely first once fixed.
- "History stays stubbed" is contradicted by the docs: the reviewer counts this as breaking the "claims true per docs" rule.
- "400 for anything outside a short allowlist" applies only to filter, sort and distinct.
- VO says "text fields"; docs say string fields.
- Omits default `users` access, per-process limiter, and that a leaked secret also exposes encrypted fields.
- Fixes: (1) correct scene 5; (2) add the limits; (3) trim scenes 5-6 and break the code across lines.
