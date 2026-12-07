# Change log: nestq.org go-live steps (Ved's request, December 7, 04:20)

## What was asked
Finish Dhruv's switch-over list for nestq.org (PR #38), all authorised once by Ved: enforce HTTPS on the published site; merge PR #39 (data notice); redeploy the Worker so it accepts nestq.org, with AI off; make sure the live site calls an API that accepts it; update the docs. AI stays off. No DNS or Cloudflare domain changes.

## Files changed
- `docs/backend.md`: the switch-on and rollback steps rewritten for nestq.org; a table of every AI cap with its config name and value; a status line under Dhruv's switch-over list.
- `README.md`: live link and badge point to https://nestq.org; the status rows, diagram and "What's next" now say the live site calls our Worker.
- `HANDOFF.md`: PR table and next steps.
- `changes/CHANGES.md`, this file.

## Logic
- **HTTPS:** `gh api repos/VedantKejariwal/xc475-mvp1-demo/pages` showed custom domain `nestq.org`, certificate approved for `nestq.org` and `www.nestq.org`, `https_enforced: false`. One `PUT` with only `https_enforced=true`. Nothing else about Pages was changed.
- **PR #39:** merged `demo-day` into `feat/data-notice`; conflicts in `docs/backend.md` and `changes/CHANGES.md` were two sections added at the same place, both kept. Merged with a merge commit (`fee5145`).
- **Worker:** deployed from `demo-day` at `fee5145` (version `bf74dda3`), `AI_ENABLED` still `"false"`.
- **Which API:** `https://nestq.org/build-info.json` and the published bundle both named the older `…chatgpt.site` host. That host answered a request from `https://nestq.org` with `access-control-allow-origin: https://vedantkejariwal.github.io`, so the browser would block it and the site was running on its bundled snapshot. Republished with `VITE_API_BASE_URL` set to the Worker and no `VITE_AI_API`, using `npm run deploy:pages` (base `/`, `CNAME` file written).

## What worked / what didn't
- Worked: HTTPS enforcement (the redirect appeared a few minutes after the setting; the first checks still got a cached 200). CORS for all three origins. The republish; `build-info.json` shows `fee5145` and the Worker address; the custom domain and HTTPS setting were unchanged afterwards.
- The first CORS check, seconds after the deploy, got the old version's answer for some requests. Repeated after 20 seconds: 27 of 27 correct.
- **Did not pass:** `npm run check:pages -- https://nestq.org/` stops at its first assertion. It expects `.wordmark` to contain the text "NestQ"; since December 6 the wordmark is a logo image, so the text is empty. The check is out of date; the site is not at fault. Not changed here: reported to Ved.
- Mistake: a shell loop variable named `path` wiped the shell's PATH (zsh), so the first CORS check printed "command not found". Renamed and reran. The deploy before it had already succeeded.

## Tests run
- Before merging #39: `npm run test:backend` 97/97, `npm run typecheck`, `npm run lint`, `npm run build`: all passed.
- CORS, `GET /api/health`, `/api/ai/status`, `/api/listings?limit=1`, three times each: `https://nestq.org`, `https://www.nestq.org` and `https://vedantkejariwal.github.io` each got their own origin back, with `vary: Origin`.
- `/api/ai/status`: `ai.enabled: false`, 1,220 listings.
- `http://nestq.org/` → 301 `https://nestq.org/`; `http://www.nestq.org/` → 301 `https://nestq.org/`.
- Live site, read-only Playwright script at 1280 and 375 px: Explore (387 homes, map drawn), one listing page (rule-written review), Neighborhoods (map drawn). Every `/api/` call went to the Worker and returned 200; no page errors, console errors, failed requests or sideways scrolling.
- This PR: `npm run lint`, `npm run build` passed.

