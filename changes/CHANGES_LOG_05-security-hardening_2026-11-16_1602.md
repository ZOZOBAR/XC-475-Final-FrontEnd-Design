# 05-security-hardening · 2026-11-16 16:02 ET

Brief: `prompts/05-security-hardening.md`. Branch: `security/hardening-nov16` (from `mvp2` @ `e160ce8`). Findings and their status: `docs/security-review.md`.

## What was asked
Audit the live site, the repo and its history, the API and the workflows; fix what was found; add tests; then merge and release. Mid-task Ved asked to push, merge into `main` as well, and deploy immediately, skipping the final confirming verify run.

## Files changed
- `docs/security-review.md` (new): the audit table (written before any code change), status of each row, what is left open, and what this does not protect against.
- `backend/api.mjs`: strict input parsing (decimal-only numbers and coordinates, 200-character value cap, no repeated keys or control characters, allow-listed `/api/fit` area, safe id decoding), no echo of input in errors, `SECURITY_HEADERS`, `/api/health` → `routes`.
- `backend/server.mjs`: shared headers, request-target check, server-side logging of unexpected errors.
- `backend/worker.mjs`: shared headers plus HSTS.
- `backend/security.test.mjs` (new): 92 hostile requests against the local server and the Worker bundle.
- `index.html`: CSP and `strict-origin` referrer meta tags.
- `vite.config.ts`: dev-only CSP loosening, build-time API origin, GeoJSON never inlined as `data:`.
- `src/data/safe.ts` (new): `safeHttpUrl`, `streetViewUrl`, shape helpers.
- `src/components/ErrorBoundary.tsx` (new), `src/main.tsx`, `src/components/NeighborhoodMap.tsx`: top-level and map error boundaries.
- `src/data/api.ts`, `src/data/localApi.ts`, `src/data/shared.ts`: route probe through `/api/health`, shape checks, snapshot timeout.
- `src/live/{feed,weather,mbta,bluebikes,sun}.ts`: feed rows and the weather cache validated; `bostonClock` safe on invalid dates.
- 12 files under `src/`: `rel="noopener noreferrer"` on all 35 new-tab links; `safeHttpUrl` on 23 data-driven links.
- `src/components/{LiveStrip,CityMap}.tsx`: a failed feed reads "Data unavailable"; footprint download timeout.
- `public/civue/photos/credits.html`: its own CSP.
- `tests/security.spec.ts` (new): 12 browser tests at two widths. `tests/live-city.spec.ts`: wording. `tests/demo.spec.ts:295`: retries past the opening camera animation.
- `.github/workflows/*.yml`: actions pinned to commit SHAs, `persist-credentials: false`, Census key scoped to one step, timeouts.
- `package-lock.json`: `npm audit fix` (eslint 10.12 → 10.15, typescript-eslint 8.71 → 8.73).
- `MemoryMVP1-Final.md`: a personal email address replaced with a neutral phrase.
- `README.md`, `docs/backend.md`, `docs/data-review.md`: brought up to date.

## Logic and decisions
- The hosted Worker still serves the 2 November snapshot and lacks four routes. Rather than call a route and fall back on 404 (a console error each time, and a broken building panel because the old Worker answers 400 there), the site now reads `routes` from `/api/health` and only calls what is listed. An API without the field is not called; the bundled snapshot answers. Once the Worker is redeployed it wins again.
- `api.open-meteo.com` is in the CSP although the brief did not list it: the code uses it as the weather fallback. `tile.openstreetmap.org` is in `img-src` for the flat map.
- Referrer policy is `strict-origin`, not `no-referrer`, because the OpenStreetMap tile servers require a referrer.
- `style-src 'self'` works without `'unsafe-inline'`; no violation was seen on any screen.
- `/api/map` stays unbounded (about 3.3 MB): the map draws every point.
- No secret was found in the tree or in 114 commits, so nothing triggered the brief's stop rule.

## What worked / what didn't
- Worked: every new test passes; run against an untouched `mvp2` build, 9 of the 12 browser tests fail, which shows they test the fixes.
- Found late: the CSP blocked one map file that Vite had inlined as a `data:` URL (F15). Fixed in the build config instead of widening the policy.
- Pre-existing flake: `demo.spec.ts:295` failed 4 runs in 6 on untouched `mvp2` (it read the zoom during the opening animation). Fixed in the test.
- Not possible here: redeploying the Worker (Sites project, no access from this laptop).

