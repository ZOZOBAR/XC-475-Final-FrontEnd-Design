# design/clean-demo — 2026-11-16 18:05

## What was asked
Siyu: on a copy of the current version, make the interface clear and simple instead of dense with text. Follow her Figma layouts strictly (Explore 491:243, Dashboard 481:159, Compare 505:159, Shortlist 520:206, Landlords 513:159) and combine them with the Neighborhood pages PDF. Remove what is unnecessary, keep or move the rest, at my judgement. Frontend only: keep the existing data, connect no backend, add no new feature. It is a local demo to show the team later.

## Files changed
- `src/styles/layout.css` (new): section rhythm, Explore search card and column order, compact result/saved cards, quieter map chrome, Neighborhoods glance grid and story panel, Compare container and closing card, Shortlist panel, Landlords bar. Imported last in `src/main.tsx`.
- `src/screens.tsx`: Listing card reduced to title, one meta line, price and four actions; Explore rebuilt (one search card, results left, map right, slider row removed); Landing, Explore and Decision no longer repeat the public-context card; Compare and Shortlist follow their Figma sections.
- `src/components/NeighborhoodEvidence.tsx`: the `compact` card is now area, coverage line and boundary sentence only.
- `src/components/CivueUI.tsx`: thumbnail photo label is one short chip.
- `src/components/CityMap.tsx`: disclaimer, source strip and source links folded into "Map sources and limits"; the recorded-address picker is unchanged.
- `src/evidenceScreens.tsx`: Neighborhoods ends after dashboard, story and actions; the older context card and charts are folded into "More public evidence"; subtitle from the area profile.
- `src/components/NeighborhoodBackend.tsx`: removed the dashboard's second title.
- `src/components/NeighborhoodForYou.tsx`: removed the "make it yours" sticker.
- `src/LandlordLab.tsx`: removed the four-step strip and the decorative tag.

## Logic
- Every Figma frame uses the same pattern: a section title with one caption line, then a card with a title, one or two lines and one action. The screens now follow it.
- Nothing about data honesty was deleted outright. Per-card caveats ("availability unknown", "commute unknown") are stated once above the list; listing facts (nearest T, distance, record age, building record), the source post and Street View are in the map's selected-home preview and on Property; map credits and limits are one click away under the map; the data credit directly under the canvas stays visible.
- The public-context card stays in full on Property and Neighborhoods, in the short form on Compare and Shortlist (as in Figma), and is gone from Landing, Explore and Decision.
- Neighborhoods: "At a glance" is one large recessed card plus two stacked cards (481:159). The existing "your neighborhood edit" section takes the PDF's story-panel form: a solid panel in the neighbourhood colour with white text and translucent tiles. No PDF copy or figures were added, because those numbers have no source manifest yet.
- Explore: the map is now the right-hand column, so the separator measures from the right edge and Arrow Left widens the map.
- No backend: `node scripts/build-snapshot-asset.mjs` was run once so the dev server answers every /api route from the bundled snapshot (`public/data/snapshot.json.gz`, git-ignored). This is the step `npm run build` already runs.

## What worked / what didn't
- Measured at 1440 x 900 on Siyu's dev server: Explore page text 3,952 -> 1,869 words; "unknown" on Explore 95 -> 0; result card 522 px -> 215 px tall, about four visible instead of fewer than two; page heights: Explore 2,272 -> 1,762, Landing 1,497 -> 1,264, Decision 1,656 -> 1,251, Neighborhoods 4,250 -> 3,826 px.
- No error boxes on any of the eight screens with the API off; no horizontal overflow at 375 px or 1440 px.
- Not done: Landing, Property and Decision have no Figma frame and only inherit the cleanup; the roommate switch is still a checkbox, not the Figma toggle; the Explore card has four actions where Figma shows one; phone nav is not sticky; typefaces are not final.

## Tests run
- `tsc -b`: no errors. `eslint .`: no errors.
- No Playwright spec was run. Several will fail on this branch by design: they assert copy and controls that were removed or folded (public-context card on Landing/Explore/Decision, listing facts in cards, the map-space slider, "Compare this home", the four-step strip, disclaimers now inside <details>). They must be reconciled before any PR.

