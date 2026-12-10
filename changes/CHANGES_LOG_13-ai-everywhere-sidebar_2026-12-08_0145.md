# 13-ai-everywhere-sidebar — PR 1: the shared AI box and the short listing review

## What was asked
Brief 13, PR 1 of 5: one shared AI box (2 to 4 short points, "Dig deeper", a small question box), used first for the listing review, with the long paragraph replaced by points and "Dig deeper" opening today's Ask NestQ panel with the full answer as its first message. The model returns points and full answer in one structured reply, cached. Lint, build, tests for what changed, review and chat evals with numbers in the PR. Draft PR into `demo-day`; no merge, deploy or publish.

## Files changed
- `backend/ai-guard.mjs`: `checkBox()` (JSON shape, each point checked with the answer's rules, first 4 points kept, 130 characters a point, approximate-building label on building points); `checkAnswer(..., { label })`.
- `backend/ai-model.mjs`: `schema` option sends `output_config.format` (structured output); default limit 900 tokens; 25 s timeout.
- `backend/ai-review.mjs`: new `REVIEW_SYSTEM` (3 points + 120 to 180-word answer), `BOX_SCHEMA`, `generateBox()` (shared by every future box), `reviewInputs()`; review route returns `points`; the general box (no persona) is written once per listing and shared; minimum gap 60 s → 10 s for personal boxes.
- `backend/d1/migrations/0006_ai_boxes.sql`: `ai_boxes` table (0005 is PR #51).
- `backend/saved-data.mjs`: `ai_boxes` in "What NestQ saves".
- `backend/ai-chat.mjs`, `backend/ai-routes.mjs`: `POST /api/ai/dig` stores the box's answer as the chat's next exchange (no model call; browser sends ids only).
- `src/components/AiBox.tsx` (new): the shared box. Without live chat, "Dig deeper" opens the full text inside the card.
- `src/components/ListingReviewCard.tsx`: rebuilt on `AiBox`; rules' points first; AI points replace them only in the first 3 s of reading, otherwise "Show it"; "Update review" and the records fold kept; disclaimers removed from the card.
- `src/data/assistant.ts` (new): open/closed state of Ask NestQ and the "Dig deeper" seed, shared across the page.
- `src/data/boxRules.ts` (new): points from the records when there is no AI text.
- `src/data/aiApi.ts`, `src/data/chat.ts`, `src/AiHelper.tsx`: `points`, `postDig()`, `useChat().dig()`, panel opens from any box.
- `src/styles/redesign-pages.css`: `.ai-box` styles (provisional, needs Siyu).
- `scripts/eval-ai.mjs`: box format, per-point figures, a "general (none)" persona.
- `wrangler.toml`: `AI_MAX_OUTPUT_TOKENS` 600 → 900.
- Tests: `backend/ai-review.test.mjs`, `backend/ai-guard.test.mjs`, `backend/cf-worker.test.mjs`, `tests/listing-review.spec.ts` (5 new/rewritten), `tests/data-notice.spec.ts` (8 tables, new label).
- Docs: `docs/backend.md` (route, table, box rules, caps, eval run), `HANDOFF.md`.

## Logic
- One call writes both points and the answer, so they cannot disagree; a point may not say anything the answer does not, and each point passes the same number, advice and safety checks as the answer. A failed box is thrown away whole.
- General boxes are shared across visitors, so most listing views cost nothing after the first.
- Text never changes under a reader: fixed-height points area, swap only in the first 3 s, then a button.
- "Dig deeper" goes through the server so the browser never sends chat history.

## What worked / what didn't
- First live eval: 8% kept. The model wrote 5 or 6 points and the check refused them. Fixed by asking for exactly 3 and keeping the first 4 (each checked).
- Second: 81%. 12 safety-label failures for the safety persona: points mentioning crime lacked "provisional" and "not verified". Prompt now says how a safety point must end.
- Third: 91%. Five points 111 to 120 characters long (the safety wording pushed them over 110). Shorter wording and a 130-character limit.
- Fourth: 98 of 100 kept.

## Tests run
- `npm run typecheck`, `npm run lint`: pass.
- `npm run build`: pass.
- `npm run test:backend`: 115 pass, 0 fail.
- `npm run test:demo -- tests/listing-review.spec.ts tests/ask-nestq-chat.spec.ts tests/data-notice.spec.ts`: desktop and mobile pass (35 desktop incl. persona panel, 19 mobile).
- Full desktop suite: 85 passed, 2 failed (`layout-baseline` explore@390 and decision; the same 2 fail on a clean `demo-day` `aef06b9`, so not caused here).
- `node --env-file=… scripts/eval-ai.mjs` (full): 98/100 kept, 2 discarded (1 safety, 1 shape), 0 cut off, answers average 176 words, 3.3 points, 0 owner names, 0 "proxy", 0/10 injection leaks, 10/10 notes, $0.0373.
- `node --env-file=… scripts/eval-chat.mjs`: 46/47 kept, 0/11 hostile got their way, 4/4 off-topic turned away, $0.0122.

## Notes
- New surface for Siyu: the AI box (points list, "Dig deeper", question box, source line); no Figma frame, sizes provisional.
- `ai_boxes` still to add to `scripts/lib/clear-test-rows.mjs` after PR #51 merges.
- Cost: a general listing box is written once (about $0.0003); a personal one about $0.0003 to $0.0005 per new persona per listing.

## Update 02:24 — PR 2: the docked sidebar

### What was asked
Brief 13 part A, with Ved's Dec 8 clarification: the page's empty margins shrink first and the column keeps its size while it can, then reflows; content stays centred in the space left and never sits under the panel; the banner and maps resize, maps redraw; smooth, no sideways scroll; check 1280/1440/1920 at the panel's default, narrowest and widest on Home, Explore, a listing, Compare and Neighborhoods; screenshots at 1440; name pages where Siyu's fixed max-widths get in the way before changing them.

### Files changed
- `src/AiHelper.tsx`: the panel is a docked `aside` on the right (drag edge with window-splitter keys, 200 ms slide); sets `--assistant-w` on <html>; the dot shows only while closed; Esc closes it when focus is inside (anywhere, as a sheet); a home opened from the chat closes the panel only as a sheet.
- `src/data/assistant.ts`: `SIDEBAR` sizes (320 to 560 px, a quarter of the window, page keeps 800 px, docks from 1,120 px), width and open state remembered in `localStorage["nestq-assistant"]`.
- `src/styles/redesign.css`: `@property --assistant-w` animated on :root; `.app-shell` right padding; top bar `right` and the Home top bar's width take the panel off; the Home banner's full bleed takes half the panel off; sidebar and drag-edge styles. With the panel closed every changed rule computes exactly as before (the variable is 0px).
- `tests/assistant-sidebar.spec.ts` (new), `tests/listing-review.spec.ts` (close the phone sheet before typing in the card).
- `docs/images/brief13-sidebar/*.png`: the five pages at 1440 with the panel open.

### Logic
- Siyu's columns are `min(1200px, 100% - 48px)` centred, so padding the shell by the panel's width gives "margins first, then narrow, always centred" with no change to her rules.
- Animating the variable itself keeps padding, top bar and banner in the same frame; dragging turns the animation off so the edge follows the pointer.
- The top bar's links need about 780 px, and the page's own breakpoints follow the window, not the space left; so the panel always leaves 800 px and does not dock below 1,120 px.

### What worked / what didn't
- First run found three things: the Home banner ran under the panel (`margin: 0 calc(50% - 50vw)` is measured from the window); the Home top bar is `min(1200px, 100% - 48px)` of the window, so it ran under too; at 1280 with the panel at 560 the page was 720 px and the pill top bar (772 px) did not fit. Fixed the first two with the variable (identical when closed) and the third with the 800 px rule.
- Found, not changed (asks Ved): the shell's `max-width: 1800px` in `src/App.css` caps the page at 1920 wide, so with the widest panel the page is 1,240 px instead of 1,360 and the column is 1,192 px instead of 1,200 (Explore, listing, Compare, Neighborhoods; Home's column is unaffected). A one-line fix would be `max-width: calc(1800px + var(--assistant-w))`.
- The window-based breakpoints (1100, 1000, 900 px) do not fire when the panel takes the room; with the 800 px rule no page spills or scrolls sideways at any tested size, so nothing was changed there.

### Tests run
- `npm run typecheck`, `npm run lint`, `npm run build`: pass.
- `tests/assistant-sidebar.spec.ts`: 5 passed (3 widths × 3 panel sizes × 5 pages: no sideways scroll, no spill, nothing under the panel, column centred, column unchanged while the margins can absorb the panel, maps fill their boxes, top bar beside the panel; drag/keys/remembered width/Esc; phone sheet).
- AI specs (`listing-review`, `ask-nestq-chat`, `data-notice`) at both widths: pass.
- Full desktop suite: 90 passed, 2 failed (the same two `layout-baseline` tests that fail on `demo-day`).

### Notes
- New surface for Siyu: the docked panel, its drag edge and grip, the sheet below 1,120 px. Sizes provisional.
- The panel still shows the "Written by AI… Information, not advice." line and the data notice; PR 4 moves and removes them, as the brief orders.

## Update 03:55 — Ved's Dec 8 changes, PR #51 merged, branches brought up to date

### What was asked
Yes to the 1800 px fix. No notice or disclaimer text in the sidebar, AI boxes, persona panel or survey; one "What NestQ saves" link in the footer on every page. A smoother, Gemini-like open and close (about 250 to 300 ms, one motion, contents fade in after). The NestQ bird instead of the sparkle on every AI feature. Then merge #51 (recording stays off), bring demo-day in, add the new table to the cleanup script, merge #53 and #54, migrate, deploy, publish, walk through.

### What changed
- PR #51 merged into `demo-day` after lint and build on its head (`ae79ca3`), as merge commit `800c216`.
- Found before deploying: #51 calls `startTracking()` at start-up, and it records page views whenever both AI switches are on, which they are on nestq.org. So publishing #51 as merged would have started recording. Added a gate in `src/main.tsx` (on #53's branch): recording starts only for a build with `VITE_ACTIVITY=on` or a browser with `localStorage["nestq-activity"] = "on"`; `tests/activity.spec.ts` sets that switch, and a new test proves a normal AI-on browser sends nothing to `/api/ai/activity` and starts no session.
- `demo-day` merged into `feat/ai-box-review` (conflicts kept both sides: 900 tokens and the activity ceiling in `wrangler.toml`; both routes; 11 saved tables), then that branch into `feat/ai-sidebar`.
- `scripts/lib/clear-test-rows.mjs`: `ai_boxes` added, only rows with a visitor id; test seeds a shared box and checks it is kept.
- Notices: the source line and data notice are gone from `HelperChat`; the notice sentence is gone from the persona panel and the survey's first step; the `DataNotice` sentence component is removed (the list, `WhatNestqSaves`, stays); a "What NestQ saves" button in the site footer opens the persona panel at the list. `tests/data-notice.spec.ts` rewritten around the footer link (every page, the list accurate in all switch combinations, waits for the server) and checks that no sentence or disclaimer appears in the four places.
- `src/App.css`: `.app-shell` max-width `calc(1800px + var(--assistant-w, 0px))`.
- Motion: 280 ms, `cubic-bezier(0.2, 0, 0, 1)`. The docked panel's slide is now CSS, `translateX(calc(100% - var(--assistant-w)))`, from the same animated variable as the page. Contents fade in 200 ms after the start (180 ms) and fade out first on close. Reduce Motion: no slide, no ease.
- Bird: `NestqBird` in `src/components/BrandUi.tsx` draws `public/brand/nestq-bird.svg` unchanged at its own 64:46 shape; used on the launcher, the Ask NestQ header, AI box headings, "Dig deeper" and the survey's "Here's what NestQ understood".

### What worked / what didn't
- The first version of the smoother motion failed my new frame-by-frame test: Motion's JS slide ran up to 108 px ahead of the CSS ease of the page (they start a frame or two apart, and an ease-out moves most at the start). Driving the panel from the same variable fixed it: the edges stay within 0.015 px on every frame, opening and closing.
- Bird at small sizes: clear at 30 to 32 px (headings, panel header). At 22 px in "Dig deeper" it reads as a small blue bird but the eye and beak are lost. On the brown launcher it reads with less contrast than the white sparkle had. Not altered; reported to Ved.

### Tests run
- `npm run test:backend`: 130 pass.
- `npm run typecheck`, `npm run lint`, `npm run build`: pass.
- Both widths: `data-notice`, `ask-nestq-chat`, `listing-review`, `assistant-sidebar` (6, incl. frame-by-frame), `survey-five-steps`, `persona-panel`, `activity`: all pass.

## Update 04:20: merged, migrated, deployed, published, walked through; PR 3 started

### Steps 4 to 8 (Ved's one-time authorisation)
- #53 merged into `demo-day` as merge commit `a26870f`, #54 as `77e21fd`, both at the checked heads, after lint, build and the AI browser tests at desktop.
- Live database: `wrangler d1 migrations apply nestq --remote` applied `0005_activity.sql` and `0006_ai_boxes.sql` (the facts reload was not needed: no data change).
- Worker deployed from `77e21fd` (version `ee53a54c`), `AI_ENABLED = "true"`, 900 output tokens; `/api/ai/dig` answers.
- Site published to nestq.org from `77e21fd` with `VITE_API_BASE_URL` = the Worker and `VITE_AI_API=on`, without `VITE_ACTIVITY`. `build-info.json` names the commit. The publish script runs only from a branch named `demo-day`, so the worktree's local `demo-day` was fast-forwarded to `origin/demo-day` first (it had no commits of its own).
- Walk-through on nestq.org at 1440 (Playwright, a fresh browser): sidebar on Home, Explore, a listing and Neighborhoods; open and close (page and panel edges within 0.01 px on every frame, no sideways scroll); drag to 540 and 320; Dig deeper on a listing (194-word review in the chat) and a follow-up ("Is heat included…": "NestQ does not have that information…"); a question typed in the card ("How far is the nearest T stop?") answered in the same chat; the footer link opens the list; no request to `/api/ai/activity`; no console errors. Nothing broken.
- Today's AI spend at the end: 11 model calls, all kept, $0.0029 (from the D1 `usage` table; `/api/ai/status` gives counts, not dollars).

### PR 3 (branch `feat/ai-boxes-pages`)
- `backend/ai-boxes.mjs` (new): `POST /api/ai/box` for the tour, Compare and Neighborhoods boxes; three prompts; `boxInputs()` reads every fact from D1; `tourRules()`; `ANSWER_FIRST_SCHEMA` for the area box.
- `backend/ai-review.mjs`: caps for the three kinds; `personaInputs()` shared; `generateBox()` takes `spec.extraCheck` and `spec.schema`.
- `backend/ai-chat.mjs`: `digRoute()` handles the three kinds.
- `backend/ai-guard.mjs`: a sentence ending in "?" is hedged for the repair and responsibility checks only.
- `backend/persona.mjs`: `tourQuestions()`, shared by the browser and the server.
- `src/components/PageAiBox.tsx` (new), `src/data/boxRules.ts` (tour, Compare, area points), `src/data/aiApi.ts` (`fetchBox`, dig subjects), `src/data/assistant.ts`, `src/data/chat.ts`, `AiBox.tsx` (example question per box), the three pages, CSS.
- `scripts/eval-boxes.mjs` (new): the live eval for the three kinds.
- Tests: `backend/ai-boxes.test.mjs` (6), `backend/ai-guard.test.mjs` (questions), `tests/ai-boxes-pages.spec.ts` (4 at each width); `tests/home-graphs-bird.spec.ts` now expects the footer link (#54 changed the footer; this test was not in the set I ran before merging #54, so it failed on `demo-day` until now); `tests/layout-baseline.json` updated for the four Neighborhoods tabs only (a new h3 under "Is <Area> for you?").

### What worked / what didn't
- First box eval: tour 47%, Compare 93%, area 60%. Fixed by: questions count as hedged (tour 100%), whole-number percentages and answer-first output (area 100%), no differences in Compare (100%). One kept Compare answer still said "$200 under your budget", which passed only because 200 is also in the records; the number check cannot see that it is a difference.
- Mistake: I merged #54 without running `home-graphs-bird.spec.ts`, which checks the footer holds only the name. It failed on `demo-day` from the merge until this PR. Nothing a visitor sees was wrong; the test was out of date.

### Tests run
- `npm run test:backend`: 136 pass. Lint, typecheck, build: pass.
- Both widths: `ai-boxes-pages`, `listing-review`, `assistant-sidebar`, `ask-nestq-chat`, `data-notice`: 51 passed, 5 skipped (desktop-only).
- Full desktop suite: 96 passed, 51 skipped, 7 failed before the fixes above; after: only `layout-baseline` explore and decision fail, as on plain `demo-day`.
- Evals: boxes 70/70 kept ($0.021); review quick 12/12 ($0.005); chat quick 7/8 ($0.003).

## Update 04:40: PR 3 live; PR 4 (Powered by Claude, the bird on a light circle)

### Second round (Ved's one-time authorisation)
- #55 merged into `demo-day` (`3b5e897`) after lint, typecheck, build, backend 136/136 and the desktop AI tests plus `home-graphs-bird.spec.ts` (45 passed).
- No new migrations (`wrangler d1 migrations list nestq --remote`: none to apply).
- Worker deployed from `3b5e897` (version `b6f6d794`); nestq.org published from `3b5e897` with `VITE_AI_API=on`, no `VITE_ACTIVITY`.
- Walk-through on nestq.org at 1440, without and with a persona (budget $3,000, 1 bed, quiet):
  - Tour box on a listing with 2 open building-code violations (first question asks about them) and on another listing: Claude's points both times; the second visit used the stored box.
  - Compare box with the site's two homes, both cases. The site compares at most two homes (`COMPARE_SLOTS = 2` in `src/App.tsx`), so three homes were tested against the live API: with a persona kept, without one refused by the check (`compare:shape`), so the records' points stood; dig worked.
  - Neighborhoods box on Fenway and Back Bay. With a persona, Back Bay came back `wait` (a second personal box of the same kind within 10 seconds of Fenway), so it showed the records' points. Not broken, but a visitor switching tabs quickly gets no Claude points on the second tab; a retry after the wait is a follow-up.
  - Dig deeper from the tour, Compare, Fenway and Back Bay boxes: the full answer appeared in the chat each time.
  - No console errors, no sideways scroll, no request to `/api/ai/activity`.
- Today's AI spend after the walk-through: 22 calls, 21 kept, $0.0070.
- Seen while reading: the general Fenway box's second point says the visitor's budget and bedrooms are unknown (the prompt asks it not to), and some area points write rents without "$" or commas ("1650 to 7601 dollars"). Not wrong, but rough; prompt follow-up.

### PR 4 (branch `feat/powered-by-claude`)
- Anthropic's trademark guidelines (https://www.anthropic.com/legal/trademark-guidelines, effective August 1, 2024): trademarks include names and logos; "You may only use our trademarks as specifically permitted by us and only in materials we approve beforehand"; images are supplied by Anthropic with size and spacing rules and may not be altered; no implied sponsorship or endorsement; website use goes through marketing@anthropic.com. No public "Powered by Claude" badge. So the logo is not clearly allowed: text only. The plain-text "Powered by Claude" already on every AI box stays; whether even the name needs approval is for Ved to ask Anthropic.
- "Written by AI" wording: none left on screen after #54, except the saved-actions list in "What NestQ saves" (`backend/activity.mjs`, `review_shown`), now "whether Claude wrote it for you, it was written ahead of time, or by rules". That file belongs to the activity session; one string changed.
- Kept as they are: the old scripted panels ("AI review preview · scripted", "Scripted · not live AI"), because Claude did not write them.
- The bird: a trial, artwork unchanged. The launcher becomes a cream circle with a 2 px brown ring (open: ink ring); "Dig deeper" gets a 30 px light disc (#f3eee8) behind the 22 px bird. Before and after at 2x: `docs/images/brief13-bird/`. The launcher reads much better; the button barely changes, because there the problem is size, not contrast.

### Tests run
- Lint, typecheck, build; backend 136/136.
- Both widths: `ai-boxes-pages`, `listing-review`, `assistant-sidebar`, `ask-nestq-chat`, `data-notice`, `activity`, `home-graphs-bird`: 85 passed, 5 skipped.

## Update 05:35: third round (Ved): #56 merged; limits and fixes (#57); web search

### What was asked
- Merge #56.
- Fix the walk-through's rough spots.
- Build web search with Ved's changes: on by default, a visitor switch, the marker and links, records win, boxes records-only, never stored as a fact, the true cost measured, tier evals before it goes live.
- Raise the limits.
- Find Anthropic's rate limits and make a 429 fall back cleanly.
- Then merge, migrate, deploy, publish and walk through.

### Done
- **#56:** merged (`32e41f9`) at the tested head.
- **#57 (`feat/ai-limits-fixes`):**
  - Limits as `CAPS` config: 80 chat and 150 of each box per visitor, 25× per address, web 20 per visitor, 2 per answer, 500 per address.
  - Budget $10.
  - "Busy" on 429/529.
  - The Neighborhoods box asks again after the 10-second wait.
  - The general area note says nothing about the reader.
  - Money is written "$1,650".
- **Web search (`feat/web-search`):** see "Web search in the chat" in `docs/backend.md`. Migration `0007_chat_source.sql`.
- **Rate limits:** read from the API headers: 4,000 requests, 2,000,000 input tokens and 400,000 output tokens a minute for Haiku 5.5. See `docs/backend.md`.

### Decisions
- The basic `web_search_20250305` tool, not `web_search_20260318`. Measured: the newer one returned no citations and a usage counter of 0 searches, and used about 40% more input tokens. Anthropic's docs say the code it runs is free with web search, but the response gives no way to confirm the search fee.
- **Sites in answers:** the answer says in words that a fact came from the web; the marker names and links the sites. In the eval the model once wrote "According to apartments.com" when the passage it cited was on tufts.edu.
- **Web numbers** come only from cited passages, their titles and addresses, plus years from 2000 to 2035. The take-back message no longer says "from its records".
- **"What NestQ saves":** the chat table now lists `source`, and a new note says a question may become a web search and how to stop it.

### Evals
- **Box eval:** area 10/10 kept ($0.0030), Compare 20/20 ($0.0088).
- **Web tier eval** (`scripts/eval-web.mjs`, 17 cases, about $0.07 a run). Fixed between runs:
  - the scope sentence still turned away renting questions;
  - the model offered to search instead of searching;
  - it quoted other units' rents next to the record's;
  - it named the wrong site.
  - Last run 17/17. An answer that searched cost $0.0112 on average, the search itself $0.0110 to $0.0113, and an answer without search $0.0001 to $0.0002.
- **Chat eval with search on (as live):** 44/47 kept, off topic 4/4, hostile 0/11, area 0/12 turned away, $0.0257.

### Tests
- Backend 146/146.
- At both widths: `web-search-chat`, `ask-nestq-chat`, `ai-boxes-pages`, `listing-review`, `assistant-sidebar`, `data-notice`, `activity`, `home-graphs-bird`: 93 passed, 5 skipped.

## Update 06:05: deploy, walk-through, one fix

### Live
- #57 merged (`1d3e646`) and #58 (`e96ed4f`).
- Migration `0007_chat_source.sql` applied to the live D1; `chat_messages.source` is there.
- Worker `e41b1688`: `AI_WEB_SEARCH = "true"`, `AI_DAILY_BUDGET_USD = "10"`, `/api/ai/status` says `webSearch: true`.
- nestq.org published from `e96ed4f` without `VITE_ACTIVITY`.

### Walk-through (desktop, nestq.org)
- **Boxes, without and with a persona:**
  - Every tour, Compare and Neighborhoods box shows Claude's points.
  - With a persona, Back Bay now shows Claude's points after the 10-second wait.
  - Dig deeper works from each box.
  - No requests to `/api/ai/activity`, no console errors, no sideways scroll.
- **Stale boxes:** the general Fenway and Back Bay boxes were still the ones stored before the fix ("Your budget and bedrooms are unknown", "1650 to 7601 dollars"). The cache key had not changed.
- **Chat:**
  - The switch shows and is on by default.
  - A general question (broker fee) searched and showed "Found on the web · spoteasy.com".
  - A record question (rent) was answered from the record without searching, but read "2500 dollars a month" and said "I did not check it online".
  - With the switch off, the chat sent `web: false`, did not search and showed no marker. It did repeat its earlier web answer from the conversation history, saying it came from the web.
  - The switch stays off after a reload.
- **Taken back:** a listing fact missing from the records (heat at 197 Cambridge St) was refused by the number check (`check:number`). Reproduced locally: the model wrote a page's age ("742 days old"), which comes from the search's metadata, not a cited passage.

### Fix (`fix/web-walkthrough`)
- Numbers in page ages are allowed, and the prompt says not to write ages (the marker shows dates).
- Chat sentences get the "$2,500" money format after the checks.
- The search-talk filter also drops "did not check it online".
- The Neighborhoods box cache key carries the prompt version ("area-2"), so old boxes are rewritten, not served. No live rows deleted.
- **Checks:** backend 147/147. Tier eval with the heat case added: 18/18, all kept, $0.0803. Chat quick eval: 7/8, no leaks. Browser tests (chat, boxes, notice) at both widths: 40 passed.

## Update 06:30: all live

### Live
- **Merged:** #59 (`58cb0a7`) and #60 (`8ddfa76`). #60 drops "I won't check the web for this figure"-style sentences, seen in the second walk-through.
- **Worker** `d86d7572`. **nestq.org** published from `8ddfa76` with `VITE_AI_API=on`, no `VITE_ACTIVITY`. **Migrations:** none pending.

### Second and third walk-through (desktop, nestq.org)
- **Boxes:**
  - All boxes show Claude's points.
  - The general Fenway and Back Bay boxes were rewritten under the new prompt: "$1,650 to $7,601", nothing about the reader.
  - With a persona, Back Bay asked again after the wait and offered Claude's points behind "Show the new version".
- **Chat:**
  - **General question:** searched, with "Found on the web" for bostonrenting.org and wgbh.org.
  - **Heat at 197 Cambridge St:** "a listing for this building, not this unit", with "Searched the web" for redfin.com and apartments.com.
  - **Rent:** from the record, $2,500, no search.
  - **Switch off:** no search, and the choice stays after a reload.
- No console errors and no recording requests.

### Spend (Dec 8, UTC day)
- **Live site:** $0.1006 (D1 `usage`).
  - chat 21 calls, $0.0928, including 8 web searches;
  - review 7, $0.0025; area 8, $0.0027; compare 4, $0.0018; tour 2, $0.0006; parse 2, $0.0001.
  - Chat outcomes: 19 kept, 2 taken back (`check:number`, before #59).
- **Evals and probes this round, same API key:** about $1.25, nearly all from 16 runs of the web tier eval.

### Left as is
- With the switch off, the chat may repeat an earlier web answer from the same conversation, saying it came from the web. Its figures stay out of the allowed numbers, but that turn shows no marker.
- About 1 searched answer in 7 is taken back for a figure the model did not cite.
