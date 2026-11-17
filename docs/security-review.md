# Security review · November 16, 2026

Scope: the live NestQ site (https://vedantkejariwal.github.io/xc475-mvp1-demo/, built from `mvp2` @ `4836023`), this repository at `mvp2` @ `e160ce8`, the read-only API (`backend/api.mjs`, `backend/server.mjs`, `backend/worker.mjs`) and the GitHub Actions workflows. Brief: `prompts/05-security-hardening.md`. Branch: `security/hardening-nov16`.

The audit (Step 1) was written before any code changed. The **Status** column was filled in afterwards: `fixed` (in this branch), `left open` (with the reason), or `no action` (checked, nothing wrong).

## How it was checked

| Step | Method |
| --- | --- |
| 1a | `npm audit` and `npm audit --omit=dev` on the root project (Node 24.22.2, npm 11.19.1). |
| 1b | Pattern scan of every tracked and untracked text file, then of every added line in all 114 commits on all 37 refs (`git log --all -p`): AWS, GitHub, Google, Slack, Stripe, OpenAI-style, SendGrid, Hugging Face, npm and Cloudflare token shapes, JWTs, private-key headers, `password/secret/token/api_key = value` assignments, sensitive file names (`.env`, `.pem`, `.key`, `.npmrc`, `wrangler.toml`), email addresses and phone numbers. The compiled JavaScript on the live site was also downloaded and searched. |
| 1c | `grep` over `src/` for HTML sinks, `target="_blank"`, `href={…}`, `fetch(`, `JSON.parse`, `localStorage`, `URLSearchParams`, `location`, followed by reading each hit. |
| 1d | Reading the three backend files, then 39 hostile requests run against the real `route()` with the real snapshot (missing, huge, negative, hex, exponent, NUL, emoji, script tags, encoded traversal, `__proto__`), and the same checks against the hosted Worker with `curl`. |
| 1e | Reading the seven workflow files. |
| 1f | Playwright (Chromium) against the live site at 1440×960 and 390×844: all eight screens with the default map (v2, live feeds on), the map modes (layer pills, time of day, legend, records pulse, zoom, walk mode, price jump, recenter), `?map=v1`, `?live=off` and the photo credits page, recording every console error and warning, page error, failed request and HTTP status ≥ 400. |

## Findings

Severity: **high** = exploitable now with real impact; **medium** = a real weakness or a crash a visitor can hit; **low** = hardening, hygiene or a narrow edge.

### 1a. Dependencies

| # | Issue | Where | Severity | Fix | Status |
| --- | --- | --- | --- | --- | --- |
| D1 | 9 moderate advisories, all one root cause: `minimatch` 10.2.6 (GHSA-g3hv-75wg-m249, slow glob matching) pulled in by `eslint` and `typescript-eslint`. Lint tooling only; it never ships to the browser or the API. `npm audit --omit=dev` reports 0. No high or critical findings. | `package-lock.json` | low | `npm audit fix` (in-range patch, no major version jump). | fixed: `npm audit` now reports 0 (eslint 10.12 → 10.15, typescript-eslint 8.71 → 8.73; lockfile only) |

### 1b. Secrets and personal data

| # | Issue | Where | Severity | Fix | Status |
| --- | --- | --- | --- | --- | --- |
| S1 | No key, token, password or private key found in the working tree, in any of the 114 commits on any ref, or in the JavaScript served by the live site. `.env` was never committed; `.env.example` holds names only. | whole repo and history | none | Nothing to do. | no action |
| S2 | One personal university email address is written in a tracked document. | `MemoryMVP1-Final.md:76` (also on the older branches) | low | Replace it with a neutral phrase in the tree. It stays in Git history; history is not rewritten. | fixed in the tree; still in Git history |
| S3 | Commit author fields carry personal addresses (two Gmail, two university, one laptop host name). This is commit metadata, not file content. | Git history | low | Cannot be changed without rewriting history. Going forward, commit with the GitHub `noreply` address. | left open: needs a history rewrite, which the brief forbids |
| S4 | `backend/hosting.json` holds the Sites project id. It is an identifier that the deploy needs, not a credential. | `backend/hosting.json` | none | Keep. | no action |
| S5 | `VITE_MBTA_KEY` is public by design. The live build was compiled without one (no `api_key` value in the served JavaScript). | `src/live/mbta.ts` | none | Nothing to do. | no action |
| S6 | Street addresses in `backend/data/` are City of Boston public records (RentSmart, Short-Term Rental Eligibility), not student addresses. No interview notes, survey answers or raw emails are tracked. | `backend/data/` | none | Nothing to do. | no action |

### 1c. Frontend

| # | Issue | Where | Severity | Fix | Status |
| --- | --- | --- | --- | --- | --- |
| F1 | No Content-Security-Policy and no referrer policy. GitHub Pages sends neither header, so an injected script or a compromised dependency could load and call anything. | `index.html` | medium | Add a CSP `<meta>` listing only the hosts the code calls, and a referrer policy. | fixed |
| F2 | No React error boundary. Any exception during render unmounts the whole app and leaves a white page. | `src/main.tsx`, `src/components/NeighborhoodMap.tsx` | medium | Top-level boundary with a plain reload screen, and one around the map. | fixed |
| F3 | Junk from a live feed or from the weather cache crashes the page. `localStorage["nestq-live-weather"]` is parsed and trusted, and an NWS `timestamp` that is not a date reaches `bostonClock(new Date(…))`, which throws `RangeError: Invalid time value` during render (see F2). A non-string `description` throws on `.toLowerCase()`. | `src/live/weather.ts:120`, `src/live/sun.ts` (`bostonClock`), `src/components/LiveStrip.tsx`, `src/components/CityMap.tsx:1982` | medium | Check the shape of the cached and fetched reading; make `bostonClock` return a dash for an invalid date. | fixed |
| F4 | Links built from data are rendered without checking the scheme: listing source URLs and record links from the API, source links from `/api/map`, the bike-share `license_url` read from a third-party feed, and the weather source URL read back from `localStorage`. React 19 blocks `javascript:` URLs, but not `data:` or other schemes, and that block is a framework default rather than our rule. | 22 `href={…}` sites in `src/screens.tsx`, `src/LandlordLab.tsx`, `src/components/{CityMap,GeographyMap,NeighborhoodBackend,RecordExplorer,RecordBrowser,LiveStrip,EvidenceChart,LandlordPlot}.tsx` | medium | One helper that returns the URL only when it parses as `http:` or `https:`; otherwise the link renders as plain text. | fixed |
| F5 | API responses are typed in TypeScript but not checked at run time. A 200 response with valid JSON of the wrong shape (an older Worker, a captive portal, a proxy error page) goes straight into state and throws in render. | `src/data/api.ts` `apiGet`, callers in `CityMap.tsx`, `GeographyMap.tsx`, `NeighborhoodBackend.tsx`, `RecordExplorer.tsx`, `src/data/shared.ts` | medium | Shape checks in `apiGet`; a response that fails the check is treated like a failed request, so the bundled snapshot answers. | fixed |
| F6 | Live feed bodies are used without shape checks (`body.data.flatMap`, coordinates passed to the map as received). A thrown error is caught by the poller, but well-formed JSON with wrong value types is not. | `src/live/mbta.ts`, `src/live/bluebikes.ts`, `src/live/weather.ts` | low | Validate each row (string id, finite coordinates in range, parseable time); drop bad rows; treat a wrong top-level shape as a failed feed. | fixed |
| F7 | The NWS fallback follows a URL taken from the response (`forecastHourly`) without checking where it points. | `src/live/weather.ts:78` | low | Follow it only when it starts with `https://api.weather.gov/`. | fixed |
| F8 | 32 of 35 `target="_blank"` links use `rel="noreferrer"` only. Current browsers treat that as `noopener` too, so this is not exploitable today; the brief asks for both to be explicit. | 12 files under `src/` | low | `rel="noopener noreferrer"` on all 35. | fixed |
| F9 | Two fetches have no timeout: the bundled snapshot and the building footprint files. A stalled connection leaves the page waiting. | `src/data/localApi.ts:19`, `src/components/CityMap.tsx:457` | low | Add a timeout and a shape check to both. | fixed |
| F10 | Street View links are built by putting coordinates from data into a URL string without checking they are numbers. The host is fixed, so the worst case is a broken link. | `src/screens.tsx:210`, `src/components/CityMap.tsx:2481`, `:2527` | low | Build the link in one helper that requires finite, in-range coordinates. | fixed |
| F11 | A failed live feed reads "— · feed unavailable"; the rest of the app uses the status phrase "Data unavailable". | `src/components/LiveStrip.tsx:31`, `src/components/CityMap.tsx:1992` | low | Use "Data unavailable" for a failed or junk feed. | fixed |
| F12 | The static photo credits page has no CSP. It has no script, only an inline `<style>`. | `public/civue/photos/credits.html` | low | Add a CSP `<meta>` that allows its own images and its inline style and nothing else. | fixed |
| F13 | Checked and sound: no `dangerouslySetInnerHTML`, `innerHTML`, `eval` or `new Function` anywhere in `src/`; map labels, tooltips and markers are built with `textContent`. The URL hash, `?map=`, `?live=`, and the stored `nestq-map`, `nestq-live`, `nestq-map-time`, `nestq-home-source`, `civue-demo-saved`, `nestq-map-destination` and `nestq-visited-areas` values are all read inside `try/catch` and compared against a fixed list. Only the weather cache (F3) was not. No third-party script is loaded, so no SRI is needed. | `src/` | none | Covered by new abuse tests so it stays true. | no action |
| F14 | Clickjacking: GitHub Pages cannot send `X-Frame-Options` or `frame-ancestors`, and `frame-ancestors` is ignored in a `<meta>` CSP. The site has no login and no action that changes anything on a server, so the impact is small. | hosting | low | Needs a host that can set response headers. | left open: hosting limit |

### 1d. API

| # | Issue | Where | Severity | Fix | Status |
| --- | --- | --- | --- | --- | --- |
| A1 | A malformed percent-escape in a property id (`/api/properties/%`, `/api/properties/%E0%A4%A`) throws `URIError` inside `decodeURIComponent`. The local server answers 500 and the live Worker answers 503 (confirmed with `curl` on the hosted API). No stack trace is returned, but any visitor can trigger a server error. | `backend/api.mjs:942` | medium | Catch the decode error and answer 400. | fixed in code; live after the Worker is redeployed |
| A2 | The local server builds the URL with `new URL(req.url, "http://localhost")`. A request target that is not a plain path (absolute form, `//host/...`) replaces the base, and a malformed one throws, which becomes a 500. | `backend/server.mjs:48` | low | Accept only targets that start with a single `/`; answer 400 otherwise. | fixed |
| A3 | Numeric parameters go through `Number()`, which accepts hex, exponent and padded forms: `limit=0x10`, `limit=1e1`, `limit=%20%205` all return 200. | `backend/api.mjs` `numberParam` | low | Accept plain decimal digits only. | fixed in code; live after the Worker is redeployed |
| A4 | `/api/distance?point=,&destination=,` is accepted as two points at 0,0 because an empty string converts to 0. | `backend/api.mjs:782` | low | Require two non-empty decimal numbers per point. | fixed in code; live after the Worker is redeployed |
| A5 | `/api/fit?area=` accepts any text. It is only compared, never echoed, so nothing leaks; it is the one id parameter that is not allow-listed. | `backend/api.mjs:933` | low | Reject an area that is not a known neighborhood id with 400. | fixed in code; live after the Worker is redeployed |
| A6 | An unknown query key is echoed back in the error text (`Unsupported filter: <script>`). The response is JSON with `nosniff`, so a browser will not run it, but input should not be reflected. | `backend/api.mjs:100` | low | Fixed message without the key. | fixed in code; live after the Worker is redeployed |
| A7 | No general cap on the length of one query value (only `q` and `address` are capped; the whole URL is capped at 2,048), repeated keys are silently ignored after the first, and `q` and `address` accept control characters. | `backend/api.mjs` `filters` | low | Cap each value at 200 characters, reject repeated keys and control characters with 400, cap id path segments. | fixed in code; live after the Worker is redeployed |
| A8 | Responses lack `Referrer-Policy`, a CSP for JSON and a frame rule. The Worker also sends no HSTS header of its own. | `backend/server.mjs`, `backend/worker.mjs` | low | Add `Referrer-Policy: no-referrer`, `Content-Security-Policy: default-src 'none'; frame-ancestors 'none'`, `X-Frame-Options: DENY`; HSTS on the Worker. | fixed in code; live after the Worker is redeployed |
| A9 | `/api/map` without a filter returns every imported point (about 3.3 MB) and `/api/neighborhoods/:id` about 1 MB. This is the documented contract the map depends on, bounded by the reviewed snapshot and cached for five minutes. | `backend/api.mjs` | low | Keep. Capping it would remove data the map draws. | left open: existing contract |
| A10 | Checked and sound: no request path is ever turned into a file path (`server.mjs` reads fixed files at startup only), so there is no path traversal; encoded traversal returns 404. Errors are `{"error": "…"}` only, with no stack trace or internal path. Methods other than GET and OPTIONS get 405. The Worker's CORS origin is fixed to the Pages origin. Script-tag, 5,000-character, negative, `__proto__` and NUL input returned 400 or 404 in every other case tried. | backend | none | Covered by new backend tests so it stays true. | no action |
| A11 | No rate limiting in our code. The Worker relies on the platform's own protection; the API is read-only and cached. | `backend/worker.mjs` | low | Platform setting, not code. | left open: platform setting |

### 1e. GitHub Actions

| # | Issue | Where | Severity | Fix | Status |
| --- | --- | --- | --- | --- | --- |
| C1 | Every action is referenced by a moving tag (`actions/checkout@v4`, `setup-node@v4`, `cache@v4`, `upload-artifact@v4`). A retagged release would run with whatever the tag then points at. | all 7 files in `.github/workflows/` | low | Pin each to the commit SHA the tag resolves to today, with the version in a comment. | fixed |
| C2 | `refresh-acs.yml` sets `CENSUS_API_KEY` for the whole job, so the checkout, test and upload steps can read it too. The import script never prints it. | `.github/workflows/refresh-acs.yml` | low | Give the secret only to the import step. | fixed |
| C3 | `actions/checkout` leaves the job token in `.git/config` for later steps (the default). No step needs to push. | all 7 workflows | low | `persist-credentials: false`. | fixed |
| C4 | `pages.yml` has no job timeout. | `.github/workflows/pages.yml` | low | `timeout-minutes`. | fixed |
| C5 | Checked and sound: all seven workflows already declare `permissions: contents: read`; none uses `pull_request_target`; none echoes a secret; refresh workflows upload artifacts for review and never commit. | `.github/workflows/` | none | Nothing to do. | no action |

### 1f. Live site (before this change)

Sweep of 16 November 2026, 15:10 ET: 2 viewports × (8 screens + 3 map screens × 2 extra modes + the credits page). 184 events were recorded: 128 cancelled requests, 14 HTTP 404 responses with their 14 console errors, 4 console warnings, and 24 notes from the sweep script itself (it looked for a button inside the collapsed map card on Explore; not a site fault). No uncaught exception and no page error on any screen.

| # | Issue | Where | Severity | Fix | Status |
| --- | --- | --- | --- | --- | --- |
| L1 | A console error on every visit to Property and Neighborhoods, at both widths and in every map mode: `Failed to load resource: 404` for `/api/neighborhoods/allston/evaluation` (14 in the sweep). The hosted Worker still serves the 2 November snapshot and predates this route. The page recovers from the bundled snapshot, so the visitor sees correct data, but the error is logged each time. | hosted Worker vs `src/data/api.ts` | medium | Ask the hosted API once which routes it serves (`/api/health` → new `routes` field) and answer everything else from the bundled snapshot without calling it. Redeploying the Worker is still needed for it to be used again. | fixed on the site (no request is sent to a route the hosted API does not list) |
| L2 | Same cause, confirmed with `curl`: the hosted Worker answers 404 for `/api/reports` and `/api/neighborhoods/:id/context`, and **400** for `/api/buildings` (it reads `address` as an unsupported filter). The site treats a 400 as "your filters are wrong" and does not fall back, so the building panel on the live map says the lookup failed. | hosted Worker, `src/data/api.ts:139`, `src/components/CityMap.tsx:1343` | medium | Same fix as L1: a route the hosted API does not list is never sent to it. | fixed on the site (same change); the building panel works from the snapshot |
| L3 | The hosted Worker echoes an unknown query key in its error (`{"error":"Unsupported filter: <script>"}`) and answers 503 for `/api/properties/%`. These are A6 and A1 seen on the live API. | hosted Worker | medium | Fixed in code by A1 and A6; live only after the Worker is redeployed. | left open on the live API until the Worker is redeployed (fixed in code) |
| L4 | 4 console warnings on desktop Explore: `GL Driver Message … GPU stall due to ReadPixels`. This is a performance note from Chromium's software WebGL renderer in the headless test browser, not an application error. | browser GPU driver | low | None in code. | left open: not an application error |
| L5 | 128 requests ended with `net::ERR_ABORTED`: map tiles and footprint files that the map cancels itself when the camera moves or the page changes. Expected behaviour, not failures (the existing `check:pages` script ignores them for the same reason). | MapLibre, Leaflet, `CityMap.tsx` footprint loader | none | Nothing to do. | no action |
| L6 | Checked and clean: no page error, no uncaught promise rejection, no failed first-party asset, no mixed content, no horizontal overflow; `?map=v1`, `?live=off` and the credits page logged nothing except L1. Live weather, MBTA and bike-share requests all succeeded. | live site | none | Kept true by the new console-clean spec. | no action |

### Found while fixing

| # | Issue | Where | Severity | Fix | Status |
| --- | --- | --- | --- | --- | --- |
| F15 | The first run with the new CSP showed that Vite inlined the smallest map file (Mission Hill amenities, 1.7 kB) into the JavaScript as a `data:` URL. `fetch("data:…")` is refused by `connect-src`, so that layer would have gone missing with a console error. | `vite.config.ts`, `src/components/CityMap.tsx` (`import.meta.glob`) | medium | GeoJSON is never inlined (`build.assetsInlineLimit`), so it is fetched from this site like the other files. `data:` was not added to `connect-src`. | fixed |

### Found after the release (CI on 16 November)

Two of five CI runs of the released code failed in the browser tests. Both causes were found and fixed on `fix/map-gesture-race`.

| # | Issue | Where | Severity | Fix | Status |
| --- | --- | --- | --- | --- | --- |
| L7 | An intermittent uncaught exception on the map: `Cannot read properties of undefined (reading 'classList')`. When MapLibre blocks a wheel over an unfocused map it shows its "click the map to zoom" hint and, 100 ms later, touches the hint element from a timer. Our code removed that element as soon as the map got focus, so scrolling over the map and clicking it straight away made the timer throw. Nothing visible broke, and the live sweep did not hit it; it existed before this work. | `src/components/CityMap.tsx` (cooperative-gestures effect), MapLibre `CooperativeGesturesHandler` | low | The guard is lifted only once 150 ms have passed since the last blocked gesture; wheel zoom is held off for that moment so no new timer can start. `tests/map-game.spec.ts` forces the sequence ten times: it fails on the old build and passes on the new one. | fixed |
| T1 | `tests/demo.spec.ts:295` (wheel zoom on the map) still failed on slow CI runners after the first repair. The zoom did work each time; the retry I had added allowed only 2.5 s per attempt, and a wheel step takes longer than that to show on a software-rendered runner. | `tests/demo.spec.ts` | none (test only) | Each attempt now uses the suite's normal timeout (15 s on CI) and the block is retried within the test's own time limit. Passed 12 of 12 locally and 16 of 16 under load with CI timeouts. | fixed |
| T2 | Several map tests slept a fixed 1.5 to 2.5 s and then zoomed or read the zoom. The map frames its area only when its style and tiles have loaded, which depends on the third-party tile host; when that happened later than the sleep, the framing overtook the test (three different tests failed this way, 1 to 2 runs in 90). | `tests/map-game.spec.ts`, `tests/walk-mode.spec.ts`, `tests/city-map.spec.ts`, `tests/demo.spec.ts` | none (tests) | The map now sets `data-ready` when it is loaded, and the helpers wait for it. | fixed |
| U1 | The same late framing can affect a visitor: zooming in before the map has finished loading is undone when the opening framing arrives. Cosmetic, and only on a slow connection. | `src/components/CityMap.tsx` framing effect | low | Would need the framing to yield to user input; not changed in this release. | left open |

## What changed, by finding

| Area | Change | Files |
| --- | --- | --- |
| Policy (F1, F12, F15) | CSP and `strict-origin` referrer `<meta>` tags; dev-only loosening and build-time API origin; credits page policy; GeoJSON kept out of `data:` URLs. | `index.html`, `vite.config.ts`, `public/civue/photos/credits.html` |
| Crash containment (F2) | `ErrorBoundary` around the app ("Something went wrong", Reload) and around the map ("The map could not be shown. Data unavailable.", Retry map). | `src/components/ErrorBoundary.tsx`, `src/main.tsx`, `src/components/NeighborhoodMap.tsx` |
| Untrusted values (F3, F4, F10) | `safeHttpUrl()` on all 23 data-driven links, `streetViewUrl()` for the three Street View links, weather cache and readings checked field by field, `bostonClock` safe on invalid dates. | `src/data/safe.ts`, `src/live/weather.ts`, `src/live/sun.ts`, 10 component files |
| Fetches (F5, F6, F7, F9, F11) | API answers shape-checked with fallback to the snapshot; feed rows validated; forecast link restricted to the NWS host; timeouts on the snapshot and footprint downloads; failed feeds read "Data unavailable". | `src/data/api.ts`, `src/data/localApi.ts`, `src/live/{feed,mbta,bluebikes,weather}.ts`, `src/components/{CityMap,LiveStrip}.tsx` |
| Links (F8) | `rel="noopener noreferrer"` on all 35 `target="_blank"` links. | 12 files under `src/` |
| Live console errors (L1, L2) | `/api/health` lists `routes`; the site asks once and never calls a route the hosted API does not list. | `backend/api.mjs`, `src/data/api.ts` |
| API (A1–A8) | Strict input parsing, allow-listed ids, no echo of input, request-target check, shared security headers, HSTS on the Worker. | `backend/api.mjs`, `backend/server.mjs`, `backend/worker.mjs` |
| CI (C1–C4) | Actions pinned to commit SHAs, `persist-credentials: false`, the Census key scoped to one step, job timeouts. | `.github/workflows/*.yml` |
| Dependencies (D1) | `npm audit fix`; `npm audit` reports 0 vulnerabilities. No major version changed. | `package-lock.json` |
| Tests | 92 hostile API requests on both runtimes; 12 browser tests at two widths. Run against the untouched `mvp2` build, 9 of those 12 fail (no CSP, white screens on junk data, unsafe links), which is the evidence that they test the fixes. | `backend/security.test.mjs`, `tests/security.spec.ts` |

## After release (16 November 2026, 16:10 ET)

Merged as PR #19 into `mvp2` (`7efd970`), merged into `main` (`0060817`, no conflicts, same tree) and published to GitHub Pages from `mvp2`; the public `build-info.json` reports `7efd970`.

| Check on the live site | Before | After |
| --- | --- | --- |
| `npm run check:pages -- <public URL>` | failed on the Worker 404 | passed at 1440 and 390 |
| Console errors (same Playwright sweep, both widths, every screen and map mode) | 14 | 0 |
| CSP violations | no policy | 0 |
| HTTP responses ≥ 400 | 14 | 0 |
| Page errors / uncaught rejections | 0 | 0 |
| Requests the map cancelled itself (`ERR_ABORTED`) | 128 | 40 |
| Console warnings (headless WebGL driver note, L4) | 4 | 4 |

The complete `npm run verify` before the merge had one failure, a pre-existing flaky map test that was then fixed; the confirming second run was stopped at 87 passed, 0 failed because Ved asked to release immediately. The CI runs on `mvp2` and `main` are the full check of the final tree.

## Left open, and why

- **The live API still has A1, A3–A8 and L3** until the Worker is rebuilt from this branch and redeployed. That deployment goes through the Sites project and was not possible from this laptop. The website no longer calls the old Worker beyond one `/api/health` request, so visitors are not affected.
- **S3**: personal email addresses in commit metadata. Removing them means rewriting history.
- **F14**: clickjacking. GitHub Pages cannot send `X-Frame-Options` or `frame-ancestors`.
- **A9**: `/api/map` returns about 3.3 MB when unfiltered. The map needs it.
- **A11**: no rate limiting in our code; the Worker platform's own limits apply.
- **L4**: a WebGL performance note from the headless test browser.
- **No dependency updates are scheduled.** Dependabot and GitHub secret scanning are repository settings; they were not changed here.

## What this does not protect against

Be clear about the limits. This work hardens a static site and a read-only API; it does not make either immune.

- **A compromised dependency or build machine.** The CSP stops a script from loading code from elsewhere or calling an unlisted host. It does not stop malicious code that is already inside one of our own bundled files (React, MapLibre, Leaflet, Recharts) from running, reading the page, or sending data to one of the seven allowed hosts.
- **A compromised allowed host.** If the hosted API, OpenFreeMap, the weather, transit or bike-share feeds were taken over, they could send wrong data. The site checks shape and link schemes, shows text as text, and falls back or says "Data unavailable", but it cannot tell plausible false numbers from true ones. Map tiles in particular are drawn as received.
- **A meta-tag CSP is weaker than a header.** It cannot set `frame-ancestors`, `report-uri` or sandboxing, it does not cover anything parsed before it, and nobody is told when it blocks something (there is no reporting endpoint).
- **Clickjacking and look-alike sites.** Anyone can frame the site or copy it under another address.
- **Denial of service.** Nothing here rate-limits requests. GitHub Pages and the Worker platform decide what happens under load, and the unfiltered `/api/map` response is large.
- **GitHub and Pages account security.** Whoever can push to the hosting repository's `gh-pages` branch controls the site. Two-factor authentication, branch protection and token hygiene are account settings, not code.
- **What the browser stores.** Saved homes and preferences sit in `localStorage` in plain text for anyone using the same browser profile. They are validated when read; they are not private.
- **Privacy toward third parties.** The visitor's browser calls OpenFreeMap, the weather, transit and bike-share APIs directly, so those services see the visitor's IP address and, with `strict-origin`, that the request came from this site.
- **Depth of validation.** API answers are checked for their outline, not every nested field, and the review covered the code as of 16 November 2026. The error boundaries turn anything missed into an error screen rather than a blank page; they do not prevent the underlying bug.
- **The audit itself.** The secret scan is pattern based. A secret in an unusual format, inside a binary file or an image, would not be found. No penetration test, fuzzing campaign or third-party review was done, and only Chromium was driven in the browser tests.
