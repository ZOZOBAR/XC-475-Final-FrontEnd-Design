# design/neumorphic-1to1 — 2026-11-16 09:50

## What was asked
Siyu: make the MVP2 frontend follow her Figma neumorphic design (file 8or8MacZe9zexbX5asF8x1, page MVP2-design) 1:1 at the level of shared components and big page layout. No fine polishing of small pages yet.

## Files changed
- `src/styles/neumorphic.css` (new): Figma-measured tokens and component rules — nav bar, buttons (neutral / recessed / primary; default, hover, pressed, selected, focus, disabled), cards, wells, inputs, chips, Explore result card, photo credit label, page title weight, soft panels.
- `src/main.tsx`: imports the new layer after App so it wins at equal specificity.

## Logic
- Values read from Figma nodes and divided by the frame scale (k 4.4788 for pages and board 531:159, 6.575 for 544:183, 2.4545 for 542:183). Each rule names its node.
- Motion is shadow-only (Figma 530:183: hover = larger shadow, pressed = inset); the old translate/scale on hover/press is removed for buttons and listing toggles.
- Fonts: only DM Sans and IBM Plex Sans; `--font-mono` now points at DM Sans.
- Explore/Compare/landing photos fill their column; the credit label overlays the image.
- Decisions with Siyu: keep the "Boston, MA" location pill (translucent white) instead of the Figma avatar; nav hover darkens text without the underline; selects use the recessed style.
- Focus ring is 2 px (Figma 1.75 px) to meet the existing focus contract test.

## What worked / what didn't
- Nav, buttons, cards, wells and inputs match the boards. Pages without Figma frames (Landing, Property, Decision) only inherit the components.
- Not done: page-by-page fine layout (Compare "at a glance" container, Landlords section spacing), Figma avatar.

## Tests run
- `npm run build`: passed.
- `npx playwright test tests/state-contract.spec.ts tests/demo.spec.ts --project=desktop`: first run 2 failures (chip underline lost, 1.75 px ring); fixed; `tests/state-contract.spec.ts` rerun: 11 passed. Full `npm run verify` not run yet.

## Notes
- Not committed or pushed; lives on Siyu's local branch `design/neumorphic-1to1`.

## Update 10:40
- Asked: typography pass — clear hierarchy, less crowded text.
- Added `src/styles/typography.css` (imported last in `src/main.tsx`): nine roles (Display, Heading, Title, Stat, Lead, Body, Label, Caption, Button) from the Figma measurements. Text style combinations on the running app went from 74 to 39 (the rest are inside the map). Nothing below 12 px; paragraphs capped at 70ch; bold inside sentences no longer enlarges text.
- Accessibility (axe in tests/visual-smoke.spec.ts) forced three departures from Figma: nav text is #2E2E2E instead of white (white on #DAA275 is 2.23:1); neutral button text uses #3F5F99 instead of #567CBD (3.82:1); captions use #686868 instead of #8E8E8E (2.99:1). Landlords current-step panel now recessed.
- Tests: state-contract + demo + visual-smoke (desktop): 32 passed, 1 failed — `demo.spec.ts` "map selects, resizes, zooms…": the test hovers the map's centre and wheels; with the new card sizes the centre lands on a price pin, so the zoom does not change. Passes on the unmodified branch. Not fixed yet (test or pin wheel handling needs a decision).

