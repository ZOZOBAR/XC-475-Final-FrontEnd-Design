# Dec 11 · Map UI simplified, CDS model, local planes

## What was asked
Siyu: the living map (PR #69) has too many controls on screen; fold them the way the Figma page "Map UI · simplified" (967:159) shows. Use Fluent 3D emoji. Make the aircraft work. Model BU's Center for Computing & Data Sciences, where Demo Day is held.

## Files changed
- `src/map/simpleTools.css` (new): "Map tools" folds every tool on every map size; open, one white column card; one-line hint; live chip layout.
- `src/map/MapNext.tsx`: fold button with Fluent icon and chevron; camera icon on Save a photo.
- `src/map/Tour.tsx`, `src/map/Walk.tsx`: Fluent icons on Play the tour and Walk freely.
- `src/map/LiveLegend.tsx`: chip reads "Live · N"; a Fluent icon per feed (train, bus, airplane, bicycle, weather).
- `src/map/FirstHint.tsx`: one line, ✕ to close (still named "Got it"), fades after 8 s.
- `src/map/three/layers/models.ts`: code-built CDS (podium + four offset tower blocks with green terraces + open pavilion, 93 m).
- `src/map/nextConfig.ts`: a Fenway tour stop at CDS.
- `backend/server.mjs`: serves `/api/live/planes` locally, same function as the Worker.
- `public/design/emoji/`: camera, person_walking, artist_palette, airplane, bus (Microsoft Fluent Emoji, MIT); README rows added.
- `tests/map-next|map-walk-pad|map-phone|map-areas.spec.ts`: open "Map tools" first (behaviour changed by design).

## Logic
- Folded is the default. Facts never fold: an open "Colour by" legend and the time/weather "preview" note stay visible.
- While the tour or a walk runs the fold button leaves the markup, so their bars keep the old layout.
- Colour keeps one meaning in the live list (green live, grey paused/down); the icons add the fun.
- CDS is a stylised stand-in, not a survey. Published facts: 19 storeys, 305 ft / 93 m, five-storey podium, staggered green-roofed terraces (BU, BPDA, STRUCTURE magazine). Plan sizes and offsets are estimates. Anchor from the OSM point of the Saxbys café on its ground floor. The City footprints predate the building (finished 2022), so nothing was drawn there before.

## What worked / what didn't
- Folding checked by screenshot at 1440 (folded and open).
- The 3D model and live chip only draw in the full tier; headless Chrome steps down to "simplified", so they still need a look on a real GPU (Siyu's Mac).

## Tests run
- `npx tsc -b`: pass. `eslint` on changed files: pass. `npm run build`: pass.
- `playwright test map-next map-walk-pad map-phone map-areas`: 15 passed, 15 skipped by design, 2 failed. The 2 (map-next lite tier, fallback) fail the same way on the untouched release branch here: the frame-rate watchdog steps down on this slow machine (also noted in PR #64).
- Full `npm run verify` not run (time before Demo Day).

## Notes
- Base is `feat/overnight-release-candidate` (PR #69), not `demo-day`: the living map exists only there. The PR targets that branch.
- Production aircraft still need the Worker deployed (Ved).

## Update 10:38
- Full screen: "Exit full screen" and "Map tools" share one height (40 px), one top line and a 10 px gap (phones: the exit pill is icon-only, name kept for screen readers). Checked by screenshot.
- CDS now lines up with the real map: OpenStreetMap already maps it as 18 stacked parts with their own bottom and top heights (0–5 m up to 74–89 m, colour tag #5a81a0). The model raises each part from the basemap tiles, so outline, offsets and heights are OSM's, not estimates; exposed lower tops are green terraces. The drawn version stays only as a fallback if the parts are not found.
- Merged demo-day (PR #69 was merged); PR #70 now targets demo-day.
- Checks: tsc, eslint, build pass. The 3D view itself still needs a look on a real GPU.

## Update 10:50
- Explore keeps the classic map: new `livingMap` prop on CityMap (default true); ExplorePage passes false. The living map's tools, live chip, aircraft credit and hint had crowded the small Explore map. Neighborhoods keeps the living map.
- Narrow map cards: layer pills turn icon-only (words still read by screen readers); no stretching to the search width.
- Why the Explore map looked worse locally: the list column had been dragged wider (saved per browser as `nestq-explore-list`), so the map card was narrow and its header wrapped; plus the living map's extras. Default list width is 560 px.
- Checks: tsc, eslint (0 warnings on changed files), build; map-calm + brief14 Explore specs 8/8.
