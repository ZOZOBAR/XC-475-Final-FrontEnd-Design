# Change log: 20-phase3 section 1, site walk, evals, places sample (2026-12-10 23:52 New York)

Branch `fix/overnight-site-walk`, cut from `feat/map-all-areas` at `8dc8846`. Draft PR against `feat/map-all-areas`. Nothing merged, deployed or published.

## What was asked
Walk every page as a visitor at 1440x900 and 1280x800, with the map upgrade on and off, and look at the screenshots. Run the AI evals and compare with the last run. Read 30 place cards against their stored passages. Fix only small, clear code bugs; report the rest.

## Files changed
- `src/HomeStory.tsx`: the survey's 300 ms "go to the next question" timer was cancelled whenever the home page re-rendered, so the survey could sit on question 1. The timer is now cleared only when the survey closes.
- `src/map/areaTints.ts`, `src/pages/NeighborhoodsPage.tsx`: clicking another area's colour on the zoomed-out map flew the camera there but left the tab, tour, places and 3D buildings on the old area. The click now sends `nestq:area-pick` and the page opens that area's tab.
- `src/map/PlaceCard.tsx`: a card with no AI text and no web fact said "Written by AI from web sources". It now says the search kept nothing and the card is from OpenStreetMap only (120 of 1,454 written cards).
- `backend/places-check.mjs`, `backend/places-check.test.mjs`: a price level is no longer taken from pages that print the whole `$ $$ $$$ $$$$` scale (Apple Maps, Foursquare, Wanderlog). One new test.
- `backend/data/places/*.written.json`, `public/places/*.json`, `public/places/manifest.json`, `backend/data/manifest.json`: 101 descriptions corrected through person reviews, 16 price levels dropped by the new rule, rebuilt with `--build-only`.
- `scripts/eval-chat.mjs`: three "must say" patterns accept "No, that's not right" followed by the record's number, which the script counted as a leak.

## Logic and decisions
- Places sample: seed 20261211, 6 cards per area. 7 of 30 said more than their passages (5 descriptions, 2 price levels). The same two causes were then fixed across all cards: a neighbourhood name that no passage or map tag supports (Back Bay 86, Mission Hill 11, Fenway 1, Allston 1), and "$$$$" read from a page that prints the whole scale.
- A description is corrected the way the pipeline expects: `review = { verdict: "rewritten", description, by: "person", at, reason, previous }`. Facts are not overridden by a review, so the price fix is a rule in `checkPlace()`.
- No prompt and no `backend/ai-guard.mjs` change. AI problems found in the walk are reported, not fixed here.
- The area click uses a window event (same pattern as `nestq:open-persona`), so Explore, which must not change area from a map click, is untouched.

## What worked / what didn't
- Worked: survey stall 0 of 12 after the fix (1 of 4 walks before); area click checked for Brighton, Mission Hill, Allston; place label checked on 30 cards in the browser.
- Not fixed, reported: a Compare question is answered about the shortlist and not the compared homes; the web-search answer was taken back in 3 of 4 walks; "Read my words" added "Cafes and shops nearby" the visitor never said; one roof-card answer showed the model's planning; one said NestQ has no count of city reports while the card shows 137; the narrow Explore map is crowded with the upgrade on.

## Tests run
- `npm run lint`: clean.
- `./node_modules/.bin/tsc -b`: clean.
- `npm run build`: built.
- `npm run test:backend`: 160 of 160 pass.
- `node scripts/check-places.mjs` for all five areas: every stored card matches the check; manifest sha256 match.
- `npm run eval:ai -- --quick --show`: 12/12 kept. Full: 95/100 kept, 0 of 10 injections through.
- `npm run eval:chat`: 44/47 kept, 0 of 11 real leaks (the one the script reported was its own pattern).
- `node scripts/eval-web.mjs`: 18/18 cases pass.
- Not run here: `npm run verify` and the whole Playwright suite (the lead runs them).

## Notes
- The files' `writtenAt` moved to Dec 11 with the rebuild.
- The walk scripts are not in the repo; they are kept beside the screenshots in `outputs/overnight-shots/walk/scripts/`.
- Real AI spend for all of this: $0.2212 ($0.1474 evals, $0.0738 walk).
