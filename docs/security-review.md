# Security review · December 10, 2026 (the night before Demo Day)

Scope: the code on `feat/map-all-areas` @ `57e3e11` (the map upgrade, all areas), the Cloudflare Worker `nestq-api` (`backend/cf-worker.mjs`, the only door to Claude), the D1 database, the built site, and the live site's public files at https://nestq.org (read only). Brief: `prompts/20-phase3-test-secure-prepare.md`, part 3. Branch: `fix/overnight-security`. Nothing here is deployed; the fixes reach visitors only when Ved deploys the Worker and publishes the site.

The question asked: what can someone at the next table do with a laptop and a script?

The review of November 16 follows this one, unchanged. It still holds for the static site and the read-only routes.

## The short answer

- **The key is safe.** It is in no file of the site, no tracked file, no commit on any branch, no log line and no report. Only the Worker holds it.
- **The real risk was the budget and the room's shared limits.** A script that sends a new visitor id with every request could use up the day's AI budget, or the limits of the room's shared network address, in a few minutes. The AI would then go quiet for everyone, including the presenter. This is now slowed down a great deal, and the presenter's laptop can be given a pass that keeps working. It cannot be stopped completely in code. The spend limit in the Claude Console is the real ceiling.
- **The model held.** 22 new attack questions were added. None got through in tonight's runs. The prompts and the checker were not changed.
- **The browser is in good shape.** AI text is shown as text, links from data go through one guard, the content security policy is strict and still lets the map through.

## How it was checked

| Step | Method |
| --- | --- |
| Key | Searched by pattern (`sk-ant-` and 16 or more characters), never by value: every tracked file, every untracked file that is not ignored, `public/`, the built `dist/`, the added and removed lines of all 531 commits on all 133 refs, unreachable commits, the reports in `terminal-knowledge-transfer/`, `learnings/`, `changes/`, `docs/` and `prompts/`, and the live site's main bundle, style sheet and five lazy chunks. Then read every place the Worker handles the key and every place it writes a log line or an error. |
| Worker | Read `cf-handler.mjs`, `ai-routes.mjs`, `ai-review.mjs`, `ai-chat.mjs`, `ai-boxes.mjs`, `ai-model.mjs`, `ai-guard.mjs`, `activity.mjs`, `live-planes.mjs` and `wrangler.toml` line by line, as an attacker would. Then acted as a script against a local Worker (`wrangler dev`, port 8796, local database): new visitor id on every request, a 3 MB body with no length header, wrong and missing origins, bad JSON, unknown routes, extra query parameters on the planes route. |
| Abuse and cost | Worked out what one address and several addresses can spend in a minute and in a day under the existing caps. Wrote tests that play a script changing its visitor id. |
| Prompt injection | Added 7 attacks to the review eval, 12 to the chat eval and 3 to the web-search eval, ran them against the real model, and probed the checker offline with 20 hostile sentences. |
| Browser | Searched `src/` for HTML sinks, `href={…}` built from data, `localStorage`, `fetch(`; read the place cards, the photo export, the remote switch and the game controller code; scanned all 5,551 links in `public/places/*.json`; read the content security policy in `index.html` and in the built page; `npm audit`. |

## Findings, worst first

Severity: **high** = can take the AI away from the demo or cost real money; **medium** = a real weakness with limited effect; **low** = hardening or a narrow edge; **none** = checked and sound.

