# Change log — 02-isometric-map-build — 2026-11-09 02:57 (America/New_York)

Branch: `astra-map-v2` from `astra` @ 156d565. Draft PR against `astra`.

## What was asked
Replace the flat Leaflet map with a tilted, warm 2.5D block map in Dhruv's style, driven by real building geometry: MassGIS footprints clipped to the four pilot areas via a repeatable script and workflow; a MapLibre component with the same props as GeographyMap; OpenFreeMap vector tiles with our own style; extruded blocks in Siyu's ramp; parks, water, outline, MBTA stops, price pins synced with cards; header card, legend, +/−, hint; two zoom levels; camera retention; reduced motion; WebGL fallback; API alert/retry; tests at both viewports; flip the default and keep v1 reachable; docs; draft PR; then the walk-mode stretch and a Street View link.

## Files changed
- `scripts/download-footprints.mjs` (new) — MassGIS Building Structures (2-D) download via the hosted ArcGIS FeatureServer (mirror + shapefile/shpjs fallback), clip to pilot polygons, drop < 20 m², @turf/simplify, round, write per-area GeoJSON + manifest (source URL, retrieval time, service last-edit date, SOURCEDATE vintage range, method, sha256 per file). `npm run refresh:footprints`.
- `backend/data/footprints/{allston,brighton,fenway,mission-hill}.geojson`, `manifest.json` (new) — 11,520 footprints, 5.2 MB, height 10 m default (source has no height field).
- `.github/workflows/refresh-footprints.yml` (new) — manual re-download for review.
- `src/components/CityMap.tsx`, `CityMap.css` (new) — the 2.5D map component.
- `src/components/NeighborhoodMap.tsx` (new) — picks CityMap (v2) or GeographyMap (v1) with identical props; WebGL fallback.
- `src/data/mapVersion.ts` (new) — `?map=` / `localStorage["nestq-map"]` / default v2; WebGL probe cached once per page.
- `src/data/subAreas.ts` (new) — informal sub-area labels per pilot area, marked not official boundaries.
- `public/map/ballpark.svg`, `t.svg`, `tree.svg` (new) — placeholders under 0.5 KB; the T is a plain circle with a letter.
- `src/screens.tsx`, `src/components/NeighborhoodBackend.tsx` — import the wrapper instead of GeographyMap; "See the street ↗ Opens Google Maps" link on listing cards (listings only).
- `tests/city-map.spec.ts` (new); `tests/backend-journey.spec.ts`, `tests/demo.spec.ts`, `tests/map-personalization.spec.ts` — selectors made map-agnostic.
- `package.json`, `package-lock.json` — maplibre-gl 6.17 (dependency), @turf/simplify 7.4, shpjs 6.2 (dev).
- Docs: `docs/backend.md`, `docs/data-review.md`, `README.md`, `docs/images/map-v2/*.png` (review screenshots).

## Logic and decisions
- **Footprint delivery.** 5.2 MB total (≈1 MB gzipped) is under the brief's 8 MB threshold, so there is no `/api/footprints/:area` route and nothing is added to the Worker. Files are imported with `import.meta.glob(…?url)`, so Vite emits them as hashed assets and the map fetches only the selected area's file ("All areas" fetches all four, once, cached).
- **Heights.** MassGIS publishes roofprints only; every block is 10 m with `heightSource: "default"`, said so in the manifest, the source strip under the map and the docs.
- **Fonts.** OpenFreeMap's glyph server hosts Noto Sans only (IBM Plex Sans and DM Sans return 404), so road names use Noto Sans; sub-area labels are HTML markers in DM Sans, which also made them clickable and testable.
- **Attribution.** MapLibre's AttributionControl renders a `<details>` element that two existing specs forbid, so attribution is a plain visible line in the footer label.
- **Worker URL.** MapLibre 6 resolves its web worker relative to its own module URL, which Vite's chunking breaks ("Worker failed to load"); `setWorkerUrl` now points at a Vite-bundled worker.
- **Phones.** `cameraForBounds` returns undefined when padding exceeds what a 320 px canvas allows, so framing retries with smaller padding; overlapping pins stack and overlapped labels hide after each camera move; the retention pan waits for a framing animation to end instead of cancelling it.
- **Default flipped to v2** in the same PR with `?map=v1` kept for one release, as Step 4 asks; the old Leaflet specs were made map-agnostic rather than deleted.
- **Honesty wording.** Legend says "Listing snapshot · availability unverified" (or "Sample home"), and the footer says "dated listing records" when the pins are MAPC rows; the brief's "Home for rent" implied availability the data does not verify (design doc: accuracy wins).
- **Deleted nothing.** `HousingMap.tsx` and `MapArtwork.tsx` have no importers but were left for Ved to remove; Leaflet stays because v1 still uses it.
- **Independent review** (final: 36 agents, 32 findings checked, 14 confirmed and fixed, 18 refuted as stale, style preferences or forced by the approved stack).
- **Review detail.** An adversarial review workflow (4 reviewers, up to 8 refuters each) ran against the uncommitted component; confirmed items were fixed before the final verify: ballpark marker (MultiPolygon), Recenter without homes, "0 T stops" on All areas, WebGL probe per render, keyboard rotation, canvas focus ring, quiet button contrast, attribution size, retention re-check, legend/footer wording, manifest vintage, blocks on the All-areas overview, header-card framing padding, overlays no longer intercept pointer events, Brookline T-stop count unknown.