## Update 14:55
- Asked: quick colour switch toward the MVP3 direction (NestQ_Neighborhood_Pages.pdf): darker brown nav, forest-green buttons; no feature changes.
- Nav background #DAA275 → brand brown #6E5546 with white text (fixes the earlier contrast issue); active page = white text + tan #DAA275 underline.
- New action colour `--nq-accent: #1F6B45` (sampled from the PDF's Game day panel): primary buttons, "Selected for compare", selected chips/tabs, saved-count badge. Neutral buttons and brand brown elsewhere unchanged. Map controls (CityMap.css) untouched.
- Fonts in the PDF (condensed display face) not adopted yet; only colours changed.

## Update 17:47
- Asked (Siyu): at most three typefaces, with a tracking and leading scheme, mono included; delete the unused font files; brand brown globally plus one colour per neighbourhood, forest green as the default button colour; one consistent style; a nav bar that stays on screen while scrolling. Less text per screen was also asked for and is not done yet (see Notes).
- Files changed:
  - `src/styles/typography.css`: rewritten as a 13-role table (family, weight, size/leading, tracking) with the selectors for each role. IBM Plex Mono is back for eyebrows (12/16, +0.08em, uppercase) and data (12/18). Card titles are DM Sans 600 (Figma 500) so they outrank bold values.
  - `src/styles/neumorphic.css`: sticky nav (761 px and up); one tab/chip control (36 px pill) replacing four looks; compact buttons; neighbourhood colours; radius scale 8 / 10 / 16 / pill; motion tokens (`--nq-dur`, `--nq-ease`), shadow-only for every control outside the map; two layout repairs (Property row, Explore results height).
  - `src/styles/tokens.css`: removed the unused aliases `--sans`, `--mono`, `--condensed`.
  - `public/fonts/`: deleted `inter-400/500/600.ttf`, `barlow-700.ttf`, `azeret-400/500.ttf` and their three licence files (no reference anywhere in `src/`). `docs/inventory.md` font row updated.
  - `src/evidenceScreens.tsx`, `src/LandlordLab.tsx`: three button labels changed from ALL CAPS to sentence case ("Explore sample homes here →", "View landlord evidence", "Reset focus ↺"). `tests/demo.spec.ts`: the three matching strings updated.
- Logic:
  - Neighbourhood colours are sampled from `NestQ_Neighborhood_Pages.pdf`: Fenway `#1F6B45`, Brookline `#6B4D3E`, Allston `#3F5FA0`, Brighton `#2F6D7D` (each at least 4.7:1 on white, canvas and recessed). They colour the area tab and dot, selected tabs on the Neighborhoods page, the Compare column rule and area note rules. Primary buttons stay forest green; the nav stays brand brown.
  - The nav is not sticky below 761 px: it wraps to three rows (about 190 px) on a phone.
  - Chart ticks use the Caption face, not mono: the mono face clipped "Building Violations".
  - Component stylesheets load after this layer when their screen opens, so the new control rules carry a `#main-view` prefix to win regardless of load order.
- What worked / what didn't (measured in the browser at 1440 × 900, API not running):
  - Text styles outside the map: about 40 → 19. Font sizes: 16 → 8 (12, 13, 15, 17, 20, 26, 32, 44). Corner radii: 17 → 4 plus circles.
  - Explore results window: 395 px → 883 px tall. Property: the two cards are 296 px (were stretched to 1,362 px); the map takes the full width below.
  - No horizontal overflow on any of the eight screens at 375 px or 1440 px.
  - Not improved: the Explore result card is still dense (eight actions, about 520 px tall); control heights are 36/44 for buttons and tabs but text links and list rows still vary; the map itself is untouched.
- Tests run: none in this session. Checks were visual and computed-style reads against Siyu's dev server. `npm run verify` is still required before a PR; `tests/__screenshots__` will differ; the map zoom spec noted at 10:40 was not re-run.
- Notes:
  - A copy of the five files as they were before this update is in `.git/nq-backup-2026-11-16_1729/` (not tracked).
  - Typefaces are not final: Siyu will choose; the three family tokens in `tokens.css` are the only place to change.
  - Pending Siyu's decision: content reduction per screen (duplicate "public context" card on seven screens, result-card actions, moving disclaimers into one "Sources & limits" block). `tests/demo.spec.ts` and the caveat check in `tests/state-contract.spec.ts` assert some of that copy, so it needs Ved's agreement.
