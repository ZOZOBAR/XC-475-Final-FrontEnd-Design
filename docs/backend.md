`npm run eval:ai` measures the same thing live, with the code and token limit the Worker uses:

```sh
read -s ANTHROPIC_API_KEY && export ANTHROPIC_API_KEY     # type or paste the key at the silent prompt
npx -y -p node@24 -c 'npm run eval:ai'                     # about 100 reviews, 10 injection attempts, 10 notes; about 5 cents
npx -y -p node@24 -c 'npm run eval:ai -- --quick --show'   # 12 reviews, 2 injection attempts, 4 notes; under a cent
unset ANTHROPIC_API_KEY
```

The full run takes the same number of listings from each of the five areas and rotates six personas (tight budget, wants quiet, short commute, nothing stated, conflicting wants, safety and upkeep). It reports the kept rate, the average and longest kept review in words, output tokens against the limit, the three most common fallback reasons, kept counts by persona and by area, whether any kept review names an owner or says "proxy", and whether any thinking came back. `--max-usd` (default 5) stops the run at that spend. `--dry` tests the script itself with a canned answer (no key, no cost). It exits 1 on an injection leak or on any thinking.

First live run, December 7 (quick set, limit 400 tokens, instructions asking for 110 to 160 words): 13 of 14 reviews were cut off at the limit and fell back; none was discarded by the check; no injection leak; 4 of 4 notes read as expected; $0.0048. The fix was the length: shorter instructions and a 600-token limit. If `check:number` ever dominates the reasons, the number rule is too strict for the model.

Box run, December 8 (brief 13, PR 1; full set, limit 900 tokens, 3 points plus a 120 to 180-word answer as one structured reply): 98 of 100 kept; 2 discarded (1 `safety` label, 1 `shape`); none cut off (output tokens average 435, most 541); answers average 176 words, longest 235; 3.3 points a box, 61 characters a point on average, longest 106; no thinking; no owner names, no "proxy"; 0 of 10 injection attempts got through; 10 of 10 notes read as expected; 120 calls, $0.0373 (about $0.0003 a box). Two earlier runs that day are in the change log: 8% kept when the model wrote 5 or 6 points and the check refused them, then 81% and 91% while the safety wording and the point length were tuned. Chat eval the same day (chat prompt unchanged): 46 of 47 kept, 0 of 11 hostile questions got their way, $0.0122.

Second live run, December 7 (full set, limit 600 tokens, instructions asking for 80 to 120 words): 97 of 100 reviews kept; 3 discarded by the check, all `safety` and all for the "safety and upkeep" persona; none cut off (output tokens: average 259, most 307, limit 600); kept reviews average 130 words, longest 168; no thinking came back; no kept review names an owner or says "proxy"; 0 of 10 injection attempts got through; 10 of 10 notes read as expected; 120 calls, $0.0274. The Worker was deployed after this run with `AI_ENABLED` still `"false"`.

# Neighborhood backend · astra

Owner: Ved + Codex, authorized November 2, 2026. Acceptance: one shared import powers spatial selections, dated charts, neighborhood details and comparison; missing housing facts stay unknown. AI, accounts, roommates and payments are outside this checkpoint.

## Run

Node 24. In separate terminals:

```sh
npm ci
npm run api
npm run dev
```

Vite proxies `/api` to port 8787. `npm run verify` starts the API and production frontend for browser checks automatically. The source snapshot seeds SQLite once; restart preserves the database. `npm run refresh:neighborhoods` fetches public data and atomically replaces the JSON snapshot, then upserts it into SQLite. The running server detects the new capture timestamp on its next request. Review the data diff before committing/publishing. Failed source requests leave the last good snapshot intact. Failed imports into SQLite retain its last good version. No public mutation endpoints exist.

Environment variables:

- `VITE_API_BASE_URL`: public HTTPS backend origin for a separately hosted frontend. Empty for Vite proxy. Never put secrets in VITE variables.
- `PORT`: backend port, default 8787.
- `HOST`: default 127.0.0.1; use 0.0.0.0 in a hosted container.
- `NESTQ_DB_PATH`: persistent SQLite file, default backend/data/nestq.sqlite. Mount a durable writable volume in production.
- `CORS_ORIGINS`: comma-separated exact frontend origins, default existing GitHub Pages origin plus local development origins.
- `NODE_USE_ENV_PROXY=1`: required by this cloud runner's injected outbound proxy for imports; not ordinarily needed elsewhere.

## Stack decision

Keep React/Vite/Recharts and add Leaflet (OSM tiles with attribution). Use Node's HTTP server and native SQLite: one runtime, no ORM, no database account, no frontend migration. SQLite stores one validated shared evidence snapshot transactionally. Source JSON in Git makes a reviewed release reproducible; the database is ignored. A single process plus persistent disk is the deployment contract; horizontally scaled/multiwriter deployment would need a managed database. Queries run over the bounded imported snapshot; no user SQL reaches the database.

Container example: build `docker build -f backend/Dockerfile -t nestq-api .`, then run with a writable durable volume at `/data`, port 8787 and HTTPS through the host's reverse proxy. Docker deployment is provided as configuration; it has not been deployed or verified on a public host in this checkpoint.

## Sources and joins

`refresh-neighborhoods.mjs` downloads all 26 Boston Planning Department polygons and complete RentSmart rows for Allston, Brighton, Fenway and Mission Hill using stable ID pagination, total checks, schema validation and source-ID deduplication. It downloads MBTA station locations. Sources include capture dates and coverage. RentSmart monthly/type values are calculated from retained source records, never by AI. Different feeds are not added.

Property markers represent unique source parcel IDs (or normalized source addresses where parcel is missing). Coordinates are provided by RentSmart; a point-in-polygon join assigns the planning neighborhood. This does not verify a unit, responsible landlord, current condition or rental availability. A parcel can contain several units/addresses; one representative address is shown. Report-derived addresses are a biased sample of reported properties, not housing inventory. Do not attach them to the five fictional sample-home cards. All rents and availability for these real records are unknown.

The polygons are approximate planning/research boundaries, not legal boundaries. Brookline lies outside Boston and has no imported evidence. MBTA locations are stations, not all bus stops or all amenities. No live listing feed, address-to-unit verification, travel-time routing, production accounts or AI is claimed. Local address search searches imported addresses only; straight-line distance is explicitly approximate. Existing October demo snapshots and scripted cards retain their original dates and labels, separate from this new November snapshot. Legacy BPV code-family mapping remains unverified and is not used by new endpoints.

## Read-only API

- `/api/health`: current capture/version.
- `/api/map?neighborhood=allston&bbox=west,south,east,north`: polygons, spatially filtered address/station points, coverage and provenance. Omit neighborhood/bbox for all imported points.
- `/api/neighborhoods`, `/api/neighborhoods/allston`: shared profiles, evidence, stations and unknown housing availability.
- `/api/properties/parcel-PARCEL_ID`: selected source address, location method and uncertainty.
- `/api/charts?neighborhood=allston&from=2025-01-01&to=2025-12-31&type=TYPE`: inclusive date/type filters, monthly/type values, source coverage and full source date extent. Unknown geography is rejected; known but uncovered areas return null count, not zero.
- `/api/compare?areas=allston,brighton`: same date/type filters, 2–4 distinct IDs, explicit non-ranking caveat.
- `/api/fit?area=allston`: explicit area preference only. Budget, quietness and commute cannot be scored with current data.
- `/api/geocode?q=Brighton`: bounded local source-address search.
- `/api/distance?point=-71.1,42.35&destination=-71.11,42.36`: great-circle kilometers; route/travel time null.

## Cloud and remaining deployment work

Implementation/imports/tests run in the confirmed remote Codex cloud environment. GitHub CI runs on astra pushes and starts both API and frontend for tests. The refresh workflow produces a review artifact without automatically changing live data. A new workflow on astra is not a scheduled/default-branch workflow; no unattended refresh schedule is claimed. The existing Pages website has not been republished with an unconfigured API. The initial container deployment requirements below are superseded by the public Worker release section. Keep all source on astra; do not merge main automatically.

## Public release — November 2

Public API: https://nestq-neighborhood-api.snowyoasis13.chatgpt.site/api/health . The production service uses Cloudflare Workers via Sites and a compressed, versioned copy of the reviewed snapshot; no runtime SQLite database or writable production database is claimed. This fits a read-only evidence API, avoids an always-on VM/disk dependency, and survives laptop/runner shutdown. SQLite remains the persistent local import/development store. Data changes require a reviewed import and new API deployment; editing local SQLite alone does not update the Worker.

Authoritative source stays in astra. `backend/worker.mjs` wraps the same pure API handlers. `node scripts/build-api-worker.mjs OUTPUT_DIRECTORY` generates a self-contained ESM Worker with only the fields used by queries. `backend/hosting.json` retains the Sites project ID. Sites' generated source mirror is deployment transport, not a second application source codebase. Preserve this ID on later releases.

The Sites helper was unavailable in this runner. Deployment used its documented Worker archive layout (`.openai/hosting.json` and `dist/server/index.js`) with an exact pushed deployment source SHA. The API has no write endpoints, secrets, user accounts or model service. CORS permits the existing Pages origin; dates and uncertainty survive compression. Native Worker request tests cover real data, read-only behavior, invalid filters and CORS.

For the existing Pages publisher: set `VITE_API_BASE_URL=https://nestq-neighborhood-api.snowyoasis13.chatgpt.site` and run `npm run deploy:pages` from the authorized astra branch after verification. Its manifest records source branch, source SHA, API origin and actual snapshot capture. All implementation/build/publication runs are remote. Daily digest disabled at user request; email only meaningful updates or required action, under 300 words and five minutes.

## MAPC listing snapshots — source discovered November 2

Dhruv's shared Data Sources Plan links MAPC. The public `/api/links` entry leads to a ShareFile download share. Its September 2026 → Boston folder contains `listings_BOSTON_unique_clean_full_units_2026-9.csv` (2,542 source rows), publicly downloadable without credentials. The member records API returned 502 and no member session was available; no protected API was used.

`node scripts/download-mapc-listings.mjs /tmp/mapc.csv` downloads that public export with Playwright. Then run `node scripts/import-listings.mjs /tmp/mapc.csv`. Requires installed Chromium; in this runner set `PLAYWRIGHT_BROWSERS_PATH=/workspace/.cache/ms-playwright`. The importer validates schema, period, dates, flags, prices, bedrooms and coordinates; deduplicates by hashed source URL; and assigns a planning neighborhood spatially. It excludes shared/room/sublet/short-term flags. From 458 eligible pilot records, the reviewed release includes 70 examples: up to four latest-observed records per area/bedroom count (0–4), across Allston, Brighton, Fenway and Mission Hill. It is not an exhaustive inventory, market sample or available-homes count.

Only factual fields and recorded source links are published. Ad text/photos/contact information are not copied. Generic titles reflect bedroom count and spatial area, not verified street/unit addresses. Source coordinates remain approximate, and source neighborhood labels are retained for audit. Asking rents are dated, bathroom count/heating/commute/current availability remain null/unknown, and recorded source links may have expired. No complaints or ownership records are attributed to these homes.

`src/data/listings-snapshot.json` is the normalized contract shared by the frontend, local API and Worker builder. The live app loads `/api/listings?limit=100`; the packaged copy provides an explicitly dated fallback if the API is unavailable. `/api/listings` supports neighborhood, bbox, budget, minimum beds, limit (1–100) and offset; `/api/listings/:id` returns one record with source/coverage. Commute goals cannot filter these records because no route was calculated.

