# Change log: brief 20 §2, phone and small maps (2026-12-11 00:12, America/New_York)

Branch `fix/overnight-phone`, from `feat/map-all-areas`. Draft PR against `feat/map-all-areas`. Nothing merged, deployed or published.

## What was asked
Brief 20 §2: the site and the map at 390 px and on touch: nothing cut off, nothing overlapping, the map usable in the tier it gets, the card as a sheet, no controller or walk feature that traps a thumb. During the work the lead added: the same problem on Explore's small map at desktop width (about 550 x 280 px), to be solved by the size of the map stage, not the window.

## Files changed
- `src/map/compact.css` (new): every rule for a small map stage. Tools fold behind one button; Places, compass and Legend each get a row; the Places list opens inside the map; the walk bar is a strip along the bottom with the arrows above it; the credit line moves off the home pager; the first-visit hint waits on a short map.
- `src/map/MapNext.tsx`: a ResizeObserver marks the stage `data-nx-compact` ("narrow" under 420 px wide, "wide" for any other stage under 700 px wide or under 420 px tall) and `data-nx-short` (under 420 px tall); one "Map tools" / "Hide tools" button and `data-open` on the tools group; imports `compact.css` last.
- `src/map/touch.ts` (new): `touchScreen()`, the same test as `@media (pointer: coarse)`.
- `src/map/FirstHint.tsx`, `src/map/RoofCard.tsx`: on touch the hint and the roof tag say "Tap" and "Leave walk brings you back" instead of "Click" and "Esc".
- `src/components/CityMap.css`: under 600 px, Recenter moves down one row while the "Walk this street" chip shows (the chip covered half of it; this is the old map's layout too).
- `tests/map-phone.spec.ts` (new): the fold, the chips, the walk bar and leaving a walk at 390 px; the full tools at 1440 px.

## Logic and decisions
- Compact follows the map's own size, so one rule covers a phone (about 290 x 460), a small tablet (670 x 520), Explore beside the list at 1280 and 1440 (554 x 326) and the map beside an open Ask NestQ sidebar. The Neighborhoods map at 1280 and 1440 is 1150 x 520: never compact. Full screen makes the stage large and the full tools return by themselves.
- Fold, not remove: tour, photo, walk, Colour by, Time and Weather all stay one tap away behind "Map tools". Hidden outright on a short map: only the first-visit hint (it would cover the whole map; it is not marked as seen, so it shows on a bigger map later).
- Two things stay visible while folded because hiding them would hide a fact: an open "Colour by" legend and the "preview" note of the time and weather picker.
- The tier on a phone is "lite" (no three.js), from `tiers.ts` (`viewportWidth < 700`). Left as it is: the fold, cards, walks, Places and Colour by all work in lite.
- One change that reaches the large desktop map: the Places chip sits 12 px higher (`bottom: 56px`), because its bottom edge lay 6 px on the Legend chip at 1280 and 1440. Nothing else on a large map moves.
- Not changed: the layer pills row (Places / Transit / Homes / Records) scrolls sideways on a phone by design; the tap target of "Walk this street" (25 px tall) and of the home price pins (26 px); the compare table's sideways scroll.

## What worked / what didn't
- Worked: reading state from element boxes in my own Playwright scripts (every control's box and every overlapping pair), then looking at the screenshots.
- Didn't: headless Chromium without a GPU dropped the map to "simplified" after a few seconds, which hid the real phone picture; launching with `--use-angle=metal` fixed it. The first stylesheet used a window-width media query; replaced by the stage-size attribute after the lead's note.

## Tests run
- `npm run lint`: pass.
- `./node_modules/.bin/tsc -b`: pass.
- `npm run build`: pass.
- `npm run test:backend`: 159 of 159 pass.
- `playwright test tests/map-phone.spec.ts tests/map-next.spec.ts tests/map-walk-pad.spec.ts` against my own preview (port 4197, API on 8797): 9 passed, 8 skipped (the older map specs skip at 390), 1 failed once under load (`map-walk-pad` "Walk freely moves with W", walked too short a distance with load average 12) and passed when run alone.
- Not run: `npm run verify` and the whole Playwright suite (the lead runs them).
- My own scripts at 390, 375 and 768 px (touch emulation) and 1280 and 1440 px: results in `terminal-knowledge-transfer/2026-12-11_*_overnight-p3-phone.md`; screenshots in `outputs/overnight-shots/phone/`.

## Notes
- Not checked: a real phone, Safari, a real controller.
- For Siyu: the look of the "Map tools" button and of the walk strip; whether tools should stay folded on a tablet; the 25 px "Walk this street" chip.

## Update 00:30
- `src/styles/redesign.css`: from 741 to 860 px wide (a small tablet held upright) the nav island was wider than the screen and "Landlords" was cut off (old and new map alike). The place label "Boston, MA" steps out in that range and every link fits. Measured at 741, 768, 800, 860, 861 and 900 px: the last link ends inside the island at each. 740 px and under (the menu button) and 861 px and over are not touched.
- Checks after this edit: lint, typecheck and build pass.
