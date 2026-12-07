# Change log — brief 12, PR 1: Cloudflare Worker and D1 (2026-12-06 22:38 ET)

Branch `feat/cf-worker-d1` → draft PR into `demo-day`. Later PRs of brief 12 add an `## Update` section here.

## What was asked
Brief 12, part A: run the existing API from Ved's own Cloudflare account with a D1 database; a script loads the shown listings' facts from Dhruv's files and can be re-run safely; local development works without touching production. Ved's additions: budget $5 a day as a config value with a kill switch; D1 facts must include the open building-code violations the pre-written summaries use; summaries come from `public/ai/listing-summaries.json` and a `factsHash` mismatch means "missing".

## Files changed
- `.gitignore`: ignore `.dev.vars`, `.wrangler/`, `.cf-build/` (before any key exists).
- `wrangler.toml` (new): Worker `nestq-api`, D1 binding `DB`, settings `ALLOWED_ORIGINS`, `AI_ENABLED`, `AI_MODEL`, `AI_DAILY_BUDGET_USD`. No secrets. `database_id` is a placeholder until Ved creates the database.
- `.dev.vars.example` (new): template for local settings; key line empty.
- `backend/cf-worker.mjs` (new): entry; imports the gzip snapshot as bytes.
- `backend/cf-handler.mjs` (new): handler; old routes as on the first Worker, `/api/ai/*` routed to `ai-routes.mjs`, `ai` block on `/api/health`.
- `backend/ai-routes.mjs` (new): `GET /api/ai/status`; POST gate (origin, JSON, 8 kB, object); no POST route yet.
- `backend/d1/migrations/0001_listing_facts.sql` (new): `listings`, `areas`, `summaries`, `data_meta`.
- `scripts/lib/d1-facts.mjs`, `scripts/load-d1.mjs` (new): rows and SQL from Dhruv's files.
- `backend/d1-local.mjs` (new): D1 method names over Node's SQLite for tests.
- `backend/d1.test.mjs`, `backend/cf-worker.test.mjs` (new): 10 tests.
- `package.json`, `package-lock.json`: dev dependency `wrangler@4.171.0`; scripts `cf`, `cf:dev`, `cf:check`, `d1:build`, `d1:local`, `d1:remote`.
- `docs/backend.md`, `docs/data-review.md`, `HANDOFF.md`: new sections; handoff restarted for brief 12.
- Not changed: `backend/worker.mjs`, `scripts/build-api-worker.mjs`, `backend/api.mjs`, every frontend file.

## Logic
- Two deployments, one API. The first Worker keeps its concatenated build; the new one is bundled by wrangler from `backend/cf-worker.mjs`. The live site is not pointed at the new one.
- D1 is a copy. Facts are the evidence object unchanged plus `buildingCodeViolations` (same parcel-id lookup as the listing page and the summaries script). No matched parcel → `null`, never zero.
- The data version is a hash of every row: same files, same version, a re-run changes nothing. Old-version rows are deleted last, so a half-finished load leaves the previous data readable.
- A summary is loaded only if its `factsHash` matches the packet built from today's facts. Without `backend/summaries.mjs` (it is on the summaries branch) nothing can be checked, so nothing is loaded.
- AI routes never parse the snapshot. AI is "enabled" only when the switch is `"true"` and the key exists.
- Decisions: (1) tables for visitors, events, reviews, chat and usage come with the PRs that use them; (2) the AI block is a separate `ai` field on `/api/health`, not an entry in `routes`, and the site will use `/api/ai/status` to find AI features; (3) wrangler is a dev dependency so the commands are pinned.

## What worked / what didn't
- Worked: loader over the real files (1,220 listings, 640 in scope, 26 areas, 10.4 MB of SQL); the other session's 292 summaries all matched their `factsHash`; local `wrangler dev` with a local D1; bundle 2,033 KiB gzip.
- Didn't: wrangler 4 refuses Node 20 (needs 22.12+), so every command needs Node 24.
- Found: the snapshot the old routes parse is 24.9 MB of JSON, about 130 ms of CPU locally. The free plan allows about 10 ms. Old routes on the new Worker will probably fail on an instance's first request; not confirmable locally. The site falls back to its bundled snapshot, and AI routes are unaffected.

