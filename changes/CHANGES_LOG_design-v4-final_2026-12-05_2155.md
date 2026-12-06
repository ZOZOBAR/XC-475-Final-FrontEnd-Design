# design/v4 final pass — 2026-12-05 21:55

## What was asked
Class feedback: the fold-to-dot nav animation was too much. Siyu's fix: keep the brown capsule, hide it while reading down, show it on any scroll up (like Facebook mobile). Hero states on Home stay as they are. Mockup first, then code.

## Files changed
- `src/TopNav.tsx`: removed fold/unfold, dot, fold button and their state; added `hidden` state with an 8px scroll anchor; never hides on short pages (<400px to scroll), over the hero, with keyboard focus, phone menu open, or reduced motion. Scroll position is clamped so bottom bounce does not count as scroll up.
- `src/styles/redesign.css` §3: removed `.nav-collapsed`, `.nav-folding`, `navIn`, `.nav-fold`, `.nav-dot` and the phone override; added `.nav-hidden` (translateY, 0.25s) and a transform transition.
- `src/motion/ClickSpark.tsx`: dropped `.nav-dot` from the targets.
- `src/motion/presets.ts`: comment only.
- Figma: new frame "10b · Navigation v4 — hide on scroll" (732:727) on page 673:183.

## Logic
- One movement only: slide up / slide back. Colour, size and place never change while reading.
- 8px threshold stops flicker on tiny scrolls.

## What worked / what didn't
- First version flickered on short pages (hide, then bottom bounce brought it back). Fixed with the clamp and the 400px rule.

## Tests run
- `tsc -b`: pass.
- Browser (localhost, 1280px, wheel): Landlords and Shortlist never hide; Compare and Neighborhoods hide on scroll down, show after one wheel tick up, stay hidden at and past the bottom.

## Notes
- Lint, build and Playwright not run.

## Update 22:20 — Service (questionnaire) v4
- Asked: no Back/Next footer; one tap per question (auto-advance); multi-select auto-finishes at its limit; budget as preset amounts plus a typed amount instead of a slider; visible Back near the question. Figma first: 02v4 · Service 1–4 and Phone frames on 673:183.
- Files:
  - `src/HomeStory.tsx` `ServiceFlow`: `pick()` saves and moves on after 0.3s; Back button beside "Question n of 4" (questions 2–4); budget presets [1,500 … 4,000, $5,000+ = no limit] and a typed amount ($500–$20,000, inline error otherwise); bedrooms only (move-in left the flow); priorities: 2nd pick finishes, "Show my homes" after one pick, "Skip and show homes" with none.
  - `src/pages/ExplorePage.tsx`: move-in date added to More filters; the budget select shows a typed amount.
  - `src/styles/redesign.css` §6: removed footer, slider and `.choice-row` rules; added `.flow-meta`, `.flow-back`, `.choice-compact`, `.choice-pair`, `.flow-amount`, `.form-error`, `.flow-finish`; Close aligned with the logo.
- Tests: `tsc -b` pass. Browser at 1280 and 390: auto-advance Q1→Q4, invalid typed amount shows the error, "2,750" advances, Back keeps answers, 2nd priority opens Explore with the right summary.

## Update 23:10 — 15-minute walk (reserved) + design assets
- Asked: reserve a place and an interface for the 15-minute walk so the data team can fill it later; decide where it lives.
- Decision: on a home's Property page, right after the map row (a home is chosen, so "what's near it" comes next). Figma: "08v4 · Home page — 15-minute walk (reserved)".
- Files:
  - `src/data/walkCircle.ts` (new): data contract (`WalkCircle`, `WalkCircleFile`, eight categories) and `getWalkCircle()`, which returns a "pending" record with every value null until a source exists.
  - `src/components/WalkCircle.tsx` (new): eight cards (icon, label, minutes, 0–15 min bar); pending shows "—" and one honest line, no estimates.
  - `src/screens.tsx`: renders `<WalkCircle>` in Property after the map row.
  - `src/styles/redesign-pages.css` §20: section styles, two columns on phones.
  - `public/design/emoji/` (new): Fluent Emoji 3D PNGs (MIT, LICENSE + README with where each is used) for Neighborhoods, Landlords, map and the walk section.
