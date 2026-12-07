# HANDOFF — brief 11 (v4 interface on citywide data)

Branch: `feat/v4-on-citywide-data` (off `mvp2`, merges `design/ultimate`). Brief: `prompts/11-v4-ui-on-citywide-data.md`.
Plan approved by Ved on 2026-12-06. Do not merge, deploy, or push to `mvp2`, `main` or `design/ultimate`.

## Done
1. Merge of `design/ultimate` into a branch off `mvp2` (typecheck, lint, 41 backend tests, build pass).
2. Five-area scope. `interfaceAreas` in `src/data/pilotAreas.ts` is the one list (Allston, Brighton, Fenway, Back Bay, Mission Hill); `pilotAreas` (the four with area-level backend records) is kept as is. Drives `demoAreas`, the service question, Explore (640 shown listings via `getInterfaceHomes()`), Neighborhoods tabs and colours, Landlords picker (Dorchester hidden). `offeredArea()` in `App.tsx` turns an old Brookline/other-area preference into "All areas". "All Boston neighborhoods" hidden behind `SHOW_ALL_BOSTON`. Back Bay live anchor (Copley) added. Typecheck, lint, build pass; browser specs not yet updated.
3. Dhruv's listing features in v4 (checked by screenshot at 1440 and 390 on Back Bay and Mission Hill: no overflow, no console errors). New shared modules `src/data/evidenceText.ts` (wording) and `src/data/useListingEvidence.ts` (hooks). `HomeCard`: building address + fair-rent line. `ExplorePage`: map pins capped at 40 or the cards shown, data note in the ⓘ (also shows the listing-service fallback message). `PropertyPage`: T stop + BU walk, matched address, fair-rent line in Costs, NEW card "How it compares" (needs Siyu's review), Building records card filled (RentSmart, open/closed building-code violations, owner of record, flags, Zillow/Street View). `WalkCircle`: T stop and BU filled from routed times; the other six stay "—". `ComparePage`: Getting around, Against fair rent, Building rows. Missing values use the five StatusLabel phrases.
4. Mission Hill and Back Bay guides (brief appendix drafts) in `src/data/neighborhoodGuides.ts`; all five tabs now use the guide template. NEW `SafetyCard` at the end of "Is <Area> for you?" (needs Siyu's review): Dhruv's rank, counts, rate, Boston-median ratio, "Not verified · provisional", whole-neighborhood limit, visitor caveat for Back Bay/Fenway, all five caveats behind ⓘ. Data via `src/data/neighborhoodContext.ts` (fetches `public/evidence/neighborhoods.json`). "Not a score or a safety rating" line reworded. Property "How it compares" has a "Safety · <Area> as a whole" row. Rent card uses shown listings (dot stack capped at three rows). Back Bay map shows "Data unavailable" for area records instead of an empty picker.

## Next (in order, one commit each, push after each)
5. Contrast fix (`#8A8580`/`#A39D97` → `#6E6A65`, `#B37A2A` → `#94621C`) through named variables.
6. Tests: rewrite specs for the demo path (Explore → listing → evidence → Compare), security, layout baseline, visual; mark remaining old-screen specs `fixme` and list each with an owner in the PR.
7. Docs + `changes/` log (prompt 11), then draft PR into `mvp2`.

## How to resume
- This machine has Node 20; the repo needs Node 24. Prefix commands: `npx -y -p node@24 -c 'npm run -s build'` (same for `test:backend`, `test:demo`, `verify`).
- `git checkout feat/v4-on-citywide-data && npm ci`, then continue at the first item under "Next".
- Ved's uncommitted `CLAUDE.md` edit and the untracked `prompts/11-…md` are his; do not commit them.

## Decisions already made by Ved (Dec 6)
- Build the "How it compares" card and the safety card without waiting for Siyu; flag both at the top of the PR as "needs Siyu's review" with before/after screenshots.
- Rent card uses shown listings (note for Dhruv). Back Bay area records/footprints stay "Data unavailable" (follow-up for Dhruv + Ved).
- Persona review and address-lookup UI are cut; a separate brief is coming.