## Tests run
- `npx -y -p node@24 -c 'npm run verify'` → pass. Backend 51/51 (41 existing + 10 new), lint clean, build ok, browser 78 passed / 122 skipped / 0 failed (the same parked tests as on `demo-day`).
- `npm run cf:check` → bundle builds, 2,062 KiB (2,033 KiB gzip).
- `npm run d1:local` then `wrangler dev`: `/api/ai/status` returns the loaded counts; `/api/health` 200; `POST /api/map` 405; POST to `/api/ai/unknown` 404 with the Pages origin and 403 without an origin.

## Notes
- Needs Ved: Cloudflare login, `d1 create`, `d1:remote`, deploy (commands in `docs/backend.md`). Then the real CPU numbers.
- Worker size limit on the free plan (3 MB compressed, as I understand it) should be confirmed at deploy; the bundle is 2.0 MB.
- Open follow-ups, not built by Ved's choice: the data notice, the "delete my data" button, the instructor check.

## Update 23:16 (PR 2: learning persona, branch `feat/persona-learning`)

### What was asked
Part B of the brief: a persona that learns from what the visitor says and does, scored in "points" (Ved's word, so nobody confuses it with model weights), shown to the visitor and editable, stored for later sign-in. Branch stacked on `feat/cf-worker-d1` because PR 1 is not merged yet; the PR still targets `demo-day`.

### Files changed
- `backend/persona.mjs`, `backend/persona.d.mts`: added the points rules, events, guesses, `meaningfulChange`, `personaItems`, `removeItem`, `cleanEvent`, `cleanPersona`. Dhruv's functions are unchanged; the persona gains `events`, `dismissed`, `paragraph`.
- `backend/persona-learning.test.mjs`: new, 13 tests with a fixed clock.
- `backend/d1/migrations/0002_visitors_events.sql`: new tables `visitors`, `events`, `persona_snapshots`, each with an empty `account_id`.
- `backend/ai-routes.mjs`: `POST /api/ai/events` (`saveActivity`); body limit 8 kB to 16 kB.
- `backend/cf-worker.test.mjs`: one more test for that route.
- `src/data/aiApi.ts`: new. Random visitor id; batches and sends events only when `VITE_AI_API=on`.
- `src/data/persona.ts`: `usePersona()`, `recordEvent()`, `removePersonaItem()`; `syncPreferences` now mirrors only the filters that changed.
- `src/components/PersonaPanel.tsx`: new slide-over, "What NestQ thinks you want".
- `src/App.tsx`: records open, long read, save, unsave and compare for real listings; renders the panel; removing an answer also resets the matching filter.
- `src/HomeStory.tsx`, `src/pages/ExplorePage.tsx`, `src/screens.tsx`: the link that opens the panel; `patchAnswers()`; `openPersona` on the screen context.
- `src/pages/NeighborhoodsPage.tsx`: opening an area's guide records half a point.
- `src/styles/redesign-pages.css`: panel styles (all provisional: no Figma frame).
- `tests/persona-panel.spec.ts`: new, 3 tests at both widths. `tests/__screenshots__/explore-*.png`: Explore now shows the new link.
- `docs/backend.md`, `.env.example`, `HANDOFF.md`.

### Logic
- Points: save 5, compare 3, open 1, long read +1/+2, area view 0.5, hover 0.1. Halve every 7 days. A guess needs 5 points and a 40% share. Stated beats guessed. A removed guess stays removed.
- The model never sees points or events, only `personaFacts()` (a test checks the model packet).
- Decisions made here, for Ved to confirm:
  1. The paragraph box is in the panel, not a fifth step of the four-question service (those steps auto-advance and a text box would stall them).
  2. The paragraph is read by Dhruv's existing rules for now; the model reads it in PR 3.
  3. The site sends activity to the server only when built with `VITE_AI_API=on`, so the live site and the old Worker never get a request they would answer with 404.
  4. Guesses cover area, bedrooms and budget. Guessed priority order and hover recording were left out.
  5. Points are rounded to one decimal before the 5-point check (see below).

### What worked / what didn't
- Found by looking at the screen, not by the first tests: a home saved a minute ago was worth 4.9999 points and never produced a guess. Fixed with rounding, and a test added.
- The panel is removed from the page when it closes, so the browser did not return focus to the button that opened it. The panel now does that itself.
- A shared style rule set link height to 0, so two links were under the 44 px touch size. Fixed and measured in the browser at 375 and 1280.
- UX audit (`.ux-profile.md`): slide-over for a short task, reset confirmation names what is removed with Cancel focused, submit never disabled, no sideways scroll at 375, axe finds nothing serious in the panel, reduced motion honoured.

### Tests run
- `npx -y -p node@24 -c 'npm run verify'`: passed. Backend 65/65, lint clean, build ok, browser 84 passed, 122 skipped (the same old-screen skips as before), 0 failed.

### Notes
- New surface with no Figma frame: needs Siyu's review. Sizes are marked provisional.
- Not built: the data notice, the "delete my data" button, the instructor check.
- "Reset" clears the browser copy and sends the empty persona; rows already stored on the server stay until "delete my data" exists.

## Update 00:03 (Dec 7; PR 2 follow-up: the paragraph as a fifth survey step)

### What was asked
Ved confirmed decisions 2 to 5 of PR #32 and changed decision 1: the paragraph is a real fifth step of the survey, not only a box in the panel. PR 1 results and the merge of `demo-day` (with the summaries, PR #31) were also brought into this branch.

### Files changed
- `src/HomeStory.tsx`: the survey has five steps. Questions 1 to 4 auto-advance as before; question 4's buttons now read "Continue" and "Skip this question" because they lead to step 5 instead of finishing. Step 5 has a labelled box, a hint, a count, "Finish" and "Skip", then a "Here's what NestQ understood" list with Remove, "Use these and show homes" and "Edit my words".
- `src/data/persona.ts`: `understandWords()` (reads words without saving) and `WORDS_MAX` (500, shared with the panel).
- `backend/persona.mjs`, `backend/persona.d.mts`: a `freeText` signal may carry already-checked `answers`, so what the visitor kept is what gets saved.
- `src/components/PersonaPanel.tsx`: 500-character limit; "Answer five questions".
- `src/styles/redesign-pages.css`: `.flow-words` (provisional sizes).
- `tests/survey-five-steps.spec.ts`: new, 3 tests at both widths. `tests/persona-panel.spec.ts`: wording.

### Logic
- One paragraph: step 5 and the panel read and write the same persona field; step 5 is pre-filled when it exists.
- Nothing is saved until "Use these". Removed items are not applied. A budget, size or offered area from the words replaces the earlier answer to that question, so the Explore filters and the persona agree on the last thing said.
- Finish with an empty box is the same as Skip (and removes a paragraph the visitor cleared).
- On this branch the words are read by the existing rules. PR 3 swaps in the checked model reading behind the same function.

### What worked / what didn't
- No test walked the survey before, so there was nothing to update for "five steps"; the new spec covers it.
- Two controls were under 44 px because of a shared button rule; fixed and asserted in the test.

### Tests run
- `npx -y -p node@24 -c 'npm run verify'`: passed. Backend 68/68, lint, build, browser 90 passed, 122 skipped, 0 failed.

### Notes
- Step 5 changes Siyu's survey and has no Figma frame: needs her review.
- On a phone the character count wraps under the hint with more space than needed; cosmetic, left for Siyu's pass.

## Update 00:29 (Dec 7; PR 3: AI review, branch `feat/ai-review`)

### What was asked
Part C of the brief: a review on the listing page that is AI-written when possible, correct against the records, personal when a persona exists, and falls back cleanly. Also the model reading of the visitor's own words, the caps and daily budget, a log of how often answers fail the check, and an eval script that reports that rate.

### Files changed
- `backend/ai-guard.mjs` (+ test): `checkAnswer()`, the check every model answer must pass.
- `backend/ai-model.mjs`: the one model call (official `@anthropic-ai/sdk` 1.17.0) and the cost arithmetic.
- `backend/ai-review.mjs` (+ test): `POST /api/ai/review`, `POST /api/ai/paragraph`, caps, budget, today's counts.
- `backend/d1/migrations/0003_reviews_usage.sql`: `reviews`, `usage`, `ai_checks`.
- `backend/ai-routes.mjs`: registers the two routes; passes the caller's address on for hashing; `ai.today` on `/api/ai/status`.
- `backend/persona.mjs`: a `freeText` signal may carry checked `answers` (same change as on the persona branch).
- `src/components/ListingReviewCard.tsx`: new card on the listing page. `src/pages/PropertyPage.tsx` renders it for real listings.
- `src/data/aiApi.ts`: `fetchReview()`, `readParagraph()`. `src/data/persona.ts`: `understandWords()` uses the model reading when the API is on. `src/components/PersonaPanel.tsx`: same.
- `src/styles/redesign-pages.css`: `.review-card` (provisional sizes).
- `scripts/eval-ai.mjs`, `package.json` (`eval:ai`, SDK dependency), `wrangler.toml` (`AI_MAX_OUTPUT_TOKENS`).
- `tests/listing-review.spec.ts`: new, 4 tests at both widths.
- `CLAUDE.md` ("AI generation is paused" line), `docs/backend.md`, `HANDOFF.md`.

### Logic
- The browser sends a listing id, the persona and NestQ's guesses. Facts come from D1 only; an extra key is refused.
- No persona: the pre-written summary when its facts hash matches, else the rules. Persona: a saved review for the same listing, persona, facts and model, else one model call.
- Any failure (AI off, a cap, the budget, the once-a-minute limit, a refusal, a failed check) returns the rule-written review with a reason. Never an error page.
- The card never swaps text by itself. "Update review" appears only when `meaningfulChange()` says so.
- Decisions made here, for Ved to confirm:
  1. Thinking is off and effort is low for these calls, so the 400-token limit goes to the answer.
  2. The safety check has no exception for hedged sentences: any "is safe / is dangerous" wording is discarded.
  3. The paragraph reading is rejected whole if it contains a number the visitor did not write.
  4. The records fold on the card starts open ("visible beneath"), which makes the card long on a phone.
  5. With the API off (the live site today) the card still shows, with the rule-written review and a label saying so.

### What worked / what didn't
- Mistake: I wrote the new card to `src/components/ReviewCard.tsx`, which already existed (the scripted review on the landlord pages). Caught before any commit; the original was restored from git and the new card is `ListingReviewCard.tsx`.
- The first browser run showed "undefined" and "NaN" in the rule-written text: the listing page first has a short copy of the evidence. The card now waits for the full evidence. The test that caught it stays.
- After merging the persona branch the stylesheet lost a closing brace and the build failed; fixed.
- No live model call has been made: all tests use a fake model. `npm run eval:ai` is the live check and needs Ved's key.

### Tests run
- `npx -y -p node@24 -c 'npm run verify'`: passed. Backend 82/82, lint, build, browser 98 passed, 122 skipped, 0 failed.
- `npm run cf:check`: the Worker bundles at 2,245 KiB gzip with the SDK (limit 3 MB).

### Notes
- Not built: the data notice, the "delete my data" button, the instructor check, chat (PR 4), sign-in (PR 5).
- The review card is a new surface with no Figma frame: needs Siyu's review.
- The system prompt is under Haiku 5.5's 512-token caching minimum, so prompt caching does nothing yet. It will matter for chat.

