# Change log — 04-map-game-layer — 2026-11-09 16:04 (America/New_York)

Branch: `astra-map-game` from `astra` @ 99b4ac6 (after PR #14 merged). Also pushed as `mvp2` at Ved's request.

## What was asked
Run `prompts/04-map-game-layer.md` in full: A six live-site usability fixes, B game navigation layer, C HUD numbers from the evaluation endpoint, F live city (weather, sun, MBTA, bikes, records pulse, live strip), G Design System V2 / Handoff V2 conformance (measured tokens, component state contract, shared motion class, map chrome materials, QA screenshots, implementation matrix, Handoff §8 answers), D performance, accessibility and Playwright specs, E hand back. No invented data; keep every route, prop, test hook and the status contract.

## Starting condition
The brief assumed the Worker had been redeployed. It had not: `/api/health` still reported the November 2 snapshot and `/api/neighborhoods/fenway/evaluation` returned 404. As the brief's prerequisite line allows, the work was built and tested against `npm run api` locally; in production the site answers the same routes from the bundled snapshot until the Worker is redeployed.

## Files changed
- `src/components/CityMap.tsx`, `CityMap.css` — rewritten around the same props and hooks: focus-gated wheel zoom, clustering, real heights, pill/legend toggles, minimap, compass, pin jumping, building panel, sprites, time of day, commute line, HUD numbers, live layers, reworked walk mode, frame-rate guard, V2 materials.
- `src/components/cityStyle.ts` (new) — one style for every zoom; day/dusk/night palettes and weather tints.
- `src/components/mapGame.ts` (new) — distances, clustering, footprint lookups, direction facts.
- `src/components/MiniMap.tsx`, `WeatherLayer.tsx`, `LiveStrip.tsx` (new).
- `src/live/{feed,sun,weather,mbta,bluebikes,useLiveCity}.ts` (new) — computed sun, NWS + Open-Meteo, MBTA V3, GBFS, one polite poller.
- `src/data/shared.ts` (new) — shared `/api/map` cache, destination and visited stores, per-listing building status. `src/data/subAreas.ts` — optional `character` field (empty).
- `src/App.tsx`, `src/screens.tsx`, `src/App.css`, `src/components/UI.tsx`, `src/LandlordLab.tsx`, `src/components/NeighborhoodBackend.tsx` — state contract (compare toggle and count, save states with rollback, roommate switch, no-matches message, Clear filters), listing facts, exploration chip.
- `src/styles/interactive.css` (new), `tokens.css` (contact-shadow tokens, provisional), `tokens.measured.css` (new, not imported), `src/main.tsx`.
- `scripts/download-footprints.mjs`, `backend/data/footprints/*` — heights and `{area}-amenities.geojson`; manifest v2.
- `public/map/campus.svg`, `basket.svg` (new placeholders).
- `tests/map-game.spec.ts`, `live-city.spec.ts`, `state-contract.spec.ts` (new); `tests/demo.spec.ts` (focus before wheel); `playwright.config.ts` (live off and day palette by default).
- Docs: `docs/backend.md`, `docs/data-review.md`, `docs/design/IMPLEMENTATION_MATRIX.md`, `docs/design/TOKENS_PENDING.md`, `README.md`, `docs/images/map-game/{before,after}/`.

## Logic and decisions
- **Heights are not called LiDAR.** MassGIS has no height field. The City of Boston roofprints layer (PDDL) supplies 97.7% of heights; its publisher describes photogrammetry and 3D models, so the label is `boston-roofprints`. 0.3% OSM levels, 2.0% default.
- **Sample pins are not clustered.** Only listing snapshots cluster; clustering the five sample homes broke existing pin hooks.
- **Numbers sit behind "Numbers and settings".** An open card with every number covered the map in Explore's narrower column.
- **Walk pace.** 1.4 m/s as briefed, easing up to 3× after three seconds of holding so a block does not take a minute; a tap is still one 8 m stride, which keeps the old step hooks.
- **Sub-area character text was not written.** No reviewed source exists; the field is there for the team's copy.
- **Figma.** Tokens were measured through the Figma connector. Node `494:159` does not exist; Explore V1.1 is `491:243`. The px scale is inferred and frames disagree on several values, so nothing measured was wired into `tokens.css`.
- **Save rollback.** A failed localStorage write now rolls back and offers retry (the brief's contract). Before, the save stayed in memory for the session. This changes behaviour for browsers that block storage; flagged for a team decision.
- **Compare.** `COMPARE_SLOTS = 2` records what the Compare screen already does; it is not a decision on min/max.
- **Bike-share wording.** The operator's data license restricts use of its trade name, so the UI says "bike-share" and links the license.
- **Reduced motion.** The handoff's sample override loses on specificity; ours repeats the full selector (a spec caught the lift still applying).
- **No CSP exists**, so no `connect-src` change was needed.

## What worked / what didn't
- Worked: all 40 pre-existing specs kept passing with one edit (focus the map before wheel zoom, which is the briefed change).
- Didn't, then fixed: overlays swallowing clicks on pills; the low-frame-rate fallback cancelling a zoom animation; a MapLibre expression error on amenity labels; phone layout overlap of the pill and street actions; first Overpass run failed (502 and timeouts) and wrote nothing, then succeeded with one combined request.
- Not done or only partly done: Figma frame exports are not embedded beside the QA screenshots (links only); pause-when-hidden, backoff, the commute line, the orbit and the frame-rate guard have no dedicated test; `kumi.systems` Overpass mirror never answered; MassDOT license PDF not re-read; no real-phone check.

## Tests run
- `npm run verify` — exit 0 at 16:03: 22 backend tests pass, `eslint .` clean, build ok, Playwright 132 passed and 8 skipped by design (mobile visual-smoke) in 7.1 min.
- New specs: 30 tests × 2 viewports (`map-game` 12, `live-city` 7, `state-contract` 11).
- Bundle: JS + CSS gzip 757,247 → 779,254 bytes (+22.0 KB; limit 150 KB). Footprint assets 5.2 → 5.5 MB plus 27 KB of amenities, loaded per area.

## Notes
- The Worker still needs redeploying for the hosted API to serve the November 9 routes.
- Open for the team: compare min/max, card click target, save rollback, roommate toggle, records pulse, bike-share naming, heights under 2.5 m, nav colours, which Explore node id the docs should cite.

## Update 16:08 — branch mvp2 and Pages release

Ved asked for everything to live on a new branch `mvp2` and for the website to be deployed from it. `mvp2` was created at the head of `astra-map-game` (astra through PR #14 plus the brief 04 commits) and pushed. `scripts/deploy-pages.mjs` only allowed `astra` and `MVP1-Final`, so `mvp2` was added to its allowlist with the same checks and manifest fields as astra (commit 4836023). Published with `VITE_API_BASE_URL=https://nestq-neighborhood-api.snowyoasis13.chatgpt.site npm run deploy:pages` from `mvp2`; the public `build-info.json` reports `sourceBranch: mvp2`, `sourceCommit: 4836023`.

Checked on the public URL: the map loads; the live strip shows NWS weather, computed sun times, MBTA arrivals and bike-share counts; 77 train dots; heights footer reads "4% default" for Fenway; the At-a-glance cards are filled from the bundled snapshot. `npm run check:pages` fails on one thing only, the same as the previous release: the hosted Worker still returns 404 for `/api/neighborhoods/:id/evaluation` (now also requested with `?from=` by the map), which logs a console error before the snapshot fallback answers. It clears when the Worker is redeployed from current source. No draft PR has been opened; `astra` itself is unchanged.