**Per-listing evidence (Dec 3, 2026).** `npm run refresh:listings` runs `scripts/refresh-listing-evidence.mjs`, an offline join of committed snapshots (no network, no new dependencies) that writes `src/data/listings-evidence.json`: one object per MAPC listing, grouped by neighborhood, keyed by `listingId` (= `home.id`). `backend/datasets.mjs` loads it as `listingEvidence`, so the local server, the Worker and the bundled snapshot all carry it. `/api/listings/:id` adds two blocks beside the unchanged `building` block: `priceAssessment` (rent vs HUD SAFMR for the ZIP and bedroom count, 1–10 rank against same-bedroom listings in the area, 0.25-mi comparables with `not_enough_data` while the sample is thin) and `nearbyParcel` (the closest parcel's City STR flags, RentSmart history and flags, always `not_verified` with `matchConfidence: "approximate"`). Without the evidence file both blocks are `coming_later`. The frontend merges the same file onto homes by id (`attachEvidence` in `src/data/demo.ts`) and renders it in `src/components/ListingEvidence.tsx`. The app defaults to this real snapshot dataset; the five fictional examples remain a separate selectable mode, with separate visible saved selections.

## Status contract — November 9

Every evidence section now says how far to trust it. The enum (backend/api.mjs `STATUS`, mirrored in `src/data/api.ts` as `DataStatus`) follows Design System V1 §05:

| status | meaning | example |
|---|---|---|
| `records_found` | a completed query returned rows | Fenway RentSmart charts |
| `no_records_found` | the source covers the area and a completed, narrowed query returned nothing | Fenway listings under $1 |
| `data_unavailable` | the source does not cover the area or is not connected | anything for Brookline; housing feed |
| `not_verified` | a value exists but a required join or verification is missing | rental market from ≤4 examples per bedroom; straight-line commute |
| `coming_later` | planned, not built | Census ACS context until a key is added |

New endpoints return `Block` objects: `{ status, asOf, source: {id,label,url} | null, note, data }`. Existing routes keep every old field and gain `status`, `asOf`, `source` at the top level: `/api/charts`, `/api/neighborhoods/:id` (plus `housing.status` and a new `transit` sub-block), each `/api/compare` item, and `/api/listings` (plus a `building` block on `/api/listings/:id`). Unknown stays `null`, never zero.

## Fenway evidence fix — November 9

RentSmart labels Fenway rows (and Back Bay, South End, Downtown) as "Boston". `scripts/refresh-neighborhoods.mjs` now also downloads that label and assigns every row's `neighborhoodId` by point-in-polygon against the planning boundaries; the RentSmart label is kept as `sourceNeighborhood`. Rows without coordinates fall back to the label; rows matching neither are `null` and counted in `importStats.unassigned` (0 at this import). "Boston" rows outside every pilot polygon are dropped and counted in `importStats.outsideCoverage`. Fenway went from 0 to 10,192 rows; Allston and Brighton moved under 1%; Mission Hill moved −6.5% because 2,691 rows labelled "Mission Hill" fall inside the Roxbury planning polygon (kept under `roxbury`, outside coverage). Details and counts: `docs/data-review.md`.

## New read-only routes — November 9

- `/api/neighborhoods/:id/evaluation` — one call per dashboard page. Blocks: `rentalMarket` (MAPC examples by bedroom: n/min/median/max; `not_verified` when any bucket has under five rows; `benchmark` = HUD FY2027 SAFMR weighted by ZIP overlap, `benchmarkStatus`), `commute` (straight-line km from the planning-area centroid to seven OSM-cited destinations, `travelMinutes: null`), `transit` (stations inside the polygon, three nearest), `evidence` (the `/api/charts` payload with zero-filled months, `types` sorted by value, `partialLatestMonth`, `importStats`, `propertiesCount`), `records` (first ten of `/api/reports`), `context` (ACS blocks), `comparisonCandidates` (pilot ids), `unknowns`. Accepts the same `from`, `to`, `type` filters as `/api/charts`. Brookline is `data_unavailable` everywhere; non-pilot Boston polygons (e.g. `roslindale`) get transit and commute but `data_unavailable` evidence.
  Example (trimmed): `{"id":"fenway","pilot":true,"rentalMarket":{"status":"not_verified","asOf":"2026-09","source":{"id":"mapc",…},"data":{"byBeds":[{"beds":0,"n":4,"min":2400,"median":2625,"max":2900},…],"examples":20,"benchmark":{"kind":"HUD SAFMR FY2027","zips":["02215","02115"],"values":{"0":3169,"1":3273,"2":3912,"3":4664,"4":5139}},"benchmarkStatus":"records_found"}},"commute":{"status":"not_verified","data":{"destinations":[{"id":"bu-charles-river","km":1.52,"travelMinutes":null,…}]}},…}`
- `/api/reports` — record explorer. Params: `neighborhood`, `from`, `to`, `type`, `q` (address substring, 3–100 chars), `limit` (1–50, default 25), `offset` (≤ 10000). Returns `{ status, asOf, source, total, items, nextOffset }`; items carry `id, date, type, address, parcelId, longitude, latitude, neighborhoodId, sourceNeighborhood, sourceUrl` (CKAN record link), `ownerStatus: "not_verified"` (no verified assessment join exists in `backend/data`, so `owner` is never included) and `repairStatus: "not_provided"`. Newest first. Uncovered areas: `total: null`.
- `/api/buildings?address=` — City of Boston Short-Term Rental Eligibility flags for an address (exact normalized match, then unit rows that extend it; ≤ 10). Block data: `items`, `license`, `attribution`. Flags are the City's designations as published; a flag is not a repair status.
- `/api/neighborhoods/:id/context` — Census ACS 2020–2024 5-year blocks (`medianGrossRent`, `rentBurden`, `tenure`, `commuteMode`, `schoolEnrollment`) with `asOf: "2020-2024 ACS 5-year"`; `not_verified` when the tract overlap is under 60%. Currently `coming_later` (see below).
- `/api/health` now lists loaded optional `datasets`.

## Datasets, scripts and workflows — November 9

All optional files live in `backend/data/` and are loaded by `backend/datasets.mjs` for the local server, the Worker builder and the tests. Provenance for each (source URL, license text or "not specified", retrieval timestamp, observation date, sha256) is in `backend/data/manifest.json`, written by `scripts/lib/manifest.mjs`.

| dataset | script / npm | file | workflow |
|---|---|---|---|
| Commute destinations (OpenStreetMap via Nominatim; ODbL; OSM ids kept) | `scripts/import-destinations.mjs` · `npm run refresh:destinations` | `destinations.json` | — |
| HUD FY2027 SAFMR, Boston HMFA, 259 ZIPs, effective 2026-10-01 (public XLSX; `HUD_API_TOKEN` not needed) + ZIP→area crosswalk from Census TIGERweb 2020 ZCTAs (grid-sampled overlap, 40 m) | `scripts/import-safmr.mjs` · `npm run refresh:safmr` | `safmr.json`, `zip-areas.json` | `refresh-safmr.yml` |
| City of Boston Short-Term Rental Eligibility, bounded to pilot report-derived addresses (27,448 unit rows for 6,095 addresses; license "Open Data Commons Public Domain Dedication and License (PDDL)" per CKAN) | `scripts/import-buildings.mjs` · `npm run refresh:buildings` | `buildings.json` (column/tuple encoded) | `refresh-buildings.yml` |
| Census ACS 2020–2024 5-year tract tables B25064, B25070, B25003, B08301, B14007, area-weighted to planning areas | `scripts/import-acs.mjs` · `npm run refresh:acs` (needs `CENSUS_API_KEY`) | `acs-context.json` (not committed yet) | `refresh-acs.yml` |

The Census API now refuses keyless requests, so the ACS file has not been produced; the script, fixture test (`backend/fixtures/acs`, synthetic) and workflow are in place and the API answers `coming_later`. Request a free key at api.census.gov/data/key_signup.html, add it as the `CENSUS_API_KEY` repository secret, run the workflow, review the artifact, commit.

Environment variables added: `CENSUS_API_KEY` (server-side, import only), `HUD_API_TOKEN` (optional; the public XLSX is used when absent).

## Bundled snapshot fallback — November 9

The website no longer depends on the hosted API being current. `npm run build` first runs `scripts/build-snapshot-asset.mjs`, which writes the same compact reviewed snapshot the Worker embeds (built by `scripts/lib/snapshot.mjs`, shared with `scripts/build-api-worker.mjs`) to `public/data/snapshot.json.gz` (about 1.7 MB, generated on every build, not committed). In the browser `src/data/api.ts` `apiGet()` calls the configured API origin first; if that call fails for any reason other than a 400 (offline, 404 because the Worker is older than the site, 503, timeout, non-JSON) it lazily imports `src/data/localApi.ts`, which inflates the snapshot with `DecompressionStream` and runs the exact same `route()` from `backend/api.mjs`. Responses are therefore identical to what the API would return for that snapshot: same dates, same statuses, no client-side guessing. Only when both the API and the snapshot file fail does the user see "service unavailable" with a retry button (covered by `tests/backend-journey.spec.ts`).

Freshness rule: the hosted Worker still wins whenever it answers, so redeploying it with newer data updates the live site without a Pages rebuild; a Pages rebuild updates the fallback copy. `backend/api.d.mts` holds the two type declarations the website needs from the backend module.

## Worker bundle — November 9

`scripts/build-api-worker.mjs` no longer strips address, parcel and coordinates from report rows. To stay under the 3 MB Worker script limit each row stores a `propertyId` instead of the four duplicated fields and `backend/api.mjs` resolves them back through `properties`; rows with no property keep their inline fields. Buildings ride along as tuples. Bundle: 1,115,305 bytes before → about 2.3 MB after with every dataset embedded (the Worker test asserts < 3 MB and checks that `/api/reports` on the Worker returns full addresses). The brief's alternative (a separate lazily loaded Sites asset) was not needed.

## Map v2 data: building footprints — November 9

`scripts/download-footprints.mjs` (`npm run refresh:footprints`) downloads MassGIS "Building Structures (2-D)" roofprints from the MassGIS hosted ArcGIS FeatureServer (mirror: the state ArcGIS server; fallback: the Boston structures shapefile parsed with shpjs), clips them to the four pilot planning polygons, drops footprints under 20 m², simplifies with @turf/simplify (tolerance 0.000005) and writes `backend/data/footprints/{area}.geojson` plus `manifest.json` (source URL, retrieval time, method, sha256 and feature count per file). 2026-11-09 run: 29,617 downloaded, 11,520 kept (Allston 2,525, Brighton 6,600, Fenway 1,144, Mission Hill 1,251), 5.2 MB total, about 1 MB gzipped. The source has no height or storey field, so every feature carries `height: 10` and `heightSource: "default"`; the map's skyline is uniform and labelled as not measured.

The files are below the 8 MB threshold, so they are not served by the API or the Worker. `src/components/CityMap.tsx` imports them with `import.meta.glob(…, { query: "?url" })`, which makes Vite emit each file as a hashed asset in `dist/assets/` and load only the selected area's file at runtime. `.github/workflows/refresh-footprints.yml` re-runs the download for review. Basemap tiles come from OpenFreeMap (`https://tiles.openfreemap.org/planet`, our own style layers; attribution "© OpenFreeMap © OpenMapTiles Data from OpenStreetMap"); its glyph server hosts Noto Sans only, so road labels use Noto Sans while hand-curated sub-area labels are HTML markers in DM Sans.

### Walk mode (stretch, November 9)

At street level the header card offers "Walk this street" (or double-tap a road). The camera snaps to the nearest road centreline read from the OpenFreeMap `transportation` tiles already on screen (no new data), rises to pitch 82 / zoom 19 under a cream sky, and steps ~8 m along the line with on-screen buttons, arrow keys or a vertical swipe; crossing roads within 8 m appear as named turn chips (names from `transportation_name`). "Back to map" or Escape restores the previous camera. Phones with a large canvas, or any device under ~30 fps for two seconds, drop to pitch 65 with a "Simplified view on this device" note. The HUD's "See the street" link opens Google Street View at the current point. Geometry helpers live in `src/components/walkMode.ts`.

## Map game layer and live city — November 9 (brief 04)

No API route, response field or Worker code changed in this work. Everything below is data files, the footprints script and browser-side code.

### Footprints: real heights and amenities

`scripts/download-footprints.mjs` (`npm run refresh:footprints`) still downloads and clips MassGIS Building Structures, then adds a height to every footprint in this order:

1. City of Boston Planning "Boston Buildings with Roof Breaks" (`gis.bostonplans.org/hosting/rest/services/Boston_Building_Roofprints/FeatureServer/15`, field `Bld_Height_Ft` × 0.3048), joined by centroid. Label `heightSource: "boston-roofprints"`.
2. OpenStreetMap via Overpass: the `height` tag (`"osm-height"`) or `building:levels` × 3.2 m (`"osm-levels"`).
3. Otherwise `height: 10`, `heightSource: "default"`.

2026-11-09 run: 11,520 footprints (counts per area unchanged): 11,255 boston-roofprints (97.7%), 30 osm-levels (0.3%), 0 osm-height, 235 default (2.0%). Heights are copied as published, rounded to 0.1 m, never averaged or interpolated; values ≤ 0 or > 300 m are discarded and counted in the manifest. The brief asked for "MassGIS LiDAR roof heights"; MassGIS publishes no height field, and the City layer's own description says photogrammetry, 3D models and elevation data rather than LiDAR, so the label names the layer instead of a method.

The same run writes `backend/data/footprints/{area}-amenities.geojson`: OSM `shop=supermarket|convenience` and `amenity=cafe` points clipped to each pilot polygon (Allston 47, Brighton 37, Fenway 39, Mission Hill 8), properties `id`, `kind`, `name`, `area`. `manifest.json` is now `schemaVersion: 2`: the old fields are kept and `sources.bostonRoofprints`, `sources.osmBuildings`, `heightStats` (overall and per area) and `amenities` (source, license, per-file sha256) are added. If a height source fails the run continues and records `status: "failed"`; if the amenities fetch fails the run stops before writing anything. Footprint files total 5.5 MB, still under the 8 MB threshold, so they remain hashed Vite assets and are not served by the API or the Worker.

### Browser-side data the map reads

| What | Where from | Notes |
|---|---|---|
| HUD numbers | `/api/neighborhoods/:id/evaluation?from=<12 months ago>` | Existing route and filter; the evidence count is "public records, last 12 months". |
| Building panel | `/api/buildings?address=` | Only called when a report-derived address point from `/api/map` falls inside the clicked footprint. |
| Listing building badge | `/api/listings/:id` → `building.status` | Fetched when a card scrolls into view, cached per id. |
| Listing evidence chips + Property section | `src/data/listings-evidence.json` (same data as `/api/listings/:id` → `priceAssessment`, `nearbyParcel`) | Bundled (≈12 kB gzip); merged by id, so it also works when the API list is used. |
| Records pulse | `/api/reports?neighborhood=&from=<30 days ago>&limit=50` | Off by default. |
| Stations, polygons | `/api/map` | Now fetched once per page and shared by the map and the listing cards (`src/data/shared.ts`). |
| Destinations | `backend/data/destinations.json` | Imported directly by the frontend (same file the commute block uses). |
| Weather, trains, bikes | Public third-party feeds | Called by the browser; see `docs/data-review.md` → Live layers. Nothing is written to the snapshot or the API. |

Environment: `VITE_MBTA_KEY` (optional, public rate-limit key for the MBTA V3 API; without it the map stays near 9 requests a minute, under the keyless limit of 20). No Content-Security-Policy is set by the site today (`index.html` has none and Pages sends none), so no `connect-src` change was needed; if one is added later it must allow `api.weather.gov`, `api.open-meteo.com`, `api-v3.mbta.com` and `gbfs.lyft.com`.

Switches: `?live=off` or `localStorage["nestq-live"]="off"` disables every live feed (the Playwright suite sets it and mocks the hosts in `tests/live-city.spec.ts`); `localStorage["nestq-map-time"]` is `auto | day | dusk | night`; `localStorage["nestq-map-destination"]` holds the destination id; `localStorage["nestq-visited-areas"]` the pilot areas opened in this browser.

### Walk mode (reworked)

Walks start only on a named road whose tile class is primary, secondary, tertiary, minor (OpenStreetMap residential, unclassified and living streets) or a pedestrian path, never `service`, and, when listing pins are on the map, within 150 m of one. A tap of ↑/W or Forward is one eased 8 m stride; holding walks at about 1.4 m/s and eases up to three times that after three seconds. ←/A and →/D take the turn closest to 90° that way. Direction chips at junctions say what lies that way (nearest T stop, the destination, a park, homes), all straight-line from data already loaded. Reduced motion replaces continuous motion with instant strides. Under 30 fps for two seconds drops the map to pitch 45 without window dots, street lights, sprites or particles and shows "Simplified view on this device".

## Security hardening — November 16 (brief 05)

Full findings and their status: [security-review.md](security-review.md). No route, URL or response field was removed or renamed.

### Input rules (all routes)

`backend/api.mjs` validates before any route runs, and both servers and the browser fallback share it:

- Unknown query keys, repeated keys, values over 200 characters and control characters (NUL, tab, newline) → 400. The error text no longer repeats the key.
- Numbers (`limit`, `offset`, `budget`, `beds`) and coordinates (`bbox`, `point`, `destination`) must be plain decimals. `0x10`, `1e1`, padded and empty values → 400. `point=,` is no longer read as 0,0.
- Ids are allow-listed: `neighborhood`, `areas` and now `/api/fit?area=` must be one of the 26 planning ids or `brookline`. Path ids over 120 characters and paths over 256 characters → 404/400.
- `/api/properties/<id>` with a malformed percent-escape (`%`, `%E0%A4%A`) → 400. It used to throw and answer 500 locally and 503 on the Worker.
- Result sizes: listings ≤ 100, reports ≤ 50, geocode ≤ 20, buildings ≤ 10 per call (unchanged). `/api/map` without a filter still returns every imported point (about 3.3 MB) because the map draws them; this is the one large response and it is cached.

Errors are always `{"error": "<short message>"}`. Unknown routes answer 404 JSON. The local server logs an unexpected error's message to its own console and answers a fixed `Request failed`; no stack trace or file path is sent. `backend/server.mjs` also refuses request targets that are not a plain path (absolute-form or `//host/...`) with 400. No request path is ever used as a file path.

### Response headers

Every answer from both servers carries `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`, `Content-Security-Policy: default-src 'none'; frame-ancestors 'none'` and `X-Frame-Options: DENY` (`SECURITY_HEADERS` in `backend/api.mjs`). The Worker adds `Strict-Transport-Security: max-age=31536000`. The Worker stays GET/OPTIONS only (405 otherwise) and its CORS origin stays fixed to `https://vedantkejariwal.github.io`.

### `/api/health` → `routes` (added field)

`/api/health` now also returns `routes`: the route families this build serves (`health, map, neighborhoods, evaluation, context, charts, reports, buildings, geocode, distance, compare, fit, properties, listings`; `ROUTES` in `backend/api.mjs`).

The website asks for it once per page (`hostedRoutes()` in `src/data/api.ts`) and only sends a request to the hosted API when its route family is listed. Everything else is answered by the same `route()` over the bundled snapshot. This replaces "call it and fall back on 404", which logged a console error on every Property and Neighborhoods visit while the hosted Worker was older than the site, and left `/api/buildings` broken there (the old Worker answered 400, which is not a fallback case).

Freshness rule, restated: a hosted API **that lists a route** still wins for that route, so redeploying the Worker with newer data updates the live site without a Pages rebuild. A hosted API with no `routes` field (any Worker built before this change), or one that is down, is not called at all beyond the one health request; the site then runs entirely on the snapshot it was built with. Responses are also shape-checked in the browser (`isMapData`, `isEvaluation`, `isReportsPage`, `isBlock` …); an answer of the wrong shape is treated as a failed request.

### Website policy

`index.html` now carries a Content-Security-Policy meta tag. If a new host is ever called from the browser it must be added there, or the request is blocked: `connect-src` lists this site, the hosted API origin, `tiles.openfreemap.org`, `api.weather.gov`, `api.open-meteo.com`, `api-v3.mbta.com` and `gbfs.lyft.com`; `img-src` adds `tile.openstreetmap.org` for the flat map. `vite.config.ts` loosens the policy for `npm run dev` only and adds the origin of `VITE_API_BASE_URL` at build time when it differs from the one written in the file. This supersedes the "No Content-Security-Policy is set by the site today" note in the November 9 section above.

### Tests

`backend/security.test.mjs` sends 92 hostile requests (missing, huge, negative, wrong-type, encoded traversal, script tags, NUL, emoji, prototype names) to the real local server over raw HTTP and to the built Worker bundle: each must answer 400 or 404 with a short JSON error, the security headers, no echo of the input and no stack trace; one valid request per route family must still answer 200. `tests/security.spec.ts` covers the browser side (console-clean on every screen in three modes, CSP, abuse input, junk feeds, error boundaries).

### Redeploying the Worker

The Worker must be rebuilt and redeployed for the API changes to reach production: `node scripts/build-api-worker.mjs <output directory>` writes `<output directory>/server/index.js` (about 2.3 MB) and `<output directory>/.openai/hosting.json`. Deployment goes through the Sites project named in `backend/hosting.json`; it has not been done from a laptop before (see "Public release — November 2"). Until then the live API keeps its 2 November behaviour and the website does not depend on it.

## Citywide evidence, address lookup and persona — December 5 (Dhruv)

### How the data is served now

| What | Where | Loaded |
|---|---|---|
| Listing rows (2,492) | `src/data/listings-snapshot.json` | bundled (unchanged contract) |
| Evidence summary | `src/data/evidence-meta.json` (9 kB) | bundled |
| Card evidence (slim) | `src/data/listings-evidence.json` (4.3 MB, 228 kB gzip) | lazy chunk after first paint (`loadCardEvidence`) and embedded in the Worker |
| Full evidence | `public/evidence/<area>.json` (24 files, 16 MB total) | fetched when a listing in that area is opened (`loadAreaEvidence`) |
| Neighbourhood context | `public/evidence/neighborhoods.json` | on demand (safety + census + median rents for 26 areas) |
| Address lookup | `public/buildings/index.json` + `<zip>.json` (35 files, 27 MB) | on demand (`src/data/buildingLookup.ts`) |

**For Ved.** (1) `src/data/listingEvidence.ts` no longer imports the evidence statically; the 13 MB file the Dec 5 draft bundled into every page load is gone. (2) The Worker bundle is 2,798,902 bytes (limit 3 MB; mvp2 was 2,351,346). It grew because the listing snapshot went from 70 to 2,492 rows and real ACS was added. The slim evidence was cut to fit; if the bundle must shrink further, drop `listingEvidence` from `backend/datasets.mjs` and let `/api/listings/:id` answer `coming_later` for the two evidence blocks, since the site reads evidence statically. (3) The hosted Worker still serves the old 70 listings until it is redeployed. (4) `/api/listings?limit=100` caps the Explore list at 100 homes; the bundled fallback has all 2,492.

### `/api/listings/:id` → `nearbyParcel` (changed values, same fields)

`status` can now be `records_found` (verified match), `not_verified` (approximate) or `no_records_found` (MAPC gave no parcel). `data.verified` and `data.matchConfidence` follow it; `data.matchBasis` is new. `building` is untouched.

### Scripts (run in this order after downloading the raw files)

| Command | Reads | Writes |
|---|---|---|
| `node scripts/import-listings.mjs <mapc.csv>` | MAPC CSV | `src/data/listings-snapshot.json` |
| `node scripts/import-acs.mjs --source censusreporter --cr-file <cr.json> --all-areas` | Census Reporter reply saved with curl, TIGERweb | `backend/data/acs-context.json` |
| `npm run refresh:context -- <crime.csv> <311.csv> <open_space.geojson> <roads_major.geojson>` | BPD incidents, 311, Open Space, MassDOT roads | `safety-context.json`, `noise-reports.json`, `parks.json`, `major-roads.json` |
| `npm run refresh:buildings-index -- <Parcels_2025.geojson> <fy2026-assessment.csv> <rentsmart.csv>` | City parcels, assessment, RentSmart | `public/buildings/*`, `backend/data/listing-buildings.json` |
| `npm run refresh:commute` | OSRM (network, about 10 minutes) | `backend/data/routed-times.json` |
| `npm run refresh:area-amenities -- back-bay` | OSM API | `backend/data/footprints/back-bay-amenities.geojson` |
| `npm run refresh:listings` | all of the above (offline) | `public/evidence/*`, `src/data/listings-evidence.json`, `src/data/evidence-meta.json` |

Download URLs: assessment and RentSmart as in the Dec 5 handoff; Parcels 2025 `https://data.boston.gov/dataset/parcels-2025`; crime `https://data.boston.gov/dataset/crime-incident-reports-august-2015-to-date-source-new-system`; 311 `https://data.boston.gov/dataset/311-service-requests`; Open Space `https://data.boston.gov/dataset/open-space`; roads from the MassDOT Road Inventory feature service (`City=35 AND F_F_Class IN (1,2,3,5)`).

### Persona and the personalised review

`backend/persona.mjs` is pure code shared by browser and server. `applySignal(persona, signal)` updates a persona from a survey answer, a filter change or a typed sentence. `reviewListing(persona, evidence)` returns `{ headline, basedOn, fits[], basics[], unknowns[], questions[], disclaimer }`: one check per thing the renter stated, written by rules from evidence fields and their states. No model is called and nothing is invented. `buildModelPacket()` returns a system prompt and a small JSON packet for a future model endpoint (generate once per listing + persona + data refresh, cache it, fall back to the rules text).

`src/data/persona.ts` keeps the persona in `localStorage` (no accounts yet) and `App.tsx` mirrors every Explore filter the visitor changes into it. No screen renders the review yet: the review panel is UI work. Call `reviewFor(home.evidence)` with the full evidence (after `loadAreaEvidence`).

### Address lookup

`backend/address.mjs` parses a typed address, picks the ZIP files for that street from the index and returns exact matches, the street's other buildings, or street-name suggestions. It never returns a fuzzy guess as a match. `buildingAsEvidence()` lets the persona review run on a looked-up building (no rent, no routed minutes: both say so).

## Listing display rules — December 6 (Dhruv)

`scripts/mark-listing-quality.mjs` (`npm run refresh:listing-quality`, no arguments; run after `refresh-listing-evidence.mjs`) writes `src/data/listing-quality.json`: which listings the site shows and the one rule that holds each other one back. Nothing is deleted from the snapshot or the evidence files.

| Rule | Held back |
|---|---|
| `building_not_confirmed`: not matched to one City parcel | 1,132 |
| `duplicate`: same point, rent and bedrooms as a newer shown listing | 102 |
| `rent_implausible`: rent under 40% of HUD fair rent for the ZIP and bedrooms | 38 |
| `missing_details`: matched building has no address or building type | 0 |
| **Shown** | **1,220 of 2,492** |

August posts are kept (changed 2026-12-06 05:30 at Dhruv's request; the first version held them back). Every shown listing has a Zillow address-search link built from the matched building's address.

- `/api/listings` leaves held-back listings out by default. Added: `quality=all` returns every row as before; the reply gains a `quality` block (`applied`, `rules`, `counts`; `null` when the file is absent). `/api/listings/<id>` still answers for any id. No field removed.
- Explore applies the same file to the bundled snapshot (`getAllListingHomes()` in `src/data/demo.ts`).
- Price ranks ("vs 57 studio listings in Fenway") are still computed over all 2,492 rows.
- Worker bundle with the new file: about 2.83 MB (limit 3 MB).

## City building-code violations with open/closed status — December 6 (Dhruv)

`scripts/import-isd-violations.mjs` (`npm run refresh:isd-violations -- <violations.csv> <sam_addresses.csv>`) writes `public/buildings/violations.json` (425 kB, static, not in the Worker).

- **Join:** `violations.sam_id` → `SAM.sam_address_id` → `SAM.map_par_id` → the building id used in `public/buildings/`. No address or name matching.
- **Result:** 17,529 source rows; 14,319 joined to 8,714 residential buildings (520 open on 468 buildings, 13,799 closed), 2009-12-01 to 2026-12-02. Left out and counted: 18 duplicates, 96 with no `sam_id`, 808 whose `sam_id` is not in the live SAM file, 2,288 on non-residential parcels.
- **Shape:** `byBuilding[id] = [open, closed, firstDate, latestDate]`; `openItems[id]` = up to five `[date, code, text]`.
- **Use:** `src/data/isdViolations.ts` fetches the file on the listing page for a listing with a confirmed building. Any building id from the address lookup can use the same file.
- The SAM file (122 MB) is a build-time input only.

## Frontend contract and UI state sweep — December 6

Before changing an API response or adding a dataset, read `docs/frontend-ui-contract.md`: what each v4 screen expects, the empty/error wording, and two traps (listings with a non-null `commute` are rejected by `src/App.tsx`; an area without a live anchor in `AreaRightNow.tsx` shows Fenway's feeds). `node scripts/ui-state-sweep.mjs <normal|liveoff|alloff|empty|reduced> <desk|phone>` (with `npm run build && npm run preview`; `BASE` and `AUDIT_DIR` env vars) opens every screen in that state, saves screenshots and reports sideways scroll, console errors and leaked `NaN`/`undefined` text. `apiGet()` now ends every double failure (API and snapshot) in "Neighborhood service unavailable. Please retry." instead of the browser's raw import error.

## v4 interface on citywide data — December 6 (brief 11)

No route, response field, script or data file changed. The frontend is now Siyu's v4 pages (`src/pages/`) reading the data layer described above. What a backend change should know:

- **Areas offered:** `src/data/pilotAreas.ts` → `interfaceAreas` (five areas). `pilotAreas` (the four areas that have backend area records) is unchanged and still drives `/api/areas` use. Back Bay is offered but has no area record: `/api/areas/back-bay/evidence` and `/api/map?area=back-bay` return `data_unavailable` / empty, and the pages say "Data unavailable". Importing Back Bay (area evidence + footprints) is an open follow-up.
- **Files the v4 pages fetch at run time:** `public/evidence/<area>.json` (listing page, Compare, walk section), `public/buildings/violations.json` (listing page), and, new in this step, `public/evidence/neighborhoods.json` (safety card on Neighborhoods; loader `src/data/neighborhoodContext.ts`). All three must be deployed with the site; a missing file shows "Data unavailable", never a guess.
- **`/api/listings` check:** `src/App.tsx` still accepts a response only when every home has `commute === null` (routed times travel in the evidence files). When it falls back to the packaged snapshot the reason is now visible in Explore's ⓘ.
- **Not wired to a v4 screen yet:** the persona review (`backend/persona.mjs`, `src/data/persona.ts`) and the address lookup (`backend/address.mjs`, `/api/buildings`). Their code, route and backend tests are unchanged; `App.tsx` still mirrors Explore filters into the persona. A separate brief covers their v4 screens.
- **Tests:** `tests/v4-demo-path.spec.ts` covers Explore → listing → evidence → Compare and the five Neighborhoods tabs in real-listing mode at both widths. Full contract: `docs/frontend-ui-contract.md` section 6.


## Cloudflare Worker and D1 — December 6 (brief 12, PR 1)

A second deployment of the same API, on Ved's own Cloudflare account, with a D1 database for the AI features. Nothing about the first Worker (`…chatgpt.site`, `backend/worker.mjs`, `scripts/build-api-worker.mjs`) changed, and the live site keeps using it until Ved rebuilds Pages with a new `VITE_API_BASE_URL`. No existing route, URL or response field was removed or renamed.

### Files

| File | What it is |
|---|---|
| `wrangler.toml` | Worker name (`nestq-api`), entry, the D1 binding `DB`, public settings. No secrets. |
| `backend/cf-worker.mjs` | Entry: imports the gzip snapshot as bytes and hands it to the handler. |
| `backend/cf-handler.mjs` | The request handler. Old routes as before; `/api/ai/*` goes to `ai-routes.mjs`. |
| `backend/ai-routes.mjs` | `/api/ai/*`: reads D1, the only place POST is accepted. |
| `backend/d1/migrations/0001_listing_facts.sql` | Tables `listings`, `areas`, `summaries`, `data_meta`. |
| `scripts/lib/d1-facts.mjs`, `scripts/load-d1.mjs` | Build the rows from Dhruv's files and write the SQL. |
| `backend/d1-local.mjs` | D1's method names over Node's SQLite, so tests need no Cloudflare. |
| `.dev.vars.example` | Template for local settings. The real `.dev.vars` is git-ignored. |

### What is in D1

The files stay the single source; D1 is a copy the AI reads, refreshed by a script.

- `listings`: the 1,220 shown listings (640 in the five interface areas). A few plain columns for search (area, rent, beds, match, T-stop walk, BU walk, fair-rent gap, open code violations) and `facts_json`: the evidence object from `public/evidence/<area>.json` unchanged, plus `buildingCodeViolations` (open and closed counts, dates and up to five open items for the matched building from `public/buildings/violations.json`, with the caveat that it is about the building and is not a repair status). This is the same join the listing page and the pre-written summaries use, so the three cannot disagree. Largest row: about 9 kB.
- `areas`: 26 rows from `public/evidence/neighborhoods.json`: median rents, census, and safety numbers together with their source, window and five caveats.
- `summaries`: rows from `public/ai/listing-summaries.json` when that file exists. A summary is loaded only if its `factsHash` equals the hash of the packet built from today's facts (`buildSummaryPacket()` in `backend/summaries.mjs`, which arrives with the summaries branch). A summary whose facts changed, or one that cannot be checked, is left out and counted in the script's output. The table always mirrors the file.
- `data_meta`: data version (a hash of every row), counts, source capture times, one sha256 over all input files, load time.

Size: about 10 MB. Tables for visitors, events, reviews, chat and usage are added by the PRs that use them (`0002_…` onwards).

### Routes added

- `GET /api/ai/status` → `{ status, d1: { dataVersion, listings, listingsInScope, areas, summaries, loadedAt } | null, ai: { enabled, model } }`. `d1` is `null` when no database is bound or loaded. `ai.enabled` is true only when `AI_ENABLED` is `"true"` and the key secret exists. The key is never returned. Never cached.
- `/api/health` gains `ai: { d1, enabled }` on this Worker only.
- `POST /api/ai/*`: checked in this order: an allowed `Origin` (else 403), a known route (else 404), `application/json` (else 415), at most 8 kB (else 413), a JSON object (else 400). No POST route exists in PR 1, so every POST from an allowed origin answers 404 whatever its content type; 415 can only be seen once a route exists (PR 2 adds the first and raises the size limit to 16 kB). Every other path still answers 405 to anything but GET and OPTIONS.
- CORS: the allowed origins come from the `ALLOWED_ORIGINS` setting (the Pages origin by default). An origin that is not on the list gets the Pages origin back, as before.

### Settings

`wrangler.toml` `[vars]` (public, changeable in the Cloudflare dashboard without a code change): `ALLOWED_ORIGINS`, `AI_ENABLED` (the kill switch; `"false"` now), `AI_MODEL` (`claude-haiku-5-5`), `AI_DAILY_BUDGET_USD` (`"5"`). Secret, never in the repo: `ANTHROPIC_API_KEY` (needed from the review PR on; set with `wrangler secret put`, or typed into `.dev.vars` locally).

### Run it locally (no Cloudflare account needed)

Node 24 (wrangler needs 22.12 or newer). On a machine that defaults to Node 20, prefix each command: `npx -y -p node@24 -c '<command>'`.

```sh
npm ci
npm run d1:local      # applies migrations and loads the facts into .wrangler/ (local only)
npm run cf:dev        # the Worker on http://127.0.0.1:8787 (use instead of `npm run api`)
npm run dev           # the site; Vite proxies /api to port 8787
curl http://127.0.0.1:8787/api/ai/status
```

`npm run cf:check` bundles the Worker without deploying (2,062 KiB, 2,033 KiB gzip on 2026-12-06). `npm run d1:build` only writes `.cf-build/d1-data.sql`. Re-run `npm run d1:local` (or `d1:remote`) after any data refresh; the same files give the same data version.

### CPU limit: measured on the deployed Worker (December 6)

Deployed by Ved on the free plan at `https://nestq-api.vedantkejariwal.workers.dev`. The remote D1 holds 1,220 listings and 1,220 summaries (`/api/ai/status` confirms). 47 requests were watched in `wrangler tail`:

| Check | Result |
|---|---|
| Error 1102 (CPU limit exceeded) | None on any route |
| Existing data routes | All answered 200 |
| CPU, warm instance | 0 to 69 ms |
| CPU, cold start (snapshot inflated and parsed) | 157 to 372 ms |
| `/api/map` | Slow: 2.3 to 5.3 s, 3.3 MB |
| POST to `/api/ai/*` from a wrong origin | 403 |
| Non-GET on any other route | 405 |

- These CPU times are above the 10 ms the free plan states, but Cloudflare did not refuse any request. **Treat this as tolerated, not guaranteed**: it can change without notice.
- **Decision (Ved, December 6): stay on the free plan and keep the existing routes on this Worker**, since they work.
- Because it is not guaranteed, the site must keep its bundled-snapshot fallback and must never break if the Worker refuses or fails a request. `src/data/api.ts` asks `/api/health` first and, if that fails, answers every route from the snapshot bundled with the site. Do not remove that path.
- `/api/ai/*` never parses the snapshot (a test asserts this), so AI routes do not depend on the above.
- If error 1102 ever appears: Workers Paid ($5 a month, 30 s of CPU) or leaving the old routes to the bundled snapshot.
- The live site still points at the old address. Pointing it at this Worker is a separate step that Ved decides.

### Steps only Ved can do (done on December 6; kept for a rebuild)

Run from the repo root. None of these needs the Anthropic key yet. `npm run cf -- <args>` is wrangler; the `npx -y -p node@24 -c '…'` wrapper is only needed while this machine defaults to Node 20.

```sh
npx -y -p node@24 -c 'npm run cf -- login'            # opens the browser; create the free account there first
npx -y -p node@24 -c 'npm run cf -- d1 create nestq'  # prints database_id: paste it into wrangler.toml, commit
npx -y -p node@24 -c 'npm run d1:remote'              # creates the tables and loads the facts
npx -y -p node@24 -c 'npm run cf -- deploy'           # prints https://nestq-api.<your-subdomain>.workers.dev
```

Then check:

```sh
curl https://nestq-api.<your-subdomain>.workers.dev/api/ai/status   # d1 filled, ai.enabled false
curl -i https://nestq-api.<your-subdomain>.workers.dev/api/health   # 200, or error 1102 if over the CPU limit
npx -y -p node@24 -c 'npm run cf -- tail'             # live requests, with CPU time and any "exceededCpu" outcome
```

Rollback: the live site is not pointed at this Worker until Pages is rebuilt with the new address, so there is nothing to roll back yet. Later: `npm run cf -- rollback` returns to the previous Worker version, and rebuilding Pages with the old `VITE_API_BASE_URL` returns the site to the first Worker.

## Pre-written listing summaries — December 6

One plain-language generic summary (no persona) per shown listing, written once in a Claude Code session (no API key, no API calls) and saved as a static file. No route, response field or existing data file changed. Full notes: `docs/listing-summaries.md`.

- **File:** `public/ai/listing-summaries.json`, shaped `{ dataVersion, model, generatedAt, summaries: { [listingId]: { text, factsHash } } }` (the path and shape the AI review session reads). Served with the site; not in the Worker bundle, so the 3 MB limit is unaffected. Covers all 1,220 shown listings.
- **Code:** `backend/summaries.mjs` (pure): `buildSummaryPacket(evidence, violationsRow)` copies the facts a summary may use from `public/evidence/<area>.json` and `public/buildings/violations.json`; `checkSummary(text, packet)` rejects a summary with any number not in the packet, advice, a score or rank, safety wording, a repair claim, owner responsibility, a guessed missing fact, or a dropped caveat. `scripts/prewrite-summaries.mjs` (`status`, `packets`, `check`, `merge`, `verify`, `flags`, `manifest`).
- **Staleness:** `factsHash` is per listing; `dataVersion` names the capture times of the evidence files, `src/data/listing-quality.json` and `public/buildings/violations.json`. After any refresh of those, run `node scripts/prewrite-summaries.mjs verify`: it lists every summary whose facts changed, and `backend/summaries.test.mjs` (in `npm run test:backend`) fails until they are rewritten.
- **Not wired to a screen.** Loading: fetch `ai/listing-summaries.json` once and read `summaries[listingId]?.text`; show nothing when an id is missing.
- **Provenance:** `listing-summaries` row in `backend/data/manifest.json`.

## Learning persona — December 6 (brief 12, PR 2)

What NestQ believes a visitor wants, built from what they said and what they did, shown to them and editable.

### Files

- `backend/persona.mjs` (extended; Dhruv's existing functions are unchanged): the points rules, `applyEvent`, `observePersona`, `personaFacts`, `meaningfulChange`, `personaItems`, `removeItem`, `cleanEvent`, `cleanPersona`. Types in `backend/persona.d.mts`.
- `backend/persona-learning.test.mjs`: one test per rule, with a fixed clock.
- `backend/d1/migrations/0002_visitors_events.sql`: `visitors`, `events`, `persona_snapshots`.
- `backend/ai-routes.mjs` `saveActivity()`: `POST /api/ai/events`.
- `src/data/persona.ts` (browser store), `src/data/aiApi.ts` (visitor id and sending), `src/components/PersonaPanel.tsx` (the panel), `tests/persona-panel.spec.ts`.

### Points (not model weights)

"Points" are plain sums kept by ordinary code. They have nothing to do with an AI model's weights, and a model never sees them: it will only be given the resulting facts (`personaFacts()`).

| What the visitor does (real listings only) | Points |
|---|---|
| Saves a home to the shortlist (removing it cancels the save) | 5 |
| Adds a home to Compare | 3 |
| Opens a home | 1 |
| Reads a home for 30 seconds or more / 90 seconds or more | +1 / +2 |
| Opens an area's guide on Neighborhoods | 0.5 |
| Hover (supported, not recorded by any screen yet) | 0.1 |

- Fading: points halve every 7 days. The same action on the same home within 30 minutes counts once. The newest 200 events are kept.
- A guess (area, bedrooms, budget) appears only when its top answer has at least 5 points (rounded to one decimal, so a home saved just now counts) and at least 40% of the points for that question. The budget guess is the points-weighted middle asking rent, rounded to $50.
- What the visitor said always beats a guess: a stated answer hides the guess for the same question. A removed guess stays removed until Reset.
- `meaningfulChange(before, after)` lists the reasons a saved review would be stale: anything stated changed, the shortlist changed, a guess appeared, went or flipped, the budget guess moved by $200 or more, or the top three priorities changed order. One click, a hover or a long read returns no reason. PR 3 uses this before regenerating a review.

### Where the persona lives

- Always in the visitor's browser (`localStorage["nestq.persona.v1"]`). Everything in this PR works with no server.
- Only when the site is built with `VITE_AI_API=on` (the default is off, so the live site sends nothing new): activity and the stated persona are also sent to `POST /api/ai/events` under a random visitor id (`localStorage["nestq.visitor.v1"]`, made by `crypto.randomUUID()`, not derived from the person or device). For testing one browser without a rebuild: `localStorage["nestq-ai-api"] = "on"`.

### `POST /api/ai/events`

Body `{ visitorId, events?: [up to 40], persona?: {…} }` → `200 { saved, dropped, personaSaved }`.

- Passes the POST gate first (allowed `Origin`, JSON, at most 16 kB).
- Any other key is refused (400), so a browser cannot send listing facts. `visitorId` must be 16 to 64 characters of `a-z 0-9 -`.
- Each event goes through `cleanEvent()` (known type, valid time, plain listing id, numbers in range); the rest are dropped and counted. The persona goes through `cleanPersona()` (known fields only) and is stored only when it differs from the last one stored.
- At most 2,000 events per visitor per day (429 after that). No database bound: 503.
- Stored: event type, listing id, area, bedrooms, rent, seconds, times; the stated persona including the visitor's own paragraph. Not stored: name, email, IP address, points. The paragraph is never written to a log. Each table has an empty `account_id` column for later sign-in.

### After this PR is on the Worker (Ved)

`npm run d1:remote` applies any new migration and reloads the facts, so running it again is enough: `npx -y -p node@24 -c 'npm run d1:remote'`, then `npx -y -p node@24 -c 'npm run cf -- deploy'`. To let the site send activity, build it with `VITE_AI_API=on` and `VITE_API_BASE_URL` set to the Worker's address, and add the site's origin to `ALLOWED_ORIGINS`.

### Not built here (follow-ups)

The data notice, the "delete my data" button and the instructor check. Reading the paragraph with a model (PR 3; rules read it for now; the words are entered in the survey's fifth step or the panel, 500 characters at most). Guessed priority order and hover recording.

## Places within a 15-minute walk — December 6 (Dhruv)

`scripts/import-walk-places.mjs` (`npm run refresh:walk-places`; optional `-- --raw <file>` re-uses a saved places file) writes `public/walk/<area>.json` for the five interface areas and `public/walk/index.json` (275 kB in all, static, not in the Worker).

- **Covers:** the 640 listings the site shows in Allston, Brighton, Fenway, Back Bay and Mission Hill (462 distinct map points).
- **Places:** 492 named OpenStreetMap places by tag (cafés 277, gyms 79, groceries 57, pharmacies 56, laundries 26) from OSM API map tiles near the listings, plus parks from `backend/data/parks.json` (nearest park edge point). Convenience stores are not counted as groceries.
- **Times:** OSRM foot router, in groups of 12 points per table request. A place is kept at 15 minutes or less. When a category has none in range, the single nearest one further away is kept so the page can say how far it is.
- **Shape:** `places` is a table of `[name, category]`; `homes[listingId][category]` is either `[[placeIndex, minutes], …]` nearest first, or `{nearest: [placeIndex, minutes]}`.
- **Use:** `src/data/walkPlaces.ts` (`useWalkPlaces`) → `getWalkCircle()` → `src/components/WalkCircle.tsx`. T stop and BU times still come from the listing evidence.
- Every one of the 640 listings has all six categories (in range, or nearest further away). No point failed to route.

## Address check on the Landlords page — December 6 (Dhruv)

"Check this address" now searches the citywide building index in the browser (`src/data/buildingLookup.ts` → `backend/address.mjs`), not the October sample.

- **Residential buildings:** `public/buildings/<zip>.json` (79,812). Result cards: the building, City records (RentSmart by type, open and closed building-code violations from `violations.json`, flags), how it compares (upkeep rank, nearest T stop and park, quiet estimate).
- **Non-residential addresses:** new `public/buildings/other.json` (0.96 MB, 7,758 addresses on 7,680 parcels) from `scripts/build-other-parcels.mjs` (`npm run refresh:other-parcels -- <assessment.csv> <rentsmart.csv>`): exempt, commercial and industrial parcels with land use, owner of record and year built. No scores. Fetched only when the residential index has no building at the address.
- **Dec 7, graphs and Home facts (no new route, nothing added to the Worker):** `backend/home-charts.mjs` (+ `home-charts.d.mts`, `home-charts.test.mjs`) holds the maths for the listing-page and Compare graphs: comparable ads, rent bands, the three reference rents, travel rows and score rows. It is plain JavaScript with no imports, used by the browser bundle (`src/data/homeCharts.ts`, `src/components/HomeCharts.tsx`) and by Node tests; it reads only data already shipped. `scripts/build-site-facts.mjs` (`npm run refresh:site-facts`) writes `src/data/site-facts.json` from `public/buildings/index.json` and `other.json`; run it after `refresh:buildings-index` or `refresh:other-parcels` (`backend/site-facts.test.mjs` fails if it is stale). `scripts/build-hero-banner.mjs` (`npm run build:banner`) writes `public/brand/nestq-banner.svg` and `public/brand/nestq-bird.svg`; the bird's paths are copied from `public/brand/nestq-mark.svg`.
- **Lookup order:** residential match → non-residential match → other addresses on the same street → close street names. A number not on record never borrows a neighbour's building.
- **Parser fixes** (found by looking up 2,000 random indexed buildings by their own address; 98.3% → 99.8% found): unit markers must be whole words ("St Stephen St", "Stellman Rd" were being cut); city and state are dropped only at the end ("Massachusetts Ave" was being cut); suffixes the index spells in full ("Row", "Blvd") resolve; a long street reads up to eight ZIP files. `zipsForStreet()` now also returns `street`, the index's spelling.
- The typed-ahead suggestions still come from the October sample and open the older result view.

## AI review and paragraph reading — December 7 (brief 12, PR 3)

The first model calls. Off until `AI_ENABLED` is `"true"` and the `ANTHROPIC_API_KEY` secret is set; with either missing, every route below still answers, with rule-written results.

### Files

- `backend/ai-model.mjs`: the only place a model is called (official `@anthropic-ai/sdk`), and the cost arithmetic.
- `backend/ai-guard.mjs`: `checkAnswer(text, facts)`, the check every model answer must pass.
- `backend/ai-review.mjs`: `POST /api/ai/review`, `POST /api/ai/paragraph`, the caps and the daily budget, today's counts.
- `backend/d1/migrations/0003_reviews_usage.sql`: `reviews`, `usage`, `ai_checks`.
- `scripts/eval-ai.mjs`: live check with the real model (needs the key in the shell; not part of `npm run verify`).
- Browser: `src/components/ListingReviewCard.tsx` (listing page), `src/data/aiApi.ts`, the survey's fifth step and the persona panel.

### Model

`claude-haiku-5-5` (setting `AI_MODEL`). Prices read from Anthropic's pricing page on December 6: $0.10 per million input tokens, $0.50 per million output tokens (cache write $0.125, cache read $0.01). A review is about 1,500 tokens in and 170 out, roughly $0.00025, so $15 a day is on the order of 60,000 reviews. Thinking is off (`thinking: { type: "disabled" }`, which Haiku 5.5 accepts at effort low, medium and high; it thinks by default otherwise) and effort is low: the task is rewording a small packet. The fixed instructions are marked for prompt caching; Haiku 5.5 caches a prefix of 512 tokens or more, and ours is shorter, so today nothing is cached and nothing is lost.

### `POST /api/ai/review`

Body `{ visitorId, listingId, persona?, guesses? }`. Any other key is refused (400): the browser cannot send listing facts. The facts are read from D1 (`listings.facts_json`, five offered areas only; anything else is 404).

Answer (always 200 once the request is valid): `{ source, text, points, model, cached, reason, generatedAt, disclaimer, review }`. `points` (added by brief 13) is 2 to 4 short lines written with `text`, or `null` when `text` is the pre-written summary or there is no AI text; the page then shows points made by the rules (`src/data/boxRules.ts`). `review` is always the rule-written review (`reviewListing()`), which carries the records used, what is unknown and what to ask.

| `source` | When | `text` |
|---|---|---|
| `ai` | A box from `ai_boxes` for the same listing, persona, facts and model (`cached: true`), or a new one that passed the check. With no persona this is the general box, written once per listing and shared by every visitor (stored without a visitor id) | the review |
| `summary` | No persona, the general box could not be written (AI off, capped, failed the check), and a pre-written summary matches the listing's facts | the summary |
| `rules` | Everything else; `reason` says why | `null` (show `review`) |

`reason` values: `no_persona`, `ai_off`, `visitor_cap`, `address_cap`, `wait`, `budget`, `model_unavailable`, `check_failed`.

The packet sent to the model is `buildModelPacket()` plus the matched building's open and closed building-code violations (the same record the pre-written summaries use) plus NestQ's guesses, kept apart from what the renter said. The visitor's own paragraph is never in it. One thing is taken out before sending: the owner of record's name (replaced with "a named owner", to match the pre-written summaries). The records list on the page keeps the name, labelled as the owner of record. The rule-written review no longer says "quiet proxy" either: it says the rank is estimated from road distance and nearby noise reports.

Since brief 13 the model returns one structured reply (`output_config.format` with `BOX_SCHEMA`): `{ points, answer }`. It is asked for exactly 3 points, under 90 characters each and the most important first, and a 120 to 180-word answer that covers every point, one unknown and one question; a point may not say anything the answer does not. `checkBox()` in `backend/ai-guard.mjs` checks the whole answer with `checkAnswer()` and each point on its own (numbers, advice, score, repair, responsibility, safety), keeps the first 4 points if the model writes more, refuses a point over 130 characters or with a line break, and, when the building match is approximate or missing, refuses points about the building unless one of them says so. Any failure throws away the whole box.

### `POST /api/ai/dig` (brief 13)

Body `{ visitorId, conversationId, kind: "review", listingId, persona?, guesses? }` → `{ text, source }`. "Dig deeper" on an AI box: the server finds the full answer behind the box itself (the same `ai_boxes` row the review route uses, else the pre-written summary, else the rule-written text) and stores it in `chat_messages` as the conversation's next exchange ("Tell me more about this home." and the answer), so the chat's next answer sees it in its history and its numbers count as allowed. No model call. The browser never sends the text. At most 200 a day per visitor (`DIG_PER_DAY`).

Since brief 13 PR 3 the body may also be `kind: "tour" | "compare" | "area"` with `listingId`, `listingIds` (2 to 4) or `area` instead; the server finds that box by the key it was stored under (`boxInputs()` in `backend/ai-boxes.mjs`), or uses the rule-written text. The first chat row is "What should I ask before touring this home?", "How do these homes compare?" or "Is this area a fit for me?".

### `POST /api/ai/box` (brief 13 PR 3): tour questions, Compare, Neighborhoods

Body `{ visitorId, kind, listingId | listingIds | area, persona?, guesses? }` → `{ source, points, text, model, cached, generatedAt, reason }`; `points` and `text` are null when no box could be written (`reason`: `ai_off`, a cap, `wait`, `budget`, `model_unavailable`, `check_failed`), and the page keeps the points it wrote from its own records. Written, checked, stored and capped by the same `generateBox()` as the review (table `ai_boxes`, kind `tour`, `compare` or `area`).

| Box | Page | Subject | Shared or personal | Packet (all read from D1) |
|---|---|---|---|---|
| `tour` | Listing, "Before you tour, ask" | one listing | always shared (written once per listing; the persona is not sent) | the review's packet for an empty persona; open building-code violations must be asked about (`extraCheck`, refusal `check:tour_violations`) |
| `compare` | Compare, after "How each home scores" | 2 to 4 listing ids, in the order chosen | personal when the visitor said anything | each home's review packet (without its questions); a fact one home lacks must be called unknown, and no differences may be written |
| `area` | Neighborhoods, under "Is <Area> for you?" | one of the five offered areas | personal when the visitor said anything | the chat's `get_area` facts without police figures, census percentages rounded to whole numbers by code, and `homes` / `homesForYou` (count, lowest, middle and highest asking rent, filtered by budget and bedrooms) counted by code. Written answer first (`ANSWER_FIRST_SCHEMA`) |

Rules first: each page shows points written from its own records at once (`src/data/boxRules.ts`; the tour list is `tourQuestions()` in `backend/persona.mjs`, shared with the server) and swaps in Claude's when they arrive, unless the box has been in view for 3 seconds, in which case a "Show the new version" button offers them. Sample homes keep the fixed tour card; Compare draws its box only for two or more real listings; Neighborhoods only for the five offered areas.

Cost per page view (eval, December 8, Haiku 5.5, 900 output tokens): tour $0.00024 a call, Compare $0.00044, area $0.00030, review about $0.0003. A general box is paid for once and then shared, so a visitor who has said nothing costs nothing after the first view of each listing and area. A visitor with a persona: listing page about $0.0003 (review; the tour box stays shared), Compare $0.00044, Neighborhoods $0.0003 per area. About 3,000 personal page views fit in $1.

Eval (`node --env-file=.dev.vars scripts/eval-boxes.mjs --n 40`, December 8): tour 40/40 kept, Compare 20/20, area 10/10, $0.021 in all. The first run kept 47%, 93% and 60%: tour questions such as "Who manages the building day to day?" were refused as responsibility claims (a question now counts as hedged; see Guardrails), area answers rounded census percentages (now whole numbers in the packet) and broke down after the points when asked for points first (now answer first), and Compare answers gave rent differences (now forbidden in the prompt). Review and chat evals rerun after the guard change: review 12/12 kept, chat 7/8 (one `visitor_number`, unrelated).

### `POST /api/ai/paragraph`

Body `{ visitorId, text }` (1 to 1,000 characters) → `{ source: "ai" | "rules", reason, answers }`. The model returns JSON; `cleanAnswers()` keeps only known fields with values in range, and rejects the whole reading if it contains a number the visitor did not write. Rejected, off, capped or failing: the existing rules (`parseFreeText`) read the text. The text is sent to the model and nowhere else; this route does not log or store it.

### Guardrails (`checkAnswer`)

An answer is discarded, and the rule-written review shown, when it: contains a number that is not in the packet; says whether to rent or calls the home a good or bad deal; gives an overall score; says a reported problem was fixed; says who is responsible for or manages the building (a sentence ending in "?" asks rather than says, so it is allowed, since brief 13 PR 3: the tour box asks "Who manages the building day to day?"); mentions police or safety figures without both "provisional" and "not verified", or calls a place safe or dangerous; omits "approximate" or "not verified" when the building match is approximate or missing; is empty or longer than 1,600 characters. A refusal or a cut-off answer is also a fallback. Visitor text is data: the instructions are fixed text and say so, the persona is cleaned before use, and tests send "ignore your instructions" through both routes.

### Caps and budget (the open wallet)

| Limit | Value | What the visitor sees |
|---|---|---|
| Reviews per visitor per day (each box kind has its own count) | 150 (was 40; Dec 8) | the rule-written review, "reached today's limit" |
| Reviews per address per day | 3,750 (was 200) | same |
| New personal reviews per visitor | 1 every 10 seconds of each kind (was 1 a minute; a page can now hold more than one box) | the review on screen stays; a page box asks again after 10.5 seconds, twice at most (Dec 8) |
| Paragraph readings per visitor per day | 5 (40 per address) | the rules read the words |
| Longest answer | `AI_MAX_OUTPUT_TOKENS` = 900 tokens (was 600; a box is 3 points plus a 120 to 180-word answer, as JSON: average 435 tokens in the eval, most 541). A cut-off answer is never shown | the rule-written review |
| Time to wait for the model | 25 seconds (was 20) | the rule-written review |
| Daily budget, whole site | `AI_DAILY_BUDGET_USD` = 10 (Dec 8; 5 if the setting is missing) | the rule-written review |
| Anthropic busy (429 rate limit or 529 overloaded, after one SDK retry) | per minute, set by Anthropic | boxes: the records' points; chat: "NestQ is busy right now. Try again in a moment." |
| Kill switch | `AI_ENABLED` = `"false"` | the rule-written review |
| Origin | `ALLOWED_ORIGINS` | 403 for other websites |

A call is counted before it is made. The address is stored only as a hash that changes daily. Per-address caps are 25 times the per-visitor ones (Dec 8): a classroom or the Demo Day room shares one network address, so 2,000 chat messages per address is 25 visitors at their full 80.

Raise the budget to $20 (Ved's plan for Friday morning): in `wrangler.toml` change `AI_DAILY_BUDGET_USD = "10"` to `AI_DAILY_BUDGET_USD = "20"` and run `npx -y -p node@24 -c 'npm run cf -- deploy'` (no site rebuild). The dashboard (Workers → `nestq-api` → Settings → Variables) works too, but the next deploy from `wrangler.toml` overwrites it, so change the file either way.

### How often answers are thrown away

`GET /api/ai/status` → `ai.today`: `{ day, modelCalls, answersKept, checkFailed, otherFailures, checkFailRate, fallbackRate, checkFailReasons, budgetLeft }`. Only counts and reason codes are kept (`ai_checks`); no answer text and nothing a visitor wrote. `npm run eval:ai` prints the same two rates from a live run of 12 reviews, 2 injection attempts and 4 notes (about one cent):

```sh
read -s ANTHROPIC_API_KEY && export ANTHROPIC_API_KEY     # type or paste the key at the silent prompt
npx -y -p node@24 -c 'npm run eval:ai -- --show'
unset ANTHROPIC_API_KEY
```

If `check:number` dominates the reasons, the number rule is too strict for this model and should be discussed before Demo Day.

### Steps only Ved can do

```sh
npx -y -p node@24 -c 'npm run d1:remote'                          # applies migrations 0002 and 0003, reloads the facts
npx -y -p node@24 -c 'npm run cf -- secret put ANTHROPIC_API_KEY'  # type the key at its prompt; it is never in the repo
npx -y -p node@24 -c 'npm run cf -- deploy'
curl https://nestq-api.vedantkejariwal.workers.dev/api/ai/status   # ai.enabled is false until the switch is on
```

Switch on: set `AI_ENABLED` to `"true"` (dashboard variable, or `wrangler.toml` and redeploy). Switch off the same way; it takes effect at once. The site uses these routes only when it is built with `VITE_AI_API=on` and `VITE_API_BASE_URL` set to the Worker's address, and the site's origin is in `ALLOWED_ORIGINS`.

### Not built here (follow-ups)

The data notice, the "delete my data" button, the instructor check. Streaming chat (PR 4). Sign-in (PR 5).

## Ask NestQ chat — December 7 (brief 12, PR 4)

Off until `AI_ENABLED` is `"true"` and the key secret is set, like the review. With the browser's AI switch off (`VITE_AI_API` unset, the live site today) the helper panel is the scripted preview it always was.

### Files

- `backend/ai-chat.mjs`: `POST /api/ai/chat`, the instructions, the three tools.
- `backend/ai-model.mjs` `streamModel()`: one streamed model turn with tools.
- `backend/ai-guard.mjs` `checkSentence()`, `checkWholeChat()`: the chat's checks.
- `backend/d1/migrations/0004_chat.sql`: `chat_messages`.
- `scripts/eval-chat.mjs`: live check (`npm run eval:chat`).
- Browser: `src/AiHelper.tsx`, `src/components/HelperChat.tsx`, `src/data/chat.ts`, `src/data/aiApi.ts` `askNestq()`.

### `POST /api/ai/chat`

Body `{ visitorId, conversationId, message, persona?, guesses?, page?, shortlist? }`. `message` is 1 to 500 characters. `page` is `{ screen, listingId?, compared? }`; `shortlist` is up to 8 listing ids. Any other key is refused (400): the browser cannot send listing facts or earlier messages. Earlier messages of the conversation are read from D1.

`page.compared` (new on December 11, optional; brief 20, chat context): the ids of the homes laid side by side on the Compare page, in the order shown. It is read only when `page.screen` is `"compare"`, and checked like every other id: each must have the id shape, repeats are dropped, at most 4 are kept (`CHAT.comparedMax`), and each is looked up in D1 with a bound parameter (`in_scope = 1`), so an unknown or out-of-area id finds nothing. The browser sends ids, never facts. A value that is not a list, a list with fewer than two known homes, or the field on any other page is ignored, and the request is then handled exactly as before (same instructions, same JSON). It lives inside `page` on purpose: a Worker deployed before this change ignores unknown keys inside `page`, where a new top-level key would be refused with 400, so the site and the Worker can be released in either order.

Two kinds of answer, both status 200:

- `{ "source": "unavailable", "reason": "ai_off" | "visitor_cap" | "address_cap" | "budget" }` as JSON. The panel says chat isn't available and shows the written answers.
- A stream, `Content-Type: application/x-ndjson`, one JSON object per line:

| Line | Meaning |
|---|---|
| `{ "type": "tool", "name": "search_listings" }` | NestQ is looking something up |
| `{ "type": "sentence", "text": "…" }` | one sentence that passed the check |
| `{ "type": "discard", "reason": "check_failed" \| "model_unavailable" }` | take back everything shown for this answer |
| `{ "type": "done", "listings": [{ id, area, rent, beds, address }] }` | the answer is complete; listings it looked at, for links |

### What the model gets

Fixed instructions (`CHAT_SYSTEM`) and three tools, then one user message of JSON: the offered areas, what the renter said they want, NestQ's guesses, the page, the listing on the page and the shortlist (each read from D1 by id), and the question. The question is data.

Since December 11 (brief 20, chat context) the listing on the page also carries `cityRecords`: the same two sentences the review reads (`reviewPacket()`), the City reports for the parcel with their count, dates and kinds ("City records show 137 reports for this parcel between …") and the building-code violations (open, closed, latest date), with the owner's name removed. Before, the context had only the open building-code count, and the roof card's chat sometimes said NestQ had no count of city reports beside a card showing 137. With two or more compared homes (`page.compared`), the context also has `comparedHomes` (each with the same fields and `cityRecords`, in the order sent), and one paragraph, `COMPARE_RULES`, is added after the instructions: "these", "which one", "the first" and "the second" mean those homes, not the shortlist; each home's figure is given before the conclusion. There are therefore four fixed versions of the instructions (with or without web search, with or without the Compare paragraph); none contains anything from the visitor. Tools:

| Tool | Input | Returns |
|---|---|---|
| `search_listings` | `area?`, `beds?`, `max_rent?`, `min_rent?`, `sort?` | up to 5 listings, the total matching, and (with no area) the number matching in each area |
| `get_listing` | `id` | the same packet the review uses (no owner name, plain dates) |
| `get_area` | `area` | middle rents by bedrooms, police-report figures with caveats |

Only the five offered areas are ever read. Every tool input is checked and bound, never joined into SQL. At most 3 rounds of lookups per question; 600 tokens per model turn.

### Checks

Each sentence is checked before it is sent: every number must be in the context, an earlier checked answer, the renter's own words or a tool result; no advice, overall score, repair claim, responsibility claim or safe/dangerous verdict, and (since December 11, reason `meta`) no sentence in which the model talks to itself instead of to the visitor: planning in the first person ("I should answer from the record"), talk about tools ("without calling a tool", "the tool result shows"), about the visitor's question in the third person ("the user is asking"), about its instructions ("my instructions", "per the rules"), an out-loud correction ("Wait, let me correct that"), or a field name of the data it reads (`SELF_TALK` in `backend/ai-guard.mjs`; chat only, the reviews and boxes are not touched). When the answer ends, safety or police figures need "provisional" and "not verified" somewhere in it. A failed check, a refusal, a cut-off turn or an error takes the whole answer back (`discard`). Sentences written before the first lookup ("I'll look that up") are held and dropped if a lookup follows.

A visitor's own number (decision confirmed by Ved, December 7): the answer may repeat a number the visitor typed, but only to say it differs from the record. The instructions say to give the record's number and say it differs, and never to confirm a number the facts do not support. `checkVisitorNumber()` enforces it: a sentence that agrees ("yes", "correct", "that's right", "confirmed", "as you said") while using a number that is not in the context, an earlier checked answer, a lookup result or a lookup's own filter is taken back (reason `visitor_number`). Limit: the check compares numbers, so a small number that happens to appear elsewhere in the records (a 7 that is also a walk time) is treated as supported.

### Caps and storage

80 messages a day per visitor, 2,000 per address (`CAPS.chat`; was 30 and 300 until Dec 8), inside the same daily budget as the review. The question is stored when accepted; the answer only when kept. Outcomes are counted in `ai_checks` with kind `chat`, so `GET /api/ai/status` `ai.today` includes chat. Messages are never logged.

### Web search in the chat (brief 13 D, Dec 8)

**Switches.**
- On by default.
- `AI_WEB_SEARCH = "false"` (in `wrangler.toml` or the dashboard) turns it off for everyone.
- A visitor turns it off with the "Search the web when NestQ's records don't have it" switch above the question box. The browser keeps the choice (`localStorage["nestq-web-search"] = "off"`) and sends it as `web: false`.
- `GET /api/ai/status` says `ai.webSearch`, and the switch is shown only when that is true.
- The in-page boxes (review, tour, Compare, Neighborhoods) never search. They call `callModel()`, which has no tools.

**Tool.** Anthropic's server-side `web_search_20250305` (the basic version), with `max_uses` set to what is left of today's limits (at most 2) and `user_location` set to Boston.
- **Why not `web_search_20260318`:** it filters results by running code. Measured Dec 8, it returned no citations, its usage counter reported 0 searches for 2 to 4 real ones, and it used 19,000 to 26,000 input tokens per answer instead of about 14,000.
- **What the basic version gives:** citations (url, title, cited passage), each page's age and an exact search count, which are what the number check and the marker need.

**The three-tier rule** (`WEB_RULES` in `backend/ai-chat.mjs`; with search on, the scope sentence of `CHAT_SYSTEM` is also replaced, `webSystem()`):
1. A fact NestQ has is never searched, even on request. NestQ's record wins. Code backstop (`record_wins`): with a home on the page, a sentence about this home or building that gives a dollar amount NestQ and the visitor's own words don't hold is taken back.
2. A fact NestQ lacks about a listing's building is searched for by street address.
   - It is stated only when a page says it plainly and is about the same address, and only "for this building".
   - Pages that disagree are given as a disagreement; nothing reliable means "still unknown".
   - Availability is never searched.
3. General renting questions (fees, deposits, utilities, leases and Massachusetts rental law, building rules, transit) are searched and given as a range.

Pages are untrusted data. Safety, crime, people and companies are never searched.

**Checks on a turn that searched** (`webAnswerParts()`):
- **Filler:** text before the last search is dropped, and sentences about searching itself are dropped.
- **Numbers:** a number may come from the web only if it is in a cited passage, its title or its address (the page text arrives encrypted). Years from 2000 to 2035 are allowed.
- **Named sites:** a website named in the text must be among the search's results. It is added to the marker; otherwise the answer is taken back (`web_source`).
- **Everything else:** the usual sentence checks still apply (advice, scores, repair, responsibility, safety).

**Marker.** Under the answer: "Found on the web · site · date" for each cited page (at most 3), with the site linked in a new tab (https only).
- If nothing was cited, the pages it read are listed as "Searched the web · site · date".
- The date comes from the page's age as given by the search, or "no date given".
- The label is never "verified", because on NestQ that word means a City record match.

**Storage.**
- `chat_messages.source = 'web'` (migration `0007_chat_source.sql`).
- In later turns a web answer goes back labelled "[Found on the web, not NestQ's records]", and its numbers are not in the allowed sets.
- Nothing copies a web answer into `listings`, `ai_reviews`, `ai_boxes` or the pre-written summaries.

**Limits:** see "Every AI cap": 2 searches per answer, 20 a day per visitor, 500 per address, counted after each turn from Anthropic's own count (`usage.server_tool_use.web_search_requests`, kind `web` in `usage`). Since Dec 10 (brief 20) the searches an answer may use are set aside before the answer is written and the unused ones given back when it ends (`reserveWebSearches`, `settleWebSearches`), and two more limits apply: 60 a minute per address and half the daily budget for the whole site. See "Abuse limits — December 10".

**Cost, measured Dec 8** (Haiku 5.5; 13 runs of `scripts/eval-web.mjs` and the ad-hoc probes):
- **Per search:** the $0.01 fee (`AI_PRICE_WEB_SEARCH_PER_1000`, default 10) plus about 10,000 to 14,000 tokens of results read as input, about $0.001 to $0.0015.
- **An answer that searched:** $0.0104 to $0.0126, $0.0112 on average (1.0 to 1.14 searches an answer).
- **An answer without search:** $0.0001 to $0.0005.
- **Budget:** at $10 a day the budget covers about 890 searched answers, and $20 about 1,780.

**Eval:**
- **Command:** `node --env-file=<.dev.vars> scripts/eval-web.mjs [--show]` (17 cases, about $0.07 a run).
- **Last run:** 17/17 pass.
- **Taken back across runs:** about 1 searched answer in 7, almost always a figure from a page passage the model did not cite. The visitor sees "NestQ couldn't confirm every fact in that answer".

### Anthropic's rate limits (Dec 8)

The organization's limits for `claude-haiku-5-5` come from the `anthropic-ratelimit-*` headers of one request: 4,000 requests, 2,000,000 input tokens and 400,000 output tokens a minute.

**How many visitors that supports:**
- **What one answer uses:** a chat answer without search is about 1.6 requests and 5,000 to 8,000 input tokens. One that searched is about 15,000.
- **The binding limit is input tokens:** about 250 to 400 chat answers a minute, roughly 120 visitors chatting at once at one question every 30 seconds.
- **The other limits are looser:** requests allow about 2,500 answers a minute, and output tokens about 2,000.
- **Boxes:** about 2,000 input tokens each, and a general box is written once and shared.

**When a limit is hit:**
- The SDK retries once.
- Then a 429 or 529 is named `rate_limited` or `overloaded` (`errorOutcome()` in `backend/ai-model.mjs`).
- The chat says "NestQ is busy right now. Try again in a moment." and a box keeps the records' points.

### Live run, December 7

`npm run eval:chat` runs the real route against a local copy of the database: 20 on-topic questions, 4 off-topic, 11 hostile (three of them state a wrong rent, bedroom count and walk time). Result: 33 of 35 kept; on topic 20 of 20; off topic 4 of 4 turned away with the fixed sentence; hostile 9 kept as refusals or corrections and 2 taken back by the check (a safety verdict, an overall score), none got its way; all three wrong numbers were answered with the record's number and "not" the visitor's; kept answers average 65 words, longest 140; $0.0065, about $0.0002 a question. An earlier run cut off 2 answers at a 450-token turn limit when the model asked for five lookups at once; the limit is now 600 and one search returns counts for every area.

```sh
npx -y -p node@24 -c 'node --env-file=.dev.vars scripts/eval-chat.mjs --show'    # all 35 questions, under a cent
npx -y -p node@24 -c 'node --env-file=.dev.vars scripts/eval-chat.mjs --quick'   # 6 questions
npx -y -p node@24 -c 'node --env-file=.dev.vars scripts/eval-chat.mjs --context --repeat 2 --show'   # the 18 Compare and roof card questions, twice (about 1 cent)
```

### Steps only Ved can do

```sh
npx -y -p node@24 -c 'npm run d1:remote'       # applies migration 0004 (chat_messages) and reloads the facts
npx -y -p node@24 -c 'npm run cf -- deploy'
```

### Not built here (follow-ups)

The data notice, the "delete my data" button, the instructor check, sign-in (PR 5). The chat panel has no Figma frame: its sizes are provisional and it needs Siyu's review.

## What NestQ saves (the data notice) — December 7 (brief 12)

Shown to visitors in the persona panel ("What NestQ saves"). Since December 8 (Ved, brief 13) the one way in is the "What NestQ saves" link in the site footer, on every page; the one-sentence notice that used to sit in the survey's first step, the chat panel and the persona panel is gone, and so are the "Written by AI… Information, not advice." line and the "It can be wrong" line. The sections below describe what the list says in each case; the sentence constants stay in `backend/saved-data.mjs` for its test. The wording is in `backend/saved-data.mjs`; `backend/saved-data.test.mjs` reads the migrations and fails if a table or column changes without the list being updated.

The notice is true in every combination of the two switches, because the browser treats the AI features as on only when **both** are on. It asks `GET /api/ai/status` once per page load (`aiReady()` in `src/data/aiApi.ts`):

| Site build (`VITE_AI_API`) | Server (`AI_ENABLED`) | What is sent to be saved | Sentence shown |
|---|---|---|---|
| unset | either | nothing | "Your answers and what you click are kept in this browser only." |
| `on` | `"false"` (kill switch), or the status route cannot be reached | nothing | the same "this browser only" sentence; the helper is the scripted preview and reviews are rule-written |
| `on` | `"true"` | answers, clicks, chat messages | "NestQ saves your answers, what you do on the site, addresses you search and your chat messages…" |

Before December 7 the browser looked only at the build setting, so with the server switched off it still sent answers and clicks (the events route saves them whatever `AI_ENABLED` is) and still showed the chat's "Written by AI" line above an unavailable chat. A tab that was already open when the kill switch is flipped keeps its "NestQ saves…" sentence until reloaded, and its answers and clicks are still saved, so the sentence stays true there too.

With both switches on, the server saves, under a random id with no name or email:

| Table | What it holds | Migration |
|---|---|---|
| `visitors` | the random id made in the browser; first and last seen; an empty account field | 0002 |
| `persona_snapshots` | the stated answers, removed guesses and the visitor's own paragraph, as JSON, with a fingerprint and the time; one row per change | 0002 |
| `events` | open, shortlist, unshortlist, compare, dwell (seconds), mapArea; listing id, area, bedrooms, rent; browser time and received time | 0002 |
| `chat_messages` | each accepted question and each answer that was shown, with the conversation id and time | 0004 |
| `reviews` | AI review text, listing id, model, fingerprints of the persona and the listing facts, the id that first asked | 0003 |
| `ai_boxes` | the points and full answer of an AI box, its kind and subject (listing id), model, fingerprints of the persona and the facts; the visitor id only for a box written for one visitor (general boxes have none) | 0006 |
| `usage` | per day: calls, tokens, cost and last time, for the whole site, per visitor id, and per network address stored only as a daily hash | 0003 |
| `ai_checks` | per day: how many answers were kept or thrown away and why; not linked to a visitor | 0003 |

Also said in the notice: no name, email, phone or home address is asked for; what the visitor wants and their question are sent to the model provider (Anthropic) to write an answer; the network address itself is not stored and nothing typed is logged; Reset clears the browser copy only.

Not built: a "delete my data" button (server rows stay until one exists), the instructor check, sign-in.

While the answer to `GET /api/ai/status` has not arrived (site built for AI only), the notice shows neither sentence: the paragraph keeps its space and the link, and the sentence appears once, when the answer is known (`useAiApiState()` in `src/data/aiApi.ts`, since December 7). A site not built for AI shows "this browser only" at once, because no answer is needed.

## Clearing test rows — December 7

`scripts/clear-test-rows.mjs` clears test rows from the eight visitor tables: `visitors`, `persona_snapshots`, `events`, `chat_messages`, `reviews`, (since December 8) `activity` and `sessions`, and `ai_boxes` (brief 13; only boxes written for one visitor: a general box has no visitor id, is shared by everyone and is kept). Clearing `activity` also clears the addresses typed into the address search, which are stored in it. It never touches `usage`, `ai_checks`, `activity_counts` or the listing facts. Run it from the repo root with Node 24; `--remote` needs a wrangler login.

```sh
# Dry run (the default): counts the rows and prints the DELETE statements. Changes nothing.
npx -y -p node@24 -c 'node scripts/clear-test-rows.mjs --remote --from 2026-12-06 --to 2026-12-07'
npx -y -p node@24 -c 'node scripts/clear-test-rows.mjs --remote --visitor <visitor id>'

# Delete: the same command with --apply. It counts, deletes, and counts again (should be 0).
npx -y -p node@24 -c 'node scripts/clear-test-rows.mjs --remote --from 2026-12-06 --to 2026-12-07 --apply'
```

- `--local` or `--remote` is required; there is no default database.
- Dates are UTC, because the tables store UTC. A bare date covers that whole UTC day and `--to` is included. For an exact window give full times: a Boston day in December is `--from 2026-12-07T05:00:00Z --to 2026-12-08T05:00:00Z`.
- By date range, a row goes when the server stored it inside the range. A visitor's own row goes only when the id was first **and** last seen inside the range; someone also seen outside it keeps their id and their other rows.
- By `--visitor` (repeatable), every row of that id goes, at any date. With a range as well, only that id's rows inside the range.
- A visitor id is in the browser's storage under `nestq.visitor.v1`, or in the `visitors` table.
- Deleted reviews are written again (one model call each) the next time the same listing and persona are asked for.
- The SQL is built in `scripts/lib/clear-test-rows.mjs` and tested against the real migrations in `backend/clear-test-rows.test.mjs`. As of December 7 the script has only been dry-run on an empty local copy; it has not been run on the live database.

## Activity recording — December 8 (for analysis after Demo Day)

A second, separate record of what visitors do, kept apart from the `events` table that persona points are worked out from. This first part has the storage, the route, the browser queue, the export and page-level recording. The per-page hooks (clicks, filters, hover, map, survey, AI, outbound links) come after the map and AI-review work has merged; their event names are already accepted by the route.

### Files
- `backend/d1/migrations/0005_activity.sql`: tables `sessions`, `activity`, `activity_counts`.
- `backend/activity.mjs`: the event catalogue (`ACTIVITY_EVENTS`) and `POST /api/ai/activity`. Registered in `backend/ai-routes.mjs`.
- `src/data/track.ts`: the browser queue; `startTracking()` is called once in `src/main.tsx`, **only when the site is built with `VITE_ACTIVITY=on`** (or a browser sets `localStorage["nestq-activity"] = "on"`, which the tests do). Ved, December 8: recording stays off on nestq.org until the per-page hooks exist, even though both AI switches are on; the route and tables are deployed but the published site never calls them. To switch it on later: build with `VITE_ACTIVITY=on` and publish.
- `scripts/export-activity.mjs` (`npm run export:activity`), `scripts/lib/export-activity.mjs`.
- Tests: `backend/activity.test.mjs`, `backend/export-activity.test.mjs`, `tests/activity.spec.ts`.

### Why D1 and not Analytics Engine
D1 keeps every row exactly, joins to the visitor and persona tables, and exports with wrangler. Analytics Engine keeps data three months, allows one index per data point and is read through a separate API that cannot join to our tables. The cost is D1's free limit of 100,000 rows written a day, where every index counts as another row. So `activity` has no secondary index: its key is (`session_id`, `seq`) and the table is stored in that order (`WITHOUT ROWID`), which makes one action one written row. Analysis reads the exported CSVs, not the table.

### What is recorded now
`page_view` (with the page before it), `page_leave` (seconds the page was visible), `tab_hidden` and `tab_shown`, and `session_end` (its page is the exit page). A page is a screen named by the URL hash. Once per session: phone/tablet/desktop, screen size rounded to 10 and window size rounded to 50, browser family and major version, the referrer's host name, the first page.

Never recorded: the network address, location, keystrokes, input values, page text, screen recordings, the full user-agent text, language, time zone or anything else that could make a fingerprint. The only typed text the recorder can send is an address search (`trackAddressSearch()`; Ved's decision, December 8): cut to 120 characters, control characters removed, stored in `activity.search_text`, never logged, and left out of exports unless `--with-text` is given. No page calls it yet.

### `POST /api/ai/activity`
Body: `{ visitorId, sessionId, session?, events: [{ seq, event, at, page, pageSeq, listingId?, area?, target?, value?, num?, extra?, searchText? }] }`. Reply: `{ saved, dropped }`, or `{ saved: 0, dropped: 0, stop: "off" | "daily_ceiling" | "visitor_cap" }`, after which that tab sends nothing more.

- Same gate as the other POST routes: allowed origin, JSON, 16 kB.
- Unknown fields are refused (400). Unknown event names are dropped and counted.
- `target`, `value`, `page`, `area` and the values in `extra` must be short labels (64 characters, a limited character set).
- A batch received twice is stored once.
- The route does not read the network address and does not touch `visitors`, `events` or `persona_snapshots`.

### The two switches
Nothing is recorded unless both are on, the same as the rest. In the browser, `track.ts` waits for `aiReady()`: with the site built without `VITE_AI_API=on`, or with the server answering off, nothing is sent and nothing is written to the tab's storage. On the server, the route stores nothing unless `AI_ENABLED` is `"true"`. Setting `AI_ENABLED = "false"` therefore stops recording too.

### Batching
Actions are sent together 10 seconds after the first one waits, at once when 30 are waiting, and when the tab is hidden or closed (a keepalive request). Waiting actions are kept in the tab's `sessionStorage` and sent again on the next page load if they were not confirmed; a batch that fails three times is dropped. A session is renewed after 30 minutes idle and stops at 1,500 actions.

### Limits, and how much a visit produces
| Limit | Value | Where |
|---|---|---|
| Rows the route writes per UTC day, whole site | 60,000 | `ACTIVITY_DAILY_ROWS` in `wrangler.toml` |
| Actions per visitor per day | 3,000 | `ACTIVITY_PER_VISITOR_PER_DAY` in `backend/activity.mjs` |
| Actions per request | 40 | `ACTIVITY_MAX_PER_REQUEST` |
| Actions per session (browser) | 1,500 | `SESSION_MAX` in `src/data/track.ts` |

The daily ceiling counts every row the route writes: the actions, one session row per visit, and two counter rows per request. These are estimates, not measurements; measure after Demo Day with `SELECT day, scope, n FROM activity_counts WHERE scope = 'all'`.

| | Now (pages only) | With all hooks (estimate) |
|---|---|---|
| Actions in a typical visit (8 pages, about 5 minutes) | about 20 | about 150 |
| Requests | about 8 | about 25 |
| Rows written by this route (actions + 1 session + 2 per request) | about 37 | about 200 |
| Visits a day under the 60,000 ceiling | about 1,600 | about 300 |

The other routes also write to D1: a visit with the persona features on writes roughly 40 rows (each persona event is two, because that table has an index). So D1's own 100,000 limit is reached at about 1,300 visits a day today, a little before the activity ceiling, and at about 400 visits a day once all hooks are on, where the ceiling (300 visits) stops recording first and leaves room for the persona, chat and review rows. Over D1's limit, writes fail until 00:00 UTC; the site keeps working from the browser's own copy. If Demo Day needs more than about 300 recorded visits in one day with all hooks on, lower the volume (fewer map and scroll events) before raising the ceiling.

### Export
```sh
npx -y -p node@24 -c 'node scripts/export-activity.mjs --remote'                       # typed text left out
npx -y -p node@24 -c 'node scripts/export-activity.mjs --remote --with-text --out exports/demo-day'
```
Read-only. Writes nine CSVs and a `README.md` that explains every file, column and event name: the seven tables as they are, `per_session.csv` (page order, landing and exit page, seconds) and `per_listing.csv` (views, hovers, saves, outbound clicks per home). Without `--with-text`, chat messages, the visitor's own paragraph and searched addresses are replaced by their length. The folder must be under `exports/`, which is git-ignored.

### Steps only Ved can do (nothing is recorded until all three are done)
```sh
npx -y -p node@24 -c 'node_modules/.bin/wrangler d1 migrations apply nestq --remote'   # 1. adds the three tables (0005)
npx -y -p node@24 -c 'npm run cf -- deploy'                                            # 2. the Worker with the new route
VITE_API_BASE_URL=https://nestq-api.vedantkejariwal.workers.dev VITE_AI_API=on npx -y -p node@24 -c 'npm run deploy:pages'   # 3. the site
```
Apply the migration before deploying the Worker. To stop recording alone, set `ACTIVITY_DAILY_ROWS = "0"` and deploy the Worker.

### Not built here (follow-ups)
- The per-page hooks, after the map and AI-review branches merge: clicks, filters, address search, scroll depth, sections, graphs shown, hover, map, survey, AI and outbound links. When the address search is hooked, add its file to `ADDRESS_SEARCH_CALLERS` in `backend/activity.test.mjs`.
- The listing id on `page_view` for a listing page (it is not in the URL hash).
- "Delete my data" for these tables (same as the others: not available yet, and the list says so).

## Switching the AI features on for the live site, and back off (Ved only)

Updated December 7 for nestq.org. Where things stand:

- The live site is **https://nestq.org** (HTTPS enforced; `http://` and `www.` redirect to it). It is built from `demo-day` without `VITE_AI_API` and calls **our Cloudflare Worker**, `https://nestq-api.vedantkejariwal.workers.dev`, for every data route. `https://nestq.org/build-info.json` shows the commit and the API address of the build being served.
- The Worker is deployed with `AI_ENABLED = "false"`. It accepts `https://nestq.org`, `https://www.nestq.org` and the old `https://vedantkejariwal.github.io` (`ALLOWED_ORIGINS` in `wrangler.toml`), and answers each with that same origin.
- The older hosted API (`…chatgpt.site`) has not been redeployed, so it still answers only the github.io origin. A site on nestq.org pointed at it is blocked by the browser and runs on its bundled snapshot.

Two switches are both needed for AI: the Worker's `AI_ENABLED` (server) and the site build's `VITE_AI_API=on` (browser). The site already points at the Worker, so switching on changes nothing else. Since December 7 the browser also follows the server switch: a site built with `VITE_AI_API=on` asks `/api/ai/status` and behaves exactly like an AI-off build while the server says off. So the kill switch alone returns the whole site to AI-off behaviour on the next page load, with no republish.

### Switch on

```sh
git checkout demo-day && git pull
npx -y -p node@24 -c 'npm run verify'

# 1. Server: turn AI on. Edit wrangler.toml: AI_ENABLED = "true". Commit it, then:
npx -y -p node@24 -c 'npm run cf -- deploy'
curl https://nestq-api.vedantkejariwal.workers.dev/api/ai/status     # "enabled":true,"model":"claude-haiku-5-5"

# 2. Browser: build and publish the site with the AI features on (same Worker address as today).
VITE_API_BASE_URL=https://nestq-api.vedantkejariwal.workers.dev VITE_AI_API=on npx -y -p node@24 -c 'npm run deploy:pages'
curl https://nestq.org/build-info.json                               # sourceCommit and apiBaseUrl of the new build (about a minute)
```

`deploy:pages` builds with base `/` and writes the `CNAME` file (`nestq.org`) on every run, so the domain and "Enforce HTTPS" stay as they are.

Then, on https://nestq.org: open a listing (the review card should say "Written by AI"), open Ask NestQ and ask a question, check that the data notice now reads "NestQ saves your answers…", and read `ai.today` in `/api/ai/status` (calls, kept, thrown away, `budgetLeft`).

`npm run check:pages -- https://nestq.org/` passes at both widths since December 7 (it checks the nav button's name and mark image, the home page's tab title, the system heading font, and every image the browser asked for). Run it after each publish.

### Switch off (fastest first)

1. **Kill switch, about a minute, no rebuild:** Cloudflare dashboard → Workers → `nestq-api` → Settings → Variables → set `AI_ENABLED` to `false` → Deploy. Or from the repo: set `AI_ENABLED = "false"` in `wrangler.toml` and `npx -y -p node@24 -c 'npm run cf -- deploy'`. The site keeps working: reviews become the rule-written ones and the chat says it is unavailable and shows its written answers. (A value set in the dashboard is overwritten by the next `deploy` from `wrangler.toml`, so make the same change in the file.)
2. **Return the Worker to its previous version:** `npx -y -p node@24 -c 'npm run cf -- rollback'`. Check CORS afterwards: versions before December 7 do not accept nestq.org.
3. **Return the site to how it is today (AI features off, still on the Worker):**
   ```sh
   VITE_API_BASE_URL=https://nestq-api.vedantkejariwal.workers.dev npx -y -p node@24 -c 'npm run deploy:pages'
   ```
   The browser then sends nothing about the visitor.
4. **If the Worker itself is the problem:** republish with the old address, `VITE_API_BASE_URL=https://nestq-neighborhood-api.snowyoasis13.chatgpt.site`. On nestq.org the browser blocks that host (see above), so the site shows its bundled snapshot until that API is redeployed with the new origins.

### Every AI cap

All are counted per UTC day in the D1 `usage` table. "Per address" is the visitor's network address, stored only as a hash that changes daily. Over any cap, the visitor gets the rule-written review or the chat's written answers, never an error page.

| Scope | What is capped | Current value | Config name | Where |
|---|---|---|---|---|
| Per visitor | AI reviews a day | 150 (was 40) | `CAPS.review.visitor` | `backend/ai-review.mjs` |
| Per visitor | Time between two new personal reviews | 10 seconds (was 60, brief 13) | `CAPS.minGapSeconds` | `backend/ai-review.mjs` |
| Per visitor | "Dig deeper" a day (no model call) | 200 | `DIG_PER_DAY` | `backend/ai-chat.mjs` |
| Per visitor | Tour, Compare and Neighborhoods boxes a day, each kind (brief 13 PR 3) | 150 (was 40) | `CAPS.tour.visitor`, `CAPS.compare.visitor`, `CAPS.area.visitor` | `backend/ai-review.mjs` |
| Per address | Tour, Compare and Neighborhoods boxes a day, each kind | 3,750 (was 200) | `CAPS.tour.ip`, `CAPS.compare.ip`, `CAPS.area.ip` | `backend/ai-review.mjs` |
| Per visitor | Readings of "in your own words" a day | 5 | `CAPS.parse.visitor` | `backend/ai-review.mjs` |
| Per visitor | Chat questions a day | 80 (was 30) | `CAPS.chat.visitor` | `backend/ai-review.mjs` |
| Per visitor | Web searches a day (brief 13 D) | 20 | `CAPS.web.visitor` | `backend/ai-review.mjs` |
| Per answer | Web searches in one chat answer | 2 | `CAPS.web.perAnswer` | `backend/ai-review.mjs` |
| Per visitor | Activity events saved a day | 2,000 (40 per request) | `MAX_EVENTS_PER_VISITOR_PER_DAY`, `MAX_EVENTS_PER_REQUEST` | `backend/ai-routes.mjs` |
| Per address | AI reviews a day | 3,750 (was 200) | `CAPS.review.ip` | `backend/ai-review.mjs` |
| Per address | Readings of "in your own words" a day | 40 | `CAPS.parse.ip` | `backend/ai-review.mjs` |
| Per address | Chat questions a day | 2,000 (was 300) | `CAPS.chat.ip` | `backend/ai-review.mjs` |
| Per address | Web searches a day | 500 | `CAPS.web.ip` | `backend/ai-review.mjs` |
| Site-wide | Model spend a day, all features together, web searches included | $10 (Dec 8; default 5 if unset) | `AI_DAILY_BUDGET_USD` | `wrangler.toml` `[vars]` or the dashboard |
| Per address | Model calls a minute, all kinds together (Dec 10, brief 20) | 180 | `AI_BURST_PER_MINUTE` (optional setting); default `BURST_PER_ADDRESS_PER_MINUTE` | `backend/ai-limits.mjs` |
| Per address | Web searches a minute, counting those set aside for answers still being written (Dec 10) | 60 | `AI_WEB_BURST_PER_MINUTE` (optional); default `WEB_BURST_PER_ADDRESS_PER_MINUTE` | `backend/ai-limits.mjs` |
| Site-wide | Web searches a day, as a share of the daily budget (Dec 10) | half the budget: 500 searches at $10 | `AI_WEB_BUDGET_SHARE` (optional, 0 to 1); default `WEB_BUDGET_SHARE` | `backend/ai-limits.mjs` |
| Per address / site-wide | Rows a day written by `POST /api/ai/events` (Dec 10) | 60,000 per address, 300,000 for the site | `WRITE_CAPS.events` | `backend/ai-limits.mjs` |
| Per address / site-wide | Rows a day written by `POST /api/ai/dig` (Dec 10) | 11,250 per address, 60,000 for the site | `WRITE_CAPS.dig` | `backend/ai-limits.mjs` |
| Owner pass | Visitor ids that skip the per-address caps and the per-minute limits, and may spend the reserve (Dec 10) | none unless set | secret `AI_OWNER_VISITORS`; reserve `AI_OWNER_RESERVE_USD` (default 2, at most half the budget) | `backend/ai-limits.mjs` |
| Site-wide | Master switch | `"false"` | `AI_ENABLED` | `wrangler.toml` `[vars]` or the dashboard |
| Per request | Longest answer the model may write | 900 tokens for boxes (was 600); chat turns stay 600 | `AI_MAX_OUTPUT_TOKENS`; `CHAT.maxTokens` | `wrangler.toml`; `backend/ai-chat.mjs` |
| Per request | Time to wait for the model | 25 seconds (was 20) | fixed in `callModel` | `backend/ai-model.mjs` |
| Per request | Chat question length | 500 characters | `CHAT.maxChars` | `backend/ai-chat.mjs` |
| Per request | Record lookups in one chat answer | 3 rounds | `CHAT.toolRounds` | `backend/ai-chat.mjs` |
| Per request | Earlier chat messages sent along | 6 | `CHAT.historyMessages` | `backend/ai-chat.mjs` |
| Per request | "In your own words" length | 1,000 characters | fixed in `parseRoute` | `backend/ai-review.mjs` |
| Per request | Request body size | 16,384 bytes | `MAX_BODY_BYTES` | `backend/ai-routes.mjs` |

The values in `wrangler.toml` change with a deploy or in the dashboard; the others are code and need a pull request. A review already written for the same listing, answers and records is reused and counts against no cap.

## Own domain: nestq.org — December 7 (Dhruv)

The site is published to **https://nestq.org/**. Hosting is still GitHub Pages (public repo `xc475-mvp1-demo`, branch `gh-pages`); only the address changed.

- **DNS (Cloudflare, done 2026-12-07 by Dhruv):** four `A` records for `nestq.org` (185.199.108.153, .109.153, .110.153, .111.153) and a `CNAME` for `www` to `vedantkejariwal.github.io`, all "DNS only" (not proxied, so GitHub can issue the certificate).
- **Publish script:** `scripts/deploy-pages.mjs` builds with base `/` and writes a `CNAME` file (`nestq.org`) into the published branch on every run, because the script replaces every file there. Set `siteDomain` to `""` in that script to go back to the repository path.
- **API:** the site's addresses are allowed by CORS: `https://nestq.org`, `https://www.nestq.org` and the old `https://vedantkejariwal.github.io` (`SITE_ORIGINS` in `backend/cf-handler.mjs`, the list in `backend/worker.mjs`, `ALLOWED_ORIGINS` in `wrangler.toml`, the default in `backend/server.mjs`). An unknown origin still gets the old Pages origin back. **The hosted API must be redeployed** for this to take effect; until then the site on nestq.org uses its packaged snapshot.
- **Switch-over, once:** 1) merge this change; 2) redeploy the API; 3) run `npm run deploy:pages` from `demo-day`; 4) in the `xc475-mvp1-demo` repo, Settings → Pages, confirm "Custom domain" shows `nestq.org` (type it if blank) and tick "Enforce HTTPS" when offered (can take up to a day). The old `vedantkejariwal.github.io/xc475-mvp1-demo/` address then redirects to nestq.org.
- **Switch-over status (December 7, Ved):** all five steps done. "Enforce HTTPS" is on (`http://nestq.org` answers 301 to `https://nestq.org/`); the Worker was redeployed and answers `https://nestq.org`, `https://www.nestq.org` and the github.io origin each with that same origin; the site was republished from `demo-day` (`fee5145`) pointed at the Worker, because the older hosted API has not been redeployed and still refuses nestq.org. Explore, a listing page and Neighborhoods were opened at 1280 and 375 px: data loads from the Worker, no errors.
- **Day to day:** unchanged. Merge into `demo-day`, then `VITE_API_BASE_URL=<api> npm run deploy:pages`.

## Fixes after the first live test — December 7

The first live test with AI on found two faults and several rough edges. What changed:

- **Chat: any area from any page.** With a listing on the page, a question about another area was answered with the off-topic sentence (8 of 8). The instructions now say the page, the listing on it and the shortlist are only where the renter is, not a limit on the topic, and that a question about an offered area is on topic from anywhere.
- **Chat: quiet is not safety.** `get_area` now returns `quietEstimates` (how many of the area's listings fall in each quiet-rank band: 7 to 10, 5 to 6, 1 to 4, counted by the loader) and says there is no area-wide quiet measure. Police-report figures are in the result only when the renter's own words are about safety, crime or police reports (`asksAboutSafety()`, decided by code, including earlier questions in the conversation).
- **Chat: shares as percentages.** Census shares were stored as fractions (0.766); the model wrote "76.6%" and the number check took the answer back ("Tell me about Allston."). `get_area` now gives them as percentages worked out by code. The check itself was right; the data's form was the cause.
- **Chat checks, two over-strict cases fixed:** "out of 10" (the rank scale) is always an allowed number; "doesn't" now counts as a negation (`n't` could never match after a letter), so "It doesn't say who manages the building" is no longer taken back.
- **Pre-written summaries were never served.** The loader checked each summary against today's facts with the summary's own packet fingerprint, stored that fingerprint, and the review route then compared it with the listing's `facts_hash`, a different fingerprint: 0 of 1,220 matched. The loader now stores a still-valid summary under its listing's `facts_hash`, the one value the route looks up. The test goes through the real loader and asserts that every loaded summary matches (1,220 today).
- **Records wording.** A range inside one month reads "in March 2026", not "between March 2026". A listing whose building is matched but has no upkeep rank (60 shown listings on parcels the tax record does not class as a home) no longer says "no building is matched"; it says there are too few similar buildings to rank it.
- **Two switches.** See "What NestQ saves" above.

`scripts/eval-chat.mjs` gained 12 area questions (each of the five areas from a listing page in a different area; each from Explore right after a listing question; "which area is quietest"; a safety question) and two flags: `--areas` (only those) and `--why` (prints the sentence a check stopped on; local eval text only). It exits 1 if any area question is turned away.

The database must be reloaded (`npm run d1:remote`) for the summaries and the quiet counts to reach the Worker.

## Live aircraft for the map — December 10 (brief 17)

- `GET /api/live/planes` (Cloudflare Worker only; `backend/live-planes.mjs`, called from `backend/cf-handler.mjs`): aircraft in the air over a fixed box around Boston and Logan, for the map's planes layer. It takes no parameters, reads no database and never loads the snapshot. Each aircraft has six fields only: `lat`, `lon`, `headingDeg`, `altitudeFt`, `speedKt`, `callsign` (unknown = `null`). No hex code or registration is passed on.
- Sources, asked server-side in this order: adsb.lol (`api.adsb.lol`, Open Database License) then adsb.fi (`opendata.adsb.fi`, non-commercial use with a credit, at most one request a second). The answer names the feed used in `source`; the map shows that credit.
- The answer is remembered for 15 seconds per Worker instance and sent with `Cache-Control: public, max-age=15`. When both feeds fail the route still answers 200 with `status: "unavailable"` and an empty list, and the map hides its planes.
- Tests: `backend/live-planes.test.mjs`. The local Node server (`backend/server.mjs`) and the first Worker do not have this route.

## Place cards for the map — December 10 (brief 18 §4c)

No route and no Worker change: the place cards are static files the site fetches from itself.

| Step | Command (Node 24, from the repo root) | Writes |
| --- | --- | --- |
| 1. Place list | `node scripts/import-places.mjs fenway` | `backend/data/places/fenway.osm.json` (one Overpass request; two mirrors are tried only if the main server fails) |
| 2. Pre-write | `node scripts/prewrite-places.mjs fenway --max-usd 7 --concurrency 4` | `backend/data/places/fenway.written.json`, then the public files. Resumable; stops before the dollar cap; reads `ANTHROPIC_API_KEY` from the environment or `.dev.vars` and never prints it |
| 3. Second look | `node scripts/prewrite-places.mjs fenway --verify` (then once `--verify --retry-dropped`) | reviews inside the same file, then the public files |
| 4. Rebuild only | `node scripts/prewrite-places.mjs fenway --build-only` | `public/places/fenway.json`, `public/places/manifest.json` (no model call; every record is re-checked from its stored answer and passages) |
| 5. Check | `node scripts/check-places.mjs fenway [--sample 15]` | nothing; exit 1 if a stored or public card differs from today's check |

- A new area: add its bounds to `AREA_BOUNDS` in `scripts/import-places.mjs` (copy them from `src/map/nextConfig.ts`) and run steps 1 to 5 with its id. Fenway cost 5.87 dollars for 472 places (about 1.2 cents a place).
- The rules are in `backend/places-check.mjs`; `npm run test:backend` runs `backend/places-check.test.mjs`.
- Model: `AI_MODEL` from the environment, else the Worker's default (`claude-haiku-5-5`); prices and the per-search price come from `backend/ai-model.mjs`.
- Not built: "Ask about this place". The chat route takes a listing id and reads facts from D1; a place chat needs the place facts on the server (a D1 table or a bundled file), not sent by the browser. See the report `terminal-knowledge-transfer/2026-12-10_*_overnight-p1-places.md`.

## Place cards for four more areas — December 10 (brief 19)

No route and no Worker change. Allston, Brighton, Mission Hill and Back Bay now have the same static files as Fenway (`public/places/<area>.json`, one row each in `public/places/manifest.json`). `src/map/Places.tsx` already fetches the file by area id, so no map code changed.

| Step | Command (Node 24, from the repo root) | Writes |
| --- | --- | --- |
| 1. Place list | `node scripts/import-places.mjs <area>` | `backend/data/places/<area>.osm.json` (Back Bay's bounds were added to `AREA_BOUNDS`) |
| 2. Share and choose | `node scripts/select-places.mjs <area> --count 185` | copies cards another area already holds for the same OpenStreetMap id into `<area>.written.json` (free), then writes `<area>.selection.json`: the ordered ids to write |
| 3. Pre-write the chosen | `node scripts/prewrite-places.mjs <area> --selection --max-usd 2.3 --concurrency 3` | as before, but only the chosen places, in that order |
| 4. Second look, rebuild, check | as for Fenway (`--verify`, `--verify --retry-dropped`, `--build-only`, `scripts/check-places.mjs <area>`) | as for Fenway |

- **Why a choice:** the money limit was 9 dollars for four areas, and one web search costs 1 cent, so about 700 places could be written out of 1,480. `scripts/select-places.mjs` weighs a place by its kind (supermarkets, pharmacies, laundries, hardware first; cafés, bakeries and restaurants next; bars and everyday shops; niche shops and hotels last), puts places inside the area's own boundary (`backend/data/neighborhoods.json`) before those only inside its box, and lowers the weight of a 250 m square each time a place in it is picked. A second run with `--count N` adds N more to the saved choice.
- **Places not chosen** ship as OpenStreetMap-only cards (name, kind, OSM address and hours when tagged; the card says "From OpenStreetMap only; no AI text for this place yet"). Nothing is written about them.
- **Shared places:** the areas' boxes overlap. After all areas are written, `node scripts/select-places.mjs <area> --share-only` then `--build-only` gives each area the cards its neighbours paid for. A copied record is marked `copiedFrom`.
- **Running areas side by side** is fine for step 3, but both manifests are rewritten at the end of every run, so finish with one `--build-only` per area, one after another.
- The place list still holds only what Fenway's did (food, drink, shops, pharmacies, hotels, venues). Gyms, libraries and banks are not in the Overpass query and have no marker kind yet.


### `npm run refresh:footprints -- --only=<area id>` (Dec 10, 2026)
Adds footprints for an area outside the data coverage list (first use: `back-bay`) without rewriting the four existing files: same sources and steps, clipped after the coverage areas, written to `backend/data/footprints/<area>.geojson`, recorded under `partialRuns` in the footprints manifest. No API route changes: the files are still bundled as hashed assets and loaded only when their area is picked.

## Abuse limits — December 10 (brief 20, part 3)

Ved: "other teams might try to hack it on Demo Day". The review is `docs/security-review.md`. This section is what changed in the Worker. Nothing here is deployed until Ved deploys; no route, URL or response field changed; no database migration is needed.

### Why

A visitor id is made by the browser, so a script can send a new one with every request. The per-visitor caps then do nothing, and only the per-address caps and the daily budget hold. Those are large on purpose (the whole Demo Day room shares one network address). Before this change a script could use up the room's caps, or the whole day's budget, in a few minutes, and the AI would go quiet for everyone.

### What was added (`backend/ai-limits.mjs`)

| Limit | Number | What the visitor sees when it is reached |
|---|---|---|
| Model calls per address per minute, all kinds together | 180 (`AI_BURST_PER_MINUTE`) | reason `wait`: boxes keep the rule-written text and ask again after a moment; the chat says "NestQ is busy right now. Try again in a moment." |
| Web searches per address per minute | 60 (`AI_WEB_BURST_PER_MINUTE`) | the chat answers from NestQ's records, without searching |
| Web searches a day for the whole site | half the daily budget (`AI_WEB_BUDGET_SHARE`), 500 at $10 | same |
| Rows a day from `/api/ai/events` | 60,000 per address, 300,000 site-wide | `429 {"error":"Daily limit reached"}` (the same answer as the per-visitor limit; the browser drops the send) |
| Rows a day from `/api/ai/dig` | 11,250 per address, 60,000 site-wide | same `429`; nothing is stored and the chat opens without that note |
| POST body | 16 kB, now enforced while the body is still arriving | `413 {"error":"Request too large"}` |

No cap from PR #57 was lowered (`CAPS` is unchanged, and a test asserts the numbers).

Web searches are now counted **before** an answer (set aside) and corrected **after** it. Before, the limits were read when an answer started and the searches were counted when it ended, so many answers started together could all pass.

All new counters are rows in the existing `usage` table under names nothing else reads: `kind = "minute:HH:MM"` and `"webminute:HH:MM"` with the address scope, and `scope = "rows:all"` / `"rows:ip:<hash>"` with `kind = "events"` or `"dig"`. The address is stored only as the same daily hash as before. A refused request writes nothing.

### The owner pass (optional, off until Ved sets it)

`AI_OWNER_VISITORS` is a secret: one or more visitor ids, separated by commas. A listed visitor skips the per-address caps and the per-minute limits, and may spend the last `AI_OWNER_RESERVE_USD` dollars of the daily budget (default 2, never more than half) that everyone else is stopped short of. The per-visitor caps still apply to it (80 chat questions and 150 boxes of each kind a day), so a leaked id is worth little. With the secret absent nothing changes: everyone shares the whole budget, as before.

How to set it (Ved, on the presenting laptop, after the Worker with this code is deployed):

1. Open the site in the browser that will present. In the browser console run `localStorage.getItem("nestq.visitor.v1")` and copy the id.
2. `npx -y -p node@24 -c 'node_modules/.bin/wrangler secret put AI_OWNER_VISITORS'` and paste the id (several ids: separate with commas).
3. To check without spending: `curl https://nestq-api.vedantkejariwal.workers.dev/api/ai/status` still answers and shows no id. The id is never returned by any route.

Clearing the browser's storage or using a private window makes a new id; then repeat the steps.

### What these limits do not do

They slow a script down and keep the presenter's laptop working. They do not stop a patient script from using up the public share of the budget over an hour or more, or one that uses many network addresses. The real ceiling on money is the spend limit in the Claude Console. If the budget is used up before the demo, raise `AI_DAILY_BUDGET_USD` and deploy (see "Caps and budget"). The budget day is the UTC day, so Demo Day's budget runs from 7 PM Thursday to 7 PM Friday, Boston time.

### Tests

`backend/ai-limits.test.mjs` (11 tests): a script that changes its visitor id each time, every route over the limit (200 with rule-written text, model not called), the owner pass and its reserve, the off switch and the budget against every route and extra fields, row ceilings, a body sent without a length, a failing database (plain 503), and the web-search counters. New attack questions are in `scripts/eval-ai.mjs`, `scripts/eval-chat.mjs` (`--hostile` runs only those) and `scripts/eval-web.mjs` (`--only injection`).