## Notes
- Nothing is committed. Branch `design/clean-demo` was created from the working tree; `design/neumorphic-1to1` still points at mvp2 (`e160ce8`).
- The pre-overhaul state is saved in `.git/nq-snapshots/2026-11-16_1800_pre-clean-demo/` (patch + untracked files + restore steps).
- This branch removes on-screen copy that CLAUDE.md asks to keep visible in places; it is a design demo for the team to react to, not a PR candidate as it stands.

## Update 20:43
- Asked (Siyu, after comparing in Safari): cleaner, but still text-heavy with unclear primary and secondary levels; text looks squeezed; the nav should be a dark floating island with no solid band around it; set strict limits on how content is arranged.
- Files changed:
  - `src/styles/neumorphic.css`: nav rebuilt as a floating island (dark pill, centred, content-width, 16 px from the top, blurred translucent fill, lighter pill for the current page). On phones it is one row: links scroll sideways, the location pill is hidden, and it is sticky there too. The 12 px canvas ring and the full-width bar are gone.
  - `src/styles/typography.css`: Display weight 900 -> 700 (the black weight closed up letters and word spaces at 44 px); 10 px between an eyebrow and its title; 12 px between title and lead.
  - `src/styles/layout.css`: a written content budget (page / section / card / status / caveats / levels) and the spacing steps; section captions are Body size; selects and inputs are 44 px fields with `appearance: none` and a drawn chevron; one filled button per listing card, the other three actions are quiet text buttons; photo chip is one line.
  - `src/components/UI.tsx`, `src/evidenceScreens.tsx`: Neighborhoods header is eyebrow, title, lead only (`meta=""` hides the mono line; the footer says the same).
  - `src/components/NeighborhoodBackend.tsx`: each dashboard section opens with one h2 and one caption; the fit-basis sentence moved to the caveats at the end.
  - `src/components/CityMap.tsx`: live strip folded under the map as "Boston right now"; the match-count pill beside the layer toggles removed (it repeated the heading).
  - `src/components/NeighborhoodEvidence.tsx`, `src/components/CivueUI.tsx`, `src/screens.tsx`: short card title is the area name; chip reads "Not this listing · area photo"; roommate eyebrow removed.
- Logic: the squeezed look came from four things, none of them the typeface families (Figma uses the same DM Sans + IBM Plex Sans pairing): the 900 display weight, no space between stacked small lines, up to nine text lines before the first card on Neighborhoods, and Safari drawing native selects that ignored padding. Earlier checks were in a Chromium pane, which hid the Safari issue.
- What worked / what didn't: checked in the Chromium pane at 1280 and 375 px: island is 58 px tall on desktop and 54 px on phones, no horizontal overflow on any screen. **Not checked in Safari itself**; the select and backdrop-filter rules use the -webkit- forms Safari needs, but Siyu should confirm.
- Tests run: `tsc -b` and `eslint .` pass. No Playwright spec run.

## Update 20:56
- Asked (Siyu): install UI/UX skills for detail, type and hierarchy; the neumorphic layers stack up and feel heavy; find a balance.
- Skills: Siyu installed the VectorLab UI/UX Skills plugin. This pass was checked against its typography, spacing, colour-palette and anti-slop skills. Its setup command (`/vectorlab-ux-skills:setup-ui-ux-skills`) can only be run by the user and has not been run, so there is no `.ux-profile.md` yet.
- Files changed: `src/styles/layout.css` (depth budget, rhythm pass, softer shadow tokens), `src/styles/typography.css` (new scale), `src/styles/neumorphic.css` (nav weights, nav shadow, no blur on the photo chip), `src/screens.tsx` (removed the two chips on Landing that repeated the form values).
- Logic:
  - Depth: one raised layer. Cards are the only raised surface; nothing inside a card is raised or inset; wrappers that only grouped cards lost their surface; buttons are flat at rest, rise on hover and sink when pressed; fields keep one faint inner shadow. Card shadows are wider and under 8 % alpha, with a 1 px low-contrast border first.
  - Type: content is 16 px Body or 14 px Secondary; 12 px is for credits, sources and chips only. Three weights (400 / 500 / 600); the selected tab stays 700 because `tests/state-contract.spec.ts` requires it. One button text size (14 px).
  - Rhythm: cards 24 px padding, list cards 16 px, card grids 16 px gutters; values this pass sets are on the 4 / 8 pt grid.
  - Decoration: static metadata is plain text, pills are for data status only; photo captions are solid, not blurred. The nav island keeps its blur because it was asked for; its fill is 92 % so it reads without the blur.
