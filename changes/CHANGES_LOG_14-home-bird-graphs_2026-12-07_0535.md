# Change log: Home banner, save bird, graphs (Dhruv's Dec 7 list, no prompt file)

Date: 2026-12-07 05:35 (America/New_York)
Branch: `feat/landing-bird-graphs` from `demo-day` (at `fcb6058`)

## What was asked

Dhruv walked the live site (nestq.org) page by page and listed changes:

1. Home: replace the four rotating photos with a NestQ banner; put the name "NestQ" on the first
   page (text, not a second logo); remove the three links in "Three steps"; check the 640 listings
   number; add a tile for the roughly 80,000 searchable buildings; fix "4 areas" (it is 5); trim
   the footer to nothing but the name.
2. Explore: Fenway, 2+ bedrooms, up to $3,000 shows only 2 homes. Check why.
3. Save: when the heart is pressed, the NestQ bird (the same bird as the logo) flies from the
   heart to Shortlist and disappears. Nothing on un-save.
4. Graphs: two on every listing page (a price graph plus one more of our choice) and one per
   home on Compare, in the clean style of the Landlords bar graph.
5. Act as a customer and fix any big bug found.

## Files changed

- `src/HomeStory.tsx`: hero shows one banner image; `NestQ` wordmark line above the h1; step
  cards have no links; four fact tiles read from data; photo credits link moved into the ⓘ note;
  budget question wording.
- `src/App.tsx`: footer keeps the name and tagline only.
- `scripts/build-hero-banner.mjs` (new): draws `public/brand/nestq-banner.svg` and writes
  `public/brand/nestq-bird.svg`; the bird's paths are copied from the logo file.
- `public/brand/nestq-banner.svg`, `public/brand/nestq-bird.svg` (new, generated).
- `scripts/build-site-facts.mjs` (new), `src/data/site-facts.json` (new): building counts for
  the Home tile, derived from `public/buildings/index.json` and `other.json`.
- `backend/site-facts.test.mjs` (new): fails if the saved facts and the building files disagree.
- `src/motion/BirdFlight.ts` (new): the save flight.
- `src/motion/ClickSpark.tsx`: skips buttons marked `data-bird` (no red spark on the heart).
- `src/TopNav.tsx`: `data-nav` on the three nav links; the bar comes back when a flight starts.
- `src/pages/HomeCard.tsx`, `src/pages/PropertyPage.tsx`: start the flight on save.
- `backend/home-charts.mjs`, `backend/home-charts.d.mts` (new): the maths for the graphs.
- `backend/home-charts.test.mjs` (new): 7 tests on the shipped data.
- `src/data/homeCharts.ts`, `src/components/HomeCharts.tsx` (new): the three graph cards.
- `src/pages/PropertyPage.tsx`: "Price check" and "Getting there" after "How it compares".
- `src/pages/ComparePage.tsx`: "How each home scores", one card per home.
- `src/pages/ExplorePage.tsx`: the "N more homes ask more than your budget" line.
- `src/styles/redesign.css`, `src/styles/redesign-pages.css`: banner, wordmark, bird, tiles,
  graph styles (section 36), phone fixes.
- `tests/home-graphs-bird.spec.ts` (new): 7 browser tests, both sizes.
- `tests/layout-baseline.json`: Home only (four tiles at 44 px instead of three at 52 px).
- `package.json`: `refresh:site-facts`, `build:banner`.
- `docs/backend.md`, `docs/data-review.md`, `changes/CHANGES.md`: updated.

## Logic

