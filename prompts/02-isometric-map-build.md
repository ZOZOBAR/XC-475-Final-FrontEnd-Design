# Ved — Brief: build the NestQ 2.5D map in one Claude Code session

**For:** Claude Code (CLI, Cursor), bypass permissions, Ved's GitHub, local clone of `VedantKejariwal/xc475Codebase`.
**Goal:** Replace the flat Leaflet map with a tilted, warm, 3D-block map in Dhruv's style, driven by real building geometry, in one session. Branch `astra-map-v2` off `astra`. Open a draft PR against `astra`. Do not merge, do not deploy, do not touch `main` or `MVP1-Final`.

Paste everything below the line into the session as the first message.

---

Follow `CLAUDE.md` at the repo root for comment format (Syntax / Logic / Connection) and the `changes/` log. Prompt file name for the log: `02-isometric-map-build.md`.

You are working in `xc475Codebase` on branch `astra` (NestQ, React + TypeScript + Vite, Leaflet map, Node 24 backend in `backend/`, scripts in `scripts/`). Read `docs/backend.md`, `src/components/GeographyMap.tsx`, `src/components/GeographyMap.css`, `src/App.tsx`, `src/screens.tsx`, `scripts/refresh-neighborhoods.mjs`, `backend/api.mjs`, `tests/*.spec.ts` and `playwright.config.ts` before changing anything. Keep the existing API contract and all existing routes working.

## Outcome
A new map component that renders like a stylized isometric city: tilted camera, extruded building blocks in NestQ's warm palette, parks/water, neighborhood outline, MBTA stops, price pins synced with the home cards, two zoom levels (neighborhood overview → street level), header card, legend, +/− controls, and a hint "Tap + or [sub-area] to drop to street level". Real coordinates. Footer label: "Stylized · real geometry · sample listings".

## Stack decisions (already approved by Ved)
- `maplibre-gl` replaces `leaflet` for this component. Remove the Leaflet dependency only if nothing else imports it after the swap.
- Basemap: OpenFreeMap vector tiles (`https://tiles.openfreemap.org/styles/liberty` as the source definition; write our own style layers, do not use their visual style). Attribution: "© OpenFreeMap © OpenMapTiles Data from OpenStreetMap".
- Buildings: MassGIS Building Structures (2-D) — download via `scripts/download-footprints.mjs` (below), clip to the four pilot planning areas (allston, brighton, fenway, mission-hill) using the polygons already in `backend/data/neighborhoods.json`, simplify lightly, write `backend/data/footprints/{area}.geojson`. Extrude with a `height` property: use the source height field if present, otherwise `stories * 3.2` if present, otherwise 10 m.
- Delete `src/components/HousingMap.tsx` and `src/components/MapArtwork.tsx` only if `grep` confirms nothing imports them.

## Step 1 — data script (automated, repeatable)
Create `scripts/download-footprints.mjs` in the same style as `scripts/refresh-neighborhoods.mjs`:
1. Fetch MassGIS Structures for Boston. Preferred: the ArcGIS FeatureServer query endpoint with `where=1=1`, `geometry=<pilot bbox>`, `f=geojson`, paging with `resultOffset` (maxRecordCount is typically 2000). Find the current MassGIS "Building Structures (2-D)" service URL from massgis docs at run time; fall back to the MassGIS shapefile download + `shpjs` if the service is unavailable. Record the source URL, retrieval timestamp and sha256 in `backend/data/footprints/manifest.json`.
2. Point-in-polygon / intersects against the four pilot polygons; keep features intersecting any pilot area; tag `area`.
3. Simplify with `@turf/simplify` tolerance ~0.000005; drop features under 20 m².
4. Write one GeoJSON per area plus the manifest. Add `npm run refresh:footprints`.
5. Add a manual GitHub Actions workflow `.github/workflows/refresh-footprints.yml` mirroring `refresh-neighborhoods.yml` that runs the script and uploads the output as an artifact.
Run it now and commit the output. If the files total more than ~8 MB, serve them from the Worker/Sites snapshot instead of bundling (see `scripts/build-api-worker.mjs`) and add `/api/footprints/:area`.

