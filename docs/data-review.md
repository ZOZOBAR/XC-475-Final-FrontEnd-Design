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

## Review — November 9, 2026: building heights, amenities and live layers (brief 04)

### Building heights

- **City of Boston Planning, "Boston Buildings with Roof Breaks".** Service `https://gis.bostonplans.org/hosting/rest/services/Boston_Building_Roofprints/FeatureServer/15`, field `Bld_Height_Ft` (alias `Build_Height_Feet`); in 25 sampled rows it equals `Roof_Elev_Ft − Gnd_Elev_Ft`. Dataset page: `https://data.boston.gov/dataset/boston-buildings-with-roof-breaks`. License as published: "Open Data Commons Public Domain Dedication and License (PDDL)." Credits as published: "City of Boston Planning Department GIS, Infotech Enterprises, CyberCity3D, Nearmap." Retrieved 2026-11-09T20:26:59Z; the layer's latest edit is 2026-11-08; there is no per-feature survey date, so `observedAt` is null. The publisher describes the layer as photogrammetry from 2011 orthoimagery updated from 3D models and Nearmap elevation data (2025); only the Analyze Boston page mentions LiDAR. It is therefore labelled `boston-roofprints`, not `lidar`. The linked data dictionary sheet returned HTTP 401, so the field meaning rests on the alias, the item description and the sampled arithmetic.
- **OpenStreetMap via Overpass** (`https://overpass-api.de/api/interpreter`), ODbL 1.0, "© OpenStreetMap contributors", OSM base timestamp 2026-11-09T20:27:22Z: `height` tag if it parses, else `building:levels` × 3.2 m. Used only where the City layer has no polygon.
- **Join.** The largest source polygon whose centroid lies inside the MassGIS footprint; failing that, the largest source polygon containing the footprint's centroid (an interior point is used for courtyard and L-shaped buildings). Heights are copied, never averaged. A tower on a podium therefore takes the height of whichever roof part is larger, not the maximum.
- **Result.** 11,520 footprints: 97.7% City roofprints, 0.3% OSM levels, 2.0% default 10 m (Allston 2.0%, Brighton 1.7%, Fenway 3.9%, Mission Hill 2.2% default). Measured heights: min 0.1, median 10.4, max 128.9 m. Discarded as implausible (≤ 0 or > 300 m): 164 of 15,837 City roof parts and 2 of 5,052 OSM buildings. 268 footprints carry a published height under 2.5 m (the source has values like 0.42 ft); they are drawn as published, not clamped. Decide whether to treat those as defaults.
- **What the map says.** The strip under the map reads "Heights: City of Boston roofprints / OSM levels / default (n% default)" for the area on screen, and the building panel names the source for the clicked building. The 10 m default is a drawing placeholder, not data.

### Amenities (grocery and café sprites)

OpenStreetMap `shop=supermarket|convenience` and `amenity=cafe` (nodes, and ways by their centre) from the same Overpass request, clipped to the pilot polygons: Allston 47, Brighton 37, Fenway 39, Mission Hill 8. ODbL 1.0, attribution "© OpenStreetMap contributors" (linked under the map). Names are shown as published in OSM from zoom 17. OSM coverage of shops is uneven; an empty block is not evidence that nothing is there. The basket and mortarboard markers are plain outlines drawn for NestQ, with no brand or university marks.

### Sub-area character text

Brief 04 asked for a one-line character text on each sub-area pill. No reviewed, sourced text exists for these informal areas, so none was written; `SubArea.character` is an optional field that renders when the team supplies reviewed copy.

### Live layers

All live calls go from the visitor's browser straight to the public API. No key or secret exists, nothing is proxied, and nothing live is written to the snapshot, SQLite or the Worker. Each item on the strip names its source and time, and degrades alone to "Data unavailable" when its feed fails or returns something that is not the expected shape (each feed is checked field by field in `src/live/`; see [security-review.md](security-review.md) F6).

