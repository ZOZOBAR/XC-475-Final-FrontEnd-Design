# Change log: 16-map-fenway (2026-12-10 16:35, New York time)

## What was asked
Brief 16: make the Neighborhoods map of Fenway something a person can explore: a building's
roof card with the site's own data and AI review, three.js layers from the start with a
fallback that always leaves a working map, colour by data, a guided tour and free walk. All
behind one owner switch, Fenway only through config, no backend or prompt change.

## Files changed
- `src/map/nextConfig.ts`: the one owner file. Master switch, tier cap, every feature and layer switch, one entry per area (Fenway on).
- `src/map/nextFlags.ts`: URL overrides for Ved (`?map=next`, `?tier=`, `?layers=`, `?wx=`, `?fail=`).
- `src/map/tiers.ts`: start tier and the watchdog, as pure functions.
- `src/map/buildings.ts`, `areaData.ts`: joins City parcels and listings to drawn footprints; colour values and scales.
- `src/map/sceneLayer.ts`: the one MapLibre custom layer (camera matrix for the roof card; host for three.js).
- `src/map/blockPaint.ts`, `focus.ts`: feature-state colour, lift and focus on the existing blocks layer.
- `src/map/RoofCard.tsx`, `roofAnchor.ts`: the roof tag and roof card, pinned to the roof without React state per frame.
- `src/map/ColourBy.tsx`, `Tour.tsx`, `FreeWalk.tsx`: features B, C and D.
- `src/map/MapNext.tsx`, `mapNext.css`: the single component CityMap mounts; tiers, watchdog, world state.
- `src/map/three/host.ts`, `types.ts`, `layers/*.ts`: the lazy three.js scene and its ten layers (water, sky, shadows, models, trains, planes, probe, night, focusGlow, weather).
- `src/map/sunPosition.ts`: the sun's direction over Boston for the shadows.
- `src/components/CityMap.tsx`: one lazy mount point, `promoteId` on the footprint source, the old building panel and "Inspect building" chip step aside while the roof card is on, flat weather rests while 3D weather draws. No behaviour change with the switch off.
- `src/components/BuildingCheck.tsx`, `src/data/buildingLookup.ts`: one `export` each so the card reuses them.
- `src/App.tsx`: listens for `nestq:open-persona` so the review's persona link works from the map.
- `tests/map-next.spec.ts`: switch off, roof card path, fallback.
- `package.json`, `package-lock.json`: `three` and `@types/three`.

## Logic and decisions
- Listing to building only through a verified parcel match; a verified match to a parcel outside the residential index is a non-housing match and is attached nowhere.
- A small roof tag when close, the full card on click: a full card on every pan would cover the map.
- Planes are sample paths with a label on the map: adsb.lol and adsb.fi send no CORS header, OpenSky allows only its own site, airplanes.live needs a key, and the brief forbids a Worker route.
- "Bloom" is additive halos, not a post-processing pass: a second full-screen pass inside MapLibre's frame costs more than it gives.
- When the visitor chooses an hour the real sky does not have, the sun is placed for that hour (mid-morning for Day); otherwise it is the real sun.
- Trains are drawn at street level even where the line is in a tunnel; ballpark and trees are decoration.

## What worked / what didn't
- Worked: three.js on MapLibre's own WebGL context with `resetState()` around each pass; 60 fps with every layer on (headless Chrome, real GPU).
- Not done: real post-processing bloom; live aircraft; Allston, Brighton and Mission Hill are config entries only (`enabled: false`) and untested.
- Not handled: after a real WebGL context loss MapLibre drops custom layers; the map falls to lite and the card still opens, but the roof anchor is not re-added until reload.

## Tests run
- `npm run lint`: pass. `npm run build`: pass.
- `playwright test tests/map-next.spec.ts tests/map-calm.spec.ts tests/city-map.spec.ts tests/walk-mode.spec.ts`: 17 passed, 11 skipped (mobile skips), 0 failed.
- Own scripts at 1440 px: roof card on every tab, AI review, colour by (3 modes), tour end to end (35.3 s), free walk, forced failures (`?fail=probe|chunk|context|slow`), CPU throttled 20x.
- Not run: full `npm run verify`, axe, 390 px.

## Notes
- The card has not been checked with the Ask NestQ sidebar open (the map column is about 385 px wide then); it is clamped inside the map by code, not yet by eye.
- Sizes and colours of the new surface are provisional: there is no Figma frame.
