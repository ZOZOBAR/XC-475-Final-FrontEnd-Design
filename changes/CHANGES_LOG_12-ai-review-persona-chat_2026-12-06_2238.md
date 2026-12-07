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
