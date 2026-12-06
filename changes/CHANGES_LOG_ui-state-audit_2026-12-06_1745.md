# UI state audit and data contract (2026-12-06 17:45)

## What was asked
A full audit of every page and state, so the team can wire data and the backend without breaking the v4 interface.

## Files changed
- docs/frontend-ui-contract.md (new): what each screen expects from each source, empty/error states, two traps, findings, pre-merge checklist.
- scripts/ui-state-sweep.mjs (new): opens every screen in one state at one width; screenshots + JSON report; flags sideways scroll, console errors, leaked NaN/undefined, broken images, unopened area tabs.
- src/data/api.ts: a failed snapshot-module download now ends in the standard "Neighborhood service unavailable. Please retry." (original error kept as `cause`), not the browser's raw "Failed to fetch dynamically imported module: <url>".
- src/styles/redesign-pages.css: `minmax(0, 1fr)` for `.explore-split` (≤900px), `.lr-result`, `.records-explorer` and the phone bento grids; `.page-actions` and explorer pill rows wrap. Fixes sideways scroll at 375px on Explore (493px), Property (417px) and Landlords (391px).
- docs/backend.md: short section pointing to the contract and the sweep.

## Logic
- A grid track of `1fr` has a minimum of the content's min-content width, so one wide card widened the whole phone page; `minmax(0, 1fr)` lets it shrink.
- Two traps written at the top of the contract: `App.tsx` rejects listings whose `commute` is not null (real commutes would silently fall back to the snapshot); `AreaRightNow.tsx` falls back to Fenway's anchor for an unknown area.
- `vite build` alone skips the snapshot asset, so the API fallback fails; the contract says to use `npm run build`.

## What worked / what didn't
- 8 screens (+5 Neighborhoods areas on desktop) × 1280/375 × normal, live feeds blocked, API+snapshot blocked, empty shortlist, reduced motion: all pass after the fixes.
- First sweep was invalid (built with `vite build`, so every map failed); rebuilt with `npm run build` and reran.
- Running five browsers at once made a tab click time out; the script now waits up to 15s and checks the h1.
- Not changed (design/team calls, listed in the contract): Mission Hill template, unseen listing-API message, AI helper button covering content on phones, map layer pills scrolling on phones, Brookline empty record picker, status title after sunset.

## Tests run
- npx eslint . → pass
- npm run build → pass
- node scripts/ui-state-sweep.mjs {normal,liveoff,alloff,empty} {desk,phone} and reduced desk → 0 problems each

## Notes
- The full Playwright suite (`npm run test:demo`) was not run here; it times out in this sandbox.

## Update 18:05
- docs/frontend-ui-contract.md section 5: how to add new data or a new table so it looks native — which existing part to use (with file examples), missing-data rules, the only colours/type/card values, chart colours, and a ready-to-paste prompt for a coding agent. Component names and class names checked against the code (BrandUi Emoji/InfoTip/StatusCard, StatusLabel, RecordsExplorer BarCard, PropertyPage status-rows/big-number, .compare-table, .source-line).

## Update 18:20
- tests/layout-baseline.spec.ts (new) + tests/layout-baseline.json: records each screen's h1/h2/h3 order, first-screen headings/buttons and 32px+ text at 1440 and 390px (10 screens incl. Fenway, Allston, Mission Hill); numbers and time words normalised. Fails with a readable +/- line when hierarchy changes; `UPDATE_LAYOUT=1` rewrites the baseline after review. Checked: passes on the current build; removing one card title from the baseline produced `+ outline: "h3 Current weather" (after "h3 Next trains · Kenmore")`.
- tests/visual-smoke.spec.ts: both widths are screenshotted before the axe assertion; tests/__screenshots__/ refreshed from the pre-v4 images to the current v4 design (16 PNGs).
- docs/frontend-ui-contract.md: 5.4 placement rules and how the two checks work; prompt gains the hierarchy rule; section 3 lists the axe contrast findings with passing colour candidates (not changed; Siyu's call).
- Tests: layout-baseline 10/10 pass; visual-smoke 3 pass, 5 fail on the pre-existing contrast findings only.