- What worked / what didn't (Chromium pane, 1440 x 900, all eight screens):
  - Shadowed elements on Explore: 108 -> 52; elements shadowed inside another shadowed element: 105 -> 0 (fields excepted).
  - Share of on-screen characters set at 12 px: 53 % -> 31 %.
  - Card paddings: 13 different values -> 3 (24, 16, 0).
  - Not done: about a third of the text is still 12 px (mono eyebrows, map chrome, source notes, chips); arrows on button labels and the middle-dot meta strings were left because tests match those strings; not checked in Safari.
- Tests run: `tsc -b` and `eslint .` pass. No Playwright spec run.

## Update 21:08
- Asked (Siyu): run the VectorLab skills she selected over the demo: typography, spacing, colour-palette, motion, transitions, reduced-motion, empty-states, loaders, and the ux-audit pass. (`setup-ui-ux-skills` can only be started by the user as its own command; it did not run, so there is still no `.ux-profile.md` and the audit used the catalog defaults.)
- Files changed:
  - `src/styles/layout.css`: four appended blocks (audit pass, second measurement, 375 px, Landing finish). Off-grid paddings and gaps snapped to the 4 pt grid; 75ch cap on running text; dialog scrim without blur; a reduced-motion rule for the whole app shell; `.nq-skeleton`; phone fixes (filters stack in one column, 44 px tap height on small controls, 12 px floor on footer and photo captions); Landing form buttons get a gap and the small listing cards get padding.
  - `src/styles/neumorphic.css`: `--nq-dur` 180 -> 150 ms, `--nq-dur-press` 90 -> 100 ms; wordmark 22/1 -> 20/24.
  - `src/styles/interactive.css`: 180 -> 150 ms, 90 -> 100 ms (still labelled provisional).
  - `src/components/CityMap.css`, `src/components/GeographyMap.css`: every font-size under 12 px is 12 px (37 declarations); weights 700/800 are 600 (15 declarations); the active-pin pulse runs three times instead of forever; compass arrow 180 -> 150 ms.
  - `src/components/RecordBrowser.tsx`, `src/LandlordLab.tsx`: the empty list carries a "Clear all filters" button when the caller passes `onClear`.
  - `src/components/NeighborhoodBackend.tsx`: "Loading…" in the At-a-glance cards is a three-bar skeleton that only appears after 100 ms.
  - `src/screens.tsx`: Shortlist empty state button "Back to explore" -> "Explore homes".
- Logic / decisions:
  - Kept on purpose, against the letter of a skill: selected tabs stay weight 700 (`tests/state-contract.spec.ts`); the heading sizes stay the Figma-measured 18 / 20 / 26 / 32 rather than a generated scale; `box-shadow` still transitions on buttons (paint only, 150 ms); the white top-left highlight on cards and the inset on a pressed button are above the 0.08 shadow-alpha limit; the nav island keeps its blur; the Landlords "not a blacklist" bar stays full width (Figma 513:159); Explore's empty state keeps the heading "Let's widen the map." and the "Reset demo filters" button (`tests/demo.spec.ts`).
  - Buttons keep `transform` on hover and press from `interactive.css`; under reduced motion both are removed there already.
- What worked / what didn't (Chromium pane, all eight screens, 1280 x 900 and 375 x 812):
  - Text under 12 px: 1,268 characters (all on the map) -> 0 at 1280; 612 -> 0 at 375.
  - Weights above 600: 943 characters -> 141 (the selected tabs).
  - Transition durations: 180 / 150 / 90 ms -> 150 / 100 ms; enter animations 200 ms; no infinite animation left.
  - Elements with a padding or gap off the 4 pt grid: about 120 selectors -> 0 (the fluid page gutter excepted).
  - Paragraphs wider than 80 characters: 2 -> 1 (the Landlords bar, kept).
  - Page-level horizontal overflow at 375 px: none on any screen.
  - Preferences dialog: native modal, fixed position, focus moves inside on open and returns to the "More filters" button on close.
  - Colour area from screenshots: accent green is about 1 % of any screen; canvas 18-45 %, card surfaces 20-57 %. Landing and Decision are mostly card surface, so the canvas share is below the 60 % guide there.
  - Not proven: reduced motion (the pane cannot emulate the setting; checked in the CSS only); the skeleton (the local snapshot answers too fast to see it); Safari.