| Layer | Host and endpoint | Poll | Terms | Notes |
|---|---|---|---|---|
| Weather | `api.weather.gov` `/stations/KBOS/observations/latest`; `/points/42.3601,-71.0589` → hourly forecast only when the observation lacks temperature or description | 10 min, cached 10 min in `localStorage["nestq-live-weather"]` | U.S. Government work, public domain | NWS asks API clients for a descriptive `User-Agent`; browsers do not let page scripts set that header, so the browser's own is sent. Shown as "NWS HH:MM" (observation time, Boston zone). |
| Weather fallback | `api.open-meteo.com/v1/forecast` (current temperature, WMO code, gusts, visibility) | Only when NWS fails | CC BY 4.0; the strip credits "Open-Meteo (CC BY 4.0)" when used | Free tier, no key. |
| Sun | none (computed in `src/live/sun.ts`) | recomputed each minute | n/a | Standard sunrise equation for Boston; labelled "computed". |
| Trains | `api-v3.mbta.com` `/vehicles?filter[route_type]=0,1` | 12 s | MassDOT Developers License Agreement; the brief's summary is: attribute "Data provided by MassDOT/MBTA", no logos. The license PDF was not re-read in this session. | Dots in the published line colours; no roundel or logo artwork. |
| Alerts | `api-v3.mbta.com` `/alerts?filter[stop]=<stations on the map>&filter[datetime]=NOW` | 60 s | same | Text shown as written by the MBTA. |
| Arrivals | `api-v3.mbta.com` `/predictions?filter[stop]=<station nearest the map centre>` | 20 s | same | Next three; "no predicted arrivals right now" is a valid answer. |
| Bike-share docks | `gbfs.lyft.com/gbfs/1.1/bos/en/station_information.json` (once) and `station_status.json` | 60 s (the feed's ttl) | Bluebikes Data License Agreement, `https://bluebikes.com/data-license-agreement`, read 2026-11-09 | See below. |

- **Rate.** Keyless MBTA limit is 20 requests a minute; the three MBTA feeds together use about 9. All feeds share one queue that spaces requests at least 1.1 s apart (under one request a second per tab). `fetch(..., { cache: "no-cache" })` lets the browser revalidate with `If-Modified-Since` / `If-None-Match`, so an unchanged feed costs a 304. A failure doubles that feed's interval (up to 8×). Polling stops while the tab is hidden or the map panel is scrolled off screen.
- **Bike-share license, as read.** The GBFS `system_information` has no `license_url` field (checked 2026-11-09); the code reads that field at run time and otherwise links the published agreement. The agreement grants "a non-exclusive, royalty-free, limited, perpetual license to access, reproduce, analyze, copy, modify, distribute in your product or service and use the Data for any lawful purpose". It prohibits, among other things, publishing the data "as a stand-alone dataset", stating or implying affiliation or endorsement, and using the operator's or municipalities' trademarks or trade names, "including, but not limited to Bluebikes, and the Bluebikes logo", without written permission. Because of that last clause the product UI says "bike-share" and links the license instead of printing the trade name; the source is named here. **Team decision needed:** keep the neutral wording, or ask for permission to name the system in the UI.
- **Records pulse.** Not a live feed: it is `/api/reports` for the last 30 days of our own dated snapshot, off by default, labelled with its `asOf` and "Reports are not safety."
- **What live data is not.** Weather, daylight, trains and bikes are context about the city at this moment. They are never used in Compare, Fit or any statement about a neighbourhood, and they are not stored.

## Review — December 3, 2026: per-listing evidence (Dhruv's join)

`scripts/refresh-listing-evidence.mjs` joins each of the 70 MAPC listings to committed data only: nearest RentSmart parcel (`backend/data/neighborhoods.json`), City STR eligibility row for that parcel (`backend/data/buildings.json`), RentSmart report history, HUD SAFMR FY2027 for the parcel's ZIP and the listing's bedroom count, nearest MBTA station and OSM café/grocery (`backend/data/footprints/<area>-amenities.geojson`), and owner/land use only where the parcel is in the 65 reviewed FY2026 assessment rows. A manifest row (`listing-evidence`) records the inputs and sha256.

Last run: Allston 20 · Brighton 20 · Fenway 16 · Mission Hill 14. Nearby building and RentSmart history 70/70, fair-rent delta 70/70, area price rank 64/70, 0.25-mi price rank 0/70 (`not_enough_data`), owner of record 1/70, flags 11 (all `high_violation_rate`). The regenerated file matched Dhruv's hand-off copy exactly apart from `capturedAt`.

Limits kept visible in the UI and API:
- MAPC points carry no street address, so every building match is **approximate** (nearest parcel, 4–105 m) and shown as "Nearby building records", never as this building. `building` on `/api/listings/:id` stays `not_verified`.
- RentSmart has no open/closed status: `openCount` is null. Walk minutes and commute are not routed (`not_verified`). Parks are not in the amenity extract (`data_unavailable`). Brookline is outside Boston's datasets.
- Scores are 1–10 ranks within small peer sets (area price ranks use 3 other listings); there is no overall score.
- Open question for Dhruv: in all four areas the 75th percentile of open violations per unit is 0.00, so `high_violation_rate` fires on any open violation (e.g. 0.01/unit in a 69-unit building). The UI words it as "more than at least 3 in 4 buildings", which is accurate, but the threshold may deserve a floor.

## Review — December 5, 2026: citywide listings, building index, context layers (Dhruv)

Everything below was built from public downloads on Dec 5, 2026. Raw files are not committed; the scripts name each URL. Provenance for every output is in `backend/data/manifest.json`.

### What changed, in one table

| Layer | Source (licence) | Output | Result |
|---|---|---|---|
| Listings | MAPC Rental Listings, Sept 2026 | `src/data/listings-snapshot.json` | 2,492 listings in 24 Boston neighbourhoods (was a 70-row sample). One month of advertised units, not live availability. |
| Building match | City of Boston Parcels 2025 + MAPC `parloc_id` (PDDL) | `backend/data/listing-buildings.json` | 1,360 verified, 97 approximate, 1,035 with no parcel. |
| Building record | FY2026 Property Assessment (PDDL) | same file; `public/buildings/*.json` | Owner, owner-occupancy, type, units, year built/remodelled, heating, AC, parking, condition, value. |
| Records | RentSmart, 2021-12-30 to 2026-12-03 (PDDL) | same | 312,430 rows counted per parcel by the City's six types; five most recent kept for matched listings. |
| Commute | OSRM foot + bike (OpenStreetMap, ODbL) | `backend/data/routed-times.json` | Walk and bike minutes to 7 destinations for all 2,492 listings; nearest T stop routed on foot. No transit times. |
| Parks | City of Boston Open Space (PDDL) | `backend/data/parks.json` | 517 parks/playgrounds/reservations; straight-line distance to the park edge. |
| Cafes, groceries | OpenStreetMap (ODbL) | `backend/data/footprints/back-bay-amenities.geojson` | Back Bay added (48 places) through the OSM API, because Overpass was unreachable. Daily-life now covers Allston, Brighton, Fenway, Mission Hill, Back Bay. |
| Quiet | MassDOT Road Inventory (licence not specified) + 311 and police noise reports (PDDL) | `major-roads.json`, `noise-reports.json` | Proxy score; always `not_verified`. |
| Safety | Boston Police incident reports, 2025-12-01 to 2026-11-30 (PDDL) | `backend/data/safety-context.json` | Counts and rates per 1,000 residents for 26 areas, plus a provisional 1–10 rank. **Flagged for review, see below.** |
| Census | ACS 2020–2024 5-year, tract (Census Bureau) | `backend/data/acs-context.json` | Real estimates for all 26 planning areas (the fixture is no longer what ships). Retrieved through Census Reporter because the Census API needs a key. |
| Address lookup | Assessment + Parcels + RentSmart | `public/buildings/<zip>.json`, `index.json` | 79,812 residential buildings in 35 ZIP files (27 MB total, about 1 MB each, fetched on demand). |

### The match rule changed, and why

The Dec 5 draft marked a listing "verified" when the nearest parcel **that had a RentSmart record** was within 40 m and shared the ZIP (1,925 listings). That index held only parcels with complaints, so a listing in a clean building could inherit a neighbour's complaints. The rule now uses two independent sources:

- **verified**: MAPC's own parcel id (`parloc_id`, the MassGIS LOC_ID in metres, converted to the City's feet-based LOC_ID) names the same City parcel the listing's point falls inside, and the ZIP codes match. 1,360 listings.
- **approximate**: MAPC names a parcel but the point or ZIP does not confirm it. 97 listings.
- **none**: MAPC gave no parcel id. These pins are coarse (up to 32 listings share one pin; many sit on public land), so **no building record, complaint history, maintenance score or flag is attached**. 1,035 listings. They still carry rent, fair-rent comparison, area price rank and pin-based context marked `not_verified`.

