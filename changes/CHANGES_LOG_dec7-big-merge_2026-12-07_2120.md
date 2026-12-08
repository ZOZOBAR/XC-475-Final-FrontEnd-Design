# Dec 7 evening — big merge: team's demo-day + our designs (Siyu)

## What was asked
Siyu: "把全部改动改进去融起来" — keep the strengths of the team's latest version (demo-day, nestq.org), build our approved Figma designs on top, then sync the branch. Charts follow the live site; our front-end details stay.

## Files changed
- `changes/CHANGES.md` — merge conflict resolved; entries kept in time order.
- `src/pages/ComparePage.tsx`, `src/components/HomeCharts.tsx` — Compare chart back to the team's "How each home scores" (one score graph per home); our "Where each home sits" removed. Photo-height summary box kept.
- `src/pages/PropertyPage.tsx` — "How it compares" score meters back as on nestq.org; records fold, flag line and shorter rows kept; 15-minute walk moved under the listing review.
- `src/styles/redesign-pages.css` — score-row CSS restored; position-line CSS removed; walk H′, quiz emoji and home bento styles added.
- `src/live/weather.ts` — reads the 13 newest KBOS reports; wind from the newest report that has it (90 min); no-wind readings not cached.
- `src/HomeStory.tsx` — quiz emoji (money bag, bed, chips, speech balloon, sparkles); "Three steps" replaced by the feature bento.
- `src/components/HomeFeatures.tsx` (new) — map card, live "<area> right now" card, building check with the address box.
- `src/live/areaAnchors.ts` (new) — station anchors and sky icon shared by Neighborhoods and Home.
- `src/components/AreaRightNow.tsx` — imports the shared anchors and sky icon.
- `src/pages/LandlordsPage.tsx` — opens with the address handed over from Home, already checked.
- `src/pages/ExplorePage.tsx`, `src/pages/NeighborhoodsPage.tsx`, `src/components/CityMap.tsx` — empty-state map, "How it feels" cityscape, Fluent day/dusk/night icons.
- `src/components/WalkCircle.tsx`, `src/data/walkPlaces.ts` — H′ walk card; place coordinates read when present.
- `scripts/import-walk-places.mjs`, `public/walk/*.json`, `backend/data/manifest.json` — each place keeps its point; data re-run.
- `scripts/build-hero-banner.mjs`, `public/brand/nestq-banner.svg` — natural bird motion, crescent moon glow.
- `public/design/emoji/*` (4 new Fluent icons, README), `public/design/home-map.webp` (new).
- Tests: `tests/home-graphs-bird.spec.ts`, `tests/v4-demo-path.spec.ts`, `tests/live-city.spec.ts`, `tests/security.spec.ts`, `tests/weather-wind.spec.ts` (new).
- `docs/data-review.md` — walk points and weather notes.

## Logic
- Charts: the team's live charts win (Siyu: "正式网站的图表非常漂亮"). Ratings themselves stay on hold.
- Wind: Logan's 5-minute reports often carry only gusts; `/latest` also lagged ~50 min. Reading 13 reports always includes a full hourly one.
- Walk card: motion layout animation (transform-based FLIP), 280 ms on cubic-bezier(.2,0,0,1), other tiles 20 ms apart, rows fade in from 160 ms; Esc/✕ close; reduced motion follows the system.
- Walk links: Google Maps walking directions only when both the home pin and the place point exist (no name searches).
- Home bento: Dhruv's earlier rule "one way in (the questions), no links in the three steps" is superseded by Siyu + the professor: the three features are shown and linked on the first screen.
- Banner: rand() call order unchanged, so the houses and windows are identical (283 lines compared).
- Not done this round (Siyu: a later, separate feature): extra living-card states beyond the walk card.
- Legacy-only emoji spots (old Listing card, LandlordLab) left as they are: not on the live pages.

## What worked / what didn't
- Merge was clean except the change log.
- First test runs reused a stale preview server; restarting it fixed the weather and security tests.
- Phone layouts needed two passes (walk chip, home map card, live tiles).
- Known failure, not from this work: `v4-demo-path` "Neighborhoods has five tabs…" on desktop (Back Bay caveat reads empty under the test's API server; already listed as pre-existing in bff66b5/dc81c67; the caveat shows in the browser).

## Tests run
- `npm run lint` — pass.
- `npm run build` — pass.
- `npx playwright test tests/home-graphs-bird.spec.ts tests/v4-demo-path.spec.ts tests/listing-review.spec.ts` — 35/36 (the known failure).
- `npx playwright test tests/weather-wind.spec.ts tests/security.spec.ts` — 26/26.
- `npx playwright test tests/home-graphs-bird.spec.ts` — 16/16 after the home changes.
- `npm run verify` — see Update below.

## Notes
- Dhruv: the walk import now also needs the network for OSM tiles + OSRM (unchanged); it takes ~45 min.
- The home map picture is our own Explore map (OpenFreeMap tiles of OpenStreetMap data), credited on the card.

## Update 21:50
- First full `npm run verify`: backend failed only because the container lacked `@anthropic-ai/sdk` (added on demo-day); after `npm install`, backend 111/111.
- Playwright first run: 137 passed, 9 failed → fixed:
  - CSP: the live card's number roll used AnimatePresence `popLayout`, which injects a `<style>` tag; now a keyed fade without exit (no style tag). security console-clean + junk-storage pass.
  - Contrast: "The neighborhoods" kicker darkened (#8a4b0b on #fdf3e3). visual-smoke landing passes.
  - Layout baselines regenerated (`UPDATE_LAYOUT=1`): home bento headings, walk section under the review, "Before you tour, ask".
- Re-run of those specs: 23 passed, 19 skipped (fixme), 0 failed.

## Update 22:55 (Siyu's polish list)
- Maps: a "Full screen" button on every map (Explore, Property, Neighborhoods). The map card asks the browser for real full screen (webkit fallback); only the map and one "Exit full screen" button stay; Esc or the browser's own exit also close it. iPhone Safari (no element full screen) gets the same page-filling layer. Explore's map column lifts `contain`/sticky z-index while full screen (:has).
- Home: tap the bird to make it hop (transparent button over the bird, placed from the banner's cover crop; the tap swaps #hop-a/#hop-b so the SVG's :target jump plays). Ten more windows dim and six dark ones switch on (chosen without rand(), drawing identical). Headline and buttons sit higher (bottom gap clamp(120px, 24vh, 220px)).
- Walk caption: sentence case, date kept on one line.
- Survey "Finish" hover: no overflow in Chromium or WebKit; the large grey "Finish" box in Siyu's screenshot is macOS Hover Text (Accessibility › Zoom › Hover Text), not the site.
- Tests: new bird-tap and full-screen tests; full `npm run verify` 149 passed with one size check flaky in real full screen (window grows to the screen) → check now compares with the current window; that test 12/12 on repeat. Backend 111/111, lint, build pass.
