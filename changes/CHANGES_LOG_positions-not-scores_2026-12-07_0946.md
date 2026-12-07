# Positions, not scores — Dec 7 morning

## What was asked
Siyu: scores are intuitive; plain data must be as quick to read without grading the home. An overview is fine (not exact), with the caveats in a fold. Also unify the team's #47 with our data-not-scores work.

## Files changed
- Merge of `origin/feat/landing-bird-graphs` (#47): CSS and changelog conflicts only, both sides kept.
- `src/components/HomeCharts.tsx`: new `PositionCompareCard` ("Where each home sits"); `ScoreProfileCard` kept but unused.
- `src/pages/ComparePage.tsx`: uses the position card; heading "Where each home sits".
- `src/pages/PropertyPage.tsx`: FactRow takes `ends` and draws a one-dot line; rent and walk rows removed (duplicated by Price check / Getting there); footnote rewritten.
- `src/styles/redesign-pages.css`: `.pos-*` styles; `.home-charts { align-items: start }`.
- `tests/home-graphs-bird.spec.ts`, `tests/v4-demo-path.spec.ts`: follow the new card and rows.

## Logic
- Position = (10 − stored rank) / 9 of the line. The stored rank is the data build's share-of-peers mapped to 1–10, so the dot is a rounded rank: an overview, said so in the fold.
- Left is always better for the renter (cheaper, fewer records, more places, shorter walk, quieter).
- Safety stays out of the comparison (area-level, not a home fact).
- No words beside the dots: the end labels already say which way is better; a home with no rank shows its status phrase.

## Tests run
- `npx tsc -b`, `npm run lint`, `npm run build`: pass
- `playwright home-graphs-bird + v4-demo-path (desktop)`: 13 passed, 1 failed (Neighborhoods tab h1, also on clean demo-day)

## Notes
- Exact "x in 10" wording needs the data build to store the share, not only the rounded rank (ask Dhruv).
- AI review "Records this is based on" still opens by default on desktop (Ved's choice); Siyu to decide.

## Update 10:10
Siyu's pass: less text, fold by default, fewer empty blocks, clearer weight.
- AI review: "Records this is based on" starts closed on every width (was open on desktop).
- Map: an area with no records shows one quiet line with the status pill, not a full-width field.
- Price check / Getting there: reading notes moved into "How to read this" folds; Getting there rows put name and distance on one line, so both cards are about the same height.
- Next to similar homes: shorter grey lines (sources and caveats moved into the fold); police line "Below/Above typical Boston · whole area, not this building".
- Building records: the flag leads as one warm line above the rows; rows shortened (counts · years); four rows now sit evenly in two columns.
- Compare positions: one Fluent emoji per measure.
- Price check axis: last inner tick hidden on phones (it collided with the end label).
- Tests: tsc, lint, build pass; listing-review + v4-demo-path desktop 11/11; home-graphs-bird + city-map pass; full suite before this pass: 111 passed, 0 failed.

## Update 10:26
- Compare: the summary box (2 of 2 homes) now matches the photos' top and bottom edges; its height is read from the first photo (ResizeObserver), the cell uses the photo cells' 24px top padding. On phones the box keeps only the count so it stays level with the shorter photos.
- Property: Price check and Getting there are the same height; the fold and source line sit at the bottom of each card.