Ved agreed to "40 m + ZIP" on Dec 5; this is stricter. It lowers the verified count from 1,925 to 1,360 and should be confirmed by the team.

### Scores (each stands alone; there is no overall score)

- **Price**: rank vs same-bedroom listings within 0.25 mi (needs 8) and vs the whole area.
- **Maintenance**: violation records since 2021-12-30 ranked against buildings of the same size class in the same neighbourhood (Boston-wide when fewer than 30 peers). Replaces "violations per unit", which needed unit counts the tax file does not publish for 4+ unit buildings.
- **Flag `high_violation_rate`**: at least 3 violation records and more than 9 in 10 comparable buildings. 245 listings flagged (6,257 of 79,813 buildings citywide). The old rule fired on any open violation.
- **Commute**: rank of routed walk minutes to BU; minutes to all 7 destinations are stored for the persona review.
- **Quiet**: mean of two ranks (distance to the nearest arterial or highway; noise reports within 250 m in 2026). A proxy, not a sound measurement.
- **Daily life**: cafes and shops within 0.5 mi where an amenity extract exists; `coming_later` elsewhere.
- **Safety (provisional)**: neighbourhood rank of police-reported violent + property incidents per 1,000 residents. Areas under 2,000 residents get no score.

### Flag for the team and Professor Villegas: the safety score

The product rules say "no safety rating". Dhruv asked for a safety score on Dec 5 and asked that it be flagged. What ships: a neighbourhood-level panel (counts by group, rate per 1,000, comparison with the Boston median, five caveats) and a 1–10 rank marked `provisional`, state `not_verified`, scope `neighborhood`. Known problems, visible in the data: Back Bay and Downtown rank 1/10 because shoplifting and visitors inflate a per-resident rate; reports reflect policing and reporting levels; 88% of incidents in the window have coordinates. The rank can be removed without touching anything else: delete `ratings.safety` in `scripts/refresh-listing-evidence.mjs`; the counts panel stands alone.

### Known limits

- Listings are one month of advertised units (Sept 2026); availability is `not_verified` everywhere.
- Unit counts for "4-6 units" and "7 or more" tax classes are a range unless the City's Short-Term Rental file gives a number.
- Heating, bedrooms and condition are the building's tax record, not a rental unit.
- No transit minutes. No interior photos. Brookline has no public complaint data and stays out.
- `public/buildings` adds 27 MB of generated JSON to the repo; `public/evidence` adds 16 MB.

