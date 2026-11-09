# Ved — MVP2 backend, data and map plan

**Date:** 2026-11-08 · **Owner:** Ved · **Status:** proposal for team review, not a commitment
**Inputs:** Siyu's Design System V1 + Dashboard V2.1 frames (Figma page "MVP2-design"), Dhruv's isometric map mockups (iMessage, Nov 8), Ziba's forwarded City Council emails (team inbox), `astra` @ `43aafaeb` (cloned and inspected), team memory (Nov 2 release), web research on Boston data sources (Nov 8).

Legend used throughout: **Shipped** = in `astra` and live · **Tested** = covered by the Nov 2 suite · **Proposed** = this doc or a teammate's design · **Unknown** = not verified.

---

## 1. Where we are (shipped and tested)

- Live site serves `astra` app commit `896abdc`, 70 MAPC examples, snapshot 2026-11-02. Branch head `43aafaeb`. PR #8 open against `MVP1-Final`, self-reviewed only.
- One pure `route()` in `backend/api.mjs` serves both local Node and the Cloudflare Worker. Routes: `/api/health`, `/api/map`, `/api/neighborhoods`, `/api/neighborhoods/:id`, `/api/charts`, `/api/compare`, `/api/fit`, `/api/geocode`, `/api/distance`, `/api/properties/:id`, `/api/listings`, `/api/listings/:id`. GET only.
- Snapshot: 26 BPDA polygons, 66,974 RentSmart rows (allston 22,311 · brighton 27,267 · mission-hill 17,396 · **fenway 0**), 5,470 report-derived points, 90 MBTA stations. Listings: 70 homes (Allston 20, Brighton 20, Fenway 16, Mission Hill 14).
- Frontend calls only `/api/listings`, `/api/map` (unfiltered, every mount) and `/api/neighborhoods/:id` + `/api/charts` + `/api/compare`. `/api/fit`, `/api/geocode`, `/api/distance`, `/api/properties/:id` are shipped but **unused by the UI**.
- Tests: 10 backend tests, 25 Playwright specs × 2 viewports = 50 runs, lint/type/build, CI on `astra`. Not rerun for this doc.

### Problems found in the code this session (not yet fixed)
1. **Fenway has zero evidence rows.** `refresh-neighborhoods.mjs` assigns `neighborhoodId` from RentSmart's own `neighborhood` label, and RentSmart never labels rows "Fenway". The API then returns `count: 0` with `coverage: "Source records available"`, which the UI renders as a real zero. Fix: spatial-join reports to planning polygons (the `properties` array already does this) or mark Fenway's evidence as `data_unavailable`.
2. **No status enum.** Coverage is prose strings plus `count: null`. Siyu's four empty states (No records found / Data unavailable / Not verified / Coming later) can't be mapped reliably from that.
3. **Record explorer has no API.** The V2.1 "Public record explorer" (date, category, owner, repair status, source) exists only in bundled `landlord-snapshot.json` (72 examples, Oct 14). Backend `reports` drop `description`, `owner`, `status`; the Worker build also strips `address`, `parcelId`, coordinates.
4. **`/api/map` is fetched unfiltered** on every Explore/Property/Neighborhoods mount (all 5,470 points + 90 stations + 26 polygons). `neighborhood=`/`bbox=` params exist; the client just doesn't use them.
5. **Three different neighborhood sets** in the frontend: `areaProfiles` (Allston/Brookline/Fenway/Brighton), compare list (Allston/Brighton/Fenway/Mission Hill), `lab.areas` (Allston/Brighton/Mission Hill/Dorchester).
6. Worker CORS is hard-coded to `https://vedantkejariwal.github.io`; fine for now, note it before any domain change.
7. `HousingMap.tsx` + `MapArtwork.tsx` (4,837 lines) are dead code.

---

## 2. What the design asks of the backend (V2.1 → API)

Siyu's rule: presentation changes only; data behavior stays unless a bug is approved. So the backend work is **make the API say clearly what it knows, doesn't know, and why**, plus feed three cards.

