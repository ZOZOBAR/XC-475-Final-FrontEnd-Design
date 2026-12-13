# NestQ · Where is your nest?

[![CI (main)](https://github.com/VedantKejariwal/xc475Codebase/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/VedantKejariwal/xc475Codebase/actions/workflows/ci.yml?query=branch%3Amain)
[![Live demo](https://img.shields.io/badge/live%20demo-nestq.org-6E5546)](https://nestq.org)
[![Node 24](https://img.shields.io/badge/node-24-339933?logo=node.js&logoColor=white)](.nvmrc)
[![Case study](https://img.shields.io/badge/case%20study-read-1F6B45)](https://xc475-nestq-case-study.vercel.app)

NestQ helps students who are new to Boston choose a **neighborhood first and a home second**. Before anyone signs a lease, it shows dated public evidence for each rental ad and each area: the rent against a federal benchmark, the building the ad was matched to, City records for that building, and walking times. It says plainly when something is unknown. NestQ never invents a missing number.

**[Open the live site](https://nestq.org)** · **[Read the design case study](https://xc475-nestq-case-study.vercel.app)** · [front-end showcase](https://xc-475-final-front-end-design.vercel.app) · working branch [`demo-day`](https://github.com/VedantKejariwal/xc475Codebase/tree/demo-day) · BU Spark! XC475, Fall 2026

![A NestQ listing page: rent against HUD fair rent, category scores, the matched building's City records and places within a 15-minute walk](docs/images/readme/v4-listing-1440.png)

## What is true today

Checked against GitHub, the config files and the two deployed services on **December 7, 2026**.

| Feature | State | Detail |
| --- | --- | --- |
| Five-area interface (Allston, Brighton, Fenway, Back Bay, Mission Hill) on citywide data | **Live** | PR #28. The live site, https://nestq.org, was rebuilt from `demo-day` at `fee5145` on December 7. |
| Per-listing evidence: matched building, HUD fair rent, routed walk times, category scores, building records, open and closed code violations | **Live** | PRs #22–#26, #28 |
| Places within a 15-minute walk; address check on 79,812 buildings | **Live** | PR #33 |
| Five-step survey and the "What NestQ thinks you want" panel | **Live, in your browser only** | PR #32. Sending activity to a server is switched off (`VITE_AI_API` is empty). |
| 1,220 pre-written listing summaries | **Live** | PR #31, #45. A visitor who has not said what they want sees the pre-written summary on the listing page. |
| Our own API on a Cloudflare Worker with a D1 database | **Live** | PR #30, `https://nestq-api.vedantkejariwal.workers.dev`. The live site has called it for its data since December 7. |
| AI review on the listing page | **Live** | PR #34, #45. Switched on December 7 (`AI_ENABLED` is `"true"`). Each review is checked against the records; a failed one falls back to the rule-written review. |
| Ask NestQ chat | **Live** | PR #37, #45. Answers from NestQ's records only; each sentence is checked before it is shown. |
| Data notice and "What NestQ saves" | **Live** | PR #39, #45. It says "NestQ saves…" only while the site build and the server switch are both on. |
| Sign-in, "delete my data" button | **Planned** | Not built. |

A Worker is a small program that runs on Cloudflare's servers. D1 is Cloudflare's hosted SQLite database.

## A tour

| | |
| --- | --- |
| **Home.** Start the survey, or go straight to the homes. | ![NestQ home page](docs/images/readme/v4-home-1440.png) |
| **Tell NestQ what you want.** Four quick questions, then a fifth step in your own words. NestQ shows what it understood before using it, and you can remove any item. | ![Survey step five: a text box for the visitor's own words](docs/images/readme/v4-survey-words-1440.png) |
| **Explore.** Filter the shown listings by area, rent and bedrooms. Each card names the matched building and how the rent compares with HUD fair rent. Pins on the map match the cards. | ![Explore page with listing cards and the map](docs/images/readme/v4-explore-1440.png) |
| **See what NestQ thinks you want.** Every item says where it came from: you said it, or NestQ guessed it from homes you saved. Remove any item, add your own words, or reset. | ![The persona panel listing stated and guessed preferences](docs/images/readme/v4-persona-1440.png) |
| **Open a listing.** Below the scores: routed walking minutes to six kinds of places, and City records for the matched building with the caveat that a record does not say whether anything was repaired. (Cropped above the owner-of-record row, which prints a name from the tax record.) | ![Listing page: places within a 15-minute walk and building records](docs/images/readme/v4-listing-records-1440.png) |
| **Compare.** Two homes side by side with the same evidence rows further down the page. Only rent and bedrooms can be marked better. | ![Compare page with two listings side by side](docs/images/readme/v4-compare-1440.png) |
| **Neighborhood guides.** One template for all five areas: live trains, weather and bikes, rent, what is there, and a police-report card labelled provisional. | ![Fenway neighborhood guide](docs/images/readme/v4-neighborhood-1440.png) |
| **The 3D map.** Shown zoomed out on Fenway; zoom in for street level. Inside the area, buildings are drawn at real heights (97.7% from City of Boston roofprints). | ![Tilted map of Fenway with T stops, campus markers and 3D buildings inside the area boundary](docs/images/readme/v4-map-1440.png) |

On a phone the same pages stack into one column:

| Explore, 390 px | Listing, 390 px |
| --- | --- |
| ![Explore on a phone](docs/images/readme/v4-explore-390.png) | ![Listing page on a phone](docs/images/readme/v4-listing-390.png) |

The screenshots were taken from `demo-day` at `558e471`, an earlier build than the live site runs. The review card merged after that (PR #34) is not pictured.

Also in the app, not pictured: **Shortlist** (saved homes, kept in this browser only), **Decision check**, and **Landlords** (dated public records and "Check this address").

## Why you can trust it

- **No invented data.** A missing value is `null` plus a status, never a guess. Bathrooms, heating for the unit and current availability are unknown, and the pages say so.
- **Five status words, used everywhere:** records found, no records found, data unavailable, not verified, coming later.
- **A match is called a match.** A listing is shown only when the ad's parcel id, its map point and its ZIP code agree on one City parcel. A parcel is one lot on the City's property map. The unit inside the building is not known.
- **A complaint is not a repair status,** and an owner of record is not the responsible landlord. City records do not say whether anything was fixed.
- **There is no overall score.** Each category stands alone. The safety figure is about the whole neighborhood, and is labelled provisional and under team review.
- **Every dataset has a manifest row:** source URL, licence text (or "not specified"), retrieval time and sha256, in [`backend/data/manifest.json`](backend/data/manifest.json).
- **The AI may only reword facts** (merged, switched off). An answer with a number that is not in the listing's facts is thrown away and the rule-written review is shown instead.

## How it works

### Data pipeline

```mermaid
flowchart LR
  S["Public sources<br/>City of Boston, HUD, Census,<br/>MAPC, MBTA, OpenStreetMap"] --> I["Import scripts<br/>scripts/*.mjs"]
  I --> F["Reviewed files + manifest<br/>backend/data, src/data, public/"]
  F --> SITE["Website<br/>GitHub Pages"]
  F --> API1["Older hosted API<br/>no longer used by the live site"]
  F --> D1["Worker + D1 copy<br/>nestq-api, used by the live site"]
  D1 --> SITE
  F --> FB["Bundled snapshot<br/>fallback in the browser"]
  FB --> SITE
```

Public data is downloaded by scripts, reviewed, and committed as a dated snapshot with a manifest (source URL, license, retrieval time, sha256). One pure `route()` in `backend/api.mjs` answers every `/api` request, whether it runs in the local Node server, the Cloudflare Worker or, as a fallback, the browser. Live weather, trains and bikes go straight from the browser to the public APIs and are never stored. Details: [docs/backend.md](docs/backend.md).

### AI path (merged, switched off)

```mermaid
flowchart LR
  B["Browser<br/>listing id + persona"] --> W["Worker<br/>POST /api/ai/review"]
  W --> G{"AI on, under caps<br/>and daily budget?"}
  G -- no --> R["Rule-written review<br/>with the reason"]
  G -- yes --> D["Facts from D1 only"]
  D --> C["Claude rewords the facts"]
  C --> K{"Every number in the facts?<br/>No advice, no safety claim?"}
  K -- yes --> A["Checked answer"]
  K -- no --> R
```

The browser cannot send facts; they are read from D1. A cut-off, refused or failed answer is never shown. With AI off, every request takes the "no" branch and the visitor reads the rule-written review. The code is on `demo-day` and the Worker is deployed with AI off, so the live site shows the rule-written review.

## The data

The listings are one month of rental ads (September 2026) from MAPC, the regional planning agency. They are dated ads, not current availability.

| Count | What it is |
| --- | --- |
| 2,492 | listings in the snapshot, in 24 Boston neighborhoods |
| 1,220 | shown after the quality rule (confirmed building, plausible rent, no duplicate) |
| 640 | of those in the five areas: Brighton 289, Allston 173, Fenway 116, Back Bay 31, Mission Hill 31 |
| 79,812 | residential buildings in the address lookup |
| 14,319 | building-code violation rows joined to 8,714 buildings (520 open, 13,799 closed) |
| 21 | manifest rows: 18 from public sources, 3 written by our own scripts |

Everything is joined on one key, the City parcel id. "HUD fair rent" is HUD's Small Area Fair Market Rent: a federal benchmark by ZIP code and bedroom count. It is not an asking rent.

<details>
<summary><strong>Sources, what each is used for, and licences</strong></summary>

| Source | What NestQ uses | Licence as recorded |
| --- | --- | --- |
| MAPC rental listings, Sept 2026 | The 2,492 ads: rent, bedrooms, point, parcel id | No public terms found |
| City of Boston Parcels 2025 and FY2026 Property Assessment | Building match, address, type, year built, owner of record | PDDL |
| City of Boston RentSmart (2021-12-30 to 2026-12-03) | Reports per building by type; no open/closed field | PDDL |
| City of Boston Building and Property Violations + SAM addresses | Open and closed building-code violations per building | PDDL |
| City of Boston Short-Term Rental Eligibility | Building flags | PDDL |
| Boston Police incident reports, 311, Open Space | Area police-report counts, noise reports, parks | PDDL |
| HUD FY2027 Small Area Fair Market Rents | Rent benchmark by ZIP | Not specified (U.S. Government work) |
| Census ACS 2020–2024 (via Census Reporter), TIGERweb ZCTAs | Area context, ZIP-to-area crosswalk | Not specified (Census public data) |
| MassDOT Road Inventory | Distance to major roads (quiet estimate) | Not specified |
| MassGIS Building Structures, City roofprints | Footprints and heights for the 3D map | Not stated on the service; PDDL |
| MBTA V3 | T stations; live trains and arrivals | MassDOT Developers License |
| OpenStreetMap (Nominatim, OSRM, OSM API), OpenFreeMap | Basemap, destinations, routed walk times, nearby places | ODbL |
| National Weather Service, Open-Meteo (fallback), Bluebikes GBFS | Live weather and bike docks, never stored | Public domain; CC BY 4.0; Bluebikes Data License |

Join methods and caveats: [docs/data-review.md](docs/data-review.md). Older source list: [docs/inventory.md](docs/inventory.md). Summaries: [docs/listing-summaries.md](docs/listing-summaries.md).

</details>

## Quick start

**You need** [Node.js 24](https://nodejs.org/) (see `.nvmrc`), npm and git. The repository is private: sign in to GitHub with an account that has access.

```bash
git clone https://github.com/VedantKejariwal/xc475Codebase.git
cd xc475Codebase
git checkout demo-day
npm ci
```

Then run the API and the website in two terminals:

```bash
npm run api   # terminal 1: read-only API on http://127.0.0.1:8787 (seeds a local SQLite file on first run)
npm run dev   # terminal 2: website on http://localhost:5173
```

Open http://localhost:5173. No API keys are needed. Stop either one with Ctrl+C.

**On Node 20** the local API does not start (it uses Node's built-in SQLite) and wrangler refuses to run (it needs 22.12 or newer). If your machine defaults to Node 20, prefix a command instead of reinstalling: `npx -y -p node@24 -c 'npm run api'`.

**No API running?** `npm run dev` on its own still works for every page after one `npm run build`: the build writes the reviewed data snapshot to `public/data/snapshot.json.gz`, and when `/api` does not answer, the browser runs the same API code over that file.

**Run the checks:**

```bash
npx playwright install chromium   # once
npm run verify                    # backend tests → lint → build → Playwright at 1440 and 390 px
```

<details>
<summary><strong>Run the Worker and D1 locally, and deploy</strong></summary>

No Cloudflare account is needed for the local copy.

```bash
npm run d1:local   # creates the tables and loads the facts into .wrangler/ (local only)
npm run cf:dev     # the Worker on http://127.0.0.1:8787 (use instead of `npm run api`)
curl http://127.0.0.1:8787/api/ai/status
```

Deploying is Ved's step, after `npm run verify`:

```bash
npm run deploy:pages                 # publishes the built site to the Pages repo (needs VITE_API_BASE_URL)
npm run d1:remote && npm run cf -- deploy   # reloads D1 and deploys the Worker
```

Settings are in [`.env.example`](.env.example) and [`.dev.vars.example`](.dev.vars.example). Secrets are never in the repo. Full steps: [docs/backend.md](docs/backend.md) → "Cloudflare Worker and D1".

</details>

## Project structure

```text
src/                 React + TypeScript app (App.tsx routes, HomeStory.tsx survey)
src/pages/           The v4 screens: Explore, Property, Compare, Decision, Shortlist, Neighborhoods, Landlords
src/components/      Map (CityMap, walk mode), PersonaPanel, evidence and UI components
src/data/            API client, bundled snapshots, persona store and the browser fallback
src/live/            Live feeds: weather, sun, MBTA, bike-share, shared poller
backend/             Pure API (api.mjs), local server, persona and summary rules, Worker entries, tests
backend/data/        Reviewed data snapshot and manifest.json
backend/d1/          D1 migrations
public/              Per-area evidence, building index, walk places, summaries (served as files)
public/case-study/   The design case study: one static page, served at /case-study/
scripts/             Data import/refresh, D1 loader, Pages publish and checks, capture-readme.mjs
tests/               Playwright journeys, v4 demo path, survey, persona panel, security, visual smoke + axe
docs/                Backend, data review, UI contract, design system, review lists, releases
prompts/             Task briefs for coding agents (00-START runs them in order)
changes/             Change log: CHANGES.md plus one detail file per task
```

## How we work

- `demo-day` is the working branch (cut from `mvp2` on December 6). `main` is the reviewed release. Never commit to `main` or `MVP1-Final`.
- One task = one branch (`feat/`, `fix/`, `docs/`, `chore/`, `test/`) = one draft PR into `demo-day`.
- `npm run verify` must pass before a PR is opened, and the PR says which checks ran.
- Keep every existing route, URL, screen and response field. Add, don't rename or remove.
- Only Ved merges, deploys and publishes.
- Each task for a coding agent is a self-contained brief in [`prompts/`](prompts/); its result is logged in [`changes/CHANGES.md`](changes/CHANGES.md).

Details, naming rules and merge policy: [CONTRIBUTING.md](CONTRIBUTING.md). Agent rules: [CLAUDE.md](CLAUDE.md). Release history: [docs/RELEASES.md](docs/RELEASES.md).

## Known limits

- **Dated ads, not availability.** Listings are from September 2026. Source links may have expired.
- **Back Bay** has listings, a guide and per-listing evidence, but no area records and no 3D building footprints. The map says "Data unavailable" there.
- **Building matches under review.** 179 shown listings match a parcel whose tax type is not housing (a repair garage, an office), and 38 parcels carry four or more ads each. The lists are in [`docs/review/`](docs/review/). Nothing was changed in the data.
- **Parked tests.** 122 Playwright runs written for the pre-v4 screens are skipped and listed with owners in PR #28.
- **Worker CPU.** On Cloudflare's free plan the old data routes use 0–69 ms of CPU when warm and 157–372 ms on a cold start, above the stated 10 ms. Cloudflare has not refused a request. This is tolerated, not guaranteed, so the site keeps its bundled-snapshot fallback.
- **Safety rank.** Provisional and under team review. Back Bay ranks 1/10 because visitors and shoplifting inflate a per-resident rate.
- **No transit times.** Walk and bike times are routed; train and bus times are not.
- **Condo year built 1999** is a placeholder on 132 of 217 shown condo buildings; the listing page still prints it.
- **CI** does not yet run on pull requests into `demo-day`; it runs on the branch push.

## What's next

1. Done December 7: the AI is on for the live site under its daily budget (`AI_DAILY_BUDGET_USD`, now 15). Kill switch and rollback: `docs/backend.md`.
2. Done December 7: the live site is at https://nestq.org and calls our own Worker.
3. Show the pre-written summaries on the live listing page (they need step 1).
4. Optional sign-in and a "delete my data" button.
5. Import Back Bay area records and footprints; resolve the two building-match review lists.
6. A data notice and a "delete my data" button before any activity is stored on a server.

## Team and credits

| Person | Role |
| --- | --- |
| Vedant (Ved) Kejariwal | Backend, integration, release |
| Siyu Yang | Design, frontend, design system |
| Dhruv Arora | Data, product research |

Built for **BU Spark! XC475, Fall 2026**. Design case study: [xc475-nestq-case-study.vercel.app](https://xc475-nestq-case-study.vercel.app) (also at [/case-study/](https://xc-475-final-front-end-design.vercel.app/case-study/) on the front-end showcase). Design docs: [docs/design/](docs/design/). Frontend data contract: [docs/frontend-ui-contract.md](docs/frontend-ui-contract.md).

**Data and map credits:** © [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors, tiles by [OpenFreeMap](https://openfreemap.org/); MassGIS (Bureau of Geographic Information); MBTA / MassDOT ("Data provided by MassDOT/MBTA"); National Weather Service; Open-Meteo (CC BY 4.0); Bluebikes; City of Boston (Analyze Boston, Planning Department GIS, Boston Police Department); MAPC; HUD USER; U.S. Census Bureau and Census Reporter. **Fonts:** DM Sans, IBM Plex Sans and IBM Plex Mono, each under the Open Font License (`public/fonts/LICENSE-*.txt`). Demo photos are street photos, not listing photos; they are credited in `src/data/photos.json`.
