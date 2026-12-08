# Activity recording, part 1: storage, route, browser queue, export

2026-12-08 (America/New_York). Branch `feat/activity-recording-core`, draft PR into `demo-day`. Asked by Ved in chat (plan approved December 7, reshaped December 8).

## What was asked
Record more for analysis after Demo Day. Because two other sessions are editing the map and the AI review, build only what does not touch page files: tables and migration, `POST /api/ai/activity` with caps and the ceiling, the browser queue, the event catalogue and notice wording, the export script, clear-test-rows, and central page_view / page_leave / session_end. Ved's changes: save the typed address text (capped, cleaned, never logged, named in the list, behind a flag in the export, with a test); the new notice sentence; the 60,000 ceiling as a config value. Also: a README beside the CSVs, a docs section on volume, clear-test-rows for the new tables. Draft PR, no merge, no deploy.

## Files changed
- `backend/d1/migrations/0005_activity.sql`: new tables `sessions`, `activity`, `activity_counts`.
- `backend/activity.mjs`, `backend/activity.d.mts`: event catalogue, input cleaning, the route.
- `backend/ai-routes.mjs`: one import and one line registering the route (nothing else in `backend/ai-*` changed).
- `wrangler.toml`: `ACTIVITY_DAILY_ROWS = "60000"`.
- `backend/saved-data.mjs`: new sentence, three new list entries, three notes (searched addresses saved; nothing else typed is saved; what is never saved).
- `src/data/track.ts`: the browser queue and page recording. `src/main.tsx`: one call to start it.
- `src/components/DataNotice.tsx`, `src/styles/redesign-pages.css`: the list shows every action that can be saved, in a fold.
- `scripts/export-activity.mjs`, `scripts/lib/export-activity.mjs`: the export and its README.
- `scripts/clear-test-rows.mjs`, `scripts/lib/clear-test-rows.mjs`: now seven tables.
- Tests: `backend/activity.test.mjs`, `backend/export-activity.test.mjs` (new); `backend/saved-data.test.mjs`, `backend/clear-test-rows.test.mjs`, `backend/cf-worker.test.mjs`, `tests/data-notice.spec.ts` (updated); `tests/activity.spec.ts` (new).
- `.gitignore` (`/exports/`), `package.json` (two script entries), `docs/backend.md`, `HANDOFF.md`, `changes/`.
- Not touched: `src/pages/*`, `HomeStory.tsx`, `TopNav.tsx`, `HomeCard.tsx`, `CityMap.tsx`, `ListingReviewCard.tsx`, `App.tsx`, and the persona, review and chat code.

## Logic
- **D1, one write per action.** No secondary index on `activity`; the key (session, order number) is the table. A repeated batch is ignored by the key, so resending after a closed tab cannot double-count.
- **Ceiling.** `ACTIVITY_DAILY_ROWS` counts every row the route writes (actions, session rows, its two counter rows per request), so it is the route's real share of D1's 100,000. Decision (mine): I count all rows, not only actions, because with few actions per request the counter rows are a large part of the writes. The per-visitor cap (3,000) counts actions.
- **Separate from scoring.** Own tables, route and queue; no import in either direction; a test floods the route with 400 actions and checks `events`, `persona_snapshots`, `visitors` and the persona's points are unchanged.
- **Both switches.** Browser: nothing queued to storage or sent until `aiReady()` is true. Server: nothing stored unless `AI_ENABLED` is `"true"`.
- **Typed text.** `track()` has no field for it. `trackAddressSearch()` is the only way to send typed text; a test lists the files allowed to call it (none yet: the address search is hooked up in part 2). The server accepts `searchText` only on `address_search`, removes control characters, cuts to 120.
- **No location.** The plan had map centre coordinates; I left them out. Map events will carry the area's name and the zoom only, so centring the map on yourself cannot record where you are.
- **Page recording without page edits.** Pages are read from the URL hash in `track.ts`, started from `main.tsx`.
- **Counts are estimates.** The docs' "about 20 actions a visit now, about 150 with all hooks" are estimates, to be measured after Demo Day.

## What worked / what didn't
- Worked: end to end on this machine. The real Worker (`wrangler dev`) stored a posted batch (5 saved, 1 unknown event dropped), ignored the same batch sent again, refused another origin; the export wrote the rows with the address replaced by its length; clear-test-rows (dry run) counted them; the typed address was not in the Worker's log.
- Didn't at first: a long shell command with three embedded files failed to parse, so nothing ran; the files were written separately. A test compared database rows (objects without a prototype) with plain objects.

## Tests run
- `npm run test:backend`: 126 of 126 passed.
- `npm run lint`, `npm run typecheck`, `npm run build`: passed.
- Browser, desktop only (Ved's fast mode): `activity`, `data-notice`, `ask-nestq-chat`, `persona-panel`, `listing-review`, `survey-five-steps`, `security`: 41 passed, 0 failed.
- Not run: the full `npm run verify`; the phone-width project; anything against the live database or the live Worker.

## Notes
- Nothing is recorded on the live site until migration 0005 is applied, the Worker is deployed and the site is published (steps in `docs/backend.md`). Apply the migration first.
- The local database copy on this machine now has migration 0005 and five test rows from the end-to-end check.
- `page_view` on a listing page has no listing id yet (it is not in the URL); part 2.
- Whether D1 counts an ignored insert as a written row is not stated in its docs; the ceiling assumes it does not.
