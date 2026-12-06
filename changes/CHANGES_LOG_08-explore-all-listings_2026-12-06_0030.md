# 08-explore-all-listings | 2026-12-06 00:30 (America/New_York)

## What was asked
Dhruv, after the Dec 5 release went live: "I put Allston and $2,000 and only see two homes. If there
are 2,492 real listings behind the page, where are they? Check the site and fix it."

## Cause
Explore did not search the 2,492 listings. It searched an 89-home "starter set" (up to four newest
per bedroom count, and only in the four pilot areas), added on Dec 5 because drawing 2,492 cards and
pins at once stalled the page. So filters ran over 89 homes: Allston up to $2,000 showed 2 of the 61
real matches, and every non-pilot neighborhood in the dropdown (Dorchester, Back Bay, ...) showed none.

## Files changed
- `src/App.tsx`: Explore's home list is now the whole packaged snapshot. The API request changed
  from `/api/listings?sample=4&limit=100` (which replaced the list) to `/api/listings?limit=100`,
  merged over the packaged rows by id. `visible` is memoised.
- `src/screens.tsx`: Explore draws the first 40 matches (cards and map pins) and a "Show N more
  homes" button adds the next 40; the heading gives the full count ("61 homes match", "showing 40 of
  61"). Banner and empty-state text no longer say "starter set" or "only four neighborhoods".
  Compare pickers list compared, saved and the first 60 matching homes instead of all 2,492.
- `src/data/demo.ts`, `backend/api.mjs`: comments only (starterHomes and `sample=N` are kept).

## Logic and decisions
- Filtering happens in the browser over the bundled snapshot, which was already in the bundle.
- Paging by 40 keeps the map and list fast; nothing is hidden, only deferred.
- The API fetch is kept (merged, not dropped) because the hosted API is the newer copy for the rows
  it returns and `tests/security.spec.ts` checks hostile links in that answer are not rendered.
- No route, field or screen removed. No data files changed.

## What worked / what didn't
- Worked: Allston ≤ $2,000 = 61, Allston ≤ $3,000 = 257, Dorchester ≤ $2,500 = 38, Fenway ≤ $3,500
  = 125, default filters = 1,309; "Show more" reaches all 61. No page errors.
- First attempt removed the API fetch; the data-links security test failed, so the fetch was restored
  as a merge.

## Tests run
- `CI=true npm run verify`: see the PR body for the final result.

## Notes
- The map shows pins for the homes currently listed (40 at a time), not every match.
- Some low rents on 4-5 bedroom rows (8 Allston 4BRs at or under $2,000) look like per-room prices
  in MAPC's file. Not changed here; worth a data flag.
- "Not verified" wording on listing evidence is unchanged; see the PR discussion.
