# Brief 14 — Map UX, Jack's notes (Dec 9) — partial

Branch: `design/dec8-polish` (PR #52), at Siyu's request ("在我们以前那个 PR 上面改"), instead of a new `design/dec9-map-ux` branch. Based on her local copy of the branch; the latest `demo-day` (08249bb, with the docked chat sidebar) was **not** fetched, because this session has no GitHub credentials. Merge `demo-day` into this branch before the PR is reviewed.

## What was asked
Brief 14 sections A–F: a calm Explore map, Jack's discoverability notes, fewer lines on list cards, a number roll on Home, a soft glow behind the Ask NestQ sidebar, then verify and log.

## Done in this round
- **A1** Empty click on the Explore map no longer changes the area; it only closes the home card. New CityMap prop `areaClickChangesArea` (default `true`, so the Neighborhoods map is unchanged; Explore passes `false`).
- **A2** Cluster badge: zooms in 1.75 levels in 320 ms with easeOutQuint (0 with reduced motion), keeps pitch and bearing, and opens a list of its homes (price · beds · verified street or the area; six rows, then "+N more"). The list sits in the map's top-left corner so the map edge never cuts it; focus moves to its first row.
- **A3** Pins are laid out in a stable order (price, then id). Clustering no longer pulls the selected home out of its group. The selected home is drawn on top (z-index; when it is inside a cluster it shows as its own pin just above the badge).
- **A4** ‹ › stepping no longer centres or orbits the camera; the existing camera-retention effect pans only when the next home is outside the padded view.
- **A5** Home card: address line (verified building match, otherwise the area, never a guess), the two HomeFacts, the save heart with its tooltip, View home. The card never moves the camera.
- **A6** "Search an address or building" combobox in the map toolbar over the loaded homes (verified address and title, case-insensitive, six results, ↑/↓/Enter/Esc). No geocoding; "No listed homes match ‘…’." when nothing matches.
- **A7** Esc closes the cluster list, then the home card. Selecting another home shows the card again.
- **B1** One `SaveHeart` component on the list card and the map card: tooltip "Add to Shortlist" / "Saved to Shortlist" on hover, focus and for 1.6 s after a tap. Property's Save button got the same words as its `title`.
- **B4** "Real Sept 2026 listings" on the Explore count card (and the answers card), built from `listings-snapshot.json` `period`; source name as tooltip; never shown for sample homes.
- **D** Home "What's real here": plain numbers roll together (one in-view flag, 1.2 s ease-out, so they end on the same frame); reduced motion shows the final value; screen readers read only the final value. `CountUp` got optional `start` / `duration` / `easeOut` (defaults unchanged). Found and fixed while testing: the tile's caption rule shrank the rolling digits to 16 px.
- Phone layout found while testing A: the 420 px Explore map column cut the map short and hid the home card; on ≤740 px the column now grows with its content and the map is 320 px tall.

## Not done (for the next round or for Ved)
- **B2** Quiet streets filter and chip, **B3** chat → filter bar sync, **E** sidebar glow: they need the chat sidebar code that is on `demo-day` but not in this branch yet.
- **B5** Chat reply when it doesn't understand: Ved's area, not touched.
- **C** Fewer lines on list cards: not started.
- **PR #52 check** against the new `demo-day`: can only be done after the merge.

## Files changed
- `src/components/CityMap.tsx` — A1–A7 (props, empty click, cluster zoom + list, stable pin order, stepping, card, search, Esc, phone).
- `src/components/CityMap.css` — cluster list, search field, card address and actions, selected pin on top, phone map column.
- `src/components/MapSearch.tsx` (new) — the search combobox.
- `src/components/SaveHeart.tsx` (new) — heart + tooltip.
- `src/components/GeographyMap.tsx` — accepts the three new props so both maps share one type (ignored by v1).
- `src/pages/ExplorePage.tsx` — passes the new map props; "Real Sept 2026 listings".
- `src/pages/HomeCard.tsx` — uses SaveHeart.
- `src/pages/PropertyPage.tsx` — Save button title.
- `src/HomeStory.tsx` — FactTiles (number roll); real-listings line on the answers card.
- `src/motion/MotionParts.tsx` — CountUp options.
- `src/data/demo.ts` — `realListingsLine`, `listingsSource` from the manifest.
- `src/styles/redesign-pages.css` — heart tooltip, tabular digits and span font on the fact tiles, `.real-note`.
- `tests/map-calm.spec.ts` (new), `tests/brief14-home-explore.spec.ts` (new).
- `tests/data-notice.spec.ts`, `tests/persona-panel.spec.ts` — heart found by its new name (see below).
- `tests/layout-baseline.json` — regenerated for home@1440 and home@390 only.
- `tests/__screenshots__/*` — rewritten by the visual smoke run.
- `docs/images/brief14-map/` — four screenshots of the new map.

## Tests whose expectations changed (behaviour changed by design)
- `data-notice.spec.ts` ×2, `persona-panel.spec.ts` ×3: the heart's accessible name is now "Add to Shortlist: <home>" / "Saved to Shortlist: <home>" (was "Save <home>" / "Remove <home>").
- `map-game.spec.ts` "listing pins cluster at overview, expand on click…" and "number keys and the arrow buttons…" were already `fixme` (brief 11); they describe the old cluster jump and 30° orbit and should be rewritten or dropped by Ved.
- Layout baseline for home: the big numbers now sit inside their own spans.

## New tests
- Empty click keeps the area and the camera centre and closes the card.
- Selecting a home leaves every other pin where it was (relative to the chosen pin); Esc closes the card without moving the camera.
- Search finds "Park Dr", Enter selects it; nonsense text shows the no-match line.
- Cluster click: list appears with min(count, 6) rows, bearing unchanged, zoom +1 to +2; a row selects that home.
- Heart tooltip before and after saving, on focus.
- "Real Sept 2026 listings" only for real listings.
- Fact numbers mid-roll on a common frame and finishing within two frames; reduced motion shows the final value; screen-reader value.

## Tests run
- `npm run test:backend` — pass.
- `npm run lint` — pass. `npm run build` (includes `tsc -b`) — pass.
- `npx playwright test` (full, before D) — 160 passed, 122 skipped (fixme), 0 failed.
- After D: brief14, home-graphs-bird, v4-demo-path, visual-smoke, map-calm, layout-baseline — pass after the home baseline update.
- Full suite after the last commit: see Update below.

## Notes
- Run on Linux/Chromium headless at 1440×960 and 390×844 (the suite's two projects), not 1280/375 as the brief says.

## Update 22:40 — merged the latest demo-day (08249bb)
- Fetched `demo-day` read-only and merged it into this branch, so the branch now has the docked Ask NestQ sidebar, the bird launcher, the AI boxes and web search from PRs #51–#61. This is why the chat icon looked different from nestq.org.
- Conflicts: `redesign-pages.css` (kept both blocks), `data-notice.spec.ts` (took demo-day's footer-link version, heart found by its new name), `CHANGES.md` (both histories).
- PR #52's three fixes against the new demo-day: the data-notice spacing rule is kept but now only affects the "What NestQ saves" list, since the notice lives in the footer; the survey logo and phone heading fixes still apply. The helper-button overlap is gone: the launcher no longer covers the map controls.
- New: with the sidebar open the Explore map card is narrow, so a container query (≤ 620 px card width) puts the search on its own row and the heart and "View home" on their own row in the home card.
- Tests after the merge: map-calm, brief14-home-explore, data-notice, persona-panel, assistant-sidebar, ai-boxes-pages, layout-baseline — all pass (64, then 28 on the final build).
- Still open: B2, B3, E (now possible, the sidebar code is here), C, B5 (Ved).

## Update 22:45 — E and C (Siyu: do E and C now, hand B2/B3 to the team)
- **E** Ask NestQ sidebar glow. Colours measured from the Demo Day posters in Figma (layers `bg/green glow` 909:162, `bg/sand glow` 909:163; canvas #F7F3EE, green #E3EFE6, sand #F1E4CF; not stored as variables, so read from the rendered poster). Three options rendered (A larger diagonal glows, B centre bloom, C both); Siyu chose A. Two radial gradients over the canvas colour, no image, no injected style, no animation; bubbles, chips and the text field keep solid fills. Phone sheet uses a smaller version. Screenshots in `docs/images/brief14-chat-glow/`.
- **C** List cards: the rent chip and "View details" now share one row and the arrow is gone (".ux-profile": no arrows on buttons). Card height 164 → 140 px at 1280, 326 → 300 px at 375; text lines 4 → 3. No data source credit removed. Screenshots in `docs/images/brief14-explore-cards/`.
- **B2, B3** handed to the team, with findings in `docs/brief14-B2-B3-for-team.md` (quiet preference filters nothing today; the chat never writes page filters, the fix needs the backend).
