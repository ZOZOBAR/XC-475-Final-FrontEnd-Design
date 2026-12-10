# Change log: live planes route (brief 17, part D) — 2026-12-10 17:58

## What was asked
One small read-only Worker route that gives the map real aircraft positions over Boston, safe to deploy the night before Demo Day.

## Files changed
- `backend/live-planes.mjs` (new): the fixed Boston box, the two feeds, the six-field filter, a 15-second cache, soft failure.
- `backend/cf-handler.mjs`: one import and one line that answers `/api/live/planes` before the snapshot is loaded.
- `backend/live-planes.test.mjs` (new): four tests.
- `docs/backend.md`: the route, its sources and its limits.

## Logic
- The caller cannot choose the area, so the route is not an open proxy.
- adsb.lol first (Open Database License), adsb.fi second (non-commercial, credit required, one request a second at most).
- Only aircraft in the air, inside the box, seen in the last 30 seconds. No hex code or registration is passed on.
- Both feeds down: 200, `status: "unavailable"`, empty list. The map then hides its planes.
- The route runs before any snapshot or D1 work and shares no code with the AI routes.

## What worked / what didn't
- A local Worker (`wrangler dev`) answered with 8 real aircraft from adsb.lol; the second call came from the cache in 3 ms.
- Not yet known until deployed: whether the feeds answer requests that come from Cloudflare's network. If they do not, the route answers "unavailable" and nothing else changes.

## Tests run
- `npm run test:backend`: 152 pass, 0 fail.
- `npm run cf:check`: builds.
- `eslint` on the three backend files: clean.

## Notes
- The local Node server (`backend/server.mjs`) does not have this route.