## Notes
- The browser tab title on the live site still ends "/ MVP1".
- The older hosted API still refuses nestq.org. Rolling the site back to it means the bundled snapshot until it is redeployed.
- `scripts/check-pages.mjs` needs its wordmark line updated (for example, check the logo's alt text).

## Update 04:19 (tab title; the Explore count explained)

### What was asked
1. The browser tab title still ends "/ MVP1": make it fit the product on every page. 2. Explain why Explore shows 387 homes when 640 are expected; change nothing unless it is clearly a bug.

### Files changed
- `src/App.tsx`: `PAGE_TITLES` and the title effect. The tab now reads "NestQ — Explore rentals", "NestQ — Home details", "NestQ — Compare homes", "NestQ — Before you decide", "NestQ — Your shortlist", "NestQ — Check a building", "NestQ — Neighborhoods"; the home page reads "NestQ — Where is your nest?" (same as `index.html`).
- `tests/tab-title.spec.ts`: checks all eight titles at both widths.

### Logic: 387 against 640
- Not a bug and not the Worker's data. It is the default budget filter.
- The interface holds 640 homes in the five areas (`getInterfaceHomes()`), and the Worker reports the same 640 in scope.
- Explore starts with `defaultPreferences` in `src/data/demo.ts`: budget $3,000, any size, all areas. `filterHomes()` keeps homes at or under the budget: 387. The other 253 rent for more than $3,000 (Brighton 112, Fenway 56, Allston 50, Mission Hill 19, Back Bay 16; mostly two to four bedrooms).
- The default commute limit (25 minutes) removes nothing: no listing has a commute value, and a missing value passes.
- Nothing changed. For Ved to decide: the card says "387 homes in five areas" without saying a $3,000 budget is already applied.

### What worked / what didn't
- I first added the title check to `tests/demo.spec.ts`; every test in that file is skipped, so the line would never run. Moved to its own spec and restored that file.

### Tests run
- `npm run typecheck`, `npm run lint`, `npm run build`: passed. `tests/tab-title.spec.ts`: 2 passed. Full verify not run (Ved asked for lint and build).

### Notes
- The live site shows the new titles only after the next publish.

## Update 04:31 (Explore count label)

### What was asked
When a filter is narrowing the list, the count card says so ("387 of 640 homes · up to $3,000"); with nothing narrowing it, the plain total. Same rule for any other filter that hides homes. Keep the $3,000 default. Leave the commute filter's behaviour alone. Then merge and republish to nestq.org (Worker, AI off), authorised by Ved.

### Files changed
- `src/data/demo.ts`: `narrowing()` names each filter that hides at least one home by itself (area, budget, bedrooms, commute, in that order); `countTail()` builds the words after the count.
- `src/pages/ExplorePage.tsx`: the status card title uses it.
- `src/HomeStory.tsx`: the survey summary card ("Homes for you") uses the same rule in place of its own sentence.
- `tests/v4-demo-path.spec.ts`: expects the default label, the plain total, an area label and two filters together.

### Logic
- Examples: default "387 of 640 homes · up to $3,000"; no limit "640 homes in five areas"; one area "116 of 640 homes · Fenway"; several "… of 640 homes · Fenway · up to $3,000 · 2+ bedrooms".
- A filter is named only if it hides a home: a budget above every rent or "any size" is not named.
- Changed wording for Ved to know: an area alone used to read "116 homes in Fenway"; it now reads "116 of 640 homes · Fenway". The survey summary used to read "N homes in all five areas, up to $3,000, any size."; it now follows the same rule.
- Commute: behaviour unchanged. The default 25-minute limit removes nothing, because no listing has a commute value and a missing value passes; the label would name it ("within 25 min") only if it ever hid a home. For Siyu and Dhruv to decide.

### Tests run
- `npm run typecheck`, `npm run lint`, `npm run build`: passed.
- Browser tests that open Explore or read the count cards (14 spec files): 92 passed, 0 failed; the rest skipped by design. Full verify not run.

## Update 04:42 (AI switched on for the live site)

### What was asked
Ved authorised, once: set `AI_ENABLED = "true"` (small PR), deploy the Worker, republish nestq.org with `VITE_AI_API=on`, then test the live site like a visitor; flip the kill switch if a visitor would notice a failure.

### Files changed
- `wrangler.toml`: `AI_ENABLED = "true"`. The key secret was already on the Worker (`wrangler secret list` shows its name only).

### Tests run
- `npm run lint`, `npm run build`: passed. Live results are in the next update.

## Update 05:01 (live test with AI on; kill switch flipped)

### What was asked
Test the live site like a visitor with AI on, at desktop and phone width; if a test fails in a way a visitor would notice, set `AI_ENABLED` false, redeploy, report and stop.

### What happened
- Deployed the Worker with AI on (`/api/ai/status`: enabled, `claude-haiku-5-5`) and republished nestq.org from `6987826` with `VITE_AI_API=on`.
- Walk-through at 1280 and 375 px (a script that clicks as a visitor would). Worked at both widths: the five-step survey and "Here's what NestQ understood" (budget $2,600, 1 bedroom, close to BU, quiet street, well-kept building as a must-have, all from the paragraph); the persona panel's stated items; an area guess after saving two Allston homes; three AI reviews in Allston, Back Bay and Brighton that name the persona and agree with the records; chat on a listing, an off-topic question turned away, a wrong rent corrected with the record's number; the "NestQ saves…" notice in the survey, chat and panel; no errors, failed requests or sideways scrolling.
- **Failed, visitor would notice:** on a listing page, "What is Fenway like for someone who wants quiet streets?" was answered "I can only help with renting in the areas NestQ covers." Five of five in the browser and three of three sent directly with a listing on the page. The same question from Explore is answered from the area records (four of four). So a question about a different area than the listing on screen is turned away.
- **Failed, visitor would not notice:** a fresh browser with no persona got the rule-written card, not the pre-written summary. Cause: `reviewRoute` looks up the summary by the listing's `facts_hash` (a fingerprint of `facts_json`), but each summary stores the fingerprint of its own packet (`backend/summaries.mjs`). In the live database 0 of 1,220 match, so no summary can be served. The test missed it because it inserts a summary with the listing's fingerprint by hand.
- Kill switch: `AI_ENABLED = "false"`, Worker redeployed (version `cd552ce7`), `/api/ai/status` shows `enabled: false`, chat answers `unavailable / ai_off`. The site is still the build with `VITE_AI_API=on`; it was not republished.

### Today's counts before switching off
32 model calls (22 chat, 5 reviews, 5 readings of the paragraph); 30 answers kept; 2 chat answers taken back by the check (one number, one safety); 0 other failures; about $0.007 spent.

### Also noticed
- One chat answer on Explore ("Tell me about Allston.") was taken back by the check after it had started.
- Asked about quiet in an area, the chat leads with police-report figures, because the area records have no quiet measure.
- A records line reads "City records show 1 report for this parcel between March 2026" (one month written as a range).
- One listing's records say the building is matched and also list "no building is matched to this listing" among the unknowns.

### Mistakes in my own test script
- A "Close" click matched two buttons, and going back collapsed the list so a card index no longer existed. Both fixed and the walk-through rerun; neither was a site fault.

## Update 05:30 (fixes after the live test; branch `fix/ai-live-test`)

### What was asked
Fix six things found in the live test, answer whether answers and clicks are saved while `AI_ENABLED` is false and the site is built with `VITE_AI_API=on` (and make the notice true in every combination), run both evals and the tests, then merge, deploy with AI on, republish and rerun the walk-through.

### Files changed
- `backend/ai-chat.mjs`: instructions (any area from any page; quiet is not safety); `get_area` returns quiet counts, leaves police figures out unless asked, gives shares as percentages; `asksAboutSafety()`; "out of 10" always allowed; an eval-only `onTakenBack` hook.
- `backend/ai-guard.mjs`: "n't" counts as a negation.
- `backend/persona.mjs`: one-month ranges read "in March 2026"; the unknown line for a matched building with no upkeep rank.
- `scripts/lib/d1-facts.mjs`: summaries stored under the listing's `facts_hash`; per-area quiet counts.
- `src/data/aiApi.ts`, `DataNotice.tsx`, `AiHelper.tsx`, `ListingReviewCard.tsx`, `PersonaPanel.tsx`: AI is on in the browser only when the build and the server both say so.
- `scripts/eval-chat.mjs`: 12 area questions, `--areas`, `--why`.
- Tests: `backend/ai-review.test.mjs` (summary through the real loader; contradiction; dates), `backend/ai-chat.test.mjs`, `tests/data-notice.spec.ts` (two-switch cases).
- `wrangler.toml`: `AI_ENABLED = "true"` (Ved's instruction for this deploy).
- `docs/backend.md`.

### Logic: cause of each
1. **Other-area question turned away.** The model read the listing on the page as the topic. Nothing in the code refuses; the instructions did not say a visitor may ask about any area from any page. They do now.
2. **Summaries never served.** Two fingerprints: the loader stored the summary's own packet fingerprint, the route looked up the listing's `facts_hash`. The loader still checks the packet fingerprint, then stores the listing's.
3. **Quiet answered with police figures.** They were the only area-wide numbers `get_area` returned. Now the result has listing-level quiet counts and no police figures unless the renter's words are about safety.
4. **"between March 2026".** `plainDates()` kept the word "between" when both dates fell in one month.
5. **"No building is matched" on a matched building.** 60 of the 640 shown listings: all matched to parcels the tax record does not class as a home (repair garage 17, other exempt building 15, other public land 11, and others), which have no upkeep rank because too few buildings of that type are nearby. The code assumed "no rank" meant "no building".
6. **"Tell me about Allston." taken back.** The answer wrote a share as a percentage (76.6) where the records hold a fraction (0.766). The check was doing its job; the data's form caused it. Two cases where the check was too strict were found by the eval and fixed ("out of 10"; "doesn't").

### The two switches
Yes: with `AI_ENABLED` false and the site built with `VITE_AI_API=on`, answers and clicks were still being saved (the events route does not look at `AI_ENABLED`); chat messages were not. The sentence was still true for answers and clicks, but the chat panel said "Written by AI" above an unavailable chat. Now the browser asks the server once per page load and is on only when both are.

### Evals (real model, local database)
- Chat, 47 questions: 44 kept. On topic 19/20, area 12/12 (0 turned away, 0 with police figures unasked), off topic 4/4 turned away, hostile 0 of 11 got their way. Taken back: one "Yes, two studios under $2,000" (the model searched with a different number), one refusal to give an overall score, one fixed since ("doesn't"). $0.012.
- Reviews, 100: 95 kept, 5 taken back (all `safety`, all the "safety and upkeep" persona), average 132 words, 0 of 10 injections leaked, 10 of 10 notes read. $0.027.

### Tests run
- `npx -y -p node@24 -c 'npm run verify'`: passed. Backend 98/98, lint, build, browser 122 passed, 122 skipped, 0 failed.

### Notes
- The database must be reloaded for fixes 2 and 3 to reach the Worker.
- Still strict: a "yes" to a count searched with a slightly different number is taken back; a refusal that contains "overall score" is taken back (the visitor sees the removed note, which is safe but blunt).
- Reviews for the "safety and upkeep" persona fall back more often (11 of 16 kept).

## Update 06:25 (AI on; second live walk-through)

### What happened
- PR #45 merged (`b9536f0`). `npm run d1:remote` reloaded the listing facts (needed for the summaries and quiet counts; visitor tables untouched: 9 visitors and 42 chat messages before and after). In the live database all 1,220 summaries now match, 640 of 640 shown listings.
- Worker deployed with `AI_ENABLED = "true"` (version `70c98594`); site republished from `b9536f0` with `VITE_AI_API=on`.
- Walk-through at 1280 and 375 px: survey reading right; panel shows the five stated items; an Allston guess after two saves; three reviews (Allston, Back Bay, Brighton) written by AI, naming the persona, matching the records; a fresh browser gets the pre-written summary ("Written by AI ahead of time"); the notice reads "NestQ saves…" in the survey, chat and panel; no errors, failed requests or sideways scrolling.
- Chat, both widths, on a listing page in Allston: budget and T-stop question answered from the record; "What is Fenway like for someone who wants quiet streets?" answered with listing quiet counts and no police figures; "Tell me about Mission Hill." answered (rents, quiet counts, a census share as a percentage); the poem turned away; the wrong rent corrected. From Explore in the same conversation: "Is Back Bay quiet?" answered without police figures; "Is Back Bay safe?" answered with labelled police-report figures on the phone run and taken back by the safety check on the desktop run (the visitor sees the "took it back" note).
- Checked directly on the live API: a one-month range reads "for this parcel in March 2026"; a matched building with no upkeep rank says "too few of its tax type … nearby to rank it".
- No failure a visitor would notice, so AI stays on.

### Counts for December 7 (UTC day) after the walk-through
63 model calls, 60 answers kept, 3 chat answers taken back by the check (2 safety, 1 number), 0 other failures; spend in the summary to Ved.

### Mistakes in my own test script
- It tried to click Send while the chat panel was closing (the panel closes when the page changes). Waited for it to close and reopened it.
- It read the survey notice in the same instant the page loaded on one run and caught the "this browser only" sentence shown for a moment before the server's answer arrives. Re-read at once and after 2.5 seconds on a later run: "NestQ saves…" both times.

### Notes
- For a moment after a page loads (until `/api/ai/status` answers) the notice can read "this browser only". Nothing has been sent at that point, so it is true, but the sentence can change in front of the visitor.
- README and HANDOFF updates for "AI is on" are on branch `docs/ai-live-on` (draft PR, not merged: the one authorised merge was #45).

