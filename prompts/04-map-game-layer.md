# Ved — Brief 04: make the map navigable, legible and game-like

**For:** Claude Code (CLI, Cursor), Ved's GitHub, local clone of `VedantKejariwal/xc475Codebase`.
**Goal:** Fix the usability problems found on the live site (Nov 9) and turn the 2.5D map into a discoverable, game-like layer — minimap, compass to campus, real building heights, clustered pins, walk mode on real streets, HUD numbers — without inventing data. Branch `astra-map-game` off `astra`. Draft PR against `astra`. Do not merge or deploy.
**Prerequisite:** the Worker is being redeployed separately; assume `/api/neighborhoods/:id/evaluation` is live. If it still 404s when you start, build against `npm run api` locally and note it in the PR.

Paste everything below the line as the first message.

---

Follow `CLAUDE.md` at the repo root for comment format (Syntax / Logic / Connection) and the `changes/` log. Prompt file name for the log: `04-map-game-layer.md`.

You are working in `xc475Codebase` on branch `astra`. Read `CLAUDE.md`, `docs/backend.md`, `docs/data-review.md`, `changes/CHANGES.md`, the latest `changes/CHANGES_LOG_02-*` and `CHANGES_LOG_03-*`, then `src/components/CityMap.tsx` and its CSS, `src/data/subAreas.ts`, `scripts/download-footprints.mjs`, `backend/api.mjs` (the `/evaluation` route), `src/screens.tsx`, `tests/*.spec.ts`. Keep every existing route, prop, test hook and the status contract. No invented data: anything not in a source stays `null` with its status label.

## A. Usability bugs seen on the live site (fix first)

1. **Page scroll is hijacked by the map.** Wheel over the map zooms it even when the user is scrolling the page. Fix: `scrollZoom` disabled until the map is focused (click/tap/keyboard focus inside the map, or Ctrl/⌘+wheel), with a brief overlay hint "Click the map to zoom · use two fingers on touch". Re-enable on focus, disable on blur. Touch pinch stays enabled; one-finger pan requires two fingers on phones (`cooperativeGestures: true` in MapLibre).
2. **Overview level is unstyled.** At neighborhood zoom (< 16) the stock OpenFreeMap basemap shows through (blue water, grey roads, default labels). Apply the same warm style at every zoom: canvas `#EFE6D9`, parks `#A7C98A`, water `#6FA8DC`, roads `#D9CFC2`/`#C4B7A6`, hide all basemap labels except road names at zoom ≥ 16 and our own labels. The two levels must read as one product.
3. **Pins overlap into a blob.** Cluster pins at zoom < 16 with a count badge ("4 homes · from $2,275"); clicking a cluster zooms to its bounds. At zoom ≥ 16 keep the existing fan-out for co-located pins and add collision avoidance so prices stay readable (sort by price, offset vertically up to 3 rows).
4. **Flat skyline.** All footprints extrude to a uniform 10 m. Replace with real heights: extend `scripts/download-footprints.mjs` to pull MassGIS LiDAR roof heights where the layer provides them, else OSM `building:levels` × 3.2 m via Overpass for the four pilot areas, else keep 10 m and set `heightSource: "default"`. Store `height` + `heightSource` per feature; footer line changes to "Heights: LiDAR / OSM levels / default (n% default)". Record provenance in `docs/data-review.md`.
5. **Walk mode starts in alleys and barely moves.** Only start on named roads with `highway` in `primary|secondary|tertiary|residential|living_street|pedestrian` and at least one listing within 150 m; never `service`/alley. Replace 8 m stepping with continuous eased motion (hold ↑ or W, or swipe-and-hold) at ~1.4 m/s; arrows/A-D turn 90° at intersections. Show direction chips at every intersection with what is that way, computed from data we have: nearest T stop ("← Fenway T · 0.4 km"), park edge, campus bearing, number of homes ("3 homes →"). Respect `prefers-reduced-motion` (instant steps).
6. **Header card blocks the map at street level.** Collapse it to a single pill ("Fenway · 11 homes · from $2,275 ▸") at zoom ≥ 16 and in walk mode; expand on click. Legend becomes a small "?" toggle.

## B. Game-like navigation layer

