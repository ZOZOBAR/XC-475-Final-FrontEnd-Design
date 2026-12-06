# 10-isd-violations | 2026-12-06 05:20 (America/New_York)

## What was asked
Dhruv: look at the datasets the instructor sent; if useful, combine them so one building has one
id with the facts from every dataset.

## Files changed
- `scripts/import-isd-violations.mjs` (new): joins Building and Property Violations to building
  ids through SAM addresses.
- `public/buildings/violations.json` (new, generated, 425 kB).
- `src/data/isdViolations.ts` (new): loads the file on demand.
- `src/components/ListingEvidence.tsx`, `src/App.css`: a "Building-code violations (City
  inspectors)" row with open/closed counts, dates and the open items; RentSmart row renamed in
  plain words.
- `backend/isd-violations.test.mjs` (new), `tests/listing-snapshots.spec.ts`.
- `backend/data/manifest.json`, `docs/backend.md`, `docs/data-review.md`, `package.json`.

## Logic and decisions
- The building index already is the combined dataset (assessment + parcels + RentSmart + STR list
  + roads + parks + T stops), keyed by City parcel id. This adds the one instructor dataset that
  was missing, on the same key.
- Join is by id only (sam_id -> map_par_id). Rows that do not join are counted, never guessed.
- Kept as a separate static file so the 27 MB building index and 16 MB evidence files are not
  regenerated two days before the demo.
- Student address reports were not imported (repo rule: no student addresses).

## What worked / what didn't
- 14,319 of 17,529 rows joined to 8,714 residential buildings; 468 buildings have an open record.
- Not in flags or the scores yet; shown as its own row.

## Tests run
- `CI=true npm run verify`: see PR body.

## Notes
- Depends on PR #25 (same branch history). Merge #25 first.
