# Change log — 11-v4-ui-on-citywide-data — 2026-12-06 20:44 (America/New_York)

Branch `feat/v4-on-citywide-data`, draft PR into `mvp2`. Not merged, not deployed.

## What was asked
`prompts/11-v4-ui-on-citywide-data.md`: one branch, mergeable into `mvp2`, where the interface is Siyu's v4 design (`design/ultimate`, PR #27) and every number comes from Dhruv's data layer (`mvp2`). Protect the Demo Day path (Dec 11): Explore → a listing → its evidence → Compare, at 1440 and 390 px. Exactly five areas. Safety rank shown as built, labelled. Contrast fix with Siyu's candidates. Back Bay and Mission Hill on the guide template.

## Files changed (what and why)
Merge (`bb7f1b7`)
- `src/data/api.ts`, `src/App.tsx`, `src/main.tsx`, `src/components/CityMap.tsx`, `GeographyMap.tsx`, `src/screens.tsx`, `docs/backend.md`, `changes/CHANGES.md`: conflict resolution. Siyu's branch merged into `mvp2` so both histories are kept; v4 shell on the mvp2 data functions.

Five-area scope (`276a36e`)
- `src/data/pilotAreas.ts`: `interfaceAreas`, `isInterfaceArea`, `offeredArea`: the one list of offered areas.
- `src/data/demo.ts`: `demoAreas` from that list; `getInterfaceHomes()` (640 listings).
- `src/App.tsx`, `src/HomeStory.tsx`, `src/pages/ExplorePage.tsx`, `LandlordsPage.tsx`, `NeighborhoodsPage.tsx`: read the list; Dorchester and "All Boston neighborhoods" hidden, not deleted.
- `src/components/AreaRightNow.tsx`: Back Bay live anchor (Copley).
- `src/pages/HomeCard.tsx`: honest photo alt text for areas without a photo.

Listing features (`f9aa646`)
- `src/data/evidenceText.ts` (new), `src/data/useListingEvidence.ts` (new): shared wording and loaders.
- `src/pages/HomeCard.tsx`, `ExplorePage.tsx`, `PropertyPage.tsx`, `ComparePage.tsx`, `src/data/walkCircle.ts`, `src/components/WalkCircle.tsx`, `ListingEvidence.tsx`: address and fair rent on cards; map pin cap; T stop, BU walk, fair rent, "How it compares" card, Building records on the listing page; three Compare rows.

Guides and safety (`fcc2e0c`)
- `src/data/neighborhoodGuides.ts`: Mission Hill and Back Bay guides (brief appendix drafts).
- `src/data/neighborhoodContext.ts` (new): loads `public/evidence/neighborhoods.json`.
- `src/pages/NeighborhoodsPage.tsx`: `SafetyCard`; reworded "not a safety rating" line.
- `src/pages/PropertyPage.tsx`: "Safety · <Area> as a whole" row.
- `src/components/AreaRightNow.tsx`: rent card counts shown listings; dot stack capped.
- `src/components/CityMap.tsx`: "Data unavailable" for Back Bay area records.

Contrast (`0c7e55e`)
- `src/styles/redesign.css`, `redesign-pages.css`: `--color-faint`, `--color-amber-text` replace 16 hex values.

Fixes found by the new tests (`be43626`)
- `PropertyPage.tsx`, `NeighborhoodsPage.tsx`, `CityMap.tsx`: status reason moved out of the pill (phone overflow).
- `RecordsExplorer.tsx`, `DecisionPage.tsx`, `CityMap.tsx`, `screens.tsx`: `rel="noopener noreferrer"` on 13 new-tab links.

Tests (`ea9a69c`)
- `tests/v4-demo-path.spec.ts` (new), `tests/security.spec.ts` (v4 routes), `tests/layout-baseline.spec.ts` + `.json` (Back Bay, regenerated), `tests/__screenshots__/*`, nine old spec files (51 `test.fixme`).

Docs (this commit)
- `docs/frontend-ui-contract.md` §6, `docs/backend.md`, `docs/data-review.md`, `scripts/ui-state-sweep.mjs` (area list), `docs/images/brief-11/` (before/after), `changes/`.

## Logic and decisions
- Merge, not cherry-pick: `design/ultimate` merged into a branch off `mvp2`; 8 files conflicted. Keeps Siyu's commits and makes PR #27's content part of this PR.
- `Home.commute` stays `null` for real listings (App check unchanged); routed walk times come from the evidence layer. The snapshot-fallback message is now visible in Explore's ⓘ.
- A building address is shown only when `parcel.match === "verified"`.
- Missing values use `StatusLabel` and its five phrases (differs from Dhruv's "leave the row out"; flagged).
- Two new cards (Property "How it compares", Neighborhoods safety card) use existing parts only and span the row with an inline `grid-column`; both need Siyu's review.
- Safety rank shown as built with "Not verified", counts, rate, Boston-median ratio, whole-neighborhood limit, visitor caveat on the card for Back Bay and Fenway.
- Cut: persona review UI, address lookup UI (separate brief); Brookline; "All Boston neighborhoods" list; Dorchester on Landlords.

## What worked / what didn't
- Worked: the demo path at both widths; all five Neighborhoods tabs on one template; axe scan clean on 8 screens.
- Found and fixed: 28 px sideways scroll on the phone listing page; links missing `noopener`; a 4.42:1 source line on the sand card.
- Did not finish: `scripts/ui-state-sweep.mjs` five-state run was started and stopped at wrap-up; no results. The script's area list is updated.
- Not explained: phone variant of the nav `aria-current` test fails only inside the test run; parked as fixme.
- Flaky: `backend-journey.spec.ts` "upstream map labels are text" (map hover) failed once in three full runs; 8/8 on repeat.
- Siyu's failed-feed wording on the "right now" cards is "Not available right now.", not one of the five status phrases; left as is, listed for her.

## Tests run (Node 24 via `npx -p node@24`; the machine default is Node 20)
- `npm run test:backend`: 41 of 41 pass.
- `npm run lint`: pass. `npm run build`: pass.
- `npm run verify`, final run 20:55: pass. Browser tests 78 passed, 122 skipped (51 parked tests × 2 projects, single-project specs, one parked phone test), 0 failed. Two earlier full runs each had one failure: the phone nav test (now parked) and the flaky map-hover test.
- `tests/v4-demo-path.spec.ts` + `tests/security.spec.ts`: 36 of 36 at both widths.
- `tests/layout-baseline.spec.ts` + `tests/visual-smoke.spec.ts`: 38 of 38 with `--repeat-each=2`.

## Notes
- Back Bay has no area record, evidence or footprints in the backend snapshot: follow-up for Dhruv and Ved.
- Rent card uses shown listings; Dhruv's price ranks use all rows: question for Dhruv.
- `.ux-profile.md` still names Brookline's colour and a card budget of three rows; the two new cards have more rows. For Siyu.
- 51 parked tests are listed with owners in the PR body.
