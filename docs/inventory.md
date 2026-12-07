# NestQ — Data Sources and Tools Inventory

**Prepared by:** Ved · **Date:** 2026-11-09 · **Basis:** branch `astra` @ `99b4ac6` (after PR #14), `backend/data/manifest.json`, `backend/data/footprints/manifest.json`, `docs/data-review.md`, `docs/backend.md`, `package.json`.
**Legend:** **Shipped** = in the live snapshot/site · **Scripted** = import exists, data not live · **Planned** = in `prompts/04-map-game-layer.md` · **Not used** = researched and deliberately excluded.

Live site: https://vedantkejariwal.github.io/xc475-mvp1-demo/ · API health: https://nestq-neighborhood-api.snowyoasis13.chatgpt.site/api/health

---

## A. Data sources — shipped

| # | Source | Publisher | What we take | Join / geography | Freshness in snapshot | License (as recorded in manifest) | Where it appears |
|---|---|---|---|---|---|---|---|
| 1 | Boston Planning Department neighborhood boundaries | City of Boston · Analyze Boston | 26 planning-district polygons; 4 pilot areas: Allston, Brighton, Fenway, Mission Hill | polygon; spatial join for all other layers | captured 2026-11-02 | PDDL | Neighborhood outline; area assignment; `/api/map`, `/api/neighborhoods` |
| 2 | RentSmart Boston | City of Boston (ISD / 311 feed) · Analyze Boston | 66,974 rows: date, violation/complaint type, address, parcel, lat/lon; 5,470 report-derived address points | `parcel` (PID); `sam_id`-level address; point-in-polygon (Fenway label fix, Nov 9) | rows 2021-11 → 2026-11-02 | PDDL | Evidence counts, monthly trend, category breakdown, record explorer `/api/reports`, map record dots |
| 3 | MBTA station locations | MBTA V3 API (`/stops?filter[location_type]=1`) | 90 rail stations with lat/lon | stop id; point-in-polygon | captured 2026-11-02 | MassDOT Developers License (attribution; no logos) | T markers; "Transit access" card; nearest-stop km |
| 4 | MAPC rental listings export (Sept 2026, Boston full-unit CSV) | Metropolitan Area Planning Council (staging export) | 2,542 rows → 458 eligible → **70 examples**: asking rent, beds, approx lat/lon, post/observed dates, source URL | neighborhood label + coordinates | period 2026-09; retrieved 2026-11-02 | **No public terms found** — examples and aggregates only until MAPC confirms | Price pins; listing cards; Rental market card; `/api/listings` |
| 5 | MassGIS Building Structures (2-D) | MassGIS, Commonwealth of Massachusetts (ArcGIS FeatureServer) | 29,617 footprints downloaded → 11,520 kept in 4 pilot areas; **no height field** (every building 10 m, `heightSource: default`) | polygon, clipped to pilot areas; simplified | source last edited 2026-05-22; retrieved 2026-11-09 | "not specified" on the service; MassGIS public data — confirm before redistribution | Extruded 3D blocks on the map |
| 6 | Short-Term Rental Eligibility | City of Boston · Analyze Boston (resource `83621b97-9a00-4aa7-bf43-28cae04969d4`) | 399,206 rows → 27,448 kept: address, unit, land use, owner-occupied, units in building, open violation count, violations last 6 months, Problem Property / Problem Property Owner flags | normalized address | observed 2026-11-06; retrieved 2026-11-09 | PDDL | "Building record: found / not verified" badge; `/api/buildings` |
| 7 | HUD FY2027 Small Area Fair Market Rents | HUD USER (`FY27_safmrs.xlsx`) | ZIP-level fair rents, 0–4 BR | ZIP → planning area via #8 | effective 2026-10-01; retrieved 2026-11-09 | not specified (U.S. Government work) | Rental market benchmark ("x% above SAFMR") |
| 8 | 2020 ZIP Code Tabulation Areas | U.S. Census Bureau TIGERweb | ZCTA polygons for the ZIP ↔ planning-area crosswalk | polygon overlap weights | 2020 vintage | not specified (public data) | Powers #7's mapping |
| 9 | Commute destinations | OpenStreetMap via Nominatim | Coordinates for BU Charles River, BU Medical, Northeastern, Longwood Medical Area, Downtown Crossing, Harvard Square, MIT | point | retrieved 2026-11-09 | ODbL 1.0 | "Commute to campus" (straight-line km; routed minutes `null`) |
| 10 | OpenFreeMap vector tiles | OpenFreeMap (OSM + OpenMapTiles, Planetiler) | Streets, parks, water, road names; glyphs | — | live tiles | OSM ODbL; OpenFreeMap public instance "as-is", no key | Basemap under the 3D blocks |

### Bundled-only snapshots (Oct 13/14 2026; not served by the API)
Used by the Landlords lab and the evidence snapshot:
- Building and Property Violations (BPV) — Analyze Boston, PDDL
- Property Assessment FY2026 — ~10 parcels with owner-of-record; condo-main/PID structure
- 311 Service Requests — top-5 categories per area
- HUD SAFMR 2023 (historical benchmark)
- BU Spark! "Bad Landlords" historical CSVs — 7,048 deduplicated records
- Student Housing Trends 2023 tables (Mayor's Office of Housing)
- Problem Properties rows (City designations as published)

### Demo imagery
Five Wikimedia Commons photos (CC0 / CC licenses, author, date and source recorded in `src/data/photos.json`), always labeled "not this listing".

---

## B. Data sources — scripted, not live

| Source | What exists | Blocker |
|---|---|---|
| Census ACS 2020–2024 5-year, tract (B25064 median gross rent, B25070 rent burden, B25003 tenure, B08301 commute mode, B14007 enrollment) | `scripts/import-acs.mjs`, `.github/workflows/refresh-acs.yml`, synthetic fixture + test; area-weighting of tracts to planning districts | `api.census.gov` now requires a key → set `CENSUS_API_KEY` secret and run the workflow. API marks it `coming_later`. |

---

## C. Data sources — planned (prompt 04, live city layer)

| Source | Use on the map | Terms / limits |
|---|---|---|
| National Weather Service API (`api.weather.gov`): KBOS `observations/latest`, gridpoint hourly forecast | Weather preset → fog / rain / snow / overcast / clear (+ windy) rendering | U.S. public domain; no key; descriptive `User-Agent` required |
| Open-Meteo (`api.open-meteo.com`) — fallback | Same | CC BY 4.0; no key; attribute |
| MBTA V3 API: `/vehicles`, `/alerts`, `/predictions` | Moving Green/Red/Orange/Blue vehicles; alerts for stops in view; next arrivals at nearest stop | MassDOT Developers License; 20 req/min keyless, 1,000 req/min with free key (`VITE_MBTA_KEY`); `If-Modified-Since` honored |
| Bluebikes GBFS (`station_information`, `station_status`) | Dock markers with bikes available | Bluebikes data license — read and record at implementation |
| OSM Overpass: `building:levels`, `shop=supermarket|convenience`, `amenity=cafe` | Real building heights (levels × 3.2 m); grocery/café sprites | ODbL; public Overpass fair use → mirror nightly |
| MassGIS LiDAR roof heights (where exposed) | Building heights, first choice | MassGIS public |
| Computed sunrise/sunset (`suncalc` or formula) | Automatic day / dusk / night palette | — |
| Our own `/api/reports` (last 30 days) | Optional "records pulse" rings, off by default, with caveat | our snapshot, dated |

---

## D. Researched and deliberately not used (as of Nov 9)

| Source | Reason |
|---|---|
| MAPC listing-level rows beyond the 70 examples | No public terms; aggregator repo says "research purposes only", no LICENSE. Ask MAPC Data Services first. |
| Walk Score API | 5,000 calls/day cap; caching restrictions in Services ToU. Compute our own walkability from OSM instead. |
| 311 live feed | City migrating 311 to Creatio + Cartegraph through early 2027; schema will change. Use pre-Oct-2025 yearly CSVs for history only. |
| BPD Crime Incident Reports, Shots Fired, Shootings | Data is easy; needs an ethics/presentation layer first (per-capita, trends, no point-level on listing cards, no "safety score"). |
| Eviction Lab tracking data | "All rights reserved"; permission needed for redistribution. |
| Zillow ZORI (ZIP) | Attribution required; redistribution unclear. Candidate for a trend sparkline later. |
| MA Secretary of the Commonwealth corporations; Suffolk Registry of Deeds; masscourts.org | Web search only, no API, CAPTCHA; scraping fragile and ToS-questionable. |
| University Accountability Ordinance student address spreadsheets (team inbox) | Address-level personal data. Only ever as neighborhood/ZIP counts; never in the repo or snapshot. |
| Boston Rental Registration | Program exists; no public dataset found. |
| Problem Properties Task Force list | Not published as a dataset; flags reached via Short-Term Rental Eligibility (#6). |
| Instant San Francisco (`digitallawyer/instant-sf`) | Design reference for the game-like feel only; **no license file** — no code or assets reused. |

---

## E. Software and tools — the map

| Layer | Tool | Version / notes |
|---|---|---|
| Map engine | **MapLibre GL JS** | 6.17.0 — WebGL vector rendering; pitched/rotated camera; `fill-extrusion` for 3D blocks; HTML markers for price pins; `cooperativeGestures` planned |
| Legacy engine | **Leaflet** (+ `@types/leaflet`) | 1.9.4 — still installed; reachable via `?map=v1` for one release, then removed |
| Tiles | **OpenFreeMap** (`tiles.openfreemap.org/planet`) | keyless public instance; alternative documented: self-hosted **PMTiles** (Protomaps) on GitHub Pages |
| Basemap style | Custom warm style in-repo | canvas `#EFE6D9`, parks `#A7C98A`, water `#6FA8DC`, roads `#D9CFC2` / `#C4B7A6`; basemap labels hidden except road names ≥ z16 |
| Glyphs | `tiles.openfreemap.org/fonts/` | road-name labels |
| Geometry processing | **@turf/simplify** 7.4.0 · **shpjs** 6.2.0 | footprint simplification (tolerance 0.000005); shapefile fallback |
| Footprint pipeline | `scripts/download-footprints.mjs` → `npm run refresh:footprints`; `.github/workflows/refresh-footprints.yml` | ArcGIS FeatureServer paging (2,000 rows), clip to pilot polygons, drop < 20 m², simplify, manifest with sha256 |
| Sprites | Placeholder SVGs in `public/map/` (ballpark, T roundel, tree) | Siyu's illustrations to replace; no logos or trademarks |
| Real street view | Link to **Google Street View** (`google.com/maps/@?api=1&map_action=pano&viewpoint=lat,lng`) | no key; opens new tab; labeled "Opens Google Maps" |
| Planned (prompt 04) | Canvas minimap; canvas particle overlay (rain/snow, ≤ 400 particles); `suncalc`; MBTA/Bluebikes polling with backoff and `visibilitychange` pause; 30 fps guard → simplified view | no new heavy libraries; no three.js |

---

## F. Software and tools — the rest of the stack

| Area | Tool / service |
|---|---|
| Frontend | **React** 19.2 · **TypeScript** 6.0 · **Vite** 8.3 · plain CSS with a token layer (`src/styles/tokens.css`) · **Recharts** 3.10 for charts |
| Fonts | **DM Sans** (display) and **IBM Plex Sans** (body), self-hosted in `public/fonts/` with licenses; **IBM Plex Mono** for eyebrows and data labels; three families in total (Inter, Azeret and Barlow were removed on 2026-11-16) |
| Backend — local | **Node 24** HTTP server (`backend/server.mjs`); **native `node:sqlite`** (`DatabaseSync`, WAL) as import/dev store; one pure `route()` in `backend/api.mjs` |
| Backend — production | **Cloudflare Workers via "Sites"** — read-only Worker with a gzip snapshot embedded (`scripts/build-api-worker.mjs`, ~2.3 MB of a 3 MB limit); CORS locked to the Pages origin; URL `nestq-neighborhood-api.snowyoasis13.chatgpt.site` |
| Frontend hosting | **GitHub Pages** from the public repo `xc475-mvp1-demo` (`npm run deploy:pages`, `npm run check:pages`); `build-info.json` manifest |
| Data import scripts | `refresh:neighborhoods` (boundaries + RentSmart + MBTA) · `import-listings.mjs` / `download-mapc-listings.mjs` · `refresh:footprints` · `refresh:destinations` · `refresh:safmr` · `refresh:buildings` · `refresh:acs` · `refresh:landlords` · `refresh:data` — **csv-parse** 7 |
| CI / workflows | **GitHub Actions**: `ci.yml` on `astra`; manual `refresh-*.yml` workflows that upload data artifacts |
| Tests | **Playwright** 1.64 (desktop 1440×960, mobile 390×844) · **@axe-core/playwright** 4.10 accessibility scans · `node --test` for backend and Worker |
| Lint / format | **ESLint** 10 (+ react-hooks, react-refresh, typescript-eslint 8) · **Prettier** 3.9 |
| Agent process | `CLAUDE.md` (rules + Syntax/Logic/Connection comments + `changes/` log) · `prompts/00–04` · **Claude Code CLI** in **Cursor** |
| Design | **Figma** — XC475 Design Workspace, `MVP2-design` page: Dashboard V2.1 (`481:159`, `481:242`), Explore V1.1 (`494:159`), interaction boards (`531:159`, `544:183`, `539:171`, `542:183`) · Design System V2 + Handoff V2 in `docs/design/` · neumorphism.io as a lighting exploration tool only |
| Team collaboration | Google Drive (NestQ workspace) · Gmail project inbox · Notion backlog · Blackboard · FigJam sprint boards |

---

## G. Flags for the team

1. **MassGIS footprints:** the feature service states no license; MassGIS publishes for public use. Confirm before redistribution.
2. **MAPC listings:** no public terms. Keep to 70 dated examples and aggregates until MAPC Data Services replies.
3. **API hostname** is on a `chatgpt.site` domain (Sites hosting). Fine for the pilot; a dependency to name before the demo.
4. **Census ACS** needs a `CENSUS_API_KEY` repository secret to go live.
5. **Building heights** are a uniform 10 m default until the LiDAR/OSM step in prompt 04 lands.
6. **Live layers** (weather, transit, bikes) are browser → public API with no secrets; nothing live is written to our snapshot.

## H. Key files
`backend/data/manifest.json` · `backend/data/footprints/manifest.json` · `docs/data-review.md` · `docs/backend.md` · `docs/mvp2-plan.md` · `docs/prd/living-map.md` · `prompts/04-map-game-layer.md`
