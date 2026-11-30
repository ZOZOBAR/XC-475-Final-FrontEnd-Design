# design/v3 — 2026-11-29 23:30

## What was asked
Siyu: build the Nov 29 Figma redesign (page "MVP3-final-design (v3 · Nov 29)", 24 frames) in the local app. Keep the 3D map. Semantic, sectioned code with labelled comments. Frontend only; no backend changes; nothing pushed.

## Files changed
- `src/HomeStory.tsx` (new): Home page (hero slideshow, problems, three steps, data note, closing), the four-question service, the Explore answers box.
- `src/AiHelper.tsx` (new): bottom-right helper dot and scripted panel.
- `src/pages/HomeCard.tsx`, `ExplorePage.tsx`, `NeighborhoodsPage.tsx`, `ComparePage.tsx`, `ShortlistPage.tsx`, `LandlordsPage.tsx` (new): one file per page, following Figma frames 03–07.
- `src/data/neighborhoodGuides.ts` (new): guide copy for Fenway, Allston, Brighton, Brookline from NestQ_Neighborhood_Pages.pdf.
- `src/motion/presets.ts` (new): motion timings for Motion (`npm install motion`), not wired yet.
- `src/styles/redesign.css`, `src/styles/redesign-pages.css` (new): numbered sections (tokens, three type sizes, nav island, buttons, Home, flow, Explore answers, helper, pages, phones, reduced motion).
- `src/App.tsx`: nav states (top / glass / solid), phone menu, helper, screens mapped to the new pages (old screens kept in `legacyViews`).
- `src/screens.tsx`: Landing returns the new Home (old markup kept, unreachable).
- `src/main.tsx`: imports the two stylesheets last.
- `package.json` / lock: `motion` added (Siyu ran npm install).