## Tests run
- `npm audit`: 0 vulnerabilities (was 9 moderate, dev-only).
- `npm run test:backend`: 24 passed, 0 failed.
- `npm run lint`, `npx tsc -b`: clean.
- `npm run build`: built.
- `npx playwright test tests/security.spec.ts --project=desktop`: 12 passed (after fixing the test's own eval probe).
- `npm run verify`, first full run (15:45): backend 24/24, lint clean, build ok, Playwright **155 passed, 8 skipped, 1 failed** (`demo.spec.ts:295`, desktop).
- `npx playwright test tests/demo.spec.ts:295 --repeat-each=6` after the fix: 12 passed (both widths).
- `npm run verify`, second full run (15:57): **stopped at Ved's request** after 87 passed, 0 failed, so there is no single complete green run of the final tree. CI on the PR is the full check.

## Notes
- Worker bundle built from this branch: 2,328,682 bytes, sha256 `45e9d4c37f691d19bedbc234bbc9e7c83fcc163cbe0c6a85b67d608d6e4a1f3d` (`node scripts/build-api-worker.mjs <dir>`). The live API keeps findings A1, A3–A8 until it is redeployed.
- This file is numbered 05 like `05-repo-review-readiness` because the brief named it so.

## Update 16:22
- Released at Ved's request without waiting for the second verify run: PR #19 squash-merged into `mvp2` (`7efd970`); `mvp2` merged into `main` with a merge commit (`0060817`, no conflicts, tree identical to `mvp2`); `VITE_API_BASE_URL=https://nestq-neighborhood-api.snowyoasis13.chatgpt.site npm run deploy:pages` from `mvp2`.
- `npm run check:pages -- https://vedantkejariwal.github.io/xc475-mvp1-demo/`: passed at 1440 and 390 (it failed on the Worker 404 before).
- Live Playwright sweep after release (both widths, 8 screens, map modes, `?map=v1`, `?live=off`, credits page): 0 console errors, 0 CSP violations, 0 responses ≥ 400, 0 page errors; 40 requests cancelled by the map itself; 4 headless WebGL driver warnings. Before: 14 console errors.
- No revert was needed.
- `docs/security-review.md` (After release table) and `docs/RELEASES.md` updated on branch `docs/security-release-notes`.

## Update 17:25
- CI on the released code: `main` (`a836af6`), `mvp2` (`7414e1b`) and PR #19 passed; the two runs on `docs/security-release-notes` (same code) failed in the browser tests. Ved asked for the remaining errors to be found, fixed, merged to `main` and redeployed.
- Cause 1 (real, pre-existing, intermittent): MapLibre's cooperative-gestures hint timer fires 100 ms after a blocked wheel; `CityMap.tsx` called `cooperativeGestures.disable()` (which deletes the hint element) as soon as the map got focus, so the timer threw `Cannot read properties of undefined (reading 'classList')`. Fix: `liftGuard` in `src/components/CityMap.tsx` waits until 150 ms after the last blocked gesture and holds wheel zoom off meanwhile. New test in `tests/map-game.spec.ts` forces wheel-then-focus ten times: fails on the old build with that exact error, passes on the new one.
- Cause 2 (test only): my first repair of `tests/demo.spec.ts:295` gave each retry 2.5 s; a wheel step takes longer to show on a CI runner (the failing values were exactly three wheel steps up, so the zoom had worked). Now each attempt uses the suite's normal poll timeout and the block is retried within the test's time limit. A first attempt at "wait for the zoom to settle" was dropped: selecting an address can cancel the opening animation at zoom 14.5, so there is no fixed value to wait for.
- Files: `src/components/CityMap.tsx`, `tests/map-game.spec.ts`, `tests/demo.spec.ts`, `docs/security-review.md` (rows L7 and T1), `docs/RELEASES.md`, this file.
- Cause 3 (tests): while repeating the map specs, three more tests failed now and then (1 to 2 runs in 90) because they slept a fixed time and then zoomed, and the map's opening framing arrived later (it starts when the tile host has answered). `CityMap.tsx` now sets `data-ready` on the stage and the helpers in `tests/map-game.spec.ts`, `tests/walk-mode.spec.ts`, `tests/city-map.spec.ts` and `tests/demo.spec.ts` wait for it; `toStreetLevel` also repeats its click until street level is reached.
- Known and not changed: a visitor who zooms before the map has loaded can have that zoom undone by the opening framing (row U1 in the review).
- Tests on `fix/map-gesture-race`: the new wheel-then-focus test fails on the old build with the exact `classList` error and passes on the new one; `demo.spec.ts:295` 12 of 12, and 16 of 16 with CI timeouts under load; **`npm run verify` complete and green: backend 24/24, lint clean, build ok, Playwright 158 passed, 8 skipped by design, 0 failed.**
