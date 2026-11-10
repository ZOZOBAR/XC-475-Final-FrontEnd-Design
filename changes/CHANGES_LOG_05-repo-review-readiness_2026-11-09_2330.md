# Change log — 05-repo-review-readiness — 2026-11-09 23:30 (America/New_York)

Branch: `chore/repo-review-readiness` from `mvp2` @ `15db42f`, with PR #16 (`docs/inventory`) merged in. Integration branch `integration/mvp2-into-main` from this branch plus `origin/main`.

## What was asked
Make the repository score well on the course Repository Review Rubric (README 10, Clonability 10, Code Quality 20, PR Quality 20, Conventions 10), then bring `main` up to date with `mvp2` through a reviewed PR. Ved authorized merging a PR into `main` for this task only, once a teammate approves; every other "do not merge/deploy" rule stays.

## Facts confirmed before starting
- `mvp2` = `astra` + 10 direct commits (`0b59617..15db42f`, brief 04), never PR'd.
- `main` is 6 ahead / 54 behind `mvp2`; a test merge conflicts only in `.gitignore`.
- `ci.yml` ran PRs only into `main` and `MVP1-Final`, and pushes skipped `mvp2`.
- PRs #9–#16 have zero reviews; #16 (docs/inventory) is open against `astra`.
- Collaborators: Siyu = `ZOZOBAR` (commit author "Siyu Yang", opened PRs #1/#2), Dhruv = `dhruv-ar` (profile name). `am5815` and `nestqteam` were not mapped to anyone.
- This laptop has Node 20 only; Node 24.22.2 was downloaded from nodejs.org into the job's temp folder (sha256 checked against SHASUMS256.txt) and used for every command. Nothing was installed system-wide.

## Files changed
- `README.md`: rewritten from scratch (186 lines): purpose, badges, hero, "What you can do" with screenshots, quick start, "Follow Alice", Mermaid architecture, data sources and unknowns, structure, scripts, testing, branches, team and credits.
- `docs/RELEASES.md` (new): the README's dated release sections, moved verbatim, plus short entries for the Nov 9 releases, newest first.
- `docs/images/readme/*.png` (16, new) and `scripts/capture-readme.mjs` (rewritten): every README screenshot regenerates from a local build with one command.
- `docs/images/README.md`: notes on the new folder.
- `docs/prs/mvp2-game-layer.md` (new): retroactive PR record for the 10 direct commits, with pass/fail per brief 04 criterion.
- `docs/inventory.md` (from PR #16, unchanged).
- `.github/workflows/ci.yml`: PRs into main/mvp2/astra/MVP1-Final; pushes to main/mvp2/astra and typed branches; separate typecheck and axe steps; Playwright browser cache; report uploaded on failure.
- `package.json`: new `typecheck` script (`tsc -b`) used by CI. No other script changed.
- `.github/pull_request_template.md`: Type, Summary, user story + criteria, design reference, 1440/390 screenshots, data/provenance, tests run, checklist.
- `.github/CODEOWNERS` (new): Siyu for `src/styles/`, `docs/design/`; Dhruv for `scripts/`, `docs/data-review.md`, `docs/inventory.md`; Ved for the rest.
- `CONTRIBUTING.md`: rewritten for the mvp2 branch model, Conventional Commits, one approval, squash vs merge policy, naming table with known exceptions.
- `.env.example`: every variable the code reads, with what reads it; no values.
- `.gitignore`: main's three trailing-slash lines (so the later merge is a union) and SQLite/scratch patterns anywhere.
- 26 files in `src/` and `backend/`: 55 Syntax/Logic/Connection docstrings (comment-only; 0 lines removed) and one stale comment corrected in `cityStyle.ts`.
- Removed: `src/components/HousingMap.tsx`, `src/components/MapArtwork.tsx`, `src/components/MapArtwork.css`.

## Logic and decisions
- **Dead code.** Only files with no importer and no test reference were removed. `GeographyMap` (Leaflet) stays: it is the `?map=v1` and no-WebGL fallback. The `.housing-map` / `.map-artwork` rules in `App.css` and ~130 `public/civue/*.svg` files are now unused but are design-owned; listed as a follow-up, not deleted.
- **Naming.** Outliers listed in CONTRIBUTING rather than renamed: `src/main.tsx`, `src/screens.tsx`, `src/evidenceScreens.tsx`; uppercase conventional docs; Siyu's `NESTQ_*` design docs; the `CHANGES_LOG_*` names required by CLAUDE.md; legacy branch files.
- **Figma link.** The brief cites Explore V1.1 `494:159`; that node does not exist (see the implementation matrix). The README links `491:243` and says so.
- **User story text.** US03/US06/US09 are not written down anywhere in the repo; the retro record uses the IDs and names from the brief and does not invent story text.
- **Live layer in the README.** Verified working in a fresh run (NWS weather, computed sun, MBTA arrivals and alerts, bike-share counts all rendered), so it is described as working, not "coming next".
- **Integration merge.** `.gitignore` resolved as a union. `docs/architecture-proposal.md` auto-merged with two copies of its tables; the duplicates already exist on `main` (left by its PR #5 merge), so the single copy from `mvp2` was kept. The merged tree equals the readiness branch: main contributes history only.
- **Compare default (not changed).** With listing snapshots, the default compare pair is the first two homes of any area; under an area filter they are hidden, and a third pick replaces the last slot, so a visitor cannot pick two homes in the filtered area without first clearing the hidden pair. Found while scripting the screenshots. It is product behaviour tied to the open compare min/max decision, so it is reported, not changed.

## What worked / what didn't
- Worked: baseline verify, console sweep, fresh clone, README capture.
- Didn't, then fixed: the first capture script hung (compare loop never reached two visible selections, see above) and one pin click was intercepted by page chrome; fixed by clearing the pair under "All areas", picking a pin inside the visible stage, and a 30 s default timeout.
- Not done: no real-phone check; cold-cache `npm ci` timing (the npm cache was warm).

## Tests run
- Baseline on `mvp2` + PR #16 (before any edit): `npm run verify` exit 0: 22/22 backend, eslint clean, build ok, Playwright 132 passed, 8 skipped by design (mobile visual-smoke), 8.4 min.
- After edits: `npx tsc -b` and `npx eslint .` clean; `node --test backend/*.test.mjs` 22/22.
- Console sweep, 8 routes × 1440/390, live feeds off and on, production preview + local API: 0 console errors, 0 page errors, 0 HTTP ≥ 400 (excluding MapLibre's aborted tile requests and WebGL driver performance notes).
- Fresh clone: see "Fresh clone" below.

## Fresh clone
Empty folder, Node 24.22.2, npm 11.19.1, git 2.15.0, macOS arm64. Commands exactly as in the README.

| Step | Result | Time |
| --- | --- | --- |
| `git clone --branch chore/repo-review-readiness …` | ok | 20 s |
| `npm ci` | ok, 248 packages, no install scripts skipped | 3 s (npm cache warm) |
| `npm run build` | ok, writes `public/data/snapshot.json.gz` (1.7 MB) | 2 s |
| `npm run api` + `npm run dev` | both up | 1 s |
| Load `/`, `#explore`, `#neighborhoods`, `#landlords`, `#compare`, `#shortlist` (Playwright, 1440) | every page shows its h1, no "unavailable" label, 0 console errors | 3.1–4.0 s each |
| Same six routes, `npm run dev` only (API stopped) | every page renders from the bundled snapshot, no "unavailable" label; console shows only the proxy's 502s for `/api` | 3.1–3.9 s each |
| `npx playwright install chromium` | already present in the user cache | 0 s |
| `npm run verify` | exit 0: backend 22/22, lint clean, build ok, Playwright 132 passed, 8 skipped by design (7.3 min) | 445 s |

No missing dependency, absent script file, postinstall surprise or undocumented env var was found.

## Notes
- PR B was based on `chore/repo-review-readiness` because PR A had no approval yet.
- Follow-ups: unused `.housing-map` CSS and `public/civue/*.svg` (Siyu); MassGIS and MAPC license confirmations (Dhruv); Worker redeploy for the evaluation route (Ved); the compare default under an area filter (team).

## Update 00:40 (2026-11-10) — CI time limits, review and merge instructions

- **CI failures on PR #17.** Four CI runs of the same tree failed on desktop/mobile map specs (`city-map.spec.ts:60`, `map-personalization.spec.ts:2`, `demo.spec.ts:295`, `map-game.spec.ts:41`); one run of the identical tree (PR #18) passed. The CI error was "Test timeout of 30000ms exceeded" (and the 5 s `expect.poll` default): GitHub runners render WebGL in software and take ~18 min for the suite versus ~7 min locally. The first two specs failed the same way on `astra` on Nov 9, before this task. Fix (Ved approved): `playwright.config.ts` gives CI only 90 s per test, 15 s per expect and one retry (still reported as flaky); local limits unchanged. Commit `f0e36cf`.
- **Local check after the fix:** `npm run verify` exit 0: 22/22 backend, lint, build, Playwright 132 passed, 8 skipped (7.0 min). Six visual-smoke screenshots the run rewrote were discarded (render noise, not committed).
- **Reviews.** Ved asked that no reviews be requested from Siyu or Dhruv for now; he reviews himself. The PR #17 body first contained an @-mention of both in its checklist; that line was replaced with "Reviewer: Ved". CODEOWNERS is read from the base branch, and neither `mvp2` nor `main` has one yet, so marking the PRs ready requests nobody.
- **Merges.** Ved instructed: once CI is green, merge #17 into `mvp2`, update #18 from `mvp2`, and merge #18 into `main`, both with merge commits. Neither PR has a GitHub approval (GitHub does not let an author approve their own PR); the merge is on Ved's explicit instruction.
- **Monitoring note.** One of my CI watch scripts exited silently and missed two failed reruns; I found them by checking the runs directly.