## Step 2 — map component
Create `src/components/CityMap.tsx` (+ `.css`) exposing the **same props** as `GeographyMap` so `screens.tsx` and `evidenceScreens.tsx` swap the import without other changes. Behind a flag first: `localStorage["nestq-map"] === "v2"` or `?map=v2` selects `CityMap`; default stays `GeographyMap` until Step 4.

Rendering:
- `maplibregl.Map` with `pitch: 55, bearing: -30, antialias: true, maxPitch: 65`, `dragRotate: false` (keep the fixed isometric feel), `touchZoomRotate.disableRotation()`.
- Style: canvas `#EFE6D9`; land/landuse neutral warm; `park` fills `#A7C98A` with `#86B46B` outline; water `#6FA8DC`; roads `#D9CFC2` with casing `#C4B7A6`; no basemap labels except road names at zoom ≥ 16 in IBM Plex Sans (use OpenFreeMap glyphs).
- Buildings: `fill-extrusion` layer from the pilot footprints GeoJSON sources. Color by a deterministic hash of feature id into Siyu's brown/cream ramp: `#B5583F, #8E3B2C, #C9743F, #E5D1C4, #F0E6DF, #9A7B64, #6E5546`; `fill-extrusion-height: ["get","height"]`; `fill-extrusion-opacity: 0.95`; base 0.
- Selected neighborhood polygon: line `#6E5546` width 2; other pilot polygons line `#C9B7A7` width 1; non-pilot polygons hidden.
- MBTA stops: symbol layer, circle `#FFFFFF` with `#2E2E2E` ring and a "T" text; label the stop name at zoom ≥ 15.
- Sub-area labels (overview level only): hand-curated per pilot area in `src/data/subAreas.ts` (e.g. Fenway: West Fens, East Fens, Kenmore, The Fens, Fenway Park, Longwood edge). Mark the file header "informal area names, not official boundaries". Render as symbol layers in DM Sans bold with a halo.
- Price pins: HTML markers (`maplibregl.Marker` with the existing `.home-price-pin` button) so the existing CSS, keyboard focus, `is-active` state and `onHomeSelect` behavior carry over. Keep the co-located fan-out logic from `GeographyMap`.
- Header card (top-left): "NESTQ · YOU PICKED" eyebrow, area name, one-line description from `areaProfiles` if present, chips: `{n} homes`, `{k} T stops`, `From ${min}`. Reuse existing card/chip classes.
- Legend (bottom-left): Home for rent / Selected / Parks / Water / Ballpark. Zoom controls (top-right): + and −. Hint text next to them.
- Two levels: Level 1 = `flyTo` the area bbox at zoom ~14.5; Level 2 = zoom ≥ 16.2 shows street labels, hides sub-area labels, shows per-pin sublabels ("2 BD · PETERBOROUGH" built from `beds` and the street token of the listing address when available, otherwise "2 BD"). Clicking a sub-area label or pressing + from Level 1 drops to Level 2 centered on that sub-area.
- Camera retention on selection exactly as `GeographyMap` does today (`panTo` only if the selected point is outside the padded bounds). "Recenter" button kept.
- Reduced motion: respect `prefers-reduced-motion` (no fly animations). WebGL unsupported → render the existing `GeographyMap` instead and log once.
- API failure → same `role="alert"` + "Retry map" pattern as today.

## Step 3 — tests
- Update or add Playwright specs so the existing 25 specs still pass with the default map, then run the map specs with `?map=v2`: pins render, selecting a pin selects the card and vice-versa, + drops to Level 2, legend/header present, 503 route shows alert + retry, no console errors, both viewports.
- Add a backend test for `/api/footprints/:area` if created.
- `npm run verify` must pass. Fix lint/type errors you introduce; do not loosen rules.

