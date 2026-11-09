# Data and email review — October 13, 2026

## What the four emails say

All are August 11, 2023 messages in the same project thread; quoted history goes back to June 2023.

- **No suffix:** Ian asked ISD about adding unit/parcel identifiers. Wayne's quoted reply distinguishes owner of record from everyone with an ownership interest.
- **(1):** Ian explains the condo problem: an address/SAM-linked violation cannot automatically identify the unit or owner at fault. Show that uncertainty.
- **(2) and (3):** Wayne explains PID (parcel/subparcel), CM_ID (condo main) and GIS_ID. Assessment helps distinguish condos, but it does not repair a missing violation-to-unit join. These newest contributions are duplicates.
- Earlier history: start by neighborhood; show a dated fixed snapshot; the historical project was intended to demonstrate a dashboard the City could publish authoritatively.

The emails discuss a **proposed 2023 ordinance**, not proof of an enacted rule or official current blacklist. Do not classify a landlord from a count alone. Raw email headers, contact details and quoted correspondence are not bundled in the app or uploaded to team Drive.

## Repositories checked

| Source                                | Useful here                                                             | Limit                                                                                                                   |
| ------------------------------------- | ----------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| ds-bad-landlords-data-pipeline        | SAM → parcel → recorded owner workflow; documented court/ownership gaps | Historic SAM snapshot; narrow code filters and owner-occupied assumptions need review. No code copied.                  |
| se-bad-landlords                      | Existing UI/data model and joined CSV                                   | CSV joins lack current ownership proof and usable event dates; not a landlord ranking.                                  |
| ds-councilor-breadon-bad-landlords2   | Historic violation-by-neighborhood CSV and 2023 HUD ZIP rent references | Neighborhood joins may disagree with address fields. Rent references are voucher benchmarks, not asking rents.          |
| ds-councilor-louijeune-small-landlord | Affordable-housing/parcel/census research                               | Different project; small-owner or affordable status does not imply bad management. No voter/demographic ranking reused. |

## Demo changes delivered

1. Add a smaller/default map and adjustable evidence sidebar with keyboard controls.
2. Add Allston, Fenway, Brookline demo palettes/lifestyle labels, explicitly illustrative.
3. Add real dated snapshot charts and a separate landlord/property-evidence page.
4. Keep fictional homes separate from official public-record examples; mark unmatched owners/units.
5. Show per-source dates, records versus cases, and no complaint/violation double-counting.

## Live source notes

Boston CKAN API works even though web-page reads returned 403. RentSmart combines ISD and 311; do not sum it with the raw feeds. The 311 portal documents a new/legacy-system transition. Assessment owner and bedroom fields may describe a whole parcel, not a rental unit. MAPC/Reddit are research references until access and matching are checked; no scraped allegations become verdicts.

Next: review the example questions with mentors; confirm a permitted listing feed and unit-level matching before linking real records to homes. Branch only: mvp1Demo; main stays untouched.

## Data used in the app

Captured **October 13, 2026**. Source dates and scope appear beside each chart.

