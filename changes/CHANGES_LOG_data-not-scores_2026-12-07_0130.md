# Data, not scores — Dec 7

## What was asked
Siyu: instead of us scoring homes and areas, give users the numbers with a reference and let them decide. More objective, and consistent with the poster.

## Files changed
- `src/pages/PropertyPage.tsx`: ScoreRow → FactRow (label, value, reference); card renamed "Next to similar homes"; rows built from existing evidence fields only.
- `src/pages/NeighborhoodsPage.tsx`: SafetyCard headline is the per-1,000 rate with "× the Boston median"; title "Police reports in <Area>"; intro sentence and "(not in the rate)" wording.
- `src/styles/redesign-pages.css`: section 31 now `.fact-rows` (score meter styles removed).
- `tests/v4-demo-path.spec.ts`: expects numbers, never "n/10"; new headings.
- `tests/layout-baseline.json`: neighborhoods entries refreshed (heading rename, "#/#" → "#").

## Logic
- Every value is a field already in public/evidence/*.json: medianRent, ratings.*.basis, flags[high_violation_rate].evidence, commute.routedMin, nearby.majorRoad.distM, nearby.noiseReports, safetyContext.per1000 / vsCityMedian.
- Missing value → shared status phrase, never a guess.
- "Price vs homes within 0.25 mi" row dropped from the card: the data has a rank but no median for it, so there is no number to show beside the rent.
- Ranks still exist in the data files; only the display changed.

## Tests run
- `npx tsc -b`, `npm run lint`, `npm run build`: pass
- `playwright v4-demo-path + security (desktop)`: 18 passed, 1 failed (Neighborhoods tab h1, also fails on clean demo-day)
- `UPDATE_LAYOUT=1 ... -g neighborhoods`: baseline refreshed, diff is only the heading rename

## Notes
- Ved's decision 2 (show the safety rank) is reversed in display; asked in PR #35.
- Poster 2 line "Records are reports, never a score" now matches the site.
