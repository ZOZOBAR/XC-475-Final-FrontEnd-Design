# NestQ · Where is your nest?

[![CI (mvp2)](https://github.com/VedantKejariwal/xc475Codebase/actions/workflows/ci.yml/badge.svg?branch=mvp2)](https://github.com/VedantKejariwal/xc475Codebase/actions/workflows/ci.yml?query=branch%3Amvp2)
[![CI (main)](https://github.com/VedantKejariwal/xc475Codebase/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/VedantKejariwal/xc475Codebase/actions/workflows/ci.yml?query=branch%3Amain)
[![Live demo](https://img.shields.io/badge/live%20demo-GitHub%20Pages-6E5546)](https://vedantkejariwal.github.io/xc475-mvp1-demo/)
[![Node 24](https://img.shields.io/badge/node-24-339933?logo=node.js&logoColor=white)](.nvmrc)

NestQ helps students who are new to Boston choose a **neighborhood first and a home second**. Before anyone signs a lease, it shows dated public evidence for each area (rent examples against the HUD benchmark, public-record reports, transit, building records) on a 3D map of the real streets, and it says plainly when something is unknown. Evidence comes before judgment: NestQ never ranks landlords, scores safety or invents a missing number.

![NestQ 3D map of Fenway at street level, with the area pill, live weather, destination compass and minimap](docs/images/readme/hero-fenway-street-1440.png)

## What you can do

| | |
| --- | --- |
| **Explore Boston on a 3D map.** Go from the whole city down to street level in Allston, Brighton, Fenway or Mission Hill. Buildings use real heights (97.7% City of Boston roofprints). Listing pins cluster when zoomed out; a minimap and a compass to your campus keep you oriented. | ![Explore map overview of Fenway with clustered listing pins](docs/images/readme/map-overview-1440.png) |
| **Walk a street.** At street level, "Walk this street" moves along real road centrelines with turn chips that say what is that way (nearest T, homes). Escape returns to the map. | ![Walk mode on a Fenway street](docs/images/readme/walk-mode-1440.png) |
| **See Boston right now.** A live strip and map atmosphere from the National Weather Service, computed sunrise and sunset, MBTA train positions and arrivals, and bike-share dock counts. Each item names its source and says "Data unavailable" if that feed fails. | ![Live strip with weather, sun, trains and bike-share](docs/images/readme/live-strip-1440.png) |
| **Compare neighborhoods.** The Neighborhoods dashboard (Design V2.1) shows At-a-glance cards with honest status labels (records found, no records found, data unavailable, not verified, coming later) and a "View details & sources" expansion. | ![Neighborhoods dashboard at 1440](docs/images/readme/neighborhoods-1440.png) |
| **Check landlord and property evidence.** Filter dated public records by year and type, open the source rows behind a chart, and read building records with their limits. A complaint is not a repair status. | ![Landlords evidence page](docs/images/readme/landlords-1440.png) |
| **Shortlist and compare homes.** Save homes (kept in this browser only), pick two and compare them side by side, with missing fields shown as missing. | ![Compare two homes side by side](docs/images/readme/compare-1440.png) |

On a phone the same pages stack into one column:

| Neighborhoods, 1440 px | Neighborhoods, 390 px | Explore, 390 px |
| --- | --- | --- |
| ![Neighborhoods at 1440](docs/images/readme/neighborhoods-1440.png) | ![Neighborhoods at 390](docs/images/readme/neighborhoods-390.png) | ![Explore at 390](docs/images/readme/explore-390.png) |

## Quick start

**You need** [Node.js 24](https://nodejs.org/) (see `.nvmrc`; 22.12+ also works), npm (comes with Node) and git. The repository is private: sign in to GitHub with an account that has access.

```bash
git clone https://github.com/VedantKejariwal/xc475Codebase.git
cd xc475Codebase
git checkout mvp2
npm ci
```

Then run the API and the website in two terminals:

```bash
npm run api   # terminal 1: read-only API on http://127.0.0.1:8787 (seeds a local SQLite file on first run)
npm run dev   # terminal 2: website on http://localhost:5173
```

Open http://localhost:5173. No API keys are needed. Stop either one with Ctrl+C.

**No API running?** `npm run dev` on its own still works for every page after one `npm run build`: the build writes the reviewed data snapshot to `public/data/snapshot.json.gz`, and when `/api` does not answer, the browser runs the same API code over that file. (The browser console then lists the proxy's 502 responses for `/api`; that is expected.) Optional settings are listed in [`.env.example`](.env.example).

**Run the checks** (optional, about 8 minutes):

```bash
npx playwright install chromium   # once
npm run verify
```

## Follow Alice

Alice is starting a master's at BU and has never been to Boston. She opens NestQ.

| Step | What she does | |
| --- | --- | --- |
| 1 | On **Explore**, picks **Fenway** in the Neighborhood filter. The map frames the area and clusters the listing examples by price. | ![Step 1](docs/images/readme/alice-1-pick-fenway.png) |
| 2 | Zooms in (＋ or click the map, then scroll) to **street level**. The header shrinks to a pill; the compass points to her campus. | ![Step 2](docs/images/readme/alice-2-street-level.png) |
| 3 | **Taps a price pin.** A card shows the rent, bedrooms, when it was observed and a "See the street" link. | ![Step 3](docs/images/readme/alice-3-tap-pin.png) |
| 4 | Reads the **listing facts** on each result card: nearest T stop, distance to campus (straight line), days since observed and the **building record** badge (here "Not verified": no City record matched). | ![Step 4](docs/images/readme/alice-4-building-badge.png) |
| 5 | **Saves** a home. It turns "♥ Saved" and the Shortlist count goes up; saved homes stay in this browser only. | ![Step 5](docs/images/readme/alice-5-save.png) |
| 6 | Marks two homes "＋ Compare" and opens **Compare selected**: rent side by side, unknowns labelled "Not verified". | ![Step 6](docs/images/readme/alice-6-compare.png) |

## Architecture

```mermaid
flowchart LR
  subgraph Sources["Public sources"]
    S1["Analyze Boston<br/>RentSmart, boundaries, building flags, roofprints"]
    S2["MassGIS footprints<br/>OSM / OpenFreeMap"]
    S3["HUD SAFMR<br/>Census ZCTA, MBTA stations, MAPC"]
  end
  Sources --> I["Import scripts<br/>scripts/*.mjs, npm run refresh:*"]
  I --> R["Reviewed snapshot<br/>backend/data/*.json + manifests"]
  R --> L["Local API<br/>backend/server.mjs + SQLite"]
  R --> W["Production API<br/>Cloudflare Worker"]
  R --> B["Bundled fallback<br/>public/data/snapshot.json.gz"]
  L --> APP["React app<br/>src/"]
  W --> APP
  B --> APP
  APP --> MAP["MapLibre 3D map<br/>CityMap.tsx"]
  subgraph Live["Live feeds (browser only)"]
    NWS["NWS weather"]
    MBTA["MBTA V3"]
    BB["Bluebikes GBFS"]
  end
  Live --> MAP
```

Public data is downloaded by scripts, reviewed, and committed as a dated snapshot with a manifest (source URL, license, retrieval time, sha256). One pure `route()` in `backend/api.mjs` answers every `/api` request, whether it runs in the local Node server, the Cloudflare Worker or, as a fallback, the browser. Live weather, trains and bikes go straight from the browser to the public APIs and are never stored. Details: [docs/backend.md](docs/backend.md).

## Data sources

| Source | What NestQ uses | Freshness | License |
| --- | --- | --- | --- |
| [Analyze Boston](https://data.boston.gov/): RentSmart, planning boundaries, Short-Term Rental Eligibility, roofprints | Public-record reports, area polygons, building flags, building heights | Captured Nov 2–9, 2026 | PDDL |
| MassGIS Building Structures | Building footprints | Retrieved Nov 9, 2026 | Not stated on the service (follow-up open) |
| MAPC rental listings export | 70 dated asking-rent examples | Sept 2026 period | No public terms found (examples only) |
| HUD FY2027 Small Area Fair Market Rents | Rent benchmark by ZIP | Effective Oct 1, 2026 | U.S. Government work |
| MBTA V3 (stations, live vehicles) | T stations; live trains and arrivals | Stations Nov 2; live every 12 s | MassDOT Developers License |
| OpenStreetMap / OpenFreeMap | Basemap, road names, destinations, amenities | Live tiles | ODbL |
| National Weather Service, Open-Meteo (fallback) | Live weather | Live, cached 10 min | Public domain; CC BY 4.0 |
| Bluebikes GBFS | Live dock counts | Live, every 60 s | Bluebikes Data License |

Full list, counts and the "researched and not used" sources: [docs/inventory.md](docs/inventory.md). Join methods and caveats: [docs/data-review.md](docs/data-review.md).

**What NestQ does not know**, and says so in the app: whether a home is available now; routed commute times (distances are straight lines); bathrooms, heating or the unit behind a listing; which landlord is responsible for a unit (an owner of record is not the manager); and whether a reported problem was fixed. Census ACS context is scripted but waits for an API key.

## Project structure

```text
src/                 React + TypeScript app (App.tsx routes, screens.tsx, evidenceScreens.tsx)
src/components/      Map (CityMap, MiniMap, walk mode), dashboard, evidence and UI components
src/data/            API client, bundled snapshots, shared adapters and the browser fallback
src/live/            Live feeds: weather, sun, MBTA, bike-share, shared poller
src/styles/          Design tokens and the shared interaction (motion) class
backend/             Pure API (api.mjs), local server, SQLite store, Cloudflare Worker, tests
backend/data/        Reviewed data snapshot and manifests (footprints, buildings, SAFMR, ...)
scripts/             Data import/refresh, snapshot and Worker builders, Pages publish and checks
tests/               Playwright journeys, state contract, live city (mocked), security, visual smoke + axe
docs/                Backend, data review, inventory, design system, releases, PR records
prompts/             Task briefs for coding agents (00-START runs them in order)
changes/             Change log: CHANGES.md plus one detail file per task
.github/             CI and data-refresh workflows, PR template, CODEOWNERS
```

## Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Vite dev server with hot reload; proxies `/api` to port 8787 |
| `npm run api` | Local read-only API (`backend/server.mjs`) on port 8787 |
| `npm run build` | Writes the snapshot asset, type-checks (`tsc -b`) and builds `dist/` |
| `npm run preview` | Serves the built `dist/` |
| `npm run lint` | ESLint over the repo |
| `npm run typecheck` | TypeScript project check (`tsc -b`) |
| `npm run format` | Prettier over `src`, `tests` and config |
| `npm run test:backend` | Node tests for the API, datasets, geo, listings and Worker |
| `npm run test:demo` | All Playwright specs (starts the API and preview servers) |
| `npm run test:data` | Fast data-consistency spec, desktop only |
| `npm run verify` | `test:backend` → `lint` → `build` → `test:demo` (what CI runs) |
| `npm run import:backend` | Loads the JSON snapshot into the local SQLite store |
| `npm run refresh:neighborhoods` | Boundaries, RentSmart and MBTA stations, then `import:backend` |
| `npm run refresh:footprints` | MassGIS footprints, roofprint heights, OSM amenities |
| `npm run refresh:buildings` | City building flags (Short-Term Rental Eligibility) |
| `npm run refresh:safmr` | HUD SAFMR benchmark and ZIP crosswalk |
| `npm run refresh:destinations` | Campus and downtown destination points (OSM Nominatim) |
| `npm run refresh:acs` | Census ACS context (needs `CENSUS_API_KEY`) |
| `npm run refresh:data` | October evidence snapshot used by the bundled views |
| `npm run refresh:landlords` | Landlords lab snapshot |
| `npm run deploy:pages` | Publishes a verified build to the Pages repo (release only, Ved) |
| `npm run check:pages` | Smoke-checks a published site URL |

## Testing

`npm run verify` runs, in order: backend tests (`node --test backend/*.test.mjs`), ESLint, the production build (which includes `tsc -b`), and every Playwright spec in `tests/` at two viewports, **desktop 1440×960** and **mobile 390×844**. `tests/visual-smoke.spec.ts` screenshots all eight screens at both widths and fails on any serious or critical **axe-core** accessibility violation. Specs never call third-party APIs: live feeds are off by default in tests, and `tests/live-city.spec.ts` mocks every host.

Security checks are part of the same run. `backend/security.test.mjs` sends 92 hostile requests to the local server and to the built Worker and requires 400 or 404 with no stack trace. `tests/security.spec.ts` visits every screen three ways (normal, hosted API blocked, live feeds blocked) and fails on any console error, page error, Content-Security-Policy violation or failed first-party request; it also types script tags and 5,000-character strings into every text box and URL parameter, feeds the app junk data, and checks the two error screens. What was audited, fixed and left open is in [docs/security-review.md](docs/security-review.md).

GitHub Actions: **CI** (`ci.yml`) runs the same steps on pushes to `main`, `mvp2`, `astra` and `feat/**`, `fix/**`, `docs/**`, `chore/**`, `test/**`, and on PRs into `main`, `mvp2`, `astra` and `MVP1-Final`; the Playwright report is uploaded when a run fails. **Verify Pages build** checks the legacy `MVP1-Final` demo build. The **Refresh … for review** workflows run data imports by hand and upload the result for review, never committing it.

## Branches and contributing

- `main`: reviewed release. Updated only by a reviewed integration PR from `mvp2`.
- `mvp2`: integration branch for current work. Branch from here.
- Feature branches: `<type>/<short-kebab-name>` (`feat/`, `fix/`, `docs/`, `chore/`, `test/`), one task each, PR into `mvp2`.
- Older branches (`astra`, `astra-*`, `MVP1-Final`, `mvp1Demo`, `dhruvDemo`) keep their names for history.

Every PR uses the [PR template](.github/pull_request_template.md) and needs **one teammate approval** and green CI before merge. Commits follow [Conventional Commits](https://www.conventionalcommits.org/) (`feat:`, `fix:`, `docs:`, `chore:`, `test:`). Details, naming rules and merge policy: [CONTRIBUTING.md](CONTRIBUTING.md). Release history: [docs/RELEASES.md](docs/RELEASES.md).

## Team and credits

| Person | Role |
| --- | --- |
| Vedant (Ved) Kejariwal | Backend, map, data pipeline, release |
| Siyu Yang | UX, Figma, design system |
| Dhruv Arora | Data, product research |

Built for **BU Spark! XC475, Fall 2026**. Figma: [Dashboard V2.1](https://www.figma.com/design/8or8MacZe9zexbX5asF8x1/XC475-Design-Workspace?node-id=481-159) (`481:159`, `481:242`) and [Explore V1.1](https://www.figma.com/design/8or8MacZe9zexbX5asF8x1/XC475-Design-Workspace?node-id=491-243) (the briefs cite `494:159`, which does not exist in the file; the "Explore V1.1 / Visual aligned" frame is `491:243`, see [the implementation matrix](docs/design/IMPLEMENTATION_MATRIX.md)). Design docs: [docs/design/](docs/design/).

**Data and map credits:** © [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors, tiles by [OpenFreeMap](https://openfreemap.org/); MassGIS (Bureau of Geographic Information); MBTA / MassDOT ("Data provided by MassDOT/MBTA"); National Weather Service; Open-Meteo (CC BY 4.0); Bluebikes; City of Boston (Analyze Boston, Planning Department GIS); MAPC; HUD USER; U.S. Census Bureau. **Fonts:** DM Sans, IBM Plex Sans and IBM Plex Mono, Inter, Azeret and Barlow, each under the Open Font License (`public/fonts/LICENSE-*.txt`). Demo photos are credited in `src/data/photos.json`.
