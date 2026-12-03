# 06-listing-evidence — 2026-12-03 15:42 (America/New_York)

## What was asked
Show Dhruv's per-listing evidence on every listing in Explore and on the Property page: price assessment, category scores, records, nearby places and flags. Ship it through the normal flow: a branch off `mvp2`, `npm run verify`, a draft PR, then Ved merges and runs `npm run deploy:pages`. Rules: no invented data, add don't rename, matches are approximate, and Syntax/Logic/Connection docstrings.

## Files changed
- `scripts/refresh-listing-evidence.mjs` (new): Dhruv's offline join script. The only addition is a `recordManifest("listing-evidence", …)` step at the end, for provenance.
- `src/data/listings-evidence.json` (new): the generated output. It matches Dhruv's hand-off files exactly except for `capturedAt`.
- `backend/data/manifest.json`: new `listing-evidence` row (inputs, license note, sha256).
- `package.json`: `npm run refresh:listings`.
- `backend/datasets.mjs`: loads the file as `listingEvidence`, so the server, the Worker and the bundled snapshot all carry it.
- `backend/api.mjs`: `/api/listings/:id` adds `priceAssessment` and `nearbyParcel` blocks. `building` is untouched.
- `backend/listings.test.mjs`: 3 new tests (file shape and states, the new blocks plus an unchanged `building`, and `coming_later` when the file is missing).
- `src/data/listingEvidence.ts` (new): types, lookup by id, and `statusOf()`, which maps `not_enough_data` to "Data unavailable" with the comparable count.
- `src/data/demo.ts`: `Home.evidence?` and `attachEvidence()`; `getListingHomes()` merges by id.
- `src/App.tsx`: homes fetched from `/api/listings` get the same merge.
- `src/components/ListingEvidence.tsx` (new): card chips and the Property section.
- `src/screens.tsx`: renders the chips on `Listing` and the section on `Property`.
- `src/App.css`: evidence chip, coral flag pill and group grid, all with V2 tokens.
- `docs/backend.md`, `docs/data-review.md`: new route fields, data flow, coverage and limits.

## Logic
- The data is not recomputed in the app or the API. Both read Dhruv's file, so the numbers are identical everywhere.
- **Card:** a price chip (percentage below or above HUD fair rent for the ZIP and bedroom count), the price rank vs the area, daily life, maintenance (with "Not verified") and coral flag pills prefixed "Flag:".
- **Property:** price assessment, category scores (each on its own, with a note that there is no overall score), nearby places (straight line), "Nearby building records (approximate match, N m)", flags with a plain-language reading, and a sources and dates line.
- Every value carries its state through `StatusLabel`. A null value is never printed, and none is shown as 0.
- Sample EXAMPLE homes get no evidence, because `attachEvidence` only touches `home.listing` rows.
- Decision: the API list response is not enlarged. The client merges by id instead (about 12 kB gzipped bundled).

## What worked / what didn't
- The npm registry is unreachable from this workspace, so `node_modules` could not be installed and the full `npm run verify` did not run here. What did run is listed below. CI runs the full `verify` on the PR.
- Rendering used an esbuild bundle with the map libraries stubbed. The map regions show their error fallback in that build only.

## Tests run
- `node --test backend/*.test.mjs` → 27/27 pass (24 before, plus 3 new).
- Type check of `ListingEvidence.tsx`, `listingEvidence.ts` and `demo.ts` with TypeScript 6.0.2 under the project's strict flags (`noUnused*`, `verbatimModuleSyntax`, `erasableSyntaxOnly`), against stub React types → no errors in these files. The only errors were sandbox ones: no `geojson` types and no Vite `ImportMeta.env`.
- esbuild bundle of `src/main.tsx` → builds; all imports and exports resolve.
- Chromium render at 1440 and 390 px, listings mode:
  - Allston: 13 of 13 cards show evidence; Brighton 12/12; Fenway 11/11; Mission Hill 10/10.
  - Property shows the full section, labeled approximate.
  - Sample mode shows 0 evidence chips.
  - Console errors came only from the stubbed map (`import.meta.glob`) and missing local fonts.
- Not run here: ESLint (project plugins not installed), `vite build`, Playwright suite.

## Notes
- The hosted Worker is older than the site. Its `/api/listings/:id` will lack the two new blocks until it is redeployed. The UI does not depend on them.
- For Dhruv: the 75th percentile of open violations per unit is 0.00 in every area, so `high_violation_rate` fires on any open violation. A minimum threshold may be worth adding.
- Brookline is not covered by any Boston dataset.

## Update 16:35
- Fix: on 390 px cards the "Maintenance 1/10" chip broke mid-word ("Maintenanc|e"). The label is now a nowrap span inside a wrapping chip, so the "Not verified" label drops to its own line instead. Files: `src/components/ListingEvidence.tsx`, `src/App.css`.
- Checked: re-rendered at 1440 and 390 px (before/after comparison images shared with Ved); backend tests still 27/27.
- CI on the first commit: `npm run verify` passed on both the push and PR runs.