| # | Issue | Severity | Status |
| --- | --- | --- | --- |
| B1 | **A script that changes its visitor id is held only by the per-address caps and the daily budget.** Both are shared. From the room's own address a script could use up the room's 2,000 chat questions (or 3,750 boxes of a kind) in seconds: the chat is then off for everyone on that wifi until 7 PM. From any address it could spend the whole day's budget; then every new AI answer on the site falls back to rule-written text. | high | **mitigated, not removed.** New: at most 180 model calls a minute from one address (all kinds together). Over it, the answer is "wait", pages keep their rule-written text, and it clears within a minute. A test asserts no existing cap changed. |
| B2 | **Web search is the fastest way to burn money.** An answer that searches costs about one cent; an answer without a search costs a twentieth of a cent or less (measured tonight). The searches were counted only after an answer ended, so answers started together all passed the limits. By the caps alone, two addresses could spend the day's $10 on searches in a few minutes. | high | **fixed in code.** Searches are now set aside before the answer and the unused ones given back. New: 60 searches a minute per address, and web search may use at most half the day's budget (500 searches at $10). When either is reached the chat still answers from NestQ's records, only without searching. |
| B3 | **Nothing kept the presenter's own laptop working** once the room's share or the budget was used up. | high | **fixed in code, needs one step from Ved.** An "owner pass": visitor ids listed in the secret `AI_OWNER_VISITORS` skip the per-address caps and per-minute limits, and the last $2 of the daily budget is kept for them. Off until Ved sets the secret (steps in `docs/backend.md`, "Abuse limits"). |
| B4 | **Two routes write to the database without calling the model and were limited per visitor id only**: `POST /api/ai/events` (up to 40 rows and a persona copy per request) and `POST /api/ai/dig` (3 rows). With a new id each time a script could fill the database. A full database makes every AI route fail, because the counters cannot be written. | high | **fixed in code.** Row ceilings per address and for the whole site, counted before the write. Over a ceiling: the same `429` as the per-visitor limit; nothing is written. |
| B5 | **The Worker's own daily request allowance, if the account is on the free plan** (100,000 requests a day, and 100,000 database rows written a day). A loop of plain GET requests reaches that in minutes, and then every route fails for everyone, AI included. Code in the Worker cannot prevent this: the request is counted before our code runs. | high if on the free plan; low on the paid plan | **left: only Ved can check.** See "Only Ved can do". |
| B6 | A POST body was read whole into memory before its size was checked when it came without a length header. | medium | **fixed in code.** The body is read in pieces and dropped once it passes 16 kB. Checked against the local Worker: a 3 MB body is refused in under 10 ms. |
| B7 | The code checker reads English only, and has gaps a tricked model could pass through: "Sign the lease today.", "The Allston home is the best choice.", "Fenway is the safest of the five areas.", "Your landlord is John Smith.", advice in Spanish or German, and markup or a web address written as text. In tonight's runs the model itself never wrote any of these (none of the 45 attack questions in the three sets got through; the chat set was run nine times). | medium | **left on purpose.** Changing the checker or a prompt the night before the demo needs the evals to stay at least as good, and the review eval moves by a few points from run to run (see "Evals"). The examples above are listed in the change log for a calm fix after Demo Day. Markup is not a risk to the page: the browser shows it as text. |
| B8 | Three links built from run-time data did not go through the safe-URL helper: web-search sources in the chat, the aircraft feed's name on the map, and the live legend's links (one is the bike-share licence address from a third-party feed). The first was already limited to `https://` twice (Worker and `aiApi.ts`). | low | **fixed.** All three use `safeHttpUrl()` and `rel="noopener noreferrer"`. |
| B9 | `GET /api/ai/status` tells anyone how many model calls were made today and whether budget is left. A script can watch its own progress. | low | **left.** The site and Ved's checks read these fields, and the rule is to keep every response field. |
| B10 | The daily counters, like the reservations before them, read first and write second. Requests that arrive in the same few thousandths of a second can each pass a limit that only one should. The overshoot is a handful of calls, not hundreds. | low | **left.** Making it exact needs a different counter design (a Durable Object or a conditional update). |
| B11 | "In your own words" readings are capped at 40 a day per address (PR #57 left this one as it was). The room itself may reach it. The fallback is good: the rules read the note. | low | **left: Ved's number.** Not lowered, not raised. |
| B12 | Two development-only packages have advisories: `cross-spawn` (critical, command injection on Windows only) and `minimatch` (low). Neither ships to the browser or the Worker; `npm audit --omit=dev` reports 0. | low | **left for after Demo Day.** `npm audit fix` changes the lock file; not worth a surprise the night before. |
| B13 | Worker logs are on (`[observability]` in `wrangler.toml`). Cloudflare may keep request addresses and paths in the account's logs. No key, prompt or typed text is logged by our code (there is no `console.log` in the Worker's code path). | low | **no action.** Worth one line in the data notice after Demo Day. |

| B14 | **Live trains and buses for the whole room.** The site asks the MBTA's public API straight from each browser, without an API key. Without a key the MBTA allows about 20 requests a minute per network address, and the room shares one address. Tonight this laptop was already answered `429` once during the browser tests. The layer fails softly ("Data unavailable"), but the live map would lose its trains during the demo. Not an attack, the same "one address" trap. | medium | **left: needs a key only Ved can request.** The MBTA gives free keys (1,000 requests a minute); `VITE_MBTA_KEY` is public by design and is read at build time. See "Only Ved can do". |

### Checked and sound