| Source                                                                                                                                                                                     | Extract used                                                                                             | What the user can do                                                     |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------ |
| [Spark historical CSV](https://github.com/BU-Spark/ds-councilor-breadon-bad-landlords2/blob/cd2b8b1b24137d3e7eb0129911973a5d4ad7db96/spring23-team-4/data/BUILDING_WITH_NEIGHBORHOODS.csv) | 8,636 rows → 7,048 signatures; 1,588 duplicates removed. Dates 2014-10-08–2023-02-22.                    | Compare raw area counts/source statuses; never a quality or risk score.  |
| [Boston building/property violations](https://data.boston.gov/dataset/building-and-property-violations1/resource/800a2663-1d6a-46e7-9356-bedb70f5332c)                                     | 17,470 rows → 17,451 signatures; Closed 16,787 / Open 664. Dates 2009-12-01–2026-10-09; one missing.     | See feed status, with unknown current repair status.                     |
| [RentSmart](https://data.boston.gov/dataset/rentsmart)                                                                                                                                     | Allston/Brighton type aggregates and latest six examples per area. Resource dates 2021-11-08–2026-10-13. | Search dated address/owner examples and prepare questions.               |
| [FY2026 assessment](https://data.boston.gov/dataset/property-assessment)                                                                                                                   | Ten exact parcel rows covering the twelve reports.                                                       | See name agreement and condo/parcel scope; responsibility still unknown. |
| [311](https://data.boston.gov/dataset/311-service-requests)                                                                                                                                | New system resource 254adca6-64ab-4c5c-9fc0-a6da622be185; top five area topics, all dates.               | Understand service-request mix, not landlord violations.                 |
| [Spark HUD rent CSV](https://github.com/BU-Spark/ds-councilor-breadon-bad-landlords2/blob/cd2b8b1b24137d3e7eb0129911973a5d4ad7db96/spring23-team-1/data/rent_prices.csv)                   | Four ZIPs; 2023 two-bedroom Small Area Fair Market Rents, effective 2022-10-01.                          | Inspect historical voucher benchmarks, not current asking rents.         |

Example area counts in the historic file: Allston 232 records/126 cases; Brighton 184/111; Fenway–Kenmore 149/84. Neighborhood labels came from that source and were not independently re-geocoded. Brookline is outside Boston; missing coverage means unknown.

## Access and repeatability

npm run refresh:data reads pinned public Spark CSVs and Boston CKAN APIs, computes aggregates, and writes src/data/evidence-snapshot.json. Browser charts read the committed snapshot; no API key needed. Add pagination if the BPV resource grows beyond the current complete 20,000-row request. Source record links and fetch time are retained.

- Spark refs: pipeline 49aab8f; software 0489abf; Breadon cd2b8b1; small-landlord 6aa74f3. No external pipeline code executed/copied.
- The software CSV's 26,704 joined rows / 23,262 case-code pairs lack usable event dates; audit counts only, no owner ranking.
- The small-landlord repository is related parcel/affordability research, not a bad-landlord feed. Voter/demographic data was not reused.
- [MAPC](https://staging.rental-listings.mapc.org/data) needs verified export/access; no listing data imported.
- [Reddit thread](https://www.reddit.com/r/bostonhousing/comments/1ri5nwu/i_want_to_hear_your_bad_landlord_experiences/) is anecdotal research; no accusations or usernames imported.
- RentSmart overlaps ISD/311. Counts across feeds are never added together.
- Raw emails and private contacts remain outside the shared repo/Drive; only the summary above is shared.

Production next: verify data permissions/licenses, unit/address joins, source refresh timing and a lawful live-listing feed. Current app remains a frontend demo.

## Review — November 9, 2026: Fenway fix and three new sources

### Fenway evidence (bug fix)

RentSmart has no "Fenway" label; its central-Boston rows are labelled "Boston". The refresh script now downloads that label too and assigns each row to a planning polygon by its coordinates, keeping the RentSmart label as `sourceNeighborhood`.

| area | before (2026-11-02 import) | after (2026-11-09 import) | change |
|---|---|---|---|
| Allston | 22,311 | 22,439 | +0.6% |
| Brighton | 27,267 | 27,422 | +0.6% |
| Fenway | 0 | 10,192 | new (all from the "Boston" label) |
| Mission Hill | 17,396 | 16,260 | −6.5% |
| Roxbury (outside coverage) | 0 | 2,691 | rows RentSmart labels "Mission Hill" whose points fall in the Roxbury planning polygon |

Label → polygon movements: Allston→Brighton 177, Brighton→Allston 21, Boston→Mission Hill 1,539, Boston→Allston 280. Unassigned rows: 0 (every row had coordinates). 61,534 "Boston" rows outside the pilot polygons were dropped and counted in `importStats.outsideCoverage`. Report-derived addresses: 5,470 → 6,095 (Fenway 514). Mission Hill's −6.5% is over the ~5% movement the brief allowed; it is a label-versus-boundary difference (the City's RentSmart label is broader than the planning polygon), the rows are retained under `roxbury`, and it is flagged in the PR rather than masked.

### HUD FY2027 Small Area Fair Market Rents

- What: HUD's ZIP-level voucher payment standards for 0–4 bedrooms, effective October 1, 2026, Boston-Cambridge-Quincy HMFA (code METRO14460MM1120), 259 ZIPs. Source: huduser.gov FY27_safmrs.xlsx (public download; the HUD API needs a token we do not have). License: not specified on the page; U.S. federal data.
- Join key: ZIP → planning area through `backend/data/zip-areas.json`, built from Census TIGERweb 2020 ZCTA polygons by grid-sampling each pilot polygon at ~40 m and counting the share of points in each ZCTA (Allston 02134 75%, 02163 12%, 02215 9%, 02135 4%; Brighton 02135 88%, 02467 10%, 02134 2%; Fenway 02215 69%, 02115 31%; Mission Hill 02120 73%, 02115 20%, 02130 7%). Shares under 1% dropped.
- Caveats: a SAFMR is a voucher benchmark, not an asking rent or market median. ZIP overlap is approximate. Shown as `rentalMarket.benchmark` with `benchmarkStatus`.

### City of Boston Short-Term Rental Eligibility

- What: the City's address list with registration, eligibility, problem-property, open-violation and owner-occupancy flags. 399,206 rows citywide, updated nightly (observed 2026-11-06). License recorded verbatim from the CKAN metadata: "Open Data Commons Public Domain Dedication and License (PDDL)". The brief expected "License not specified"; the live metadata says PDDL, so the UI attribution reads "Source: City of Boston, Open Data Commons Public Domain Dedication and License (PDDL)".
- Join key: exact normalized street address (lower-case, punctuation removed) against the 6,095 report-derived pilot addresses in the snapshot; unit rows that extend a matched street are kept (27,448 rows). MAPC listings carry no street address, so no listing is joined and `/api/listings/:id` returns `building.status: not_verified`.
- Caveats: the resource has no ZIP, coordinates or land-use column (the brief's "land use" field does not exist). Kept rows are not every pilot-area building. A problem-property or violation flag is the City's designation; it is not a repair status and an owner-of-record is not responsibility.

### Census ACS 2020–2024 5-year (planned; `coming_later`)

- What: tract tables B25064 (median gross rent), B25070 (rent as % of income), B25003 (tenure), B08301 (commute mode), B14007 (school enrollment), area-weighted to planning areas with the same grid method; `overlap` = household-weighted share of contributing tracts inside the area; under 60% → `not_verified`.
- Status: api.census.gov now redirects keyless requests to a "Missing Key" page, so no data was imported. `scripts/import-acs.mjs`, a synthetic fixture (`backend/fixtures/acs`, not real estimates) with a test, and `.github/workflows/refresh-acs.yml` (reads the `CENSUS_API_KEY` secret) are ready. Medians will be renter-household-weighted means of tract medians, labelled as such.

### Commute destinations

Seven destinations (BU Charles River, BU Medical/Boston Medical Center, Northeastern, Longwood Medical Area Green Line stop, Downtown Crossing, Harvard Square, MIT) resolved through OpenStreetMap's Nominatim with their OSM object ids kept as citations (ODbL). Points are campus/area representatives. Distances are straight-line from the planning-area centroid; routed travel time stays null.

Not imported, as instructed: MAPC listing rows beyond the current 70, 311 (mid-migration), crime, and any student address spreadsheets.

## Review — November 9, 2026: city map v2 footprints and labels

- **MassGIS Building Structures (2-D).** Roofprint polygons for Massachusetts, retrieved 2026-11-09 from the MassGIS hosted ArcGIS FeatureServer (`services1.arcgis.com/hGdibHYSPO59RG1h/.../Building_Structures/FeatureServer/0`). 29,617 features in the pilot bounding box; 11,520 kept after clipping to the four pilot planning polygons and dropping footprints under 20 m². License: not stated on the service; MassGIS publishes its data for public use (documentation: mass.gov "MassGIS Data: Building Structures (2-D)"). Attribution shown on the map. Per-file sha256 in `backend/data/footprints/manifest.json`.
- **Heights are not data.** The source has no height or storey field. Every block is drawn at 10 m (`heightSource: "default"`); the source strip under the map says so. Do not read the skyline as building size.
- **Sub-area labels are informal.** `src/data/subAreas.ts` lists everyday names (West Fens, Oak Square, Brigham Circle…) with hand-placed points for label placement only. They are not official boundaries and carry no statistics.
- **Basemap.** OpenFreeMap vector tiles (OpenMapTiles schema, OpenStreetMap data, ODbL) with NestQ's own style layers; no OpenFreeMap visual style is reused. Road labels use Noto Sans because that is the only font family its glyph server hosts.
- **Placeholder icons.** `public/map/ballpark.svg`, `t.svg`, `tree.svg` are drawn for NestQ; the "T" is a plain circle with a letter, not the MBTA logo. Siyu may replace them.
- **Walk mode roads.** Street centrelines and names come from the OpenFreeMap `transportation` / `transportation_name` tile layers (OpenStreetMap data, ODbL) already loaded for the basemap; nothing is fetched or inferred beyond snapping to the nearest line. Walls are flat colours by design (no textures, windows or doors).
- **Street View links.** Listing cards (and the walk-mode HUD) link to Google Street View at the listing's source point (new tab, no key, nothing embedded). Sample homes have no link because their pins are illustrative.
