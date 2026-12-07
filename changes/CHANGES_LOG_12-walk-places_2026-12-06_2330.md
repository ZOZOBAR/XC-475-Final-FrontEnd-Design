# 12-walk-places | 2026-12-06 23:30 (America/New_York)

## What was asked
Dhruv, after checking the merged v4 site: fill the "Within a 15-minute walk" section for every
home (groceries, pharmacy, cafés, laundry, gym, park, T stop, BU), add a clean dropdown on each
card listing the places in range, remove "Not verified" from listings, check the Neighborhoods
"right now" cards (trains), and ask before pushing.

## Files changed
- `scripts/import-walk-places.mjs` (new), `package.json` (`refresh:walk-places`).
- `public/walk/*.json` (new, generated): five area files and an index.
- `src/data/walkPlaces.ts` (new): loads an area file and names the places for one home.
- `src/data/walkCircle.ts`: six place categories filled from the walk file.
- `src/components/WalkCircle.tsx`, `src/styles/redesign-pages.css`: values, "None within 15 min"
  with the nearest further away, and a list toggle per card.
- `src/pages/PropertyPage.tsx`: "Estimate" / "Area-level" pills on estimate scores; lease row.
- `src/pages/NeighborhoodsPage.tsx`: safety pill reads "Provisional".
- `src/components/AreaRightNow.tsx`: says service is suspended when the MBTA alert says so.
- `backend/walk-places.test.mjs` (new), `tests/v4-demo-path.spec.ts`.
- `backend/data/manifest.json`, `docs/backend.md`, `docs/data-review.md`.

## Logic and decisions
- OpenStreetMap through the main API in small tiles, because Overpass was unreachable.
- Routed minutes only. Groups of 12 points per OSRM request, because the public router answers
  about one request every ten seconds.
- Only the five interface areas (640 listings); the site shows no others.
- One list open at a time; first 12 places, then a button for the rest.
- Wording changes are limited to data rows; the shared StatusLabel is untouched.

## What worked / what didn't
- 640 of 640 listings have all six categories; 0 points failed to route.
- First run routed one point per request and would have taken about 90 minutes; regrouped.
- Not done: wiring Landlords "Check this address" to the building index (reported).

## Tests run
- See PR body.

## Notes
- Depends on OpenStreetMap coverage; see docs/data-review.md.