## Step 4 — flip the default
Once verify is green with `v2`, make `CityMap` the default and keep `GeographyMap` reachable via `?map=v1` for one release. Update `docs/backend.md` (new script, workflow, data source, attribution) and `README.md` run instructions. Record data provenance and the "informal sub-area names" caveat in `docs/data-review.md`.

## Step 5 — hand back
- Commit in small steps with clear messages. Push `astra-map-v2`. Open a **draft** PR against `astra` titled "Map v2: tilted 2.5D city map from real footprints". In the PR body: what changed, data source + license + retrieval date, bundle size delta, test results, screenshots at 1440 and 390 for Fenway and Allston at both levels, open items (Siyu sprites, phone feel check, OpenFreeMap vs PMTiles).
- Do not deploy. Do not merge. Do not email anyone.
- Then continue to Step 6 and add its commits to the same PR, updating the PR body.

## Step 6 — stretch: walk mode and the real street (do after Step 5's PR is open; push as follow-up commits to the same branch)

### 6a. Walk mode (same engine, same data)
- Entry: at Level 2, a "Walk this street" button on the header card, or long-press/double-tap a road. Exit: an always-visible "Back to map" button and the Escape key.
- Camera: `pitch: 80–85, zoom: 18.5–19.5`, `maxPitch` raised to 85 for this mode only. Position the camera on the nearest road centerline to the tapped point; derive centerlines from the OpenFreeMap `transportation` source layer via `map.querySourceFeatures`, or precompute from OSM into `backend/data/footprints/{area}-roads.geojson` if query results are too sparse at that zoom.
- Movement: on-screen forward/back controls plus keyboard arrows and swipe; the camera eases along the centerline in ~8 m steps (`easeTo`, 250 ms, respect `prefers-reduced-motion` → instant). At an intersection, show up to four turn chips (street names) and let the user pick.
- Rendering in walk mode: raise `fill-extrusion-opacity` to 1.0, add a `fill-extrusion-vertical-gradient` so walls shade toward the base, show pins as floating labels on the building faces, hide sub-area labels, show street-name labels at the horizon. Sky: style `sky` layer in a warm cream, not blue. It will look low-poly (no windows/doors/textures) — that is the intended look; do not add three.js or texture layers in this pass.
- Phones: if `devicePixelRatio * canvasArea` exceeds a threshold or frame time drops below ~30 fps for 2 s, fall back to pitch 65 and say "Simplified view on this device". Never block the core map on walk mode.
- Tests: one Playwright spec per viewport — enter walk mode, step forward twice, take a turn, exit, map state restored, no console errors.

### 6b. The real street (one line, do it regardless)
- On each listing card and in the walk-mode HUD, add a "See the street" link that opens Google Street View at the listing's coordinates in a new tab: `https://www.google.com/maps/@?api=1&map_action=pano&viewpoint={lat},{lng}`. Plain link, no API key, `rel="noopener"`. Label it "Opens Google Maps". If the team later prefers an open source, swap to a Mapillary viewer link; do not embed either in-page in this pass.

## Placeholders you draw yourself (Siyu may replace later)
Simple SVGs in `public/map/`: ballpark (green diamond in a dark-green ring, used only for Fenway Park's footprint id), T roundel, tree (used sparsely along park edges at Level 2). Keep them under 2 KB each. No real logos or trademarked marks — a plain circle with the letter T, not the MBTA logo.

## Constraints that must hold
- No invented data. Baths, heating, walk minutes and building match stay `null`/"Not verified" exactly as the API returns them.
- Scripted reviews stay labeled "Scripted".
- Keep `VITE_API_BASE_URL` public and secrets server-side (there are none for this work).
- Preserve every existing route, URL and screen.

If something in this brief conflicts with what you find in the code, prefer the code's existing contract and note the conflict in the PR body.
