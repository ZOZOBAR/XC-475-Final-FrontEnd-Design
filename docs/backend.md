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

`src/data/listings-snapshot.json` is the normalized contract shared by the frontend, local API and Worker builder. The live app loads `/api/listings?limit=100`; the packaged copy provides an explicitly dated fallback if the API is unavailable. `/api/listings` supports neighborhood, bbox, budget, minimum beds, limit (1–100) and offset; `/api/listings/:id` returns one record with source/coverage. Commute goals cannot filter these records because no route was calculated. The app defaults to this real snapshot dataset; the five fictional examples remain a separate selectable mode, with separate visible saved selections.

## Map v2 data: building footprints — November 9

`scripts/download-footprints.mjs` (`npm run refresh:footprints`) downloads MassGIS "Building Structures (2-D)" roofprints from the MassGIS hosted ArcGIS FeatureServer (mirror: the state ArcGIS server; fallback: the Boston structures shapefile parsed with shpjs), clips them to the four pilot planning polygons, drops footprints under 20 m², simplifies with @turf/simplify (tolerance 0.000005) and writes `backend/data/footprints/{area}.geojson` plus `manifest.json` (source URL, retrieval time, method, sha256 and feature count per file). 2026-11-09 run: 29,617 downloaded, 11,520 kept (Allston 2,525, Brighton 6,600, Fenway 1,144, Mission Hill 1,251), 5.2 MB total, about 1 MB gzipped. The source has no height or storey field, so every feature carries `height: 10` and `heightSource: "default"`; the map's skyline is uniform and labelled as not measured.

The files are below the 8 MB threshold, so they are not served by the API or the Worker. `src/components/CityMap.tsx` imports them with `import.meta.glob(…, { query: "?url" })`, which makes Vite emit each file as a hashed asset in `dist/assets/` and load only the selected area's file at runtime. `.github/workflows/refresh-footprints.yml` re-runs the download for review. Basemap tiles come from OpenFreeMap (`https://tiles.openfreemap.org/planet`, our own style layers; attribution "© OpenFreeMap © OpenMapTiles Data from OpenStreetMap"); its glyph server hosts Noto Sans only, so road labels use Noto Sans while hand-curated sub-area labels are HTML markers in DM Sans.

### Walk mode (stretch, November 9)

At street level the header card offers "Walk this street" (or double-tap a road). The camera snaps to the nearest road centreline read from the OpenFreeMap `transportation` tiles already on screen (no new data), rises to pitch 82 / zoom 19 under a cream sky, and steps ~8 m along the line with on-screen buttons, arrow keys or a vertical swipe; crossing roads within 8 m appear as named turn chips (names from `transportation_name`). "Back to map" or Escape restores the previous camera. Phones with a large canvas, or any device under ~30 fps for two seconds, drop to pitch 65 with a "Simplified view on this device" note. The HUD's "See the street" link opens Google Street View at the current point. Geometry helpers live in `src/components/walkMode.ts`.
