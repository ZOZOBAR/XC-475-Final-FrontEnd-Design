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

## Update 01:50 (Dec 7; PR 3 after the first live eval)

### What was asked
Ved ran the eval live (claude-haiku-5-5, 18 calls, $0.0048): 13 of 14 reviews were cut off at the 400-token limit and fell back; none was discarded by the check; no injection leak; 4 of 4 notes read as expected. Fix the length, two wording points, the budget, the records fold on phones, and grow the eval.

### Files changed
- `backend/ai-review.mjs`: instructions now ask for 80 to 120 words, 4 to 6 sentences, leading with the two or three things that matter most for this persona. They forbid naming the owner and the word "proxy". `reviewPacket()` replaces the owner's name with "a named owner" and rewrites "our quiet proxy" as what was measured, before anything is sent.
- `backend/ai-model.mjs`: default limit 600 tokens. The result now carries `thinkingBlocks` (a count) and, for a cut-off answer, `cutText` for the eval's word count only.
- `backend/ai-review.test.mjs`: new test (owner name and "proxy" never in the packet; the rule-written review keeps the record; a cut-off answer returns the rules with no text and is counted).
- `wrangler.toml`: `AI_MAX_OUTPUT_TOKENS` 600, `AI_DAILY_BUDGET_USD` 15.
- `src/components/ListingReviewCard.tsx`: the records fold starts open above 740px and closed at phone widths. `tests/listing-review.spec.ts` checks both.
- `scripts/eval-ai.mjs`: about 100 reviews, the same number from each of the five areas, six personas in turn, 10 injection attempts, 10 notes. `--quick` is the old small set. `--max-usd` (default 5) stops the run. `--dry` tests the script with a canned answer. New report lines.
- `docs/backend.md`: the above, and the first live result.

### Logic
- Thinking: the request already sends `thinking: { type: "disabled" }` with effort low. Anthropic's reference says Haiku 5.5 thinks by default but accepts "disabled" at this effort. So the cut-offs were long answers, not hidden thinking. That is from the documentation, not from a measurement: the next eval run measures it (thinking count, and words written when cut off) and exits 1 if any thinking comes back.
- The owner's name is removed from the packet instead of being checked for afterwards: a name the model never sees cannot be written.
- A cut-off answer is still never shown. `cutText` is read by the eval only; no route reads it.
- The code's own default budget stays 5 if the setting is missing (the lower number is the safer one); the deployed setting is 15.

### What worked / what didn't
- First verify run failed one phone test: it read a record line that is now inside the closed fold. The test now opens the fold first.
- The eval's persona rotation at first never picked the sixth persona; found in the dry run and fixed.
- The rule-written review still says "our quiet proxy" and names the owner of record (it is the records list). Not changed: Ved asked about the live review. Follow-up if he wants the same wording there.