## Logic
- Default view is the simplest version; extra detail is in `<details>` fold rows, "More filters", or the helper.
- Mission Hill has no guide yet, so its tab shows the existing evidence dashboard.
- Landlords address search covers the 72 public example records in the snapshot; area counts use full RentSmart rows.
- Compare stays at two homes (App's compare slot count), so the "+ Add a home" slot does not show.

## What worked / what didn't
- All pages render with no page errors at 1440 px in the Chromium pane; flow Home → 4 questions → Explore works and re-filters.
- Not done: Property and Decision pages keep the old look; CityMap's own extra controls still show under the map; motion presets not wired; phone layouts only checked by CSS, not viewed.

## Tests run
- `tsc -b`: pass.
- `eslint`: could not run in the agent shell (node_modules built for macOS); run `npm run lint` locally.
- Playwright: not run. Many specs will fail because copy and controls changed; they must be updated before any PR.

## Update 23:50
- Asked (Siyu): buttons still mix the old neumorphic hover/press with the new one; make one system everywhere except the map (the map gets its own interface pass later).
- Files changed:
  - `src/styles/redesign.css`: section 1 now retires the old `--nq-shadow-*` tokens on `.app-shell` (flat values) and restores them inside `.geography-panel`; section 4 is one button system (Primary / Secondary / Text, each Default → Hover → Pressed, plus Selected, Focus, Disabled) that also covers the older `.button`, `.compare-toggle`, `.save-button`, `.link-button`, `.icon-button` classes; the old 2px lift becomes the same 1px lift.
  - `src/styles/redesign-pages.css`: section 19 hides the old dashboard's duplicate header and tabs when Mission Hill is shown.
  - `src/AiHelper.tsx`: the panel closes when the page changes.
- Checked in the Chromium pane: Property, Explore, Mission Hill dashboard and the Landlords records explorer now use the same flat buttons; the map keeps its current look.
- Tests: `tsc -b` pass. Lint and Playwright not run.

## Update 00:05
- Asked (Siyu): add the planned motion; decide whether the two "AI review preview" cards on Landlords are still needed now that the helper dot exists.
- Files changed:
  - `src/motion/MotionParts.tsx` (new): Reveal (fade-up once in view), StaggerList/StaggerItem (40 ms apart), CountUp (0 → value in 0.8 s via Motion `animate`).
  - `src/App.tsx`: `MotionConfig reducedMotion="user"` around the app; active-page underline is one `motion.span layoutId="nav-underline"` that slides between links.
  - `src/HomeStory.tsx`: Home sections reveal on scroll; questions slide with `AnimatePresence` in the direction of travel; answer chips close up with `layout` when one is removed; result count counts up.
  - `src/pages/ExplorePage.tsx`: results appear one after another.
  - `src/pages/NeighborhoodsPage.tsx`: guide sections reveal on scroll; story numbers count up.
  - `src/pages/LandlordsPage.tsx`: count tiles count up; the records explorer is opened with `showReviews={false}`.
  - `src/LandlordLab.tsx`: new optional `showReviews` prop (default true) around the four ReviewCards.
  - `src/AiHelper.tsx`: the panel grows out of the dot and shrinks back; the icon turns 45° when open.
  - `src/styles/redesign.css`: CSS underline and CSS keyframes replaced by the Motion versions; `.nav-underline` style.
- Decision: the AI review cards are removed from the new Landlords page only (scripted previews now live in the helper); the older screen keeps them.
- Tests: `tsc -b` pass. Browser check pending: the dev server must be restarted with `--force` after installing motion (Vite pre-bundle mismatch caused a duplicate-React error).

## Update 00:20
- Asked (Siyu): the site feels laggy.
- Measured (Chromium pane, 1440×900, dev server): pages without the map run at ~120 fps (8 ms frames). Explore and Neighborhoods drop to ~30 fps for the first few seconds while the 3D map loads tiles and buildings, then return to ~120 fps; the old live site measures the same once loaded, so the map load is the main cost.
- Changes: solid nav no longer runs a live backdrop blur (only the glass state over the hero does); map columns use `contain: layout paint` and no shadow over the canvas; the Explore list no longer replays its entrance on every filter change; the 3D map starts 400 ms after the page draws (`useAfterFirstPaint` in src/motion/MotionParts.tsx) so the entrance animation is not fighting the map load.
- Note: the dev server (unbundled modules, React StrictMode double effects) is slower than a production build; `npm run build && npm run preview` shows the real speed.
- Tests: `tsc -b` pass.

## Update 12:25 (Nov 30)
- Asked: the nav underline floated up after scrolling; the nav should fold into a dot while reading and open near the top or on click, with a real animated transition, not an instant swap. Buttons: float and press instead of neumorphic depth.
- Files:
  - `src/TopNav.tsx` (new): nav moved out of App.tsx with its own scroll state, so folding re-renders only the bar (in App it re-rendered the whole page and the map, which dropped every animation frame).
  - `src/App.tsx`: renders `<TopNav>`; adds `<ClickSpark />`.
  - `src/motion/presets.ts`: `navFold` timing (0.5s ease-in-out).
  - `src/motion/ClickSpark.tsx` (new): small spark on primary buttons, heart, helper dot, nav dot.
  - `src/styles/redesign.css`: fixed nav on every page, `.nav-collapsed` / `.nav-folding` / `navIn`, phone override for the dot, button float/press, breathing CTA ring, spark keyframes, title tracking.
  - `src/styles/redesign-pages.css`: heart wiggle. `src/HomeStory.tsx`: `btn-breathe` on the two home CTAs.
- Logic: fold = links fade out (180ms), then the bar tweens left/width/height into the 52px dot (0.5s, Web Animations API, no inline styles left behind); open = bar grows, links fade in near the end. Motion's `layout` prop did not animate on this fixed bar, so it was replaced.
- Tests: `tsc -b` passed. Checked in the browser at 1280px and phone width: fold and open each run ~0.5s with intermediate frames; dot click opens; phone dot sits at top left. Lint, build and Playwright not run.
- Notes: a future logo can replace the "nq" text in `.nav-dot`.

## Update 12:35 (Nov 30)
- Asked: on Home, only fold once the bar turns solid brown (over the hero it stays the open capsule); add a clear control to fold the bar back after opening it from the dot.
- Files: `src/TopNav.tsx` (fold zone = past the hero on Home, past 160px elsewhere; `canFold` state; new `.nav-fold` chevron button), `src/styles/redesign.css` (`.nav-fold` styles).
- Tests: `tsc -b` passed. Browser at 1280px: hero and glass stay open with no fold button; past the hero the bar folds; dot opens it, chevron folds it again; scrolling back into the hero opens it.

## Update 12:45 (Nov 30)
- Asked: on Home, the change from the clear full-width bar to the glass capsule jumped; make it a smooth inward morph.
- Files: `src/TopNav.tsx` (`setMode` saves the box before top/glass/solid changes; the morph effect now also runs on mode change), `src/styles/redesign.css` (colour, padding and blur transitions 200ms → 500ms to match).
- Tests: `tsc -b` passed. Browser at 1280px: top → glass narrows 1200 → 813px over ~0.5s while the glass fades in; reverse also smooth.