- **Banner.** One drawn scene (Boston row houses at dusk, the logo's bird on a roof) instead of
  four photos. It is an SVG written by a script with a fixed seed, so it is repeatable. The bird
  hops and a few windows fade inside the file; both stop under reduced motion. The left side of
  the drawing is kept low so the headline stays readable; phones use a different crop and a
  stronger scrim. No photo, so no photo credit is needed for it.
- **Name.** "NestQ" is a `<p>` above the single `<h1>`. Siyu removed a second logo lockup from
  Home on Dec 7 because it repeated the nav mark; this is text only, as Dhruv asked. Flagged.
- **Footer and credits.** The old footer line ("Frontend demo · illustrative homes · no live AI")
  was no longer true. The area photos on the step cards, cards and listing pages are CC BY and
  CC BY-SA, which require credit, so the credits page is still linked, from the ⓘ note beside
  "What's real here" instead of the footer.
- **640.** Correct: 2,492 ads, 1,220 pass the display rules, 640 are in the five areas.
- **Buildings tile.** 79,812 residential buildings (plus 7,758 other addresses) can be looked up
  on Landlords. They are buildings, not listings, and the tile says so. The number is read from
  `site-facts.json`, which a test ties to the building files.
- **Fenway 2+ bedrooms.** The 2 is correct (see `docs/data-review.md`). The real problems were
  that a short list looked like missing data, and that the survey asked for "your share of the
  rent" while the filter uses the whole home's rent. Explore now says how many homes sit just
  above the budget and offers the next budget step; the question's wording matches the filter.
- **Bird.** `flyBirdToShortlist()` adds a fixed `<img>` of the logo's bird, moves it along a
  curve from the heart to the Shortlist link with the Web Animations API (transform and opacity
  only), and removes it. Phones land on the menu button. The nav slides back if it was hidden.
  No flight on remove or under reduced motion. The red spark on the heart is gone.
- **Graphs.** One question per card, one sentence that answers it, then the picture, then how to
  read it and the source. They reuse the Landlords graph classes. See `docs/data-review.md` for
  the method. Decisions: peers for the price graph leave out repeated ads and implausible rents;
  fewer than 8 ads draws nothing; no time-series line, because the listings are one month of data;
  the neighborhood safety rank is not in the Compare graph.

## What worked / what didn't

- Worked: all of the above at 1440, 1280, 390 and 375 px.
- Found and fixed on the way: the ⓘ note beside "What's real here" opened past the right edge on
  phones; the shorter footer left the Ask NestQ button sitting on the footer line on phones (and
  left the last Explore map with no room to scroll, which failed `tests/map-game.spec.ts:65` on
  mobile); both fixed in CSS.
- Not done: "cancel the landlord's word" on the Neighborhoods page. The only "landlord" text
  there is the "Open building records" link inside the folded Sources row and one sentence in
  two area guides. It was not clear which was meant, so nothing was removed.
- Not done: Back Bay map (Dhruv will ask Ved).

## Tests run

- `node --test backend/*.test.mjs`: 103 pass, 0 fail (includes the 7 new graph tests and the 1 new facts test).
- `npm run lint`: clean. `npm run build`: passes.
- `CI=true npm run verify` (first full run, 19.6 min): browser 118 passed, 4 failed. The four:
  `layout hierarchy: home` (expected: the tiles changed; baseline updated for Home only),
  `layout hierarchy: explore` and `decision` (fail the same way on an untouched `demo-day`
  checkout, run to confirm), and `map-game.spec.ts:65` on mobile (caused by the shorter footer;
  fixed, passes).
- `CI=true npm run verify`, second full run on the final code (18.2 min): backend 103/103, lint
  clean, build passes, browser 120 passed, 2 failed, 122 skipped. The two failures are
  `layout hierarchy: explore` and `layout hierarchy: decision`, which fail identically on an
  untouched `demo-day` checkout (run in a separate worktree to confirm; also noted in the
  00:49 entry of `changes/CHANGES.md`). Nothing in this branch touches them.

## Notes

- New cards and the banner have no Figma frame: sizes are provisional and need Siyu's look
  (banner, wordmark, four tiles, three graph cards, the Explore line).
- The bird's flight lasts 0.9 to 1.4 s, longer than the profile's 100 to 200 ms UI timings. It is
  a requested brand moment, not a state change, and is off under reduced motion.
- The "Price vs area" score counts repeated and implausible ads; the price graph does not. A page
  can show "vs 57 studio listings" in the score row and "50 studio ads" in the graph. Follow-up:
  rebuild the score on the cleaned set in `scripts/refresh-listing-evidence.mjs`.
- "Oct 14 · city records updated" is true for the Landlords area view only; the building index
  runs to Dec 3. Left as asked; the new tile carries its own date.
- A per-person budget ("my share") would need the filter, the cards and the survey to agree. Not built.

## Update 06:25

- **Merged `demo-day` into the branch.** The branch had been cut from a stale copy of `demo-day`
  (at PR #37); PRs #38 to #45 had landed since (custom domain, data notice, tab titles, Explore
  count label, AI live-test fixes). Three conflicts, both sides kept: `changes/CHANGES.md`,
  the import line in `src/pages/ExplorePage.tsx`, and the end of `src/styles/redesign-pages.css`.
- **My mistake, fixed:** the first resolution of the stylesheet split the file at a comment
  banner instead of the real separator and left a stray marker, which broke the build. Redone
  with `git merge-file` (demo-day's data-notice styles, then this branch's graph styles).
- **Explore count label.** Ved's count card now reads "2 of 640 homes · Fenway · up to $3,000 ·
  2+ bedrooms". The new budget line still sits under it and adds what the label does not: how
  many homes are just over the budget, from what rent, and a button. The test follows the label.
- **Tests on the merged code** (`CI=true npm run verify`, 19.9 min): backend 106 passed, 0
  failed; lint clean; build passes; browser 134 passed, 2 failed, 122 skipped. The two failures
  are still `layout hierarchy: explore` and `layout hierarchy: decision`, which fail the same
  way in this sandbox on an untouched `demo-day` checkout.

