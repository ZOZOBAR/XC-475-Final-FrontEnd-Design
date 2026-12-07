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
- `CI=true npm run verify` on the branch merged with `demo-day` (2026-12-07 00:25): backend 57/57,
  lint pass, build pass, browser 79 passed, 122 skipped, 1 failed.
- The one failure is `tests/layout-baseline.spec.ts` "layout hierarchy: decision" at 1440: the
  "Save decision summary" button is just below the first screen. It fails the same way on an
  untouched `demo-day` checkout in this environment, so it is not caused by this branch.

## Notes
- Depends on OpenStreetMap coverage; see docs/data-review.md.

## Update 23:55
Dhruv: "Check this address" on Landlords found nothing; make it answer for any Boston address
(his example: 10 Buick Street).
- `src/components/BuildingCheck.tsx` (new), `src/pages/LandlordsPage.tsx`: submitting the box
  runs the citywide lookup and shows the building in three cards in the existing v4 card styles.
- `scripts/build-other-parcels.mjs` (new), `public/buildings/other.json` (new): non-residential
  addresses, so a campus or commercial address gets an honest answer.
- `backend/address.mjs`, `backend/address.d.mts`, `src/data/buildingLookup.ts`: `findOtherParcels`,
  parser fixes, index spelling of suffixes, same-street suggestions.
- `backend/address.test.mjs`, `tests/v4-demo-path.spec.ts`, `tests/security.spec.ts`.
- Checked: 2,000 random indexed buildings looked up by their own address, 99.8% found.
- Decision: 10 Buick Street is shown as what the tax record says (a BU property), with no
  invented apartment details.