| V2.1 card / panel | Feeds it today | Gap (Proposed fix) |
|---|---|---|
| Rental market (range) | `/api/listings?neighborhood=` → client computes | No aggregates; sample is ≤4 per bedroom bucket, not a market. **Add** `/api/listings/summary?neighborhood=` returning min/median/max per beds, n, period, plus HUD SAFMR benchmark for the ZIPs in the area. |
| Commute to campus | `/api/distance` straight-line only | No campus constants, no minutes. **Add** `destinations.json` (BU, NEU, Longwood, Downtown, Harvard/MIT) and keep `travelMinutes: null` until routing exists. Phase 2: OTP2/Valhalla isochrones computed offline into the snapshot. |
| Transit access | `/api/neighborhoods/:id.amenities` (stations) | No nearest-station distance, no lines/headways. **Add** server-side nearest 3 stations with km; lines from GTFS later. |
| Map | `/api/map` | Use `neighborhood=`/`bbox=`; add building footprints (see §4). |
| Evidence snapshot (verification status / key finding / source) | `evidence.coverage`, `count`, `period`, `sources[]`, `unknowns[]` | No enum, no finding text. **Add** `status: "records_found" \| "no_records_found" \| "data_unavailable" \| "not_verified" \| "coming_later"` on every data block, plus `asOf` and `source`. Key finding stays client-side template text from counts. |
| Public evidence overview | `/api/charts` → `count`, `period.latest` | Expose `importStats`, properties count, "latest month partial" flag. |
| Monthly trend | `/api/charts.monthly` | Sparse months omitted — densify server-side; add `partialLatestMonth: true`. |
| Category breakdown | `/api/charts.types` | Sort by value; no open/closed (RentSmart lacks status). |
| Record explorer | **Nothing** | **Add** `/api/reports?neighborhood=&from=&to=&type=&q=&limit=&offset=` over the 66,974 rows with `address`, `parcelId`, `type`, `date`, source link; `owner` only where the FY2026 assessment join is verified; `repairStatus: "not_provided"` always. Worker build must stop stripping fields, or publish a separate paged reports bundle. |
| Rental distribution | listings sample | Mark `coming_later` until MAPC terms allow the 458 eligible rows (see §3). |
| Neighborhood comparison | `/api/compare` | Counts only; add rent summary + transit + status per cell; keep the "raw counts don't rank" warning. |

**One aggregate endpoint** (`/api/neighborhoods/:id/evaluation`) that composes the above would cut the page from 4–5 requests to one and give the frontend a single `status` per card. Recommended as the first backend task.

---

## 3. Data: what Ziba's emails say, and what else exists

### From the forwarded emails (read Nov 8)
The threads are Spark!'s 2023 Bad Landlords collaboration with Councilor Breadon's office (Wayne Yeh, Policy Director) plus 2024 University Accountability material. Facts worth building on:

- **Docket #0625 "Scofflaw Property Owner List"** (2023, Breadon). Criteria: active enforcement proceedings; ≥6 code violations in 12 months across an owner's units; or a Problem Property designation. Status then: proposed. Web research (Nov 8) found a **"Worst Landlords" list ordinance introduced Oct 2026** (Breadon, Worrell), referred to committee. *Unknown whether this is #0625 re-filed or new — verify on Legistar before citing.* Neither is law; the handoff's instruction to treat it as a proposal stands.
- **Join keys**: Violations → `sam_id` (SAM address). SAM `PARCEL` = Assessing `PID` = Parcels `MAP_PAR_ID`. Condo units have their own PID under a `CM_ID` (condo main). **Violations are address-level, never unit-level** — a violation can't be pinned to a unit or its owner. This is exactly why NestQ shows "unit responsibility not established".
- Violation `code` prefixes: `CMR410`/`CRM410` sanitary, `780` building, `527` fire. `status` Open/Closed is unreliable (open cases back to 2009).
- Owner-of-record strings are inconsistent; the City records one owner even when several hold interests. Grouping by owner is unsafe; group by address.
- Problem Properties Task Force list is **not** on Analyze Boston. Housing Court cases are search-only on masscourts.org (Eastern Housing Court, plaintiff "City of Boston"/"Inspectional Services").
- **University Accountability Ordinance (CBC §10-10)**: ~30 institutions submit off-campus student addresses yearly to the City Clerk; MOH publishes "Student Housing Trends". The inbox holds 28 institution spreadsheets (2022–23) and the 2021–22 statistics. **These are address-level student residence files. Use only as neighborhood/ZIP counts; never load raw addresses into the repo or snapshot.** The Oct 2025 amendment moved the reporting deadline to Nov 1.
- Other dashboards Wayne listed (311, CityScore, Shots Fired, Air Quality, Vision Zero) are reference UX, not data feeds.
- The remaining four forwards are logistics: MVP2 presentations, Demo Day prep, Demo Day (hybrid, 665 Comm Ave), Nov 12 Kenmore innovation breakfast. Dates live in the `.ics` on your BU calendar; not visible from the project mailbox.

