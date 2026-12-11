# Change log: brief 18, phase 1 of the overnight build (Fenway finished)

## What was asked
Fix "Walk this street" so it is smooth; add a game controller; add NestQ birds, live buses and Bluebikes docks with a "Live" legend; a time and weather filter; place cards written ahead of time from web sources; fix three AI hand-over points; keep everything behind the map upgrade's switch. Ved was away: choices were the lead's and are listed under Logic.

## Files changed
The walk (new engine):
- `src/map/walk/engine.ts` (new): one frame loop for "Walk freely", "On the street" and controller flight. Smooth speed and turn, a camera that trails the walker, a held-frame counter.
- `src/map/walk/roads.ts` (new): the street network read from the map's own tiles.
- `src/map/walk/collide.ts` (new): buildings stop the walker; it slides along walls and is never held in a pocket.
- `src/map/Walk.tsx`, `src/map/walk.css` (new; `FreeWalk.tsx` removed): the walk bar, junction buttons, heads-up card, north dial.
- `src/map/actions.ts` (new): a small action bus so the map, the controller and the components do not import each other; the mark that tells CityMap "this camera move is one walk frame".
- `src/components/CityMap.tsx`: its `moveend` listeners skip walk frames (this was the stutter: marker layout and a full re-render ran on every frame); "Walk this street" hands over to the new engine when the upgrade is on; hour and weather state; the remote switch; full screen uses the page element so the sidebar stays; `arrival` prop.

Controller:
- `src/map/gamepadConfig.ts`, `src/map/gamepad.ts`, `src/map/GamepadUi.tsx`, `src/map/gamepad.css` (new): standard-layout controller through the browser's Gamepad API; every mapping in one config object; a notice on connect and a help list.

Look and controls:
- `src/map/TimeWeather.tsx` (new): Time (Auto, Day, Dusk, Night) and Weather (Live, Clear, Cloudy, Rain, Snow, Fog), with a "Preview" note whenever the picture is not the real Boston sky. `?time=` in `nextFlags.ts`.
- `src/map/three/layers/buildings.ts`: lit windows at night are spread evenly (about 45 %).
- `src/map/photo.ts`, `src/map/FirstHint.tsx` (new): "Save a photo" with a caption strip naming the sources; a one-time hint.
- `src/map/MapNext.tsx`: mounts all of the above; the one-time arrival flight on the Neighborhoods page.
- `src/map/mapNext.css`: tools as one compact toolbar.
- `src/map/remoteSwitch.ts`, `public/site-flags.json` (new): the upgrade can be switched off for everyone by editing one small file on the site, without a rebuild.
- `src/map/nextConfig.ts`, `src/map/nextFlags.ts`: a switch for every new feature and layer.

Merged helper branches (their own reports are in terminal-knowledge-transfer/):
- `feat/map-p1-birds`: `src/map/three/layers/birds.ts`, seven NestQ birds in one draw call.
- `feat/map-p1-live`: `src/live/mbtaBuses.ts`, `src/live/bikeDocks.ts`, `src/map/three/layers/buses.ts`, `bikes.ts`, `liveKit.ts`, `src/map/LiveLegend.tsx`.
- `feat/map-p1-places`: `scripts/import-places.mjs`, `scripts/prewrite-places.mjs`, `scripts/check-places.mjs`, `backend/places-check.mjs` and its test, `backend/data/places/`, `public/places/`, `src/map/Places.tsx`, `PlaceCard.tsx`, `placesLayer.ts`, `places.css`; rows in `backend/data/manifest.json`; sections in `docs/backend.md` and `docs/data-review.md`.
- `feat/map-p1-ai`: `src/data/chat.ts`, `src/components/AiBox.tsx`, `PageAiBox.tsx`, `ListingReviewCard.tsx`, `HelperChat.tsx`, `AboutYouLink.tsx` (new), `src/map/RoofCard.tsx`, `tests/ai-continuation.spec.ts` (new).

Tests:
- `tests/map-walk-pad.spec.ts` (new): faked controller, both walks, time and weather, the hint.
- `tests/listing-review.spec.ts`: one expectation changed by the AI branch (a repeat question no longer sends the review twice).

## Logic and decisions
- The stutter was not the 3D scene. `map.jumpTo` fires `moveend` on every call and CityMap did its end-of-move work (marker layout, clustering, street lights, a state update) on every walk frame. Walk frames are now marked and skipped; one plain `moveend` follows when the walker stops.
- Street walk no longer needs a listing within 150 m: any street in the area can be walked.
- Walking straight at a wall slides the walker along it; 0.6 s of pushing without progress lets it pass until it is on open ground (found by the new spec at 58 Queensberry St).
- The hour defaults to Auto inside the upgrade: a late-afternoon visit opens at dusk unless Day is chosen or `?time=day` is in the link.
- Place markers start at zoom 15.6 (street level); below that the count bubbles covered the buildings.
- The Neighborhoods page flies down once per area to zoom 14.9 so the painted buildings fill the map; Explore keeps every home in view as before.
- Controller buttons are named by position ("Bottom button"), not by symbol.
- "Ask about this place" was not built: the chat route is listing-centred and an honest version needs a new guarded route.

## What worked / what didn't
- Worked: both walks at 60 frames a second for 60 s each on the built site (below); all fallbacks; the remote switch.
- Didn't: the MBTA's keyless limit is per IP; with several test servers on one machine it answered 429 about half the time. The map hides the vehicles and the legend says so. A free MBTA key in `VITE_MBTA_KEY` is the fix and is Ved's to set.
- Not done: a real PS5 controller was not in the room (faked in the test); see the two-minute checklist in the phase report.

## Tests run
- `npm run verify` on the merged branch (before the last three commits): backend 159 of 159; lint clean; build passes; browser tests 220 passed, 132 skipped, 2 failed. The 2 failures (`layout-baseline`: explore at 390 px, decision at 1440 px) fail identically on `feat/map-p1-birds`, which has none of tonight's interface changes: the stored baseline is stale. Not updated here because the file says to show Siyu first.
- After the last commits: `eslint .` clean; `npm run build` passes; twelve map-related spec files, 69 passed, 55 skipped (desktop-only or feed-off), 0 failed; `tests/map-walk-pad.spec.ts` 4 of 4.
- Frame rate, built site, 1440 x 900, real GPU (Metal), Fenway, all 13 layers on: idle 60 fps, worst frame 16.8 ms; "Walk freely" 60 s: 60 fps, no frame over 25 ms; "On the street" 60 s over three streets: 60 fps, one frame of 33 ms, none over 50 ms.
- Remote switch, on a build with the master switch on: `{"mapNext":"off"}` leaves the classic map (no upgrade mounted, first visit and reload); `?map=next` still forces it for the owner; a missing file leaves it on.
- Roof card AI against the local Worker with the real key: the review arrived and showed in the card.

## Notes
- AI dollars in this phase: 5.87 (places) + 0.15 (AI checks) = 6.02.
- Open, needs a backend PR with the chat evals: the chat sometimes "corrects" itself after "Dig deeper" (4 of 8 fact questions in the helper's run); the card and the chat read the closed-violations count from different places.
