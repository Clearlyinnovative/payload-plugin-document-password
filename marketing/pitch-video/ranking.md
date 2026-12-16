# Ranking

Mean of the three reviewers' weighted totals ([reviews.md](reviews.md)).

| Rank | Script | A | B | C | Mean | Runtime |
|---|---|---|---|---|---|---|
| 1 | [Script 2: "Written. Not public yet."](script-2.md) (content and marketing lead) | 8.05 | 7.70 | 7.90 | **7.88** | 1:58 |
| 2 | [Script 3: "The read paths"](script-3.md) (security-minded CTO) | 7.40 | 8.08 | 7.55 | **7.68** | 1:59 |
| 3 | [Script 1: "Just This One Page"](script-1.md) (agency or dev lead) | 7.68 | 7.25 | 6.50 | **7.14** | 1:48 |

## Rationale

- **Script 2 wins** on clarity and accuracy. No reviewer found a flatly false line. Two of three ranked it first. Its weaknesses are a slow open and an overloaded developer-setup card, both cheap to fix.
- **Script 3 is close** (0.20 behind) with the strongest hook (9/10 from all three). It has a factual error all three caught: versions saved before a page was locked are returned as saved, so "History stays stubbed" is wrong. It must not be produced without that fix. It is the better choice if the buyer you want is technical.
- **Script 1 is third**: 20 s of generic risk before the product appears, unreadable text in places, and it does not say the developer has to build the visitor's unlock screen.

The margin between first and second is small, and these are AI reviewers, not audience testing.

## Top fixes for the winner (script 2)

Not yet applied to `script-2.md`.

1. **Hook inside 5 s** (all three). Open on the client's ask, e.g. "Your client wants to see it today. It isn't public yet."
2. **Rebuild scene 9** (all three). Replace the heading, list and footnote with three plain lines: developer installs it (including the admin import map), adds the password screen and connects public pages safely, handles hosting and caching.
3. **Say who skips the password** (A, C). By default, signed-in editors, admins and any account in the `users` collection see the page without it.
4. **Reword scene 4** (C). The developer connects the public pages; the password screen is not what hides the content.
5. **Rebalance time** (B). Scene 3 is slow; give the seconds to scene 9 and the CTA, and give the CTA a concrete payoff.
6. Smaller: redraw the Save button (greyed out in the screenshot, A); "an authorised editor" unticks the box (B, C); preview links also need the option turned on and a redeem page (A).

## Needed before production

- A real `[CONTACT-URL]`, and agreement to offer the demo the CTA promises (no doc offers one).