### Current sources (shipped)
Boston planning boundaries · RentSmart · MBTA stations · MAPC Sept 2026 export · OSM tiles. Bundled-only (Oct 13/14): BPV, assessments (~10 parcels), 311 top-5, 2023 HUD SAFMR, Spark 2023 CSVs, student housing 2023.

### Sources to add — ranked for a 2–4 week window (Proposed)
Verification marks from the research: **V** primary page read · **P** partial · **U** unverified.

| # | Source | Why first | Join | Terms | Where it shows up |
|---|---|---|---|---|---|
| 1 | **Short-Term Rental Eligibility** (Analyze Boston, nightly) **V** | One address+unit table with owner-occupied, units in building, open violation count, violations last 6 months, Problem Property / Problem Property Owner flags | address, unit, land-use | "License not specified" — confirm | Listing card badges: "Building record: found", "Owner-occupied: yes/no", "Open violations: n (as of date)" |
| 2 | **HUD FY2027 SAFMR by ZIP** (effective Oct 1 2026) **V** + **BHA 2026 payment standards** **V** | Annual static; immediate "is this rent typical for this ZIP" benchmark | ZIP | Public domain / public PDF | Rental market card: listing vs SAFMR |
| 3 | **Census ACS 2020–2024 5-year, tract** (released Jan 29 2026) **V** | Median gross rent, rent burden, tenure, commute mode, enrollment share | tract → area-weighted to planning district | Public domain | Neighborhood context; "student share" |
| 4 | **MBTA V3 API + GTFS** **V** | License allows redistribution with MassDOT attribution; 1,000 req/min with key; `If-Modified-Since` honored | stop id, lat/lon | MassDOT Developers License (attribution, no logos) | Transit card: lines at nearest stops; later OTP2 commute minutes |
| 5 | **Zillow ZORI (ZIP)** **V** | Monthly CSV; trend sparkline | ZIP | Attribution required; redistribution unclear | Rental market trend |
| 6 | **OSM Overpass → own amenity mirror** **U** | Avoids Walk Score's 5k/day cap and caching terms | lat/lon | ODbL attribution | Street-level map, "nearby" chips |
| 7 | **BPD crime incidents + Shots Fired** (aggregated, per-capita, 12-mo trend only) **V** | Easy data, hard ethics | lat/lon, district | PDDL / not specified | Neighborhood context only; never on listing cards; no "safety score" |
| 8 | **Student Housing Trends 2023 tables** (ZIP + neighborhood) **V** | Hand-key two tables; 41,123 students off-campus in Boston; 61% in 02115/02215/02134/02120/02135 | ZIP, BPDA neighborhood | Public report | "Where students actually live" context |

Also noted: MassGIS building footprints (Boston polygons supplied by the City) for the map; Analyze Boston ArcGIS REST (`gis.boston.gov/arcgis/rest`, `f=geojson`, max 2,000 records) is the better path for spatial layers than CKAN.

**Blocked or deferred:** MAPC listing-level data — **no public terms found**; aggregator repo says "research purposes only", no LICENSE. Keep listing cards as "dated examples", publish aggregates only, and ask MAPC Data Services for written terms before the 458 eligible rows go live. Walk Score (terms). 311 (mid-migration to Creatio, schema will change through early 2027 — ingest only the pre-Oct-2025 yearly CSVs for history). Eviction Lab (permission needed). SoC corporations / masslandrecords (no API).

**Policy facts to surface in copy (verified):** Since Aug 1 2025, whoever hires the broker pays the fee; tenants pay only under their own written agreement. Rental registration is annual (Jan 2–Jun 30), with a fee/fine increase ordinance introduced Apr/May 2026 (status unknown).

---

## 4. The map (Dhruv's isometric vision)

### What the mockups ask for
Two levels, both labeled "stylized · not to scale · sample listings".
- **Neighborhood overview (Fenway):** isometric blocks, sub-areas (West Fens, East Fens, Kenmore, The Fens, Fenway Park), 2 T stops, six price pins with the selected one in dark brown, header "You picked Fenway · 6 homes · 2 T stops · From $2,150", legend, +/−, hint "Tap + or West Fens to drop to street level".
- **Street view (West Fens):** named streets, individual rowhouses, pins "2 BD · Peterborough", listing card with price, beds/baths, "[MIN] walk to Fenway T", badges "Heating: needs verification" / "Building record: found", "NestQ AI review · Living here in January" + one question, Add to shortlist / Compare.

