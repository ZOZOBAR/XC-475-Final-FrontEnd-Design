# CIVUE MVP1 Final — implementation plan

2026-10-19 · Ved · branch MVP1-Final

## Goal

Replace the existing public demo with the five-screen CIVUE Hi-Fi V2, preserving the prior evidence analysis and supporting routes. Same source repository; main and mvp1Demo remain unchanged.

## Sources

- Figma file 8or8MacZe9zexbX5asF8x1, current reference 202:159.
- Home 202:160; Explore 202:205; Property 202:254; Compare 202:292; Decision 202:343.
- Supplied Visual Design Freeze, Oct 18; Team Review Draft; Oct 5 instructor feedback.
- Prior branch docs/pitchfest-landlords.md, data-review.md and stored public snapshots.

## Build order

1. Verify deployed source and branch from origin/mvp1Demo. Done: 23fd531; live assets f245df88.
2. Read Figma code/screenshots, download local assets/fonts, record source mapping.
3. Keep React/TypeScript/Vite/plain CSS and Recharts. Use responsive grids to preserve the 3988px design proportions at normal browser sizes; use readable minimum sizes on phones.
4. Reuse shared App selections, preferences, saves, comparisons, roommate opt-in and all evidence importers. Brand typography: DM Sans + IBM Plex Mono. Tokens: warm white, Andover green, sand and quiet blue.
5. Build all five layouts. Fill design placeholder bars with useful demo facts and contextual evidence. Keep Areas, Shortlist and Landlords reachable.
6. Share the Pitchfest snapshot adapter across screens: neighborhood trends/types, a flat record inspector and dated source context. Brookline/out-of-coverage is unknown, not a zero or a clearance.
7. Keep the Figma map illustration clearly schematic; wire marker selection, zoom, reset and adjustable layout. It is not live navigation. Reviews stay scripted; no invented backend/API or owner ranking.
8. Verify user flows, stale-scope resets, coverage distinctions, source links, keyboard use, responsive layout and static assets. Compare all five rendered screens with Figma.
9. Commit and push MVP1-Final; publish only built assets to the existing public hosting repo; verify actual live URL and update shared handoff.

## Boundaries

No new source or hosting repository. No merge to main. No confidential email/student data. Mock listings and photos are illustrative. Source observations are not a finding about a mock home's owner, repairs or safety. No production authentication, payment, model or direction API is added.

## Learning docs

Short Syntax / Logic / Connection comments around reusable sections; documentationMVP1-Final.md collects the map. MemoryMVP1-Final.md records changes/reasons/checks. Code stays canonical on GitHub.

## Run / publish

Use Node 22.12+. On MVP1-Final: npm ci → npm run dev. Open the URL printed by Vite. Tests use port 4186 to avoid the earlier demo's preview.

Checks: npm run lint; npm run build; npm run test:demo. If needed locally set PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH to an installed Chrome executable.

Publish only after checks: npm run deploy:pages. Wait for the existing hosting repository's Pages build, then npm run check:pages -- https://vedantkejariwal.github.io/xc475-mvp1-demo/ . Source pushes alone do not publish.

The current published build will replace the previous demo at the same URL. No new repository or main merge. Source stays private. See documentationMVP1-Final.md and docs/civue-design.md for code/data/asset notes.

## Release checked October 19

The existing live URL now serves CIVUE from this branch. Public build 796de34a / source b5aebea passed all 22 browser checks on desktop and phone. GitHub CI passed for b5aebea; main/mvp1Demo preserved. Draft PR #4: https://github.com/VedantKejariwal/xc475Codebase/pull/4 .

Optional live regression: DEMO_BASE_URL=https://vedantkejariwal.github.io/xc475-mvp1-demo/ npm run test:demo . Browser dependencies must be available. The release manifest at /build-info.json identifies published source independently of browser cache.

## October 19 feedback refinement — current request

1. Read Oct 5 Drive notes, attached Abuja feedback sheet and project Slack. Keep the frozen Hi-Fi V2 type/grid; make it warmer and easier to read.
2. Replace all nested evidence disclosures with flat views, direct navigation and a single record inspector. Keep source definitions accessible without a wall of text.
3. Show scripted, source-aware review cards by default across renter pages. Unknown coverage stays unknown; no fake property-to-record join.
4. Add licensed, verified-location Boston-area photos with visible demo labels and photo credits. They are not photos of the fictional listings.
5. Let neighborhood colors follow the selected area across dashboards. Palette and routine are hypotheses, never safety ratings.
6. Test renter flows, graph filters, record views, images, themes and phone layouts. Push this branch, publish the same URL, verify live, then sync the shared handoff.

## Latest release — feedback refinement

Public build 7760868 / application source 8275ec6 is live at the same URL. Four neighborhood palettes, five credited Boston-area demo photos, visible scripted review cards and flat evidence navigation replace the earlier nested disclosures. All 26 final live desktop/phone checks passed; GitHub CI and Pages validation passed. Shared guide/log readbacks verified. Subsequent documentation-only commits do not require republishing unchanged application assets.