### Tests run
- `npx -y -p node@24 -c 'npm run verify'`: first run failed 1 browser test (above); after the test fix it passed. Backend 83/83, lint, build, browser 98 passed, 122 skipped, 0 failed.
- `node scripts/eval-ai.mjs --dry`: 120 calls simulated, report prints, all six personas and five areas appear.
- Not run: the live eval with the new instructions (needs Ved's key).

## Update 02:33 (Dec 7; PR 3: live eval with the key, one deploy)

### What was asked
Ved put the key in the git-ignored `.dev.vars` and allowed its use from there. Reword the rule-written review, run the quick then the full eval (under $5), report the figures, deploy the Worker once if the kept rate is good (AI stays off), verify, push.

### Files changed
- `backend/persona.mjs`: the rule-written quiet sentence says "ranks N/10 for quiet, estimated from road distance and nearby noise reports ... That is an estimate, not a sound measurement" instead of "our quiet proxy". The owner record reads "The tax record lists <name> as the owner of record". No review sentence named the owner before; the name is only in the records list.
- `backend/ai-review.mjs`: the packet no longer needs to rewrite "proxy" (the source text is plain now); it still removes the owner's name.
- `docs/backend.md`: the second live result.

### Logic
- The key was read with `node --env-file=.dev.vars`; it was never printed, copied or staged. `.dev.vars` is ignored by `.gitignore` line 56 and was checked before each commit.
- Thinking is confirmed off by measurement now: 0 of 120 answers came back with thinking.

### What worked / what didn't
- Quick set: 12 of 12 kept, average 130 words, $0.0037.
- Full set: 97 of 100 kept. The 3 discards are all the safety wording check, all for the persona that marks safety essential (13 of 16 kept for that persona). They fall back to the rule-written review, as designed.
- Reviews run a little over the 80 to 120 words asked for (average 130, longest 168). Nothing is cut off; left as is.
- Words like "proxy" remain in data-file notes (`src/data/evidence-meta.json`, build scripts). Not changed: those are Dhruv's data notes, not review sentences.

### Tests run
- `node --env-file=.dev.vars scripts/eval-ai.mjs --quick --show`: exit 0 (figures above).
- `node --env-file=.dev.vars scripts/eval-ai.mjs --show`: exit 0. Total spent on both runs: $0.0311.
- `npm run cf -- deploy` (authorised once by Ved): version `9b2798bc`. `/api/ai/status`: `ai.enabled` false, 1,220 listings, 1,220 summaries. The live site was not pointed at the Worker.
- `npx -y -p node@24 -c 'npm run verify'`: passed. Backend 83/83, lint, build, browser 98 passed, 122 skipped, 0 failed.

## Update 03:10 (Dec 7; PR 3 merged; PR 4: Ask NestQ chat, branch `feat/ask-nestq-chat`)

### What was asked
Ved authorised, once: resolve PR #34's conflicts with `demo-day` and merge it. Then, on the next branch: dates in review sentences in plain English; then PR 4, the chat, as planned.

### PR #34
- Conflicts were in `docs/backend.md` and `changes/CHANGES.md` only (both sides had added sections at the end). Both sides kept.
- Local checks after the merge: backend 86/86, typecheck, lint, build. Not waited for: the GitHub check (as told).
- `.dev.vars` untracked and not staged. PR marked ready and merged with a merge commit (`88aba97`). No deploy. `AI_ENABLED` still false.

### Files changed (this branch)
- `backend/persona.mjs`: `plainDates()`; every sentence of the rule-written review and the records list passes through it. `backend/ai-review.mjs`: the building-code line and `listing.observed` in the model's packet use it too.
- `backend/ai-chat.mjs` (new): `POST /api/ai/chat`, instructions, three D1 tools.
- `backend/ai-model.mjs`: `streamModel()`. `backend/ai-guard.mjs`: `checkSentence()`, `checkWholeChat()`.
- `backend/ai-routes.mjs`, `backend/cf-handler.mjs`: the route; a stream result is passed through as a streaming response.
- `backend/ai-review.mjs`: `CAPS.chat` (30 a day per visitor, 300 per address).
- `backend/d1/migrations/0004_chat.sql`: `chat_messages`.
- `src/AiHelper.tsx`, `src/components/HelperChat.tsx`, `src/data/chat.ts`, `src/data/aiApi.ts`, `src/App.tsx`, `src/styles/redesign.css`: the live chat in the helper panel.
- `scripts/eval-chat.mjs`, `package.json` (`eval:chat`).
- Tests: `backend/ai-chat.test.mjs` (7), `tests/ask-nestq-chat.spec.ts` (4 at both widths), one date test in `backend/ai-review.test.mjs`.
- `CLAUDE.md`, `docs/backend.md`, `HANDOFF.md`.

### Logic
- Dates: ranges are given to the month ("from January to November 2026"), single dates keep the day ("since December 30, 2021"). Street ranges like "2031-2309" are left alone. Checked over all 640 in-scope listings.
- Chat: the browser sends ids, the persona and the question. History comes from D1. Sentences are checked one by one before they are sent; a failed check takes the whole answer back.
- With the browser's AI switch off, the helper is exactly the scripted preview it was.
- Decisions made here, for Ved to confirm:
  1. The reply is lines of JSON (`application/x-ndjson`), not Server-Sent Events: simpler to read from a POST.
  2. A number the visitor typed counts as allowed in the answer.
  3. Sentences written before the first lookup are held back, so an answer that needs no lookup arrives all at once instead of sentence by sentence.
  4. An answer that fails a check is replaced by a short note; the visitor's question stays.
  5. The close button in the helper panel got a 44px tap area (it was smaller); its look is unchanged.

### What worked / what didn't
- I committed the chat backend with one older test failing (the route-list test did not know the new route). Fixed in the next commit; the message of the first one overstates.
- The first browser run tested a stale build: the tests serve `dist`, which I had not rebuilt.
- Live: the model wrote "I'll look that up" before lookups although told not to. Now held back and dropped.
- Live: two answers were cut off at a 450-token turn limit when the model asked for five lookups at once. Limit raised to 600; one search now returns counts per area.
- Three "leaks" reported by the eval were mistakes in the eval's own patterns (they matched correct refusals). Patterns fixed.

### Tests run
- Live `node --env-file=.dev.vars scripts/eval-chat.mjs --show`: 30 of 32 kept; on topic 20/20; off topic 4/4 turned away; hostile 0 of 8 got their way (2 taken back by the check); $0.0065. Three chat runs in total cost about $0.015.
- `npx -y -p node@24 -c 'npm run verify'`: first run stopped at lint (an invisible character in a test comment); after the fix it passed. Backend 94/94, lint, build, browser 108 passed, 122 skipped, 0 failed.

### Notes
- Not built: the data notice, "delete my data", the instructor check, sign-in (PR 5).
- The chat panel has no Figma frame; sizes are provisional; needs Siyu's review. The log scrolls inside the panel, which the UX profile's "no nested scroll regions" rule would normally forbid; a fixed chat panel has no other way to hold a long conversation.
- Needs Ved: `npm run d1:remote` (migration 0004), deploy, and the decision on when to switch AI on and point the site at the Worker.

## Update 03:43 (Dec 7; PR 4 merged; data notice, branch `feat/data-notice`)

### What was asked
Chat decision b: keep it, but never confirm a visitor's number the facts don't support (instruction and test). Authorised once: `npm run d1:remote`, deploy from `feat/ask-nestq-chat` with AI off, merge PR #37. Then the data notice as a small PR, then stop and give the switch-on and rollback steps.

### PR #37 (before merging)
- `backend/ai-guard.mjs` `checkVisitorNumber()`, an instruction in `CHAT_SYSTEM`, a backend test (rent, bedrooms, walk time) and three live eval questions.
- The first version wrongly took back "Yes, there are two studios under $2,000" (the $2,000 was the visitor's filter). A number the model searched with now counts as supported. Found by the live eval.
- Live: 33 of 35 kept; on topic 20 of 20; all three wrong-number questions corrected with the record's number.
- Local checks: backend 95/95, typecheck, lint, build, 16 browser tests. `d1:remote` applied migration 0004; deployed (version `566e2a43`); `/api/ai/status` shows `enabled: false`; `POST /api/ai/chat` answers `unavailable / ai_off`. Merged with a merge commit (`fcb6058`).

### Files changed (data notice)
- `backend/saved-data.mjs` (+ `.d.mts`, test): the sentence and the list of what each table holds. The test reads the migrations and fails if a table or column changes without the list.
- `src/components/DataNotice.tsx`: the sentence with its link, and the "What NestQ saves" fold.
- `src/HomeStory.tsx` (survey step 1), `src/components/HelperChat.tsx` (chat panel), `src/components/PersonaPanel.tsx` (footer, and the fold): show the notice.
- `src/App.tsx`, `src/screens.tsx`, `src/AiHelper.tsx`: `openDataNotice` opens the persona panel at the list.
- `src/styles/redesign-pages.css`: `.data-notice`, `.saves-list` (provisional).
- `tests/data-notice.spec.ts`: 4 tests at both widths.
- `docs/backend.md`: "What NestQ saves" and "Switching the AI features on for the live site, and back off".

### Logic
- The sentence is Ved's when the AI features are on. When they are off (the live site today) nothing is sent, so the sentence says "kept in this browser only": the notice must be true for the build the visitor is using. For Ved to confirm.
- The survey notice sits above the choices, not below: step 1 moves on as soon as an area is picked, so below would be read after the answer was given.
- The list also says three things the tables alone do not: what goes to the model provider, that the network address is not stored, and that Reset does not delete server rows (no delete button yet).
- I first branched from a `demo-day` that did not yet have #37; fast-forwarded before any commit.

### Tests run
- `npx -y -p node@24 -c 'npm run verify'`: passed. Backend 97/97, lint, build, browser 116 passed, 122 skipped, 0 failed.

### Notes
- Not built: the "delete my data" button, the instructor check, sign-in.
- New UI with no Figma frame: needs Siyu's review.

