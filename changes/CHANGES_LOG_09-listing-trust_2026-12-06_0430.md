# 09-listing-trust | 2026-12-06 04:30 (America/New_York)

## What was asked
Dhruv, after browsing the live site as a student: fix the card "Building record: Not verified" line
so it uses the real match; remove the $500 studios and duplicates; remove older ads; remove
everything not verified; show the address and codes we have; replace the jargon; fix the dead end
(no link, no address); reword "homes match" as a dated sample. Layout and safety score are left
for the team.

## Files changed
- `scripts/mark-listing-quality.mjs` (new), `src/data/listing-quality.json` (new, generated):
  the four display rules and which listing each holds back. 945 of 2,492 are shown.
- `backend/datasets.mjs`, `backend/api.mjs`: `/api/listings` applies the rules by default; added
  `quality=all` and a `quality` block in the reply.
- `backend/listings.test.mjs`: one new test for the rules.
- `backend/data/manifest.json`: row for the new file.
- `src/data/demo.ts`: `listingQuality`; `getAllListingHomes()` returns only shown listings.
- `src/screens.tsx`: card names the matched building; "Commute unknown" line dropped on cards with
  evidence; heading "N ads from September 2026 match"; banner explains the sample and what is
  left out.
- `src/components/ListingEvidence.tsx`, `src/App.css`: plain wording instead of status pills;
  empty rows and chips are left out; address, parcel id and links moved to the top.
- `tests/listing-snapshots.spec.ts`, `tests/map-game.spec.ts`: expectations for the new card line.
- `docs/backend.md`, `docs/data-review.md`, `package.json` (`refresh:listing-quality`).

## Logic and decisions
- Nothing is deleted. The rules write a display list, so any rule can be changed and re-run.
- "Older" was read as: source post dated before September 2026 (318 rows).
- "Not verified" was read as: no confirmed building (1,132 rows).
- Rent floor is 40% of HUD fair rent, not 50%, to avoid dropping possible income-restricted units.
- Wording changed only on listing surfaces; StatusLabel and the other screens follow Siyu's
  handoff §3 and are untouched. This is a deliberate difference, flagged in the PR.
- No real ad link can be added: MAPC kept a Craigslist link for some rows and the one tested was
  gone (404). The page offers an address search, Street View and the old link marked as such.

## What worked / what didn't
- Worked: Fenway up to $3,000 shows 49 ads, each with a named building; no status jargon on the
  cards or the listing page; no page errors.
- Not done: wording on Compare/Decision screens ("Commute unknown" there), neighborhood safety
  score design, layout density.

## Tests run
- `CI=true npm run verify`: see PR body.

## Notes
- Price ranks still compare against all 2,492 rows, including ones no longer shown.
- The hosted Worker must be redeployed for the API to apply the rules; the site applies them itself.
