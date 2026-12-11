# Change log: brief 19, phase 2 of the overnight build (the map upgrade in all five areas)

## What was asked
Switch the map upgrade on for Allston, Brighton, Mission Hill and Back Bay as well as Fenway: footprints for Back Bay (it had none), a tour per area with stops that are not on the review lists, buildings loaded per area without freezing the page, each area's colour when zoomed out with a click that flies there, and place cards for the four areas.

## Files changed
Data:
- `scripts/download-footprints.mjs`: new `--only=<area>` mode. Adds an area outside the coverage list without rewriting the four existing files.
- `backend/data/footprints/back-bay.geojson` (new, 1,843 footprints), `backend/data/footprints/manifest.json` (`files.back-bay` and a dated `partialRuns` entry; every older field unchanged).
- Places for four areas (merged from `feat/map-p2-places`): `backend/data/places/`, `public/places/`, `scripts/select-places.mjs` (new), `scripts/import-places.mjs`, `scripts/prewrite-places.mjs`, manifest rows.

The map:
- `src/map/nextConfig.ts`: the four areas switched on, each with a five-stop tour; Back Bay added; switches `areaTints` and `arrival`.
- `src/map/nextFlags.ts`: where area boxes overlap (Fenway and Back Bay), the nearest centre wins.
- `src/map/three/layers/buildings.ts`: the buildings are built by a generator, about 5 ms per frame, one mesh per 40,000 triangles; the first build waits up to 2.5 s for the building types so nothing is built twice.
- `src/map/three/layers/shadows.ts`, `state.ts`: the plain shadow blocks are built only when the game look is not drawing.
- `src/map/buildings.ts`, `src/map/areaData.ts`: the parcel join uses a grid and pauses between slices.
- `src/map/areaTints.ts` (new), `src/map/MapNext.tsx`: area colour, outline and name when zoomed out; click flies there.
- `src/components/CityMap.tsx`: the recorded-address list and its options are memoised; Back Bay's outline joins the map's area source when the upgrade is on.

Docs and tests:
- `docs/data-review.md`, `docs/backend.md`: the Back Bay footprints, the join counts per area, the `--only` mode, the places sections.
- `tests/map-areas.spec.ts` (new): five areas live with their tour building, the colour layers, the places files.

## Logic and decisions
- Back Bay stays out of `neighborhoods.json` `coverage` (it has no area statistics; those are Dhruv's). The map needs only footprints, parcels, listings and City records, which exist.
- The freeze when switching to Brighton was three things: CityMap rebuilding thousands of `<option>`s and scanning a list on every render; the game look and the shadow blocks each built in one piece, and the game look twice; the parcel join in one piece. All three are fixed or sliced.
- Buildings appear district by district: MapLibre's plain blocks stay until the painted mesh for that part exists.
- Tour stops: one building with many City reports and one with none or few, both with a listed home, none on `docs/review/` lists. The words on screen were checked against the card each stop opens.
- Places: 9 dollars would not cover every place, so the helper wrote the most useful kinds first; 498 places ship as "From OpenStreetMap only" cards with no AI text.
- Area colours are Siyu's five from `src/data/pilotAreas.ts`. The tint is gone by zoom 14.4.

## What worked / what didn't
- Worked: all five areas draw the full look; tours play and open the right cards; walking works in every area.
- Partly: the brief's target is no frame over about 50 ms when an area loads. Built site, 1440 x 900: Fenway, Mission Hill, Back Bay 0 frames over 50 ms; Allston 2 (50 and 67 ms); Brighton 2 (50 and 67 ms; one of 100 ms on a second visit). Before: Brighton had eleven, the longest 583 ms on the dev server.
- Not done: gyms, libraries and banks as place kinds (the Overpass query does not fetch them); more review-content sites (opentable, birdeye, restaurantguru, foursquare) are still among the stored sources.

## Tests run
See the phase report for the final numbers (`terminal-knowledge-transfer/*_overnight-p2-final.md`): backend tests, lint, build, the full browser suite, `tests/map-areas.spec.ts`, frame rate in Brighton, memory across switches.

## Notes
- Memory (JS heap after a forced collection, built site): Fenway 117 MB, Allston 155, Brighton 240, Mission Hill 159, Back Bay 173; back at 146 on a second visit to Brighton. Each area's meshes are freed when it is left.
- AI dollars in this phase: 8.35 (places).