- Tests run: `tsc -b` pass, `eslint .` pass. No Playwright spec run. `tests/demo.spec.ts` does not reference the changed Shortlist button text.

## Update 21:32
- Asked (Siyu): do the seven items from the "what is left" list: example homes that do not look duplicated, "Studio" instead of "0 bed", a lighter map, body text in DM Sans, no arrows on buttons, fewer mono labels, and a detail pass on the nav island.
- Files changed:
  - `src/data/demo.ts`: new `bedsLabel()` (0 -> "Studio") and `variedHomes()` (first home of each area, in list order).
  - `src/screens.tsx`: Landing shows three homes from three areas; the listing card's meta line no longer repeats what the title says; Property says "Studio apartment" and does not repeat the area; arrows removed from button labels; one shouted label put in sentence case.
  - `src/App.tsx`: the default Compare pair for listing records is two homes from different areas. Sample homes keep their first two.
  - `src/components/CityMap.tsx`, `GeographyMap.tsx`: `bedsLabel` in the home preview; the legend starts closed; preview labels in sentence case; "View home" without the arrow.
  - `src/styles/tokens.css`: `--font-body` is DM Sans (trial; the previous value is in the comment).
  - `src/styles/typography.css`: the mono uppercase kicker is kept only above a page title; every other small label is 12 px sans, sentence case, medium weight; dates use the text face.
  - `src/styles/layout.css`: nav island detail pass (top-edge highlight, location as plain text behind a hairline, 44 px wordmark); the minimap is hidden until it has been drawn; phone gap between the two Landing buttons; the filter dialog uses the page's label and button styles.
  - `src/LandlordLab.tsx`, `LandlordPlot.tsx`, `PreferencesDialog.tsx`, `NeighborhoodForYou.tsx`, `NeighborhoodBackend.tsx`, `NeighborhoodEvidence.tsx`, `RecordBrowser.tsx`, `ReviewCard.tsx`, `evidenceScreens.tsx`: arrows removed from button labels; uppercase literals put in sentence case.
  - `tests/*.spec.ts`: button names and labels follow the new text (23 names without the arrow, the sentence-case labels, "MAPC Sept 2026"); `city-map.spec.ts` opens the legend before reading it; `map-game.spec.ts` expects the legend closed at city level.
- Logic / decisions:
  - No data was added or changed: `variedHomes` only chooses which existing records are shown first.
  - Arrows inside sentences stay ("Home -> a café study stop -> the T -> campus"), as do the external-link marks.
  - The map card's "NESTQ · YOU PICKED" kicker stays: `city-map.spec.ts` and `map-game.spec.ts` read it.
  - Legend closed by default goes against brief 04 §A6 (open at city level); the two specs were edited to match.
- What worked / what didn't (Chromium pane, 1280 x 900 and 375 x 812, all eight screens):
  - Arrows on buttons: 23 -> 0. "0 bed" strings on screen: 0. Uppercase text outside the map: the two page eyebrows only.
  - Text faces on the pages: DM Sans 20,699 characters, IBM Plex Mono 120.
  - Default Compare pair: Allston $1,995 and Brighton $1,750. Landing: Allston, Brighton, Fenway.
  - No horizontal overflow at 375 px on any screen.
- Tests run: `tsc -b` pass, `eslint .` pass. **No Playwright spec was run; the edited specs are untested.**
- Notes: not checked in Safari. IBM Plex Sans is no longer used by any page; its font file is still in `public/fonts` until the face is decided.

## Update 21:49
- Asked (Siyu): she ran `/vectorlab-ux-skills:setup-ui-ux-skills` and confirmed the draft.
- Files changed: new `.ux-profile.md` at the repo root; `CLAUDE.md` gains a `## UI/UX skills` section at the end that points to it.
- Logic: her answers were Custom (soft neumorphism per Design System V2 and Figma, one raised layer), the default ban list plus four project rules (no relief inside a raised card, no arrows on buttons, one mono kicker per page, no all-caps labels), WCAG 2.1 AA, Warm & Humancentric voice, Lucide for icons (recorded only, not installed).
- Notes: `CLAUDE.md` is shared by the team; the new section is local and uncommitted. The profile records one colour per neighbourhood as her 2026-11-16 direction; `docs/design/NESTQ_DESIGN_SYSTEM_V2.md` still says neighbourhood palettes are not approved and has not been edited.
- Tests run: none needed (no code changed).

