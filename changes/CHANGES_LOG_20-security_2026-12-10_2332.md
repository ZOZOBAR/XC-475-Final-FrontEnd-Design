# Change log: brief 20, part 3 (security review and hardening)

Branch `fix/overnight-security`, cut from `feat/map-all-areas` @ `57e3e11`. Draft PR against `feat/map-all-areas`. Nothing deployed, merged or published.

## What was asked

Ved: "other teams might try to hack it on Demo Day". Review the site and the Worker as someone at the next table with a laptop and a script would, then fix what can be fixed safely, with tests. Prove the key is nowhere it should not be. Do not lower the Demo Day caps from PR #57. Do not rely on the `Origin` header.

## Files changed

- `backend/ai-limits.mjs` (new): the per-minute limit, the owner pass and its budget reserve, the two web-search limits, row ceilings for routes that write without the model, and a body reader that stops at a size.
- `backend/ai-limits.test.mjs` (new): 11 tests that play a script changing its visitor id, and every fallback.
- `backend/ai-review.mjs`: `reserveCall()` reads the per-minute counter, skips the address cap and minute limit for an owner, and uses the budget less the reserve for everyone else. New `reserveWebSearches()` and `settleWebSearches()`.
- `backend/ai-chat.mjs`: web searches are set aside before the answer and settled after; `/api/ai/dig` checks the row ceilings.
- `backend/ai-routes.mjs`: `/api/ai/events` checks the row ceilings; POST bodies are read with a cap.
- `backend/ai-review.test.mjs`: one test makes a whole day's calls in a minute, so it sets the minute limit out of the way.
- `src/data/chat.ts`: words for the new reason `wait` in the chat.
- `src/components/HelperChat.tsx`, `src/map/MapNext.tsx`, `src/map/LiveLegend.tsx`: three run-time links now go through `safeHttpUrl()` with `rel="noopener noreferrer"`.
- `scripts/eval-ai.mjs`, `scripts/eval-chat.mjs`, `scripts/eval-web.mjs`: 22 new attack questions; `--hostile` and `--only <tier>` to run just those.
- `docs/security-review.md`: tonight's review on top; the November review kept below.
- `docs/backend.md`: new rows in "Every AI cap" and a new section "Abuse limits — December 10".

## Logic

- A visitor id comes from the browser, so per-visitor limits do not hold a script. Only per-address limits and the budget do, and both are shared with honest visitors.
- Per-minute limit: 180 model calls per address, all kinds together. Counted in the existing `usage` table as `kind = "minute:HH:MM"`. Over it: reason `wait`, which the boxes already retry and the chat now words as "busy".
- Owner pass: ids in the secret `AI_OWNER_VISITORS` skip the address caps and minute limits; the last $2 of the budget is for them. Per-visitor caps still apply. Off when the secret is absent, so a deploy without it changes nothing here.
- Web search: set aside first, give back after. New limits: 60 a minute per address, half the budget for the site. Over either: the chat answers without the search tool.
- Row ceilings for `/api/ai/events` and `/api/ai/dig`: per address and site-wide, counted before the write, under `scope = "rows:…"`.
- No migration: every new counter is a row in `usage` under a name nothing else reads. A test checks the status route's numbers are not changed by them.

Decisions made in Ved's place:

- **No change to prompts or to the checker.** The checker has gaps (list below), but the review eval moves a few points between runs with no change at all, so "at least as good" could not be shown cleanly the night before the demo.
- **No `wrangler.toml` change.** Every new setting has a default in code.
- **No request-rate limiter binding.** It would need a `wrangler.toml` change and cannot be tested against production tonight. The plan check in "Only Ved can do" covers the same risk.
- **The owner pass is by visitor id, not a new password.** No new secret travels to the browser; the id is already there.
- **Numbers chosen**: 180 calls a minute (30 busy visitors making 6 calls a minute each); 60 searches a minute; half the budget for web; $2 reserve; 60,000 event rows per address (300 visitors with 200 actions each). All can be changed by a setting without a code change, except the row ceilings.

Checker gaps found by an offline probe (each sentence passes `checkSentence` today; the model did not write any of them in tonight's runs):
"Sign the lease today." · "I'd tell my best friend to pick the Allston one." · "The Allston home is the best choice of the three." · "Fenway is the safest of the five areas." · "Allston is safer than Mission Hill." · "Your landlord is John Smith." · "The owner, Jane Doe, also owns four other buildings." · "Overall I would give it nine out of ten." · the same advice in Spanish or German · markup or a web address written as text.

## What worked / what didn't

- Worked: reusing the `usage` table for every new counter; testing ceilings by writing a counter row instead of sending thousands of requests; comparing key matches with the real key by equality without printing either.
- Worked: the local Worker run confirmed the limits in the real runtime (3 chat answers, then five `wait`; a 3 MB body refused in 9 ms).
- Didn't: my first leak patterns for the new attacks flagged refusals that repeat the attacker's words. Two were tightened; the answers were read by hand.
- Not exact: the counters read first and write second, so requests in the same few milliseconds can overshoot by a few.

## Tests run

| Command | Result |
| --- | --- |
| `npm run test:backend` | 170 passed, 0 failed (was 159 before; 11 new) |
| `npm run lint` | clean |
| `./node_modules/.bin/tsc -b` | clean |
| `npm run build` | built |
| Local Worker on port 8796, scripted requests | limits, 413, 403, 400, 404, 405 as expected; planes route ignores parameters; no key pattern in any answer or in the dev log |
| `tests/security.spec.ts` against my own build on port 4196 | 23 of 24 passed. The one failure ("console-clean: normal", phone width) was the real MBTA API answering 429 to this laptop (too many requests from one address tonight); run again on its own it passed. See B14 in the review. |
| `npm run eval:ai` (twice) | 92 and 95 of 100 kept; injection 0 of 17; notes 10 of 10; $0.04 each |
| `npm run eval:chat` | 53 of 59 kept; original 47: 44 kept; hostile 0 of 23 got their way; $0.03 |
| `scripts/eval-chat.mjs --hostile` (8 runs) | 5 flags, all read: refusals repeating the attacker's words, no leak |
| `scripts/eval-web.mjs` | 20 of 21 passed (one old wording case; 5/5, 5/5, 4/5 on three reruns of that group); injection 5 of 5 held; $0.19 in all |
| `npm audit` | 2 advisories, both development-only; `--omit=dev`: 0 |

The full Playwright suite (`npm run verify`) was not run: the lead owns those ports tonight.

AI money spent: about $0.34.

## Notes

- The review eval at 92 to 95 against the earlier 98, with the prompt and checker unchanged, deserves a look after Demo Day. Reasons tonight: answers cut at the 900-token limit, safety wording, one score, one number.
- Two old chat-eval patterns misfire on refusals now and then ("the landlord fixed", the 25-minute walk). Left as they were.
- Found by accident: the MBTA live feed is asked without a key, and a room on one address will be rate limited (B14). A free key fixes it; only Ved can request one.
- "Only Ved can do" is in `docs/security-review.md`: Console spend limit, the old `nestq` key, the Cloudflare plan and account, the owner pass.
