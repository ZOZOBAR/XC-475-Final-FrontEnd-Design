# Ved — Brief: backend status contract, evaluation API and new data (one Claude Code session)

**For:** Claude Code (CLI, Cursor), bypass permissions, Ved's GitHub, local clone of `VedantKejariwal/xc475Codebase`.
**Goal:** Make the API say clearly what it knows, doesn't know, and why — so Siyu's Dashboard V2.1 can render every card from one call — fix the Fenway evidence gap, add the record explorer endpoint, and import the first three new data sources. Branch `astra-evaluation-api` off `astra`. Draft PR against `astra`. Do not merge, deploy, or touch `main` / `MVP1-Final`.
**Run order:** this session first (or in parallel with the map session on its own branch — they touch different files except `backend/api.mjs`, where the map adds only `/api/footprints/:area`).

Paste everything below the line as the first message.

---

Follow `CLAUDE.md` at the repo root for comment format (Syntax / Logic / Connection) and the `changes/` log. Prompt file name for the log: `01-backend-evaluation-api.md`.

You are working in `xc475Codebase` on branch `astra` (NestQ; React + TypeScript + Vite; Node 24 backend in `backend/` with one pure `route(url, data)` in `backend/api.mjs` shared by `backend/server.mjs` and the Cloudflare Worker `backend/worker.mjs`; snapshot built by `scripts/refresh-neighborhoods.mjs` into `backend/data/neighborhoods.json`; Worker bundle built by `scripts/build-api-worker.mjs`; listings by `scripts/import-listings.mjs`). Read `docs/backend.md`, `docs/data-review.md`, `backend/api.mjs`, `backend/geo.mjs`, `backend/store.mjs`, `backend/worker.mjs`, `scripts/*.mjs`, `backend/*.test.mjs`, `src/data/api.ts`, `src/components/NeighborhoodBackend.tsx`, `src/components/GeographyMap.tsx`, `src/App.tsx` before changing anything.

Rules that hold throughout: GET-only API; every existing route keeps its current response shape (add fields, never remove or rename); no invented data — if a value is not in a source it is `null` with a status, never a guess; every new dataset records source URL, license text or "not specified", retrieval timestamp and sha256 in a manifest; `npm run verify` green at the end.

## Step 1 — fix Fenway evidence (bug)
`refresh-neighborhoods.mjs` sets `reports[].neighborhoodId` from RentSmart's own `neighborhood` label. RentSmart never labels rows "Fenway", so Fenway has 0 rows and `/api/charts?neighborhood=fenway` returns `count: 0` with `coverage: "Source records available"`. Fix:
1. Assign `neighborhoodId` by point-in-polygon against the planning polygons (the `properties` array already does this via `geo.mjs`); keep the RentSmart label as `sourceNeighborhood`.
2. Rows with no coordinates fall back to the label; rows matching neither get `neighborhoodId: null` and are counted in `importStats.unassigned`.
3. Re-run the refresh, review the diff of per-area counts (print before/after), and commit the new snapshot only if Fenway now has rows and the other three areas move by less than ~5%. If Fenway is still 0, stop and report — do not mask it.
4. Update `backend/api.test.mjs`: Fenway `count > 0`; a polygon-less id still returns `count: null`.

