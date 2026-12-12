# Brief 21: all five areas at once, zoom in Walk freely, Q and E on the map

Branch `feat/map-all-areas-at-once` (from `origin/demo-day` at `7c8b5c3`). Not merged, not published.
Written 2026-12-11 20:45 New York time. The work was done in two sessions: the first stopped when the laptop died
(commits `efde13d`, `726b5f2`, `6f5d07b` and one uncommitted change); the second (this log) committed that change,
wrote the spec, ran the checks, took the screenshots and fixed what they showed.

## What was asked
- Draw all five neighborhoods at once on the Neighborhoods map (game look, data, roof cards, focus, colour-by, places
  and walk in whichever area the camera is over), smooth at 60 fps, with an owner switch `features.allAreasAtOnce`.
- Two control fixes first: zoom inside "Walk freely" (and "Walk this street"), and Q / E turning the plain map.

## Files changed
- `src/map/walk/engine.ts`, `src/map/Walk.tsx`, `src/map/actions.ts`, `src/components/CityMap.tsx` (zoomTo): the walk engine owns zoom while walking: wheel, pinch, + / - and the controller zoom from street level (18.4) out to 16 with no snap back.
- `src/map/rotateKeys.ts` (new), `MapNext.tsx`, `FirstHint.tsx`, `GamepadUi.tsx`: Q and E turn the plain map while held, not while typing or walking; named in the hint and controller help.
- `src/map/cityArea.ts` (new): one box around all enabled areas, the 3D scene's "area" when all are drawn.
- `src/map/three/layers/cityBuildings.ts` (new): the game look for every area, cheap version per area, full detail in 400 m tiles near the camera (zoom 15.8+), sliced building; `lean()` frees the CPU copies after upload.
- `src/map/MapNext.tsx`, `CityMap.tsx`: every area's footprints and data load (selected first), the area under the camera is live, one combined picker, the roof card names the building's own area.
- `src/map/nextConfig.ts`, `nextFlags.ts`: switch `features.allAreasAtOnce` (on), layer `farAreas` (watchdog drops it first), `?areas=one` and phone widths keep one area.
- `src/map/three/host.ts`: in the city scene the sun's shadow box follows the camera; `stats()` for the report.
- `src/map/three/layers/models.ts`: CDS is built on "idle" in the city scene, only at zoom 14.5+ with CDS on screen (this session; see Logic).
- `src/map/three/layers/water.ts`: the city scene builds the water mesh from zoom 14 (this session).
- `src/map/sceneLayer.ts`: the zoomed-out area names stay above the 3D scene (this session).
- `pick.ts`, `buildings.ts`, `night.ts`, `buses.ts`, `bikes.ts`, `shared.ts`, `index.ts`, `types.ts`: small hooks for the city scene.
- `tests/map-controls.spec.ts` (first session), `tests/map-all-areas.spec.ts` (this session).

## Logic
- Off switch: `features.allAreasAtOnce: false` in `nextConfig.ts`, or `?areas=one` for one visit, gives the old one-area map.
- CDS fix: in the city scene `buildCds()` read every basemap building in every loaded tile (60 to 100 ms frames at load).
  Also, idling at street zoom in another area counted as a failed try and would have built the estimated rectangle.
- Water fix: below 14.2 the ripples fade to nothing, so the mesh only repeated the flat map water; at city zoom over a 9 km box it cost about 0.7 s of main thread in the first seconds.
- Area names: `raise()` moved the 3D layer above everything, which hid every area's name once all five were 3D.

## What worked / what didn't
- Worked: all five drawn, 13,334 buildings; roof card by a real click in Allston with Fenway's tab pressed; 60 fps idle, flying and walking on the Apple GPU.
- Didn't fully: during load, 1 to 3 frames of 67 to 100 ms remain (one area: 1 frame of 67 to 83 ms on the same runs). The brief asks for none over about 50 ms.
- The machine was loaded the whole session (restart, Spotlight indexing, file sync: load average 10 to 41), so lite-tier specs that depend on frame rate failed for both modes.

## Tests run
- `npm run typecheck`, `npm run lint`, `npm run build`: pass.
- `npm run test:backend`: 174/174 pass.
- Map specs (desktop, 10 files): 27 passed, 16 skipped (phone-only), 3 failed at load average 34 to 38: `map-next` "lite tier" and "fallback" (watchdog drops to "simplified"; the same two fail with `?areas=one` in the same run, and Siyu's 09:56 log records them failing on the untouched base) and `map-controls` Q/E (turned 25° in 0.8 s at low frame rate; the turn caps each frame's step at 50 ms on purpose; 85° in 1 s on the GPU run). First run at load average about 18: 29 passed, only the `map-next` lite test failed.
- `tests/map-all-areas.spec.ts`: Allston card and `?areas=one` pass; "every area loads" timed out once waiting for the map at load average 20 and passed in the full run.
- GPU script (`--use-angle=metal`, Apple M5): numbers in the brief 21 report.

## Notes
- Report and screenshots: `terminal-knowledge-transfer/2026-12-11_2045_map-all-areas.md` and `terminal-knowledge-transfer/screenshots-map-all-areas-dec11/` in the main folder (not in git).
- The "about 90 MB less heap" for `lean()` is the first session's measurement; not measured again.
- No recording of the control fixes was made in this session; screenshots and the map-controls spec with real key and wheel events instead.