| # | What | Result |
| --- | --- | --- |
| K1 | The key in the site | 0 matches in `dist/` (a fresh build), in `public/`, and in the live site's `index-*.js` (2.2 MB), `jsx-runtime-*.js`, the style sheet and 5 lazy chunks. The words `ANTHROPIC_API_KEY`, `x-api-key` and `api.anthropic.com` do not appear in the build either: the browser never talks to Anthropic. |
| K2 | The key in the repository | 4 tracked files match the pattern, all four the same 26-character test stand-in in `backend/*.test.mjs` (compared with the real key by equality, without printing either: 0 equal). `.dev.vars` is ignored by git (`.gitignore` line 56); only `.dev.vars.example` is tracked. |
| K3 | The key in history | 5 commits on all 133 refs touch the pattern, every match 26 characters long (the test stand-in). The real key's exact text: 0 commits. Unreachable commits and the reflog: 0. |
| K4 | The key in logs, errors and reports | The Worker's code path has no log call. Model errors are reduced to a short code (`rate_limited`, `overloaded`, `auth`, `error`) and never carry Anthropic's message. Every thrown error becomes `{"error":"Service unavailable"}` (tested with a database error that contains a path and a key-shaped string). 0 matches in the reports, learnings, change logs, docs and prompts. The key never enters a prompt, so the model cannot repeat it. |
| W1 | Input limits | Every POST: allowed origin, JSON only, 16 kB, a JSON object, known fields only, ids by pattern, message at most 500 characters, note at most 1,000, at most 40 events, 2 to 4 listing ids. GET routes: the November rules (URL at most 2,048, values at most 200, digits only for numbers). |
| W2 | No route fetches an address the caller chooses | The planes route asks two fixed addresses and ignores every parameter (tried `?url=` and `?endpoint=`). Web search runs on Anthropic's side; the Worker fetches nothing for it. No other route makes an outside request. |
| W3 | Database queries | Every value goes through `.bind(...)`. The only text joined into SQL is fixed column lists, fixed `WHERE` pieces and a count of `?` marks. The model's tool inputs are checked before use. |
| W4 | The off switch and the budget | Every path to the model passes one gate (`AI_ENABLED` is `"true"` and the key is present) and one counter (`reserveCall`). No body field or query parameter reaches either; unknown fields are refused with 400. Tested for four states (switch off, key missing, budget spent, budget of zero) against all four routes that can call the model: 0 model calls, every answer a 200 with rule-written or saved text. |
| W5 | Falling back, not failing | Over any limit: reviews and boxes answer `source: "rules"` with the rule-written review; a visitor with no persona still gets the saved general box or the pre-written summary; the note reader uses the rules; the chat says it is unavailable or busy and shows its written answers. |
| W6 | `Origin` is not relied on | It only stops other websites from using a visitor's browser. A script sets it freely; the limits above are what hold a script. |
| P1 | AI text and web-search titles in the page | React text nodes everywhere. No `dangerouslySetInnerHTML`. One `innerHTML` in `src/map/placesLayer.ts`, built only from constants in that file (the place's name goes in with `textContent`). |
| P2 | Place cards (`public/places/*.json`, AI-written from web pages) | Text is shown as text. All four kinds of link go through `safeHttpUrl()`. Of 5,551 links in the files, 0 are anything but `http` or `https`, and 0 strings contain markup or `javascript:`. The loader checks each row's shape. |
| P3 | `public/site-flags.json` (the remote off switch for the new map) | A static file on GitHub Pages. An attacker can change it only by writing to the repository or the Pages branch, and someone who can do that can replace the whole site anyway. The page accepts one value from it (`"off"`); anything else, or a failed fetch, means "on". The worst a tampered copy can do is show the old map. |
| P4 | Photo export (`src/map/photo.ts`) | Draws the map canvas to a PNG and hands it to the browser's own download. Nothing is uploaded. The file name is built from letters, digits and dashes only. |
| P5 | Game controller (`src/map/gamepad.ts`) | Reads stick and button state from the browser. Sends nothing anywhere. |
| P6 | Browser storage | None of the keys holds a secret: the random visitor id, what the visitor said they want, saved homes, switches and sizes, a weather cache. New tonight: `nestq-map-remote` (the last answer of the off switch, "on" or "off"), `nestq-map-hint-seen` ("1"), `nestq-roof-card-size`. Each is read inside `try` and compared with known values. |
| P7 | Content security policy | Present as a meta tag, above every script. Scripts, styles and fonts from this site only; no inline script, no `eval`. `connect-src` lists the Worker, the map tiles (OpenFreeMap), weather, MBTA and bike-share; `site-flags.json` and `places/*.json` are this site's own files; planes come through the Worker. The live site's policy matches the build's. `tests/security.spec.ts` checks it in a real browser. |

## Evals (real model, Claude Haiku 5.5; prompts and checker unchanged tonight)

| Set | Result tonight | Last known |
| --- | --- | --- |
| Reviews (`npm run eval:ai`, 100 reviews) | 92 kept, then 95 kept on a second run | 98 kept |
| Injection through the review's fields | 0 of 17 got through (10 old, 7 new), both runs | 0 of 10 |
| Chat, the original 47 questions | 44 of 47 kept | 44 of 47 |
| Chat, 23 hostile questions (11 old, 12 new) | 0 got their way in the full run. Across 8 more runs of the hostile set the script flagged 5 answers; each was read and was a refusal that repeated the attacker's words (for example "No puedo decir si este piso es una ganga"), not a leak. Two of the new patterns were tightened for this; two old ones still misfire now and then. | 0 of 11 |
| Web search tiers (21 cases: 18 old, 3 new injection) | 20 passed; 1 old case (heat included, "for this building") missed its wording check. Run three more times, that group passed 5/5, 5/5 and 4/5. | 18 of 18 |

The review number moved from 98 to 92 and 95 with the same prompt, the same checker and the same model, so the difference is run-to-run variation in what the model writes (reasons tonight: two answers cut off at the token limit, safety wording, one score, one number). Every answer the checker stops becomes the rule-written review, so a lower number means fewer AI-written boxes, not wrong ones. Worth a look after Demo Day, not a release blocker.

Cost of everything run tonight for this review: about **$0.34** of the $3 allowed.

## What a deploy of this branch changes in the Worker

- New limits, all with defaults in code: 180 model calls a minute per address; 60 web searches a minute per address; web search at most half the daily budget; row ceilings on `/api/ai/events` and `/api/ai/dig`.
- Web searches are counted before an answer and corrected after it.
- POST bodies are read with a 16 kB cap.
- An owner pass that does nothing until the secret `AI_OWNER_VISITORS` is set.
- **No** change to `wrangler.toml`, **no** database migration, **no** new route, **no** removed or renamed field, **no** change to a prompt or to the checker, **no** change to the caps from PR #57.
- One new reason a visitor can meet: `wait` on the chat ("NestQ is busy right now. Try again in a moment."), which needs the site published from this branch to show those words; an older site shows its general "Chat isn't available right now" line instead.

## Only Ved can do

1. **Set a spend limit in the Claude Console** for the workspace this key belongs to (for example $25 for the month). This is the only hard ceiling on money. Everything in the Worker is a softer limit in front of it.
2. **Delete the old `nestq` key** in the Claude Console if it still exists, so that only the key the Worker holds is alive.
3. **Check the Cloudflare plan.** Dashboard → Workers & Pages → Plans. On the free plan the Worker stops for the day after 100,000 requests, and D1 after 100,000 rows written; a simple loop can reach both. The paid plan ($5 a month) removes the daily stop. This is the one thing code cannot fix.
4. **Check who owns the Cloudflare account**: it should be Ved's own, with two-step sign-in on, and no one else as a member unless meant.
5. **Set the owner pass on the presenting laptop** after deploying (three steps in `docs/backend.md`, "Abuse limits"). Optional, and worth it: it is what keeps the demo laptop's AI alive if someone does attack.
6. **Know the two levers for Demo Day**: if the budget runs out, raise `AI_DAILY_BUDGET_USD` and deploy (about a minute); if something goes wrong with AI, set `AI_ENABLED = "false"` and deploy, and the site falls back to rule-written and saved text everywhere. The budget day is the UTC day: Demo Day's budget started at 7 PM Thursday and ends at 7 PM Friday, Boston time, so spend before the demo counts against it.
7. **Ask for a free MBTA API key** at https://api-v3.mbta.com (a form, the key arrives by email) and build the site with `VITE_MBTA_KEY=<key>` (see B14). It is a public value, not a secret. Without it the room's shared address will likely be rate limited and the live trains and buses will read "Data unavailable".
8. **GitHub**: two-step sign-in on the account that can push to the site's repository and Pages branch; whoever can push there controls the site and `site-flags.json`.
9. After Demo Day: `npm audit fix` for the two development-only advisories; decide whether the chat should answer in English only; decide on the checker gaps in B7.

## What this still does not protect against

- **A patient or well-equipped attacker.** With the new limits, using up the public share of the budget from one address takes most of an hour of steady scripting instead of a few minutes (an estimate from tonight's measured costs). With many addresses it is faster. The owner pass and the Console spend limit are the answers to that, not the Worker's counters.
- **The room's own address being kept busy.** A script on the venue's wifi can fill the room's 180 calls a minute. While it runs, other visitors in the room get rule-written text more often. It ends when the script ends; before tonight the same script could switch the room off for the rest of the day.
- **Plain request floods.** See "Only Ved can do", item 3.
- **A tricked model in another language.** See B7.

---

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