## Step 2 — status contract
Add to `backend/api.mjs` a shared helper that wraps every data block:
```ts
type DataStatus = "records_found" | "no_records_found" | "data_unavailable" | "not_verified" | "coming_later";
interface Block<T> { status: DataStatus; asOf: string | null; source: { id: string; label: string; url: string } | null; note: string | null; data: T | null }
```
Semantics (match Siyu's Design System V1 §05): `no_records_found` = source covers the area and a completed query returned nothing; `data_unavailable` = source does not cover the area or is not connected; `not_verified` = value exists but a required join/verification has not been established; `coming_later` = planned, not built. Add `status`, `asOf`, `source` to the existing `/api/charts`, `/api/neighborhoods/:id` (`evidence`, `housing`, `transit` sub-blocks), `/api/compare` items and `/api/listings` top level **without removing existing fields**. Document the enum in `docs/backend.md`.

## Step 3 — `/api/neighborhoods/:id/evaluation` (one call per page)
Returns, for a pilot or non-pilot id:
- `rentalMarket`: Block of `{ byBeds: [{beds, n, min, median, max}], period, examples: n, benchmark: { kind: "HUD SAFMR FY2027", zips: [...], values: {0..4} } | null }`. Computed from the listings snapshot filtered by neighborhood. Status `not_verified` when `n < 5` for a bucket (sample, not a market). Benchmark comes from Step 6.
- `commute`: Block of `{ destinations: [{ id, name, km, travelMinutes: null }] }` using new `backend/data/destinations.json` (BU Charles River, BU Medical, Northeastern, Longwood Medical Area, Downtown Crossing, Harvard Square, MIT — lat/lon from OSM; cite). Distance = existing haversine from the area centroid. Status `not_verified` with note "Straight-line distance; routed travel time coming later."
- `transit`: Block of `{ stations: [{ id, name, km }] }` — nearest 3 MBTA stations to the centroid, plus `count` inside the polygon.
- `evidence`: the existing ChartData plus `partialLatestMonth: boolean`, densified `monthly` (fill zero months between `period.earliest` and `period.latest`), `types` sorted by value desc, `importStats` and `propertiesCount`.
- `records`: Block with `total` and the first 10 from Step 4.
- `comparisonCandidates`: the four pilot ids.
- `unknowns`: existing list.
Add tests: shape, Fenway, Brookline (`data_unavailable` everywhere), Roslindale (non-pilot).

## Step 4 — `/api/reports` (record explorer)
- Query: `neighborhood`, `from`, `to`, `type`, `q` (address substring, 3–100 chars), `limit` (1–50, default 25), `offset` (≤ 10000). Returns `{ status, asOf, source, total, items: [{ id, date, type, address, parcelId, longitude, latitude, sourceUrl }], nextOffset }`.
- `sourceUrl` = CKAN record link built from the RentSmart resource id already used by `src/lab` code; copy that pattern.
- `owner`: include only where `backend/data` has a verified FY2026 assessment join for that `parcelId`; otherwise omit the key and add `ownerStatus: "not_verified"`. `repairStatus: "not_provided"` always (RentSmart has no status).
- Worker: `scripts/build-api-worker.mjs` currently strips `address`, `parcelId`, coordinates from `reports`. Stop stripping, measure the bundle; if it exceeds the Worker size limit, move `reports` to a separate Sites asset loaded lazily by the Worker (one gzip JSON per neighborhood) and keep `/api/reports` working. Add a Worker test.
- Frontend: wire `RecordBrowser` (or a new `RecordExplorer`) to `/api/reports` with the bundled Oct 14 examples as the fallback when the call fails, labeled as such.

## Step 5 — client hygiene
- `GeographyMap` fetches `/api/map` unfiltered on every mount: pass `neighborhood=` when an area is selected and `bbox=` otherwise. Keep the full fetch only for the Neighborhoods overview.
- Unify the three neighborhood lists (`areaProfiles`, compare list, `lab.areas`) behind one `src/data/pilotAreas.ts` export; keep Brookline as a documented "outside Boston coverage" entry.
- Replace prose-only empty states in `NeighborhoodBackend` with a `StatusLabel` component that maps `DataStatus` to Siyu's four phrases.

## Step 6 — new data imports (three, in this order)
Each gets `scripts/import-<name>.mjs`, `npm run refresh:<name>`, a manifest entry, a reviewed snapshot file under `backend/data/`, tests, and a `docs/data-review.md` section (what it is, join key, caveats, license).
1. **HUD FY2027 SAFMR** for the Boston HMFA, ZIP-level, 0–4 BR (effective 2026-10-01). Source: HUD USER FMR downloads or the HUD API (free token via env `HUD_API_TOKEN`; if absent, use the public XLS). Store per-ZIP values. Add a ZIP→planning-area crosswalk `backend/data/zip-areas.json` (area-weighted by polygon overlap using ZCTA polygons from Census TIGER, or hand-curated for the four pilot ZIP sets if TIGER download fails — mark which). Feeds `rentalMarket.benchmark`.
2. **Short-Term Rental Eligibility** (Analyze Boston, nightly). Fields to keep: address, unit, land use, `Problem Properties`, `Problem Property Owner`, `Open Violation Count`, `Violations in Last 6 Months`, `Unit/Building Owner-Occupied`, `Units in Building`. Join to listings only by exact normalized address when the MAPC listing has a street address; otherwise no join (`not_verified`). Expose `/api/buildings?address=` (exact + normalized match, ≤10 results) and attach `building: Block` to `/api/listings/:id` when matched. License on the dataset page reads "License not specified" — record that verbatim in the manifest and show "Source: City of Boston, license not specified" in the UI block.
3. **Census ACS 2020–2024 5-year, tract**: B25064 (median gross rent), B25070 (gross rent as % of income), B25003 (tenure), B08301 (commute mode), B14007 (school enrollment by level). Census API with optional `CENSUS_API_KEY`. Area-weight tracts to planning areas using TIGER tract polygons. Expose `/api/neighborhoods/:id/context` as Blocks with `asOf: "2020-2024 ACS 5-year"`; `not_verified` where the tract overlap is under 60%.
If any download fails in the session, write the script, the workflow (`.github/workflows/refresh-<name>.yml`, manual dispatch, uploads artifact) and the test with a fixture, mark the source `coming_later` in the API, and say so in the PR.

Do **not** import: MAPC listing-level rows beyond the current 70 (no public terms); 311 (mid-migration); crime (needs the ethics layer first); student address spreadsheets from the team inbox (address-level, never in the repo).

## Step 7 — docs, tests, hand back
- `docs/backend.md`: status enum, new routes with params and example responses, new scripts and workflows, env vars.
- `docs/data-review.md`: Fenway fix explanation with before/after counts; each new source.
- `npm run verify` green; add backend tests for every new route and the Worker.
- Push `astra-evaluation-api`, open a **draft** PR against `astra`: what changed, Fenway counts before/after, new sources with license lines and retrieval dates, bundle/Worker size delta, test results, open items. Do not deploy, merge, or email.

If something here conflicts with the code, prefer the code's existing contract and note the conflict in the PR body.