## Review — December 6, 2026: which listings are shown, and plain wording (Dhruv)

- **Shown set:** 1,220 of 2,492 MAPC rows. A row is shown only if its building is confirmed (MAPC parcel id, map point and ZIP agree) with an address and building type on record, its rent is at least 40% of HUD's fair rent for the ZIP and bedroom count, and no newer row has the same point, rent and bedrooms. August posts are kept. Of the 1,360 confirmed buildings' rows, all have address and type; 1,285 have year built, 1,107 a single owner of record (condo buildings have many), 901 a unit count. Reasons and counts are in `src/data/listing-quality.json`.
- **Why 40%:** it removes the $500 studios and similar rows (38) while keeping lower rents that could be income-restricted units. It is a judgment call; change `MIN_RENT_SHARE` and re-run.
- **Still true:** these are dated ads, not current availability. MAPC kept a Craigslist link for 943 rows; the one checked on Dec 6 returned 404, so the page labels it "may have expired".
- **Zillow link:** every shown listing links to Zillow's rental search for the matched building's address and ZIP. It is a search link; what Zillow returns for it was not checked (Zillow blocks automated requests), and range addresses such as "145-155 Brighton Av" may land on a nearby result.
- **Address shown:** the City assessment address of the matched building. The unit is not known and the page says so.
- **Wording:** listing cards and the listing page no longer print "Not verified", "Data unavailable" or "too few comparables". A found value has no label, an estimate says "Estimate" with its reason, and a row with nothing to show is left out. The shared status pills on other screens are unchanged (design handoff §3); this difference is flagged for Siyu.
- **Card building line:** now reads the parcel match. Before, it used a street-address check that MAPC rows can never pass, so every card said "Not verified".

## Review — December 6, 2026: instructor datasets and the open/closed violation join (Dhruv)