## What worked / what didn't
- Worked: MassGIS hosted FeatureServer (25,948 → 29,617 features in bbox with paging), OpenFreeMap tiles, MapLibre in headless Chromium (WebGL via SwiftShader), the footprint pipeline is deterministic (re-runs produced byte-identical GeoJSON).
- Didn't, then fixed: worker URL in production builds; `<details>` from the attribution control; hover spec hitting the header card overlay; camera framing on phones; pin/label overlap on phones; framing cancelled by the retention pan; a network drop mid-run produced a 9.7-minute suite with 6 false failures (rerun clean).
- Not done: **Step 6a walk mode** (see Notes).

## Tests run
- `npm run lint` — clean. `npm run build` — ok; CityMap is a lazy chunk (≈1.1 MB, 299 kB gzip) plus a 520 kB MapLibre worker asset; main chunk unchanged.
- `npx playwright test tests/city-map.spec.ts` — 10 passed (5 specs × desktop + mobile); with the other map specs, 22 passed.
- `npm run verify` — exit 0 at 02:57: 11 backend tests, lint clean, build ok, 60 Playwright runs (30 specs × desktop + mobile), 3.1 min.

## Notes and follow-ups
- Siyu's sprites and a design pass on the overlays; OpenFreeMap vs PMTiles decision; phone feel check on a real device.
- Walk mode (Step 6a) is a follow-up commit on this branch after the PR is open.
- MassGIS license is "not specified" on the service; confirm before redistribution.

## Update 03:07 — Step 6a walk mode
- Added `src/components/walkMode.ts` (pure geometry: flatten tile road lines, snap a point to the nearest centreline, step ~8 m along it across vertices, list turns within 8 m with names from `transportation_name`, headings) and the walk-mode state, camera, HUD and controls in `CityMap.tsx` / `CityMap.css`.
- Entry: "Walk this street" on the header card at Level 2, or double-tap a road (dblclick zoom disabled; +/− remain). Exit: "Back to map" or Escape; camera, paint and maxPitch restored.
- Rendering: maxPitch 85 for this mode only, pitch 82 / zoom 19, cream sky via `map.setSky`, `fill-extrusion-opacity` 1 with vertical gradient; legend hidden at Level 2; low-poly by design.
- Movement: forward/back buttons, ArrowUp/ArrowDown, vertical swipe; ArrowLeft/ArrowRight pick the first/last turn chip. End of a segment shows a note suggesting a turn.
- Phones: DPR × canvas area over 3.5 M px, or under ~30 fps for 2 s, drops to pitch 65 with "Simplified view on this device". The core map never depends on this mode.
- HUD "See the street" link (§6b) at the current camera point.
- Tests: `tests/walk-mode.spec.ts` on both viewports (enter, two steps, a turn or a further step, Street View link, Escape, state restored, no app console errors). `npm run verify` exit 0 at 03:07: 11 backend, lint, build, 62 Playwright runs.
- Docs: `docs/backend.md`, `docs/data-review.md`, `README.md`.

## Update 10:05 — merged astra (PRs #10 and #12) into this branch

Ved asked for all three PRs to be merged and the site deployed. #10 and #12 merged cleanly into astra; this branch then took astra back in. Six files conflicted and were resolved by keeping both sides: `README.md`, `docs/backend.md`, `docs/data-review.md` (both November 9 sections kept), `changes/CHANGES.md` (entries 01, 02, 03 in time order), `package.json` (the footprints script plus the four new import scripts). In `src/components/NeighborhoodBackend.tsx` the V2.1 dashboard from #12 was kept and its map swapped from `GeographyMap` to `NeighborhoodMap`, so the Neighborhoods page now shows the city map inside the recessed well and still falls back to the flat map without WebGL or with `?map=v1`. The six map-screen smoke screenshots were re-rendered with the city map.

Tests: `npm run verify` on the merged tree, exit 0 — backend tests, lint, build, 70 Playwright runs passed, 8 mobile smoke skipped by design.