The mockup implies data we don't have: baths, heating, walk minutes, building match, live AI. With §2's status enum those render as *Not verified / Data unavailable / Scripted* — the design already anticipates that.

### Three ways to build it

| | A. Hand-illustrated scenes | **B. MapLibre 2.5D from real geometry (recommended)** | C. Custom isometric renderer |
|---|---|---|---|
| What | Static art per area × level; pins via fitted lat/lon→image transform | Swap Leaflet → MapLibre GL; tilted camera; flat warm style; extruded footprints; parks/water from OSM; our labels/pins on top | Canvas, true parallel projection from footprints |
| Looks like mockup | Closest | Close (perspective, not true iso) | Closest geometry-true |
| Pin accuracy | Approximate | Exact | Exact |
| Effort, 4 pilot areas | 8 illustrations (design time) + ~3 dev days | ~6–9 dev days | 3+ weeks, no pan/zoom/touch for free |
| New neighborhoods | New art each time | Automatic | Automatic |
| New services | None | None (OpenFreeMap keyless tiles, or a Boston PMTiles file on Pages) | None |
| Main risk | Art bottleneck | Engine swap touches `GeographyMap.tsx` + 50 checks; WebGL on old phones | Schedule |

**Recommendation: B, with A's assets as sprites.** Real geometry gives blocks, parks, river and ballpark for free and keeps pins honest; Siyu's illustrated landmarks (ballpark, T roundels, trees) sit on top. Level 1 vs Level 2 is a camera + layer-visibility change, not two artworks. "Not to scale" becomes "Stylized · real geometry · sample listings".

### Map data
| Layer | Source | Notes |
|---|---|---|
| Buildings | MassGIS Building Structures (2-D; Boston polygons from the City); LiDAR heights (2002) where useful | Clip to 4 pilot areas into the snapshot; extrude by height or stories heuristic |
| Streets/parks/water | OpenFreeMap vector tiles (keyless, "as-is") **or** Boston-only PMTiles extract hosted on Pages (range requests supported) | PMTiles removes the runtime third party |
| Sub-area labels | Hand-curated points per pilot area | **Not official** — label as informal |
| T stops / pins | Already in snapshot / `/api/listings` | — |
| Landmark sprites | Siyu | Anchored by lat/lon |

### Schedule (Ved, 2–4 weeks)
- **Week 1 — swap engine, keep behavior.** MapLibre behind existing `GeographyMap` props, warm flat style, polygon highlight, pins↔cards sync, camera retention, touch/keyboard, API fallback, `?map=v2` flag. Update Playwright map checks. *Exit: all 50 checks green on both engines.*
- **Week 2 — two levels.** Footprint source + fill-extrusion; parks/water; Level 1 camera (pitch ~55°, bearing ~−30°, z≈14.5; area labels, "From $X" chips, T) → Level 2 (z≈17; street labels; bed/street pins). Header card, legend. *Exit: Fenway and Allston at both levels on phone.*
- **Week 3 — polish + evidence card.** Sprites, "Tap + or [area]" hint, listing card wired to status fields, scripted review labeled scripted, reduced-motion, empty/error states. *Exit: Siyu visual review vs V2.1; Dhruv checks pin accuracy.*
- **Week 4 — buffer, release.** Remove flag, `npm run verify`, release per `docs/backend.md`, docs. If Week 2 slips, ship Level 1 only.

Decisions before Week 1: Leaflet→MapLibre (BSD, keyless, ~200 KB gz more) OK with team? OpenFreeMap vs PMTiles? Who curates sub-area names?

---

## 5. Proposed MVP2 slice and owners

Take one student from campus + budget → neighborhood → map selection → dated listing → one useful question before a tour. Test on mobile and with the API down.