- **Building and Property Violations (Ziba, Wayne Yeh):** added, joined through SAM as the earlier Spark project described. It is small (17,529 rows since 2009) and mostly building-code cases (780 CMR: work without a permit, unsafe structure), not the housing and sanitary records. Its value is the `status` field: it is the only City source here that says open or closed. 188 of the first 945 shown listings sit in a building with a record; 12 have an open one.
- **SAM addresses:** the `sam_id` → parcel bridge that the earlier research could not find is in the live file (`map_par_id`). 808 violation rows carry a `sam_id` that is no longer in it.
- **RentSmart:** already the main source for housing violations and complaints (312,430 rows since 2021-12-30); it has no open/closed field.
- **Property Assessment, Parcels:** already the base of the building index (79,812 residential buildings keyed by parcel id). The site uses Parcels 2025, not 2023.
- **311:** already used for noise reports; Siyu's wider 311 classification is not imported.
- **Not added:** housing court (no bulk download; masscourts.org is search-only), Problem Properties page (the City's flag is already in the STR eligibility file), University Accountability reports (they list student addresses, which this repo must not hold; only neighborhood or ZIP totals could be used).
- **Unique id:** the City parcel id (`GIS_ID` / `map_par_id`) is the one key every source is joined on.

## Review — December 6, 2026: the v4 interface on the citywide data (brief 11)

No data file, script or score changed in this step. This records what the new interface shows from the data above, and three places where what is on screen now differs from the Dec 6 notes above.

- **Areas offered:** five (Allston, Brighton, Fenway, Back Bay, Mission Hill). The data files stay citywide. Shown listings in the five: Brighton 289, Allston 173, Fenway 116, Back Bay 31, Mission Hill 31 = 640 of the 1,220. Brookline is not offered (the MAPC file is Boston only). The list lives in `src/data/pilotAreas.ts` (`interfaceAreas`).
- **Safety rank on screen (Ved's decision):** the provisional neighbourhood rank is now shown, on Neighborhoods (a card with counts, rate, Boston-median ratio and caveats) and as one row on the listing page labelled "Safety · <Area> as a whole". It carries "Not verified · provisional, under team review" wherever it appears. It is not recomputed and not softened. Back Bay shows 1/10 with the visitor caveat printed on the card (82.3 reports per 1,000 residents, 4.5 times the Boston median; 1,350 of the 1,564 counted reports are property reports). The flag for Professor Villegas above still stands.
- **Wording (differs from "plain wording" above):** the v4 pages show a missing value through Siyu's shared status label and its five phrases, instead of leaving the row out. Example: a category with no score reads "Price vs Back Bay · Data unavailable". A found value still has no label. This follows Siyu's handoff §3 and brief 11; it is listed for Dhruv in the PR.
- **Rent card on Neighborhoods:** now counts the shown listings (for example "median of 31 listings" in Back Bay, not the 80 raw rows), so it agrees with Explore. The price ranks inside the evidence files still use every row; that is a question for Dhruv.
- **Back Bay area records:** the backend snapshot has no area record, evidence or footprints for Back Bay (`/api/areas/back-bay/evidence` answers `data_unavailable`). The map says "Data unavailable" for recorded addresses there. Per-listing evidence and building records for Back Bay listings do exist and are shown. Importing the area is a follow-up for Dhruv and Ved.
- **Walk section on the listing page:** two of its eight cards are filled from routed walk times that exist (nearest T stop, BU Charles River Campus). Grocery, pharmacy, café, gym, park and laundry stay "—": there is no per-listing places source, and nothing is estimated.
- **Guides for Mission Hill and Back Bay:** hand-written drafts (Dec 6) from public sources, in `src/data/neighborhoodGuides.ts`. Their "How it feels" levels are judgement, like the other three guides, and are not computed from data. Both await review by Siyu and Dhruv.
- **Not on screen in this step:** the persona-based review and the address lookup (their routes and data are unchanged; a separate brief covers their v4 screens).


## Review — December 6, 2026: the D1 copy of the shown listings' facts (brief 12, PR 1)

- **What it is:** a derived copy for the AI routes, not a new dataset. `scripts/load-d1.mjs` reads `public/evidence/<area>.json`, `src/data/listing-quality.json`, `public/buildings/violations.json` and `public/evidence/neighborhoods.json` and writes SQL for Cloudflare D1. The files remain the single source; their manifests are unchanged.
- **Nothing is computed.** Each listing's facts are the evidence object as published, plus the matched building's building-code violations copied from `violations.json` (same parcel-id lookup as the listing page). A listing with no matched parcel gets `null`, never zero. Search columns are copies of values inside the facts.
- **Provenance in the database:** `data_meta` holds the data version (a hash of all rows), the capture times of the three inputs, one sha256 over every input file, and the load time (ingestion date, kept separate from the observation dates inside the facts).
- **Checked by tests** (`backend/d1.test.mjs`): exactly the 1,220 shown listings; facts deep-equal to the file for every row; violation counts equal to the file; a second load changes nothing; rows from an older version are removed.
- **Summaries:** a pre-written summary is loaded only when its `factsHash` matches today's facts. Checked against the summaries branch on 2026-12-06: 292 of 292 saved so far matched.

## Review — December 6, 2026: pre-written listing summaries, and three data problems they surfaced

1,220 summaries, one per shown listing, in `public/ai/listing-summaries.json` (how they were made and checked: `docs/listing-summaries.md`). Each uses only that listing's evidence record plus open City building-code violations for its matched building; every number in a summary appears in the record. Left out on purpose: the safety rank and police counts, all 1–10 ranks, owner names. Availability is always "may no longer be available"; City reports always carry "the records don't say whether anything was fixed".

Writing them meant reading every shown record, which surfaced three problems for Dhruv. None was changed in the data; the summaries describe the record as it is and suggest asking for the exact address where the match looks wrong.

- **Verified matches to non-housing parcels: 179 shown listings** (`docs/review/non-housing-matches.csv`). The matched parcel's tax type is a repair garage, parking garage, medical or government office, school, library, "OTHER PUBLIC LAND", tax-exempt building and so on. 17 ads match 87A Harvard Av (a repair garage) and 11 match "Beacon St" with no number (public land along the Fens). A "verified" match (MAPC parcel id, point and ZIP agree) to a repair garage is more likely a matching problem than an odd building.
- **Many ads on one building: 38 parcels carry 4 or more shown listings, 312 listings in all** (`docs/review/shared-building-matches.csv`). Examples: 31 ads from studios to four-bedrooms ($1,475–$4,800) on a two-family house at 24-22 Eastburn St; 32 on 146 Commercial St (a 4–6 unit building); 14 on 1550 Soldiers Field Rd Xt (1 unit on record in a "7+ units" building). The duplicate rule only removes rows with the same point, rent and bedrooms, so these pass it.
- **Condo year built 1999 is a placeholder: 132 of the 217 shown condo buildings** carry it, often with a remodel year before it. Summaries treat it as unknown. The listing page still prints it as the year built.
- Smaller notes from the batch writers: unit counts that contradict the tax class (1 unit in a "7+ units" building, 7–8 units in a "4-6 units" one; the summaries give the class range); a few rents far from HUD's guide that still pass the 40% rule ($10,235 for a two-bedroom, 201% above; $1,050 for a five-bedroom with no HUD figure); flag text that counts one fewer report than the total (the flag counts violations, the total also counts a sanitation request).

## Review — December 6, 2026 (evening): 15-minute walk places, labels, MBTA wording (Dhruv)

- **Walk section:** the six empty cards (groceries, pharmacy, cafés, laundry, gym, park) are filled for all 640 shown listings in the five areas. Minutes are routed on foot from the listing's approximate pin; nothing is estimated from straight-line distance. Each card opens a list of every place in range.
- **Limits:** places are what OpenStreetMap volunteers have mapped and named, so a real shop can be missing and a closed one can linger. `shop=laundry` includes some dry cleaners. Mission Hill has no mapped laundry or gym inside 15 minutes for any listing (the card says "None" and names the nearest). The 580 shown listings outside the five areas have no walk file.
- **"Not verified" on listing pages:** a score that exists but is an estimate now carries "Estimate" (quiet) or "Area-level" (safety) in the same pill; the Neighborhoods safety card says "Provisional". The lease row reads "Ask the landlord for terms and availability". This changes wording Ved and Siyu approved (brief 11, decision 2) and is flagged in the PR.
- **MBTA cards:** when the stop has a SUSPENSION or SHUTTLE alert and no predictions, the cards say service is suspended there. Checked against the live API on Dec 6: Kenmore, Brigham Circle and Copley had a suspension alert and zero rail predictions; Harvard Avenue and Warren Street had predictions.
- **Found, not changed:** Landlords → "Check this address" does not use the 79,812-building index (it answered "No public example at that address" for 1152 Commonwealth Ave, which is in the index). The lookup code exists (`src/data/buildingLookup.ts`); the screen is Ved's separate brief.

## Review — December 6, 2026 (night): address check (Dhruv)

- **What it answers:** any Boston street address. 79,812 residential buildings get the full record; 7,758 non-residential addresses (colleges and dorms, shops, offices, industrial) get land use, owner and year built only.
- **Example the team asked about:** 10 Buick Street is on the tax record as "College (Academic); Bank ATM", owner Trustees of Boston University, built 2004. It is a university property, not a rental building, so there is no violation history or score to show, and the page says so.
- **Limits:** the address is the assessor's (a building at "1152 Commonwealth Av" will not be found under a side-street entrance). University residences are listed under the parcel's address, which may differ from the mailing address students use (33 Harry Agganis Way is not a separate tax address; the page offers 20-30 Harry Agganis Wy). RentSmart counts for non-residential parcels joined for only 10 parcels, so they are not shown. Distances on the result are straight-line.
- **Not done:** no map on the result; no per-owner view.

## Review — December 7, 2026: graphs on listing pages and Compare, Home facts, Explore budget line (Dhruv)

- **Counts checked.** 640 is right for what the interface offers: 2,492 MAPC ads citywide, 1,220 pass the display rules, 640 of those are in the five areas (Allston 173, Brighton 289, Fenway 116, Back Bay 31, Mission Hill 31). The Home page said "4 areas"; it now counts the five interface areas from `src/data/pilotAreas.ts`.
- **"Buildings to look up" tile.** 79,812 is `counts.indexed` in `public/buildings/index.json` (one row per residential building, FY2026 assessment; RentSmart records to 2026-12-03). It is written to `src/data/site-facts.json` by `scripts/build-site-facts.mjs` and a backend test fails if the two disagree. These are buildings, not listings: the tile says "Boston buildings to look up". The "Oct 14 · city records updated" tile is unchanged and is still true for the Landlords area view, which uses the October RentSmart snapshot.
- **Fenway, 2+ bedrooms, up to $3,000 = 2 homes: correct.** The snapshot has 7 such ads; 5 are hidden because the building could not be confirmed. 35 shown Fenway homes have 2+ bedrooms; their middle rent is $3,950. Explore now says "33 more 2+ bedroom homes in Fenway ask more than $3,000, from $3,200" with a button to the next budget step. The survey's budget question said "Your share of the rent" while the filter uses the whole home's rent; the wording now matches the filter. A per-person budget is a product decision and is not built.
- **Graph 1, Price check (listing page).** Asking rents of ads with the same bedroom count in the same neighborhood, grouped in bands. Peers come from the full snapshot minus repeated ads and implausible rents (`duplicate`, `rent_implausible`); ads hidden only because the building is unconfirmed still count, because the asking rent in the ad is real. Three reference rents on one axis: this home, the middle (median) rent of those ads, and HUD's Small Area Fair Market Rent for the ZIP and size (a voucher benchmark, not a market price). The axis runs from about the 5th to the 95th percentile; ads beyond it are counted in the end bands, which are labelled "under" / "or more". Fewer than 8 ads: no bars, the card says how many there are. 635 of the 640 shown listings get a graph; the other 5 (Back Bay 3-bed, Fenway and Mission Hill 5-bed) get the "too few" card.
- **Known difference.** The existing "Price vs area" score (`ratings.priceAreaBenchmark`) ranks against every same-size ad in the area, including repeats and implausible rents. So a page can read "vs 57 studio listings" in the score row and "50 studio ads" in the graph. Both are counted correctly from their own sets. Rebuilding the score on the cleaned set is a follow-up for the data build, not done here.
- **Graph 2, Getting there (listing page).** Routed walk and bike minutes to seven places (BU Charles River, BU Medical, Northeastern, Longwood Medical, Downtown Crossing, Harvard Square, MIT) from `commute.destinations` in the evidence files. From the listing's approximate point, not door to door; no bus or subway times exist in the data. All 640 shown listings have all seven.
- **Graph on Compare, one per home.** The five home-level 1 to 10 scores (price, building upkeep, daily life, walk to BU, quiet) as bars on one scale; a bar is dark where that home is strictly ahead of the other. No total, no winner. The neighborhood safety rank is left out: it is the same for every home in an area and is still under team review.
- **Nothing estimated.** No time series is drawn: the listing data is one month (September 2026), so a "price over time" line would have to be invented.

## Review — December 7, 2026 (evening): walk places keep their point; weather reads recent reports (Siyu)

- **Walk places:** `scripts/import-walk-places.mjs` now writes each place as `[name, category, lon, lat]` (5 decimals). For a park the point is the park edge nearest the listing that first referenced it. Re-run on 2026-12-08 02:16 UTC: same 492 places and the same per-home counts as the Dec 7 03:52 run (1,038 category lists compared, 0 differ). The listing page links a place to Google Maps walking directions only when both ends have real coordinates; no name searches.
- **Weather:** the app reads the 13 newest KBOS reports (`/observations?limit=13`) instead of `/latest`. Temperature, sky and wind each come from the newest report that has them, within 90 minutes of the newest. Logan's 5-minute reports often have gusts but no wind speed; a reading with no wind is shown as "—" and is not cached.

## Review — December 10, 2026 (night): place cards for Fenway (brief 18 §4c) — for Dhruv

- **What it is:** 472 named shops, restaurants, cafés, bars, hotels and venues inside the Fenway map bounds, from OpenStreetMap (Overpass API, ODbL, fetched 2026-12-10 20:17 New York time; `backend/data/places/fenway.osm.json`). Unnamed and vacant features are skipped; the same name within 40 m is kept once. Nothing is added to a place that its tags do not say.
- **Card text:** written on 2026-12-10 by `claude-haiku-5-5` with Anthropic's web search tool (`scripts/prewrite-places.mjs`). Request 1 searches and cites; request 2 fills a JSON schema from the cited passages only. Stored per place in `backend/data/places/fenway.written.json`: the model's answer, each cited page (address, title, site, page date when the search gave one, day read) with the cited passages, and the checked record. Review sites (Yelp, Tripadvisor, every country ending) are blocked in the search and removed from stored sources.
- **Automatic check** (`backend/places-check.mjs`, tests in `backend/places-check.test.mjs`, CLI `scripts/check-places.mjs`): a fact (hours, address, kind, price level) is kept only when one cited page's passages or the OpenStreetMap tags contain it; the code names each fact's source. A description is dropped for a praise word its sources lack, a rating or review word, a quotation mark, a number its sources lack, talk about listings or sources, 12 or more words in a row shared with a passage, or the wrong length.
- **Second look:** every description is then split into claims by the model, which must copy the exact phrase that states each claim; code looks the phrase up in the stored text. A description with an unsupported claim is rewritten once without it (one sentence is allowed then) or dropped. Of 405 first descriptions: 249 passed as written, 142 were rewritten, 14 dropped. Three more were corrected by hand after reading (marked `by` in the file).
- **Result:** 232 full cards (hours, address and description), 148 partial, 28 with OpenStreetMap facts only, 32 that could not be confirmed on the web, 32 that a web page says have permanently closed (they are still on OpenStreetMap). Dropped by the check: 115 hours, 78 kinds, 26 price levels, 8 addresses, 26 descriptions.
- **Known limits:** which day has which hours cannot be proved from short passages (only that every stated time appears on the cited page). "Temporarily closed" is not captured. A page about another branch of a chain can still pass when it names the same street. OpenStreetMap itself is out of date for some places (the 32 closed ones). Every card says "Check before you go."
- **Files served:** `public/places/fenway.json` (620 KB, fetched only when Fenway is live with the map upgrade on) and `public/places/manifest.json` (counts, sources, licence, times, model, dollars, sha256). Rows `places-osm-fenway` and `places-cards-fenway` in `backend/data/manifest.json`.
- **Cost:** 5.74 dollars in the stored run plus 0.13 dollars of test calls: 5.87 dollars in all.

## Review — December 10, 2026 (late night): place cards for Allston, Brighton, Mission Hill and Back Bay (brief 19) — for Dhruv

- **What it is:** named shops, restaurants, cafés, bars, pharmacies, hotels and venues inside each area's map bounds, from OpenStreetMap (Overpass API, ODbL, fetched 2026-12-10 about 22:25 New York time; Brighton came from the kumi.systems mirror, the others from overpass-api.de). Allston 476, Brighton 250, Mission Hill 59, Back Bay 695. Same query and rules as Fenway.
- **Not every place has written text.** The budget (9 dollars) covered about half. Which places were written was decided by `scripts/select-places.mjs` (kind of place first: groceries, pharmacies, laundries, hardware, then cafés and restaurants; inside the area's boundary first; spread over 250 m squares). The choice is saved in `backend/data/places/<area>.selection.json`. The rest are OpenStreetMap-only cards and say so.
- **Counts (full / partial / OpenStreetMap only / not confirmed / reported closed):** Allston 156 / 87 / 211 / 7 / 15 (204 of the 211 were not sent to the model); Brighton 134 / 70 / 34 / 5 / 7 (28 not sent); Mission Hill 43 / 9 / 1 / 4 / 2 (all sent or copied); Back Bay 234 / 131 / 281 / 20 / 29 (266 not sent).
- **Cards shared between areas:** the boxes overlap, so 290 cards are copies of a card written for the same OpenStreetMap id in another area (Back Bay 198 and Mission Hill 19 from Fenway; Allston 40 and Brighton 33 from each other and Fenway). A copy is marked `copiedFrom` in the written file. Its text may name the neighbouring area.
- **Checks:** the same automatic check and second look as Fenway. Dropped by the check: Allston 63 hours, 50 kinds, 10 price levels, 1 address, 19 descriptions; Brighton 42, 42, 9, 3, 12; Mission Hill 15, 8, 1, 1, 1; Back Bay 95, 82, 20, 3, 27. Second look (stored verdicts): Allston 170 passed, 70 rewritten, 6 dropped; Brighton 154, 46, 4; Mission Hill 28, 24, 1; Back Bay 249, 121, 14. No Yelp or Tripadvisor page is among the stored sources (any country ending).
- **Read by hand:** 8 newly written descriptions per area (32) against their stored passages. 28 matched. 4 said more than their passages and were cut (a Dunkin' "tagged on the map" sentence, TGI Fridays "near Back Bay and downtown", Bacco's "known for", an Apple Store "selling consumer electronics"). 3 descriptions whose second look failed on a length limit were read by hand instead: 2 matched, 1 (Cobblestones) had its opening hours sentence cut. All are marked `by` in the written files.
- **Known limits, beyond Fenway's:** other sites with review content (opentable.com, reviews.birdeye.com, restaurantguru.com, foursquare.com) are still among the sources; the descriptions carry no ratings or review words, but the rule that removes sources names only Yelp and Tripadvisor. Back Bay's box reaches into Beacon Hill and the South End, so some cards are for places outside Back Bay proper. A place copied from a neighbour was judged with that neighbour's name in the prompt.
- **Files served:** `public/places/allston.json` (472 KB), `brighton.json` (339 KB), `mission-hill.json` (83 KB), `back-bay.json` (709 KB), each fetched only when that area is live with the map upgrade on. Rows `places-osm-<area>` and `places-cards-<area>` in `backend/data/manifest.json`.
- **Cost:** Allston 2.77, Brighton 2.27, Mission Hill 0.48, Back Bay 2.82: 8.35 dollars in all, test calls included (limit 9).


## Review — December 10, 2026: Back Bay building footprints (brief 19)

- **What:** `backend/data/footprints/back-bay.geojson`, 1,843 footprints (861,903 bytes, sha256 `0dc914be3dd0edacb09762008ff012e7b4058dd7eb0c3d360fbb11d39477394a`), so the map upgrade can draw Back Bay like the four pilot areas.
- **Sources, unchanged:** MassGIS Building Structures (2-D) for the outlines (license "not specified" on the service; published for public use) and the City of Boston Planning "Boston Buildings with Roof Breaks" layer for heights (PDDL). Retrieved 2026-12-11T01:53:19.364Z; the MassGIS layer was last edited 2026-05-22T04:15:03.228Z. The MassGIS service returned no `SOURCEDATE` for these footprints, so their imagery date is unknown (recorded as `withoutDate: 1843` in the manifest), as it is for nearly all footprints in the four existing files (17 of 11,520 have one).
- **How:** `npm run refresh:footprints -- --only=back-bay`. The new `--only` mode downloads only around the named area, clips against the four coverage areas FIRST (a building on a border stays in the file it was already in; 0 ids are shared with `fenway.geojson`), writes only the named file, skips the amenity fetch, and adds a dated entry under `partialRuns` in `backend/data/footprints/manifest.json`. The four existing files and every existing manifest field are byte-for-byte unchanged.
- **Result:** 3,974 downloaded in the box, 89 under 20 m² dropped, 2,042 outside Back Bay or belonging to another area. Heights: 1,841 from City roofprints (99.9%), 2 at the labelled 10 m default. Measured heights: min 0.2, median 19.8, max 243.5 m.
- **Still true:** Back Bay is not in `neighborhoods.json` `coverage`: it has no area statistics. The roof card there reads City parcels, listings and City records only, the same files the Landlords page reads.
- **Join of parcels and listings to footprints, per area (in the browser, `src/map/buildings.ts`):**

| Area | Footprints | With a City residential parcel | With a listed home | Listed homes attached | Listings on non-housing parcels (not attached) |
| --- | --- | --- | --- | --- | --- |
| Fenway | 1,144 | 567 | 54 | 97 | 18 |
| Allston | 2,525 | 1,653 | 108 | 141 | 26 |
| Brighton | 6,600 | 4,336 | 155 | 250 | 18 |
| Mission Hill | 1,251 | 866 | 20 | 22 | 4 |
| Back Bay | 1,843 | 1,295 | 25 | 30 | 1 |

- **Tour stops** for the four new areas were chosen from parcels with a listing and City reports, excluding every parcel on `docs/review/non-housing-matches.csv` and `docs/review/shared-building-matches.csv`. The tour's words ("many", "none", "a few") were checked against the card each stop opens.
