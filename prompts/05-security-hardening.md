I'm Ved. Read CLAUDE.md, CONTRIBUTING.md and docs/backend.md first.

TASK: Security hardening and bug sweep of the live NestQ site, then release it.
Save this brief as prompts/05-security-hardening.md. Branch from mvp2 as
security/hardening-nov16.

AUTHORIZATION: For this task only, I authorize you to merge the PR into mvp2
and run the GitHub Pages release after every check passes. This overrides the
"do not merge or deploy" line in CLAUDE.md for this task. Do not touch main,
do not force-push, do not rewrite git history.

RULES
- Keep every existing route, URL, screen and response field. Fix, don't redesign.
- No invented data. Follow the Syntax / Logic / Connection comment format and
  write both changes/ log files.
- If you find a real secret (key, token, password) anywhere in the repo or its
  history, STOP and tell me. Do not try to remove it from history yourself.

STEP 1. AUDIT FIRST (no code changes yet)
Write findings to docs/security-review.md as a table: issue, where, severity
(high / medium / low), fix. Check:
a) npm audit for the root project.
b) Secrets: scan the working tree and git history for keys, tokens, emails,
   addresses. VITE_* values are public by design.
c) Frontend: any dangerouslySetInnerHTML, innerHTML, eval; every
   target="_blank" link; every place a URL param, localStorage value or API
   response is used without checking it; links built from data that could be
   javascript: URLs.
d) API (backend/api.mjs, server.mjs, worker.mjs): every route's params and
   query strings. What happens with missing, huge, negative, non-numeric,
   encoded or script-tag input? Any path traversal in server.mjs? Any stack
   trace or internal path in an error response?
e) GitHub Actions in .github/workflows: permissions, unpinned actions, any
   place a secret could print to logs.
f) Open the live site https://vedantkejariwal.github.io/xc475-mvp1-demo/ in
   Playwright on desktop and phone, visit every screen and map mode, and
   record every console error, warning, uncaught exception and failed request.

STEP 2. FIX
Frontend
- Add a Content-Security-Policy meta tag in index.html (GitHub Pages cannot
  set headers). Allow only what the app uses: self, the API Worker host,
  OpenFreeMap tiles/fonts/sprites, api.weather.gov, the MBTA V3 API, the
  Bluebikes GBFS feed, Google Street View links. MapLibre needs
  worker-src blob: and img-src data: blob:. No unsafe-eval. Read the real
  hosts from the code, do not guess. Add a strict referrer policy.
- rel="noopener noreferrer" on every target="_blank" link.
- Only allow http: and https: for any link that comes from data.
- Validate every URL param and localStorage read (try/catch, check the shape,
  fall back to defaults). Bad input must never crash the page.
- Add a top-level React error boundary with a plain "Something went wrong,
  reload" screen, plus one around the map, so nothing ends in a white screen.
- Every fetch: timeout, non-200 handling, bad-JSON handling. If a live feed
  (weather, MBTA, Bluebikes) fails or returns junk, hide that layer and show
  "Data unavailable". No uncaught promise rejections.
API
- Validate every input: allow-list ids, cap string lengths, bound numbers,
  cap result sizes. Bad input returns 400 with a short JSON message, never 500.
- Unknown routes return 404 JSON. Errors never include stack traces or paths.
- Keep the Worker GET/OPTIONS only and keep CORS locked to the Pages origin.
- Add safe headers where missing (nosniff is there; add Referrer-Policy and
  a restrictive CSP for JSON responses).
- Fix any path traversal or unsafe file read in server.mjs.
Dependencies and CI
- Fix high and critical npm audit findings without major-version jumps. If a
  fix needs a major jump, list it and leave it.
- Workflows: least-privilege permissions blocks, pin third-party actions to
  commit SHAs.
Bugs
- Fix every console error and crash found in Step 1f. List each one.

STEP 3. TESTS (add to the existing suites)
- A Playwright spec that visits every screen on desktop and phone and FAILS
  on any console error, page error or failed first-party request. Run it
  three ways: normal, API blocked (snapshot fallback), live feeds blocked.
- Abuse tests for the UI: script tags, 5,000-character strings, emoji, and
  odd characters in every search box and URL param. Page must stay up and
  nothing may execute.
- Backend tests: each route with missing, huge, negative, wrong-type and
  encoded-traversal input returns 400 or 404, never 500, never a stack trace.
- A test that the CSP meta tag exists and the app loads with zero CSP
  violations in the console.

STEP 4. RELEASE
1. npm run verify must pass fully. Paste the result in the PR.
2. Open a PR against mvp2 with a clear title and a body listing: what was
   found, what was fixed, what was left and why, which checks ran.
3. Merge it, then run npm run deploy:pages, wait for Pages, then
   npm run check:pages -- https://vedantkejariwal.github.io/xc475-mvp1-demo/
4. Open the live site again in Playwright (desktop and phone, every screen)
   and confirm zero console errors and zero CSP violations. If the live site
   is broken after release, revert the merge commit and redeploy, then report.
5. If backend/worker.mjs or backend/api.mjs changed, build the Worker bundle
   and tell me the exact step to redeploy it. Do not guess at credentials.
6. Update docs/security-review.md (mark each row fixed / left open),
   docs/backend.md, changes/CHANGES.md and the detail log.

FINISH with a short report: fixed, left open, what I must do by hand.
Be honest about limits: say what this does NOT protect against.