- **Ved:** §2 status enum + `/api/neighborhoods/:id/evaluation`; Fenway spatial-join fix; `/api/reports`; map Weeks 1–4; add sources #1, #2, #4 to the import pipeline with reviewed snapshots.
- **Dhruv:** ZIP↔planning-district crosswalk; ACS tract weighting (#3); Student Housing Trends tables (#8); trace 3–4 metrics source→chart; MAPC terms request.
- **Siyu:** V2.1 tokens into a CSS variable layer; evidence card and badge states; landmark sprites; neighborhood "personality" without neighborhood-specific palettes (her doc says those are not approved).
- **Team:** renter validation; PR #8 review; decide MapLibre and sub-area naming; confirm MVP2/Demo Day dates from Blackboard.

## 6. Open questions / unknown
- MVP2 presentation and Demo Day dates (invites on BU calendar only).
- Whether the Oct 2026 "Worst Landlords" ordinance is Docket #0625 re-filed.
- MAPC terms for listing-level use.
- Short-Term Rental Eligibility license (page says not specified).
- Whether a 2024/2025 Student Housing Trends edition exists.
- Fenway RentSmart gap cause — label mismatch is the likely explanation, inferred from the import script, not confirmed against the raw feed.

## Sources
- Repo: `backend/api.mjs`, `backend/worker.mjs`, `scripts/build-api-worker.mjs`, `scripts/refresh-neighborhoods.mjs`, `scripts/import-listings.mjs`, `src/components/GeographyMap.tsx`, `src/App.tsx`, `tests/*.spec.ts`, `docs/backend.md` (astra @ 43aafaeb)
- Figma: [V2.1 Default](https://www.figma.com/design/8or8MacZe9zexbX5asF8x1/XC475-Design-Workspace?node-id=481-159) · [V2.1 Expanded](https://www.figma.com/design/8or8MacZe9zexbX5asF8x1/XC475-Design-Workspace?node-id=481-242) · [MVP2-design page](https://www.figma.com/design/8or8MacZe9zexbX5asF8x1/XC475-Design-Workspace?node-id=119-159)
- Emails (team inbox, forwarded Nov 8): "Bad Landlords", "Bad Landlords Site – other key information", "University Accountability Ordinance", "University Accountability Reports"
- [Docket #0625 on Legistar](https://boston.legistar.com/LegislationDetail.aspx?ID=6073254&GUID=1A80328A-1AA4-4528-A5B5-46E1C06ECFB7) · [CBC §10-10](https://codelibrary.amlegal.com/codes/boston/latest/boston_ma/0-0-0-10552)
- [Short-Term Rental Eligibility](https://data.boston.gov/dataset/short-term-rental-eligibility) · [Property Assessment](https://data.boston.gov/dataset/property-assessment) · [311](https://data.boston.gov/dataset/311-service-requests) · [311 modernization](https://boston.gov/departments/boston-digital-service/311-technology-modernization-project) · [Crime incidents](https://data.boston.gov/dataset/crime-incident-reports-august-2015-to-date-source-new-system) · [Shots Fired](https://data.boston.gov/dataset/shots-fired) · [Analyze Boston PDDL](https://content.boston.gov/node/26226)
- [HUD FY2027 FMR summary](https://www.padmission.com/resources/fy2027-fmr-changes) · [BHA 2026 payment standards](https://www.bostonhousing.org/BHA/media/Documents/Leased%20Housing/SAFMRs/2026-Payment-Standards-All-BR.pdf) · [Zillow research data](https://www.zillow.com/research/data/) · [ACS 2020–2024 release](https://www.census.gov/newsroom/press-releases/2026/embargo-acs-5-year-estimates.html)
- [MBTA V3 best practices](https://mbta.com/developers/v3-api/best-practices) · [MassDOT developers license](https://www.mass.gov/doc/developers-license-agreement-11132009/download) · [Bluebikes system data](https://blog.bluebikes.com/system-data)
- [Student Housing Trends 2023](https://boston.gov/sites/default/files/file/2024/06/Boston%20Student%20Housing%20Report_Final.pdf) · [UAO Oct 2025 amendment](https://www.boston.gov/node/16484921)
- [Broker fee FAQ (mass.gov)](https://www.mass.gov/info-details/frequently-asked-questions-about-residential-rental-brokers-fees) · [Rental registration](https://www.boston.gov/index%2Ephp/departments/inspectional-services/how-register-rental-property) · [Fee/fine ordinance (NBC, May 2026)](https://www.nbcboston.com/news/politics/boston-city-council-proposal-would-raise-fees-and-fines-for-landlords/3942942/) · [Worst Landlords list (Oct 2026)](https://caughtinsouthie.com/news-politics/listen-up-slumlords-city-council-introduces-worst-landlords-database/) · [Problem properties (Globe, Nov 2026)](https://www.bostonglobe.com/2026/11/02/metro/boston-problem-properties/)
- [MAPC rental-listing-aggregator](https://github.com/MAPC/rental-listing-aggregator) · [OpenFreeMap](https://openfreemap.org) · [Protomaps PMTiles](https://docs.protomaps.com/guide/getting-started) · [MassGIS building structures (via ArcGIS)](https://services1.arcgis.com/9lDFdeC4JIBgML6L/ArcGIS/rest/services/Middlesex_Turnpike_Environmental_Map/FeatureServer/31)
