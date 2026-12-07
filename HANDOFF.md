# HANDOFF — brief 11 (v4 interface on citywide data)

Branch: `feat/v4-on-citywide-data` (off `mvp2`, merges `design/ultimate`). Brief: `prompts/11-v4-ui-on-citywide-data.md`.
Plan approved by Ved on 2026-12-06. Do not merge, deploy, or push to `mvp2`, `main` or `design/ultimate`.

## Done
1. Merge of `design/ultimate` into a branch off `mvp2` (typecheck, lint, 41 backend tests, build pass).
2. Five-area scope. `interfaceAreas` in `src/data/pilotAreas.ts` is the one list (Allston, Brighton, Fenway, Back Bay, Mission Hill); `pilotAreas` (the four with area-level backend records) is kept as is. Drives `demoAreas`, the service question, Explore (640 shown listings via `getInterfaceHomes()`), Neighborhoods tabs and colours, Landlords picker (Dorchester hidden). `offeredArea()` in `App.tsx` turns an old Brookline/other-area preference into "All areas". "All Boston neighborhoods" hidden behind `SHOW_ALL_BOSTON`. Back Bay live anchor (Copley) added. Typecheck, lint, build pass; browser specs not yet updated.
3. Dhruv's listing features in v4 (checked by screenshot at 1440 and 390 on Back Bay and Mission Hill: no overflow, no console errors). New shared modules `src/data/evidenceText.ts` (wording) and `src/data/useListingEvidence.ts` (hooks). `HomeCard`: building address + fair-rent line. `ExplorePage`: map pins capped at 40 or the cards shown, data note in the ⓘ (also shows the listing-service fallback message). `PropertyPage`: T stop + BU walk, matched address, fair-rent line in Costs, NEW card "How it compares" (needs Siyu's review), Building records card filled (RentSmart, open/closed building-code violations, owner of record, flags, Zillow/Street View). `WalkCircle`: T stop and BU filled from routed times; the other six stay "—". `ComparePage`: Getting around, Against fair rent, Building rows. Missing values use the five StatusLabel phrases.
4. Mission Hill and Back Bay guides (brief appendix drafts) in `src/data/neighborhoodGuides.ts`; all five tabs now use the guide template. NEW `SafetyCard` at the end of "Is <Area> for you?" (needs Siyu's review): Dhruv's rank, counts, rate, Boston-median ratio, "Not verified · provisional", whole-neighborhood limit, visitor caveat for Back Bay/Fenway, all five caveats behind ⓘ. Data via `src/data/neighborhoodContext.ts` (fetches `public/evidence/neighborhoods.json`). "Not a score or a safety rating" line reworded. Property "How it compares" has a "Safety · <Area> as a whole" row. Rent card uses shown listings (dot stack capped at three rows). Back Bay map shows "Data unavailable" for area records instead of an empty picker.
5. Contrast fix: `--color-faint` (#6e6a65) and `--color-amber-text` (#94621c) in `src/styles/redesign.css` replace 13× `#8a8580`, 1× `#a39d97`, 2× `#b37a2a` in `redesign-pages.css`; `--rn-faint` points at `--color-faint`; `.bento-sand .source-line` uses `--color-muted` (4.59:1). `tests/visual-smoke.spec.ts`: 8 of 8 pass, zero serious axe findings (sample-home mode; real-listing screens still to be added to the scan in step 6).
6. Tests. NEW `tests/v4-demo-path.spec.ts` (6 tests, both widths): five-area scope, listing counts, listing page evidence, Compare rows, five Neighborhoods tabs on one template with the safety card, no out-of-scope area anywhere. `tests/security.spec.ts` rewritten for the v4 screens (all 13 pass at both widths). `tests/layout-baseline.json` regenerated (+ Back Bay); every changed line is explained in the PR. `tests/visual-smoke.spec.ts` passes; screenshots refreshed. 51 old-screen tests are `test.fixme` with an owner comment each (list: PR body). One phone-only nav test is parked (unexplained). `npm run verify` under Node 24: backend 41/41, lint, build pass; browser 77 pass, 122 skipped, 1 flaky map-hover test (`backend-journey.spec.ts` "upstream map labels", passes 8/8 on repeat; CI retries once).
7. Docs and log: `docs/frontend-ui-contract.md` §6, `docs/backend.md`, `docs/data-review.md`, `changes/CHANGES.md` + detail log, before/after images in `docs/images/brief-11/`. Final `npm run verify` under Node 24: pass (backend 41/41, lint, build, browser 78 passed / 122 skipped / 0 failed). Draft PR #28 opened into `mvp2`: https://github.com/VedantKejariwal/xc475Codebase/pull/28

## Next
- Ved: review the draft PR, get Siyu's and Dhruv's answers, merge and deploy (steps are in the PR body).
- Not done: the five-state `scripts/ui-state-sweep.mjs` run (area list updated, run not completed).
- Follow-ups: Back Bay area records and footprints (Dhruv, Ved); 51 parked old-screen tests (owners in the PR); phone nav aria-current test; persona review and address lookup screens (separate brief).

## How to resume
- This machine has Node 20; the repo needs Node 24. Prefix commands: `npx -y -p node@24 -c 'npm run -s build'` (same for `test:backend`, `test:demo`, `verify`).
- `git checkout feat/v4-on-citywide-data && npm ci`, then continue at the first item under "Next".
- Ved's uncommitted `CLAUDE.md` edit and the untracked `prompts/11-…md` are his; do not commit them.

## Decisions already made by Ved (Dec 6)
- Build the "How it compares" card and the safety card without waiting for Siyu; flag both at the top of the PR as "needs Siyu's review" with before/after screenshots.
- Rent card uses shown listings (note for Dhruv). Back Bay area records/footprints stay "Data unavailable" (follow-up for Dhruv + Ved).
- Persona review and address-lookup UI are cut; a separate brief is coming.
