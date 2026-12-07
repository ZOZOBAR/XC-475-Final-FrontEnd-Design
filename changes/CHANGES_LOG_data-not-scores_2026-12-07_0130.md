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

## Update 01:35
- Siyu: a bare "16.4" is too abstract. The Neighborhoods card now says it in words ("about 16 reports of violence or theft for every 1,000 people who live in Fenway, close to a typical Boston neighborhood") and draws two bars: the area vs the Boston median (18.3, read from neighborhoods.json safety.cityMedianPer1000). "below / close to / above" only restates the ratio already in the data (<0.9, 0.9–1.1, >1.1).
- Property police row: "reports per 1,000 residents" + "Below/Close to/Above a typical Boston neighborhood".
- Files: src/data/neighborhoodContext.ts (cityMedian on the panel), NeighborhoodsPage.tsx, PropertyPage.tsx, redesign-pages.css (.rate-head, .rate-bars).
- Tests: tsc, lint, build pass; listing page, home and neighborhoods layout pass; Neighborhoods tab test still fails as on clean demo-day.

## Update 01:56
- Siyu approved a visual reference (inline mock) for two layout fixes:
  - Explore card: meta line is size · matched address (area if no match); HUD fair-rent fact moved to its own chip, "↓ n% under fair rent" (blue) / "↑ n% over" (warm), arrow + words, full HUD wording in the chip's title. Nothing truncated now.
  - Property lower section: Building records first and full width, rows in two columns; "Before you tour, ask" as a strip of three under it. Repeated per-row caveats removed; the one caveat stays in the card intro; owner row keeps "who may not manage the building".
- Police bar in neutral ink (green read as "good" at 82.3).
- Tests: tsc, lint, build pass; v4-demo-path desktop 7/7 except the Neighborhoods tab test (fails on clean demo-day); card assertion updated to the chip.
