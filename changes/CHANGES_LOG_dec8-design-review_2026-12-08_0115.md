# Dec 8 — Ved's design review of PR #48 (Siyu)

## What was asked
Ved checked the AI features against the new pages and listed four design points for Siyu to decide. Siyu: fix 1, 3, 4; leave 2 (the helper button) until the docked sidebar lands.

## Files changed
- `src/styles/redesign-pages.css` — notice / "Your words … Remove" links keep 44 px targets without raising the line; survey header logo; phone question headings (icon above, 34/40); map "Full screen" shows only its icon when the map card is narrow.
- `src/HomeStory.tsx` — survey header shows "nest" + the nest mark (label "NestQ") instead of "nestq".
- `src/components/CityMap.tsx` — "Full screen" word wrapped in `.map-full-label` so it can hide on narrow cards (still read by screen readers).

## Logic
- 1: negative block margins on the 44 px inline-flex links take their extra height out of the line box; the tap target is unchanged.
- 2: not changed. The floating helper becomes a docked sidebar (Ved's next PR), which removes the overlap.
- 3: same logo as the nav pill, slides and posters.
- 4: on phones the icon goes above the heading and the heading is 34/40, so "What can you pay each month?" is two lines at 375 and 320 px.
- Extra: Explore's map toolbar wrapped "Full screen" onto its own row at 604 px; a container query keeps it as an icon there.

## Tests run
- `npm run lint`, `npm run build` — pass.
- `npx playwright test` data-notice, home-graphs-bird, layout-baseline, persona-panel, survey-five-steps, visual-smoke — 67 passed, 23 skipped (fixme), 0 failed.