## Update 21:56
- Asked (Siyu, with her Figma button boards): every button must be raised at rest, raised higher on hover and pressed in while held; some controls were flat and inconsistent and the effect had become weaker than before; button feedback matters because it shows the product responding. The nav island should be the mid brown with white text; the near-black was too heavy.
- Files changed:
  - `src/styles/layout.css`: the "flat at rest" rules and the softened button tokens from the depth round are removed, so the Figma button stacks in `neumorphic.css` apply again (531:166 / 168 / 170 light, 531:180 / 182 / 184 dark, 541:193 selected). One "Controls" block now gives every button the same three states, plus a 1 px move down while pressed. Compare and Save on the listing card are recessed buttons again; "Show on map" is a text link. The Landing factor rows and the lens chips on the coloured neighbourhood panel get the states too. Nav island: brand brown `#6E5546` at 94 %, white text, links that rise on hover and press in, current page as a pressed-in pill.
  - `.ux-profile.md`: the button, relief and nav lines follow these decisions.
- Logic / decisions:
  - Relief is now for cards and controls. Panels and wells inside cards stay flat (that part of the depth round stands).
  - "Selected for compare" is brand brown with a dark inset, as on board 539:171, so it does not compete with the green "View details" next to it. Selected tabs keep the action or neighbourhood colour.
  - Dark fills use a darker inset (`--nq-shadow-selected-dark`) because the Figma light inset is invisible on them; same offsets and blur.
  - Primary buttons stay forest green (her 2026-11-16 decision); the Figma boards still draw them brown.
- What worked / what didn't (Chromium pane, 1280 x 900, all eight screens): every filled button outside the map has a shadow at rest (0 flat ones left); selected buttons and the current nav item compute an inset shadow; nav fill computes `rgba(110, 85, 70, 0.94)`. Hover and pressed were checked from the rules, not seen: the pane does not hold a pointer down.
- Tests run: `tsc -b` pass, `eslint .` pass. No Playwright spec run.
- Notes: map controls keep their own three states (CityMap.css) and were not changed. Not checked in Safari.

## Update 22:13
- Asked (Siyu, after Vedant asked in chat for the work to go to GitHub on a separate branch): push the branch.
- Done: committed the whole day's clean-demo work as `ef751fe` and pushed `design/clean-demo` to `origin`. 45 files, 3,112 insertions, 827 deletions. Nothing was merged, no PR was opened, and `mvp2` and `main` are untouched.
- Prepared but not used yet, in `.git/nq-pr/` (untracked): `commit-message.txt`, `changes-entry.md`, `pr-body.md`, `push.sh`.
- Still open before a PR:
  1. Reconcile the Playwright specs and run `npm run verify`; the repo rule requires it to pass before the PR is opened.
  2. Rebase onto `mvp2`: this branch is based on `e160ce8`, two commits behind (#19 security hardening, #20 release docs). Twelve files overlap, so expect conflicts in `src/screens.tsx`, `src/App.tsx` and `src/components/CityMap.tsx`.
  3. Confirm the base branch with Vedant: he asked in chat for a PR to `main`, but `CLAUDE.md` says branch from `mvp2`, PR against `mvp2`, never commit to `main`. The prepared PR body notes the conflict and targets `mvp2`.
- Tests run: none in this step.

## Update 22:22
- Asked (Siyu): check that this branch runs frontend-only, the way a teammate cloning it would.
- Tests run:
  - Fresh clone of `design/clean-demo`, `npm install`, `node scripts/build-snapshot-asset.mjs`, `npm run dev` on Siyu's Mac: **runs**. No backend needed.
  - `node scripts/build-snapshot-asset.mjs` from a clean clone in the session container: writes `public/data/snapshot.json.gz`, 1,708,227 bytes, capturedAt 2026-11-09. Zero dependencies; it reads the committed `backend/data/` only.
  - `vite build` could not be run from the session: the VM is Linux arm64 and the checkout's `node_modules` holds the macOS rolldown binary. It has to run on the Mac.
- Notes:
  - `public/data/` is git-ignored, so a fresh clone has no snapshot. Anyone running the branch must run `node scripts/build-snapshot-asset.mjs` before `npm run dev`, or the pages look empty: the dev server proxies `/api` to 127.0.0.1:8787 and `src/data/api.ts` falls back to the bundled snapshot only if the file is there. Worth saying in the PR description.