7. **Minimap.** Bottom-right 160×120 px inset showing the neighborhood polygon, the current viewport rectangle, pin dots, and the walker position/heading in walk mode. Click the minimap to jump. Built as a second lightweight MapLibre instance or a canvas drawn from the same GeoJSON (prefer canvas for performance).
8. **Campus compass.** A small compass arrow fixed on the map edge pointing toward the user's selected destination (from `backend/data/destinations.json`; default BU Charles River if none chosen). Label shows straight-line km from map center and "routed time: not connected". Destination picker in the header pill.
9. **Jump between homes.** Number keys 1–9 and on-screen ‹ › select pins in ascending price; selected pin pulses; camera orbits (bearing eases 30°) to frame the building when zoom ≥ 16.
10. **Click a building → focus it.** Clicking any extruded footprint highlights it (`#6E5546` outline), shows a small panel: building height source, number of listings in/adjacent (≤ 30 m), "building record: found / not verified" from `/api/buildings?address=` when the Short-Term Rental Eligibility join exists, nearest T stop. Nothing invented; absent data shows the status label.
11. **Sub-area labels that respond.** At overview, `subAreas.ts` labels render as pills; hover/focus brightens them and shows the one-line character text; click drops to street level centered there. Keep "informal area names" note in the legend.
12. **Landmark sprites.** Place the placeholder SVGs from `public/map/` (ballpark, T roundel, tree) plus new ones for campus (mortarboard outline), grocery/café cluster (basket outline) from OSM `shop=supermarket|convenience`, `amenity=cafe` fetched by the footprints script into `backend/data/footprints/{area}-amenities.geojson`. Plain outlines, no logos or trademarks.
13. **Time-of-day palette.** A sun/moon toggle in the header pill that swaps between the day palette and a dusk palette (canvas `#D9CBB8`, buildings one step darker, windows as faint warm dots via a `fill-extrusion-pattern` or a second translucent layer). Pure styling; persists in `localStorage["nestq-map-time"]`.
14. **Commute line.** When a pin is selected and a destination is set, draw a dashed line pin → destination with the km label and "routed time coming later". Hidden in walk mode.

## C. HUD numbers (from the evaluation endpoint and listings; all with status labels)

15. **Header pill / card** reads `/api/neighborhoods/:id/evaluation`: homes in budget / total examples; median asking rent per beds vs HUD SAFMR benchmark ("12% above benchmark" or "benchmark: data unavailable"); T stops in area; km to destination; public records last 12 months with the fixed caveat "records are reports, not safety". Each number carries its `asOf` in a tooltip that is also reachable by keyboard.
16. **Listing cards and map popovers** add: nearest T stop + km, km to destination, days since `observedAt`, building badge (status), "See the street" link (keep).
17. **Exploration progress** chip in the Explore header: "Explored 3 of 4 neighborhoods · 6 saved · 2 compared", derived from existing shortlist/compare state and a visited set in `localStorage`. No accounts, no server state.

## D. Performance, accessibility, tests

- Clip all new GeoJSON to the pilot polygons; lazy-load per neighborhood; keep the Pages bundle growth under 150 KB gz (report the delta).
- Frame-time guard: if < 30 fps for 2 s, drop pitch to 45, hide window dots and sprites, show "Simplified view on this device".
- Every control keyboard-reachable with visible focus; minimap and compass have `aria-label`s; direction chips are buttons; reduced-motion honored everywhere.
- Playwright (both viewports): page scrolls when wheel is over the map without focus; clustering at overview and expansion on zoom; heights vary (sample three features with different `height`); walk mode starts on a named road and the Forward hold moves ≥ 20 m; minimap renders and click-jumps; compass label shows km; number-key pin cycling; building click panel shows status labels; time toggle persists; no console errors; `npm run verify` green.
- Update `docs/backend.md` (new data files, amenities fetch), `docs/data-review.md` (heights and amenities provenance, licenses), and the map footer text.

## E. Hand back
Small commits. Push `astra-map-game`, draft PR against `astra` titled "Map: navigation fixes and game layer (clusters, heights, minimap, compass, walk mode v2, HUD)". PR body: before/after screenshots at 1440 and 390 for Fenway and Allston (overview, street, walk), bundle delta, test results, data provenance, open items (Siyu sprite replacements, phone feel check, routed commute still unavailable). Write `changes/` entries after tests, before push. Do not merge, deploy, or email.

If anything here conflicts with the existing code contract, follow the code and note the conflict in the PR.
