# Page polish after demo-day merge — 2026-12-07 00:49

## What was asked
Siyu: remove the duplicate name on home; fix messy, crowded type on the new pages; redo the scores so they read at a glance; audit every page, less text-heavy.

## Files changed
- `src/pages/PropertyPage.tsx`: ScoreRow rewritten (meter + number, pill beside label, optional short line); caveats moved to the footnote.
- `src/styles/redesign-pages.css`: section 31 `.score-rows`; rent strip ticks translucent.
- `src/components/AreaRightNow.tsx`: rent dots on one line (no stacking).
- `tests/v4-demo-path.spec.ts`: score regex matches the new layout (number in its own column); same checks otherwise.

## Logic
- Same type steps as other status rows (590 16px title, 14–15px grey line) so the new card matches the page.
- Basis line clamps at 2 lines; nothing is removed from the data, only placed.
- Safety row says "Provisional, the same for every home in X, not about this building" so it can't read as a verdict on the home (Ved's decision 2).

## Audit (1280 and 375)
- No sideways scroll on any page at 375px.
- Blank areas in full-page shots are scroll-reveal sections; they appear on scroll.
- Left for the team: Landlords offers 3 areas, the app offers 5; the 15-minute walk shows "—" for most places until PR #33; the police-report card is long but its caveats are required.

## Tests run
- `npx tsc -b`, `npm run lint`, `npm run build`: pass
- `playwright security.spec + v4-demo-path (desktop)`: 17 passed, 1 failed (Neighborhoods rank, fails on clean demo-day)
- `layout-baseline (desktop)`: explore, decision fail on clean demo-day too; home passes

## Notes
- Team should refresh the explore/decision baselines or say what changed.
