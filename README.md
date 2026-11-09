# NestQ · Where is your nest?
Boston off-campus housing guidance for students, especially first-time and international renters. Explore dated listing records, understand public evidence, compare options and prepare better questions before signing.

**Current live backend/frontend release: [astra](https://github.com/VedantKejariwal/xc475Codebase/tree/astra).** `MVP1-Final` remains the unchanged November 2 baseline; `main` remains the integration branch. Draft PR #8 records review comments and release changes; no merge has been performed.

[Open the demo](https://vedantkejariwal.github.io/xc475-mvp1-demo/) · [Figma designs](https://www.figma.com/design/8or8MacZe9zexbX5asF8x1/XC475-Design-Workspace?node-id=202-159) · [Merged baseline PR #4](https://github.com/VedantKejariwal/xc475Codebase/pull/4)

## Quick start — current app

Requires Git, **Node.js 24 LTS** (Node 22.12+ also supported) and npm. The source repo is private: sign in with a GitHub account that has access.

```bash
git clone --branch astra https://github.com/VedantKejariwal/xc475Codebase.git
cd xc475Codebase
npm ci
npm run api # separate terminal: npm run dev
```

Open the local URL printed by Vite, usually http://localhost:5173. Stop with Ctrl+C. No API key is needed for map/data features. The astra backend seeds its local SQLite store automatically; run the API alongside Vite (see backend guide). `.env.example` contains placeholders for future services.

Already cloned? Commit or stash your own changes, then use `git fetch origin`, `git switch astra`, `git pull --ff-only` and `npm ci`.

## Try the journey

1. Set a budget and neighborhood on Home, then choose **Explore homes**.
2. Select a map dot or home card; inspect the property and its neighborhood evidence.
3. Save homes and compare two choices side by side.
4. Open **Decision Check**, mark your own checks, write notes and download questions.
5. Try **Landlords**: change the year/type, click a graph and inspect its source records.
6. Try **Neighborhoods** for different area themes; **Shortlist** has an opt-in roommate preview.

The default home dataset is a bounded MAPC September 2026 listing snapshot; current availability is unknown. Five fictional homes remain a separate optional dataset. Commutes and roommate profiles in that demo dataset are illustrative; real listing commutes remain unknown. Reviews use scripts and preference parsing uses rules. The map is schematic. Real public records are dated snapshots shown separately; a report does not establish current conditions, repair status or landlord responsibility.

## Interface preview

These are our running demo screens; the Figma reference designs are below. Housing photos have credits and visible demo labels.

| Explore homes | Read public evidence |
| --- | --- |
| ![Running NestQ Explore page with sample housing results and schematic map](docs/images/app-explore.png) | ![Running NestQ Landlords page with public-record charts and scripted review](docs/images/app-landlords.png) |

### Figma design references

Siyu's Hi-Fi V2 informed the interface. These earlier CIVUE mockups retain their original branding as design references.

| Home · [Figma](https://www.figma.com/design/8or8MacZe9zexbX5asF8x1/XC475-Design-Workspace?node-id=202-160) | Explore · [Figma](https://www.figma.com/design/8or8MacZe9zexbX5asF8x1/XC475-Design-Workspace?node-id=202-205) | Compare · [Figma](https://www.figma.com/design/8or8MacZe9zexbX5asF8x1/XC475-Design-Workspace?node-id=202-292) |
| --- | --- | --- |
| ![CIVUE Home Figma reference](docs/images/figma-home.png) | ![CIVUE Explore Figma reference](docs/images/figma-explore.png) | ![CIVUE Compare Figma reference](docs/images/figma-compare.png) |

[Image sources and capture notes](docs/images/README.md)

## Branch guide

Contributors below describe the work/history, not exclusive editing permissions. Everyone can contribute through a focused PR.

| Branch | Purpose | Contributors / coordination |
| --- | --- | --- |
| [astra](https://github.com/VedantKejariwal/xc475Codebase/tree/astra) | **Current live release.** Real geographic/evidence backend and connected frontend; PR #8. | Ved + Codex; human review pending, no merge. |
| [MVP1-Final](https://github.com/VedantKejariwal/xc475Codebase/tree/MVP1-Final) | **Preserved baseline.** NestQ branding and the existing design, evidence charts, demo flows and tests. | Ved implements/code/data; Siyu supplies UI/design; Dhruv contributes product/research. Coordinate shared changes here. |
| [main](https://github.com/VedantKejariwal/xc475Codebase/tree/main) | Reviewed integration target; includes the merged demo baseline. | Team; starter/risks by Siyu, technical documentation by Ved. |
| [mvp1Demo](https://github.com/VedantKejariwal/xc475Codebase/tree/mvp1Demo) | Earlier mentor/Pitchfest demo; base of MVP1-Final. Kept as history. | Ved implementation, based on team design/research. |
| [dhruvDemo](https://github.com/VedantKejariwal/xc475Codebase/tree/dhruvDemo) | Dhruv's alternative RAIA housing demo. Separate exploration. | Dhruv. |
| [chore/sprint-zero-setup](https://github.com/VedantKejariwal/xc475Codebase/tree/chore/sprint-zero-setup) | Initial React/Vite, npm and CI setup; merged through PR #1. | Siyu. Historical branch. |
| [docs/sprint-zero-risks](https://github.com/VedantKejariwal/xc475Codebase/tree/docs/sprint-zero-risks) | Initial technical risks; merged through PR #2. | Siyu. Historical branch. |
| [docs/repository-review](https://github.com/VedantKejariwal/xc475Codebase/tree/docs/repository-review) | This README/conventions update for main. | Ved; teammate review before merge. |

To run the reviewed baseline: switch to `main`, run `npm ci`, then `npm run dev`. The latest branding and future work continue on MVP1-Final.

## Current stack and structure

| Tool | Job in this demo |
| --- | --- |
| React + TypeScript | Reusable screens and shared data contracts |
| Vite + plain CSS | Local server, production build and responsive NestQ styling |
| Recharts | Interactive public-record graphs |
| Node.js import scripts | Manually download, clean and aggregate source records |
| Playwright | Renter-flow, data-adapter and desktop/phone checks |
| GitHub Actions + Pages | CI checks; a separate public repo serves compiled assets |

On **MVP1-Final**:

```text
src/App.tsx            shared state and hash-based navigation
src/screens.tsx        core renter screens
src/components/        reusable UI, map and evidence cards
src/data/              demo facts, public snapshots and pure adapters
scripts/               data refresh, built-site checks and publishing
tests/                 user journeys and data consistency checks
docs/                  design/data notes, screenshots and review
public/civue/          map artwork, fonts and credited demo photos
```

[Short code guide](https://github.com/VedantKejariwal/xc475Codebase/blob/MVP1-Final/documentationMVP1-Final.md) · [Implementation plan](https://github.com/VedantKejariwal/xc475Codebase/blob/MVP1-Final/READMEMVP1-Final.md) · [Change log](https://github.com/VedantKejariwal/xc475Codebase/blob/MVP1-Final/MemoryMVP1-Final.md)

The proposed future Next.js/Supabase/MapLibre/Cloud Run stack is documented in [the architecture reference](docs/architecture-proposal.md). Those services are not deployed by this demo.

## Checks — MVP1-Final

```bash
npx playwright install chromium
npm run verify
```

`verify` runs lint, a production build, data checks and browser tests. Tests open a headless browser, not your current browser window. On Linux CI, use `npx playwright install --with-deps chromium`.

| Command | Use |
| --- | --- |
| `npm run dev` | Edit with hot reload |
| `npm run build` | Type-check and create `dist/` |
| `npm run preview` | Serve the build locally |
| `npm run lint` | Code checks |
| `npm run test:demo` | Tests against an existing build; build first |
| `npm run test:data` | Fast pure-data checks, no browser required |
| `npm run format` | Format maintained source/tests |
| `npm audit` | Check dependency advisories |

If tests cannot find Chromium, run the install command above. An existing local Chrome can also be selected with `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH`. If a port is busy, stop the old process or use a different dev-server port. Decision notes are session-only; download them to keep a copy.

## Data and deployment

Current source snapshots are dated **October 13/14, 2026**. A renter opening the website does not trigger a fresh API import.

[RentSmart](https://data.boston.gov/dataset/rentsmart), [building/property violations](https://data.boston.gov/dataset/building-and-property-violations1), [property assessment](https://data.boston.gov/dataset/property-assessment), historical BU Spark files and aggregate student context feed separate evidence views. Do not add overlapping 311/RentSmart counts or treat assessment ownership as managing-landlord responsibility.

On MVP1-Final, `npm run refresh:data` refreshes the general snapshot; `npm run refresh:landlords` refreshes the evidence lab. Review the diff, source dates and matching limitations before committing.
[Data notes](https://github.com/VedantKejariwal/xc475Codebase/blob/MVP1-Final/docs/data-review.md) · [Design/evidence boundaries](https://github.com/VedantKejariwal/xc475Codebase/blob/MVP1-Final/docs/civue-design.md)

The public [hosting repo](https://github.com/VedantKejariwal/xc475-mvp1-demo/tree/gh-pages) contains built files only. Source pushes run CI; they **do not automatically publish**. After checks and an authorized release, a maintainer on MVP1-Final runs `npm run deploy:pages`, waits for Pages, then `npm run check:pages -- https://vedantkejariwal.github.io/xc475-mvp1-demo/`. Do not publish source history or raw private files.

## Team and contributing

- **Vedant Kejariwal:** frontend implementation, data pipeline, tests and demo releases.
- **Siyu Yang:** UX/UI, Figma, design system and presentation design; initial repo setup.
- **Dhruv Arora:** product/research, discovery, market analysis and alternative demo.

Read [CONTRIBUTING.md](CONTRIBUTING.md) before editing. Use a focused branch, record the user story/acceptance criteria, run relevant checks and open a PR. Get a teammate or mentor review before merging. Do not rewrite old commits just to standardize their names.

[Repository review and remaining gaps](docs/repository-review.md) · [Team research folder](https://drive.google.com/drive/folders/1n6H6sKCO3nacRmVwzMBR_DziDhRFWfXN)

Reviewed October 26, 2026. NestQ is the final product name selected by the team, as confirmed by Ved. Production services remain separate work.

## Design System V1 tokens — astra, November 9, 2026

Colours, fonts and provisional material values live in `src/styles/tokens.css` (imported first in `src/main.tsx`) and every stylesheet reads them with `var(--color-…)`. Neighborhood-specific palettes are not approved, so the selected area never changes page colour. `tests/visual-smoke.spec.ts` screenshots all eight screens at 1440 and 390 px into `tests/__screenshots__/` and fails on serious or critical axe-core violations; run it alone with `npx playwright test tests/visual-smoke.spec.ts --project=desktop`.

## City map v2 — astra, November 9, 2026

The Explore, Property and Neighborhoods screens now render a tilted 2.5D city map (MapLibre GL, OpenFreeMap vector tiles, MassGIS building footprints) by default. The flat Leaflet map stays reachable for one release with `?map=v1` (or `localStorage["nestq-map"]="v1"`); browsers without WebGL fall back to it automatically. Footprints live in `backend/data/footprints/` and refresh with `npm run refresh:footprints`; they are shipped as hashed Vite assets, not through the API. Sub-area names on the map are informal labels, not boundaries; building heights are the City of Boston's published roof heights where a roofprint matches (97.7%), OpenStreetMap levels × 3.2 m (0.3%) or a 10 m default (2.0%), and the strip under the map states the default share. The map also reflects Boston right now (weather, daylight, trains, bike-share docks) from public feeds called directly by the browser; see `docs/data-review.md` → Live layers. At street level, "Walk this street" moves the camera along real road centrelines from the same tiles; Escape or "Back to map" returns.

## Neighborhood backend checkpoint — astra, November 2, 2026

`astra` adds real Boston planning boundaries, geographically selected public-record addresses, MBTA station locations, persistent SQLite evidence, chart endpoints and connected neighborhood pages. See [backend setup, API and data limits](docs/backend.md). The existing fictional home cards stay labeled separately; real rental availability, asking rent and routed commute times remain unknown.

Run `npm run api` alongside `npm run dev`; no API key is needed for this checkpoint. Refresh with `NODE_USE_ENV_PROXY=1 npm run refresh:neighborhoods` in the managed cloud runner. `npm run verify` includes backend invariants and desktop/phone browser checks. Public API hosting now uses a read-only Cloudflare Worker with a reviewed versioned snapshot; SQLite remains the local development/import store. See the release section in the backend guide for deployment and freshness behavior. AI work is paused at the user's request.

The Explore map now links each sample price pin to its home card and details. Use the mouse wheel/trackpad or pinch to zoom, drag to move, and Recenter to return to the matches. Transit and public-record layers are optional. Sample locations indicate approximate areas; they are not verified rental addresses. Neighborhood edits use your budget, bedroom, routine and move-in preferences and offer area-specific viewing questions, without claiming measured lifestyle fit.
