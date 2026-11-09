# Change log — 01-backend-evaluation-api — 2026-11-09 00:58 (America/New_York)

Branch: `astra-evaluation-api` from `astra` @ 156d565. Draft PR against `astra`.

## What was asked
Make the API say what it knows, what it does not, and why, so the Dashboard V2.1 can render every card from one call; fix the Fenway evidence gap; add a record-explorer endpoint; import HUD SAFMR, Boston Short-Term Rental Eligibility and Census ACS; tidy three client habits (map fetch, neighborhood lists, empty states); keep every existing route and field; no invented data; `npm run verify` green.

## Files changed
- `scripts/refresh-neighborhoods.mjs` — also downloads RentSmart's "Boston" label; assigns `neighborhoodId` by point-in-polygon; keeps the label as `sourceNeighborhood`; new import stats (unassigned, relabeled, outsideCoverage, byArea); records the RentSmart resource id.
- `backend/data/neighborhoods.json` — re-imported 2026-11-09: 79,004 rows (Fenway 10,192), 6,095 report-derived addresses.
- `backend/api.mjs` — `STATUS` enum and `block()`; status/asOf/source on charts, neighborhood (housing + new transit), compare items, listings; new routes `/api/neighborhoods/:id/evaluation`, `/api/reports`, `/api/buildings`, `/api/neighborhoods/:id/context`; `building` block on `/api/listings/:id`; health lists loaded datasets; resolves Worker `propertyId` rows; decodes tuple-encoded buildings.
- `backend/geo.mjs` — `centroidOfGeometry()` (area-weighted).
- `backend/datasets.mjs` — loads optional dataset files for server, Worker builder and tests.
- `backend/server.mjs` — uses the loader instead of reading only the listings file.
- `scripts/build-api-worker.mjs` — embeds all datasets; stores report rows by `propertyId` instead of stripping fields.
- `scripts/lib/manifest.mjs`, `backend/data/manifest.json` — per-dataset provenance (source URL, license, retrieval time, sha256).
- `scripts/import-destinations.mjs`, `backend/data/destinations.json` — seven commute destinations from OSM/Nominatim with OSM ids.
- `scripts/import-safmr.mjs`, `backend/data/safmr.json`, `backend/data/zip-areas.json` — HUD FY2027 SAFMR (259 ZIPs) and ZIP→area overlap weights.
- `scripts/import-buildings.mjs`, `backend/data/buildings.json` — 27,448 City address rows for the 6,095 pilot addresses, tuple-encoded.
- `scripts/import-acs.mjs`, `backend/fixtures/acs/*` — Census ACS import (needs a key), synthetic fixture.
- `.github/workflows/refresh-safmr.yml`, `refresh-buildings.yml`, `refresh-acs.yml` — manual review workflows.
- `package.json` — `refresh:destinations`, `refresh:safmr`, `refresh:buildings`, `refresh:acs`.
- Tests: `backend/api.test.mjs` (Fenway > 0, import identity), `backend/evaluation.test.mjs` (new), `backend/datasets.test.mjs` (new), `backend/geo.test.mjs` (centroid), `backend/worker.test.mjs` (reports round trip, size limit), `tests/backend-journey.spec.ts` (map route glob).
- Frontend: `src/data/api.ts` (DataStatus, Block, report types), `src/data/pilotAreas.ts` (new), `src/components/StatusLabel.tsx` (new), `src/components/RecordExplorer.tsx` (new), `src/components/NeighborhoodBackend.tsx` (labels, compare list, explorer), `src/components/GeographyMap.tsx` (filtered fetch, map created once), `src/data/evidence.ts` (names from pilotAreas), `src/App.css` (label and list styles).
- Docs: `docs/backend.md`, `docs/data-review.md`.

## Logic and decisions
- Fenway: RentSmart labels central Boston "Boston". Coordinates now decide the planning area; the label is kept for audit and used only when coordinates are missing. "Boston" rows outside pilot polygons are dropped and counted. Mission Hill moved −6.5% (2,691 "Mission Hill" rows sit in the Roxbury planning polygon). This is above the brief's ~5% guide; I kept the import because the cause is a label/boundary difference, not data loss, and flagged it instead of masking it. Ved should confirm.
- Status semantics follow Design System V1 §05 exactly; existing routes keep their flat shape and add fields only.
- Evaluation `rentalMarket` is `not_verified` for every area because the MAPC pilot keeps at most four examples per bedroom count; that is the honest reading of the brief's n < 5 rule.
- `/api/reports` never includes `owner`: backend/data has no verified FY2026 assessment join (the lab's 65 assessment rows live in src/data and were not promoted). `ownerStatus: "not_verified"`, `repairStatus: "not_provided"`.
- Worker: keeping full report rows would make the bundle ≈3.1 MB (limit 3 MB). Rows now reference `propertyId`; the API resolves fields back. Bundle 1,115,305 → ≈2.3 MB with every dataset. A separate lazily loaded Sites asset was not needed and could not be verified from this machine.
- Buildings: the live CKAN metadata says license "Open Data Commons Public Domain Dedication and License (PDDL)", not "License not specified" as the brief expected; recorded verbatim. The resource has no land-use, ZIP or coordinate columns, so rows are bounded by exact normalized match to pilot report-derived addresses. MAPC listings have no street address, so no listing is joined (`building.status: not_verified`).
- ACS: api.census.gov now redirects keyless requests to a "Missing Key" page; no key available. Script, fixture test and workflow are in place; the API answers `coming_later`.
- Client: Leaflet map is created once per mount so area refetches keep the camera; the neighborhood-id fetch is used for pilot areas, a bbox for Brookline, full fetch for "All areas".
- Node: the machine had Node 20/22 only; a Node 24.22.2 binary (sha256 verified) was used for the session without a system install.

## What worked / what didn't
- Worked: HUD public XLSX (browser-like UA required), Analyze Boston CKAN, Census TIGERweb ZCTAs, Nominatim (with pinned OSM ids after two wrong first hits: a BU gym and Wentworth for "MIT").
- Didn't: Census ACS API without a key; mass.gov HTML pages return 403 to curl (not needed here). First buildings file was 14 MB of object rows; re-encoded as tuples (2.8 MB).

## Tests run
- `npm run test:backend` — 22 passed, 0 failed.
- `npm run lint` — clean.
- `npm run build` — ok (pre-existing chunk-size warning).
- `npm run test:demo` — 50 passed (25 specs × desktop + mobile), 47.1 s.
- `npm run verify` (all of the above in sequence) — exit 0, 2026-11-09 00:57.
- `node scripts/build-api-worker.mjs` — bundle ≈2.3 MB; Worker test asserts < 3 MB.

## Notes and follow-ups
- Confirm the Mission Hill −6.5% movement is acceptable (rows kept under `roxbury`).
- Add `CENSUS_API_KEY` as a repository secret and run the ACS workflow; review the artifact; commit.
- Confirm HUD SAFMR license wording ("not specified" recorded; U.S. federal data) and the PDDL line for the City dataset.
- The Dashboard V2.1 UI (brief 03) should switch NeighborhoodBackend to the evaluation endpoint; this brief kept the existing calls and added the explorer and labels.
- `lab.areas` (landlord lab) still comes from its own snapshot (includes Dorchester, lacks Fenway); unifying it would change lab data behaviour, so it is documented, not changed.
