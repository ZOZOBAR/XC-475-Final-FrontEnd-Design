# NestQ releases

Newest first. Each entry says what shipped, from which branch, and what was still missing. Agent task detail lives in [`changes/`](../changes/CHANGES.md). The README's "what you can do" section describes the current state.

Live demo: https://vedantkejariwal.github.io/xc475-mvp1-demo/ (compiled files only, published by `npm run deploy:pages`).

## Security hardening release from `mvp2` — November 16, 2026 (PR #19)

Published from `mvp2` @ `7efd970` and merged into `main` (`0060817`). The site now ships a Content-Security-Policy and referrer policy, error screens instead of a blank page, checks on every value that comes from the API, the live feeds, the URL or browser storage, and `rel="noopener noreferrer"` on every new-tab link. It asks the hosted API which routes it serves and uses the bundled snapshot for the rest, so the console 404 from the older Worker is gone; `check:pages` passes on the public URL for the first time since November 9 and a full Playwright sweep shows no console errors and no CSP violations. The API code rejects malformed input with 400 and sends safe headers, but **the hosted Worker has not been redeployed**, so the live API still behaves as on November 2. Audit, fixes, open items and limits: [docs/security-review.md](security-review.md).

Follow-up the same evening (`fix/map-gesture-race`): two of five CI runs of the release failed in the map tests. One cause was a real, older, intermittent map error (`Cannot read properties of undefined (reading 'classList')` when the map is clicked right after scrolling over it), now fixed in `CityMap.tsx` with a test that reproduces it; the others were map tests that did not wait for the map to finish loading. The site was republished with the fix.

## MVP2 Pages release from `mvp2` — November 9, 2026

`mvp2` was created at the head of the brief 04 work (`astra` plus the map game layer) and published from commit `4836023`; the public `build-info.json` reports `sourceBranch: mvp2`. On the public URL the map loads, the live strip shows NWS weather, computed sun times, MBTA arrivals and bike-share counts, and the At-a-glance cards are filled from the bundled snapshot. Known issue: the hosted Worker still returns 404 for `/api/neighborhoods/:id/evaluation`, so the browser logs one error before the bundled snapshot answers. These ten commits were pushed without a PR; their retroactive spec is [docs/prs/mvp2-game-layer.md](prs/mvp2-game-layer.md).

## Map game layer and live city — `astra-map-game`, November 9, 2026

Focus-gated wheel zoom, clustered listing pins, real building heights (97.7% City of Boston roofprints, 0.3% OSM levels, 2.0% default), walk mode on named streets with direction chips, header pill, minimap, destination compass, price-ordered pin jumping, building panel, time-of-day palettes, HUD numbers from the evaluation endpoint, and a live city layer (NWS weather, computed sun, MBTA vehicles and arrivals, bike-share docks, optional records pulse). Component state contract (nav, compare, save, toggle, search, filter, disclosure) with tests. Detail: [changes/CHANGES_LOG_04-map-game-layer_2026-11-09_1604.md](../changes/CHANGES_LOG_04-map-game-layer_2026-11-09_1604.md).

## Bundled snapshot fallback — `astra`, November 9, 2026 (PR #15)

`npm run build` writes the reviewed snapshot to `public/data/snapshot.json.gz`; when the hosted API fails, the browser runs the same `route()` from `backend/api.mjs` over that file, so every page still answers with the same dates and statuses.

## Merge and Pages publish from `astra` — November 9, 2026 (PRs #10–#13)

Backend status contract and evaluation API (#10), map v2 (#11), V2.1 restyle (#12) and the release check (#13) merged into `astra` and published from `astra` @ `41ee53f`.

## Design System V1 tokens — astra, November 9, 2026

Colours, fonts and provisional material values live in `src/styles/tokens.css` (imported first in `src/main.tsx`) and every stylesheet reads them with `var(--color-…)`. Neighborhood-specific palettes are not approved, so the selected area never changes page colour. `tests/visual-smoke.spec.ts` screenshots all eight screens at 1440 and 390 px into `tests/__screenshots__/` and fails on serious or critical axe-core violations; run it alone with `npx playwright test tests/visual-smoke.spec.ts --project=desktop`.

## City map v2 — astra, November 9, 2026

The Explore, Property and Neighborhoods screens now render a tilted 2.5D city map (MapLibre GL, OpenFreeMap vector tiles, MassGIS building footprints) by default. The flat Leaflet map stays reachable for one release with `?map=v1` (or `localStorage["nestq-map"]="v1"`); browsers without WebGL fall back to it automatically. Footprints live in `backend/data/footprints/` and refresh with `npm run refresh:footprints`; they are shipped as hashed Vite assets, not through the API. Sub-area names on the map are informal labels, not boundaries; building heights are the City of Boston's published roof heights where a roofprint matches (97.7%), OpenStreetMap levels × 3.2 m (0.3%) or a 10 m default (2.0%), and the strip under the map states the default share. The map also reflects Boston right now (weather, daylight, trains, bike-share docks) from public feeds called directly by the browser; see `docs/data-review.md` → Live layers. At street level, "Walk this street" moves the camera along real road centrelines from the same tiles; Escape or "Back to map" returns.

## Neighborhood backend checkpoint — astra, November 2, 2026

`astra` adds real Boston planning boundaries, geographically selected public-record addresses, MBTA station locations, persistent SQLite evidence, chart endpoints and connected neighborhood pages. See [backend setup, API and data limits](backend.md). The existing fictional home cards stay labeled separately; real rental availability, asking rent and routed commute times remain unknown.

Run `npm run api` alongside `npm run dev`; no API key is needed for this checkpoint. Refresh with `NODE_USE_ENV_PROXY=1 npm run refresh:neighborhoods` in the managed cloud runner. `npm run verify` includes backend invariants and desktop/phone browser checks. Public API hosting now uses a read-only Cloudflare Worker with a reviewed versioned snapshot; SQLite remains the local development/import store. See the release section in the backend guide for deployment and freshness behavior. AI work is paused at the user's request.

The Explore map now links each sample price pin to its home card and details. Use the mouse wheel/trackpad or pinch to zoom, drag to move, and Recenter to return to the matches. Transit and public-record layers are optional. Sample locations indicate approximate areas; they are not verified rental addresses. Neighborhood edits use your budget, bedroom, routine and move-in preferences and offer area-specific viewing questions, without claiming measured lifestyle fit.

## MVP1 baseline — `MVP1-Final` into `main`, October 26, 2026 (PRs #4–#7)

NestQ name and tagline, the student housing journey (Home → Explore → Property → Compare → Decision Check), public-record evidence charts on Landlords and Neighborhoods, and Playwright journeys at desktop and phone widths. Source snapshots dated October 13/14, 2026. `MVP1-Final` is kept unchanged as the baseline. Its own docs: [READMEMVP1-Final.md](../READMEMVP1-Final.md), [MemoryMVP1-Final.md](../MemoryMVP1-Final.md).