- Figma only (not coded yet): Neighborhoods v4 (04v4), Landlords v4 (07v4 ×2), Map v4.
- Tests: `tsc -b` pass. Browser check of the Property page not done (dev server stopped).

## Update 23:25 — Neighborhoods v4 and Landlords v4 in code
- Asked: turn the Figma v4 designs into code, then push.
- Files:
  - `src/components/AreaRightNow.tsx` (new): "<Area> right now" bento — status, next trains (MBTA predictions at the area's main station), weather and daylight (NWS + computed), rent strip (MAPC Sept 2026 snapshot), nearest Bluebikes docks. 30 s refresh while visible; each feed fails on its own and says "Not available right now".
  - `src/pages/NeighborhoodsPage.tsx`: title is the area name; map + "See homes"; right now; What's in (Fluent icons by keyword); one-line story strip (unsourced counts removed); weekday timeline; "Is <area> for you?" (feel bars, good fit, think twice); sources fold. Tour questions removed from this page.
  - `src/pages/LandlordsPage.tsx`: new building report (status, records by year, what was reported, owner + FY2026 property type + buildings in sample, area monthly bars, questions picked from record types, folds) and area view (total, monthly bars with partial month, type bars, how to read). Plain numbers fix the "0" count bug.
  - `src/styles/redesign-pages.css` §21–22: bento and Landlords styles, one-column below 900px.
- Not done: Map v4 (shared CityMap restyle) — next session.
- Tests: `tsc -b` pass. Browser check NOT done (dev server stopped); MBTA station ids for Brighton (place-wrnst) and Brookline (place-cool) to confirm in the browser.

## Update 23:15 — browser fixes
- Renamed `.bento` → `.nq-bento` (clashed with the existing Bento component's white panel); big numbers scoped under `#main-view` so they are not shrunk by global type rules; "No trains predicted" when MBTA returns none (Green Line shutdown Dec 4–7 at Kenmore); long alerts clamped to 3 lines; "just now" instead of "0 min ago"; refresh 30 s → 60 s.
- Checked in the browser (1280 and phone width): Fenway right now (weather, Bluebikes, alerts, rent), Brighton trains at Warren St, Landlords building report and Brighton area view; no page errors.
- Known: MBTA without an API key rate-limits (HTTP 429) after quick tab switching, so some areas briefly show "Not available right now". Ask the team for a free MBTA key (VITE_MBTA_KEY) before demo day.

## Update 23:25 — CI lint fixes
- CI "verify" failed at Lint (8 errors; 6 existed since Nov 29–30). Fixed: HomeStory opens the service from a lazy initial state (no setState in an effect); TopNav resets on page change by comparing the last screen during render; LandlordsPage drops the unused prop; shared helper exports in HomeStory, HomeCard and MotionParts marked with a one-line eslint note (dev-only fast-refresh rule).
- Tests: in a clean clone with `npm ci`: `eslint .` 0 problems, `tsc -b` pass, `vite build` pass. Playwright not run here; the next CI step may flag tests written for the old service flow and pages.

## Update 23:30 — Landlords folds and explorer style
- Asked: folds under the building report touched each other; the full records explorer must match v4.
- Landlords opens on the first area's v4 view (was an empty page until a search).
- `redesign-pages.css` §23: 12px between folds; the explorer (LandlordLab) inside the fold gets transparent background, white 24px cards without shadow, green data colour (#1F6B45) for its line and bar charts, pill tabs, light inputs, 32px title. Structure and features unchanged.
- Tests: clean clone `eslint .` 0 problems, `vite build` pass. Visual check not done (dev server stopped).

## Update 23:32 — explorer off the Landlords page
- Siyu: the explorer still looked like a different product. Its default "Neighborhood reports" view repeated the v4 area view (monthly trend + type bars) in the old style.
- `LandlordsPage.tsx`: the folded full records explorer is no longer rendered; the lazy import is removed. `LandlordLab.tsx` and the legacy Landlords screen stay in the code. Next: rebuild its unique parts (city code records, public examples, sources & method) as v4 cards.
- Tests: clean clone `eslint .` 0 problems, `vite build` pass.

## Update 23:45 — records explorer rebuilt in v4
- Siyu: keep every interaction of the old explorer, but in the new look.
- `src/components/RecordsExplorer.tsx` (new): five pill tabs (Reports, Code records, Students, Public examples, Sources); year and type pills; focus line with Clear; clickable month bars and type rows that filter each other; Chart / Numbers switch on every chart card; "Read the public examples" and "How are records connected?"; code families + listed problem properties; student trend + top ZIPs; example search with honest empty states; sources and method with links. Same data adapters as LandlordLab.
- `LandlordsPage.tsx`: area view = summary + How to read this, then the explorer (the static month and type cards are gone, so no number is shown twice).
- `redesign-pages.css` §24.
- Tests: clean clone `eslint .` 0, `tsc -b` pass, `vite build` pass. Visual check NOT done (dev server stopped; Playwright browsers can't be downloaded here).

## Update 23:42 — filter rows
- Siyu: Year and Type pills ran together on one line. Now two labelled rows (fixed 56px label column, thin divider between). Lint and build pass.

## Update 23:58 — live clock
- `AreaRightNow.tsx`: a second effect re-renders on every real minute (self-rescheduling `setTimeout` aimed at :00, plus a catch-up when the tab becomes visible). The Live clock, daylight marker, "min away" and "x min ago" now move with time; data still refreshes every 60 s. Commit 5bba645.

## Update 00:20 (Dec 6) — v4.1 brand refresh in code + map v4
What was asked: turn the Figma page "v4.1 · Brand refresh" (748:859) and Map v4 (751:169) into code: Fluent 3D icons instead of text symbols, small print only behind ⓘ or folds, fill Compare's empty top-left, consistent buttons.

Files changed:
- `src/components/BrandUi.tsx` (new): `Emoji`, `InfoTip` (ⓘ on a native `<details>`), `StatusCard`. Named BrandUi because `Ui.tsx` collides with `UI.tsx` on the Mac's case-insensitive disk.
- `src/pages/PropertyPage.tsx` (new): v4.1 home page; scripted area review and EducationalReview removed; old `Property` kept in App `legacyViews`.
- `src/pages/DecisionPage.tsx` (new): "Before you decide", real n-of-4 count, icon checklist, same features (notes, questions, verification, summary download, outside search link).
- `src/App.tsx`: property/decision use the new pages.
- `ComparePage.tsx`: status card, icon rows (bed added), identical rows greyed, top-left cell = "n of m homes" + "+ Add a home"; extra empty column removed.
- `ShortlistPage.tsx`: status card with the compare button; "In compare" pill with Fluent check; Remove.
- `ExplorePage.tsx` / `HomeCard.tsx` / `HomeStory.tsx` (ServiceSummary + Home): sort pills, ⓘ data note, cream status card, Fluent hearts, bigger prices, Home problem rows / icon step cards / three number tiles (listing count is counted from the data).
- `AiHelper.tsx`: Fluent sparkles on the helper dot.
- `LandlordsPage.tsx`: source line behind ⓘ.
- `CityMap.tsx`, `cityStyle.ts`: layer pills with Fluent icons (Transit, Records) in the top-right corner; map credit moved into a compact ⓘ inside the map; lighter warm day palette (#EEE7DF / #CFE0E6 / #D7E7D4, white roads); legend swatches updated.
- `redesign-pages.css` §25–27: status card, ⓘ, pills, page layouts, map corners. Weather line, "Numbers and settings", street-level hint, minimap, card eyebrow and "Boston right now" are hidden with CSS (still in the DOM).
- `public/design/emoji`: bed, red_heart, white_heart, sparkles (MIT, README updated).
- `tests/city-map.spec.ts`, `tests/demo.spec.ts`: layer button is now "Records"; credit check opens the ⓘ first.

Tests run: `eslint .` clean, `tsc -b` pass, `vite build` pass (in a clean clone). Screenshots at 1280 and 375 checked for Home, Explore, Property, Compare, Shortlist, Decision. Playwright not run.

Notes: `tests/live-city.spec.ts` (`.city-weather` visible) and `tests/map-game.spec.ts` ("Numbers and settings") will fail now that those are hidden; they need rewriting or removing. No backend in the preview, so the map showed "Neighborhood service unavailable"; not checked against the live API.
