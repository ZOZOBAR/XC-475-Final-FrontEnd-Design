# MVP1 Demo — progress and reasons

## October 13, 2026 — request and plan

- Requested: working Figma frontend in the existing repo, branch `mvp1Demo`; dummy backend now, real sources later.
- Read five Figma screens, live feedback and latest main starter before coding.
- The supplied node was only a map background. Inspected its full parent and related screens instead of building an empty rectangle.
- Main now contains Vite/React/TypeScript. Kept that tested direction; older Next.js proposal is not today's actual starter.
- Created the technical plan first. Use short Syntax / Logic / Connection notes and reusable components.
- Worktree isolates this branch; the original checkout's two untracked PDFs are untouched.
- Pending: implementation, checks, branch push and shared handoff.

## Future changes

For each request record: what changed → why → check result → remaining limit. Preserve prior reasons; never log a test or deployment that did not happen.

## October 13 — implementation and checks
- Built five Figma screens plus a shared-style shortlist/opt-in roommate view.
- Kept Figma's working RIAI label, paper/dark-map/lime palette and local typefaces. No mascot or separate AI panel.
- Added sentence-to-editable-label demo, filtered schematic markers, no-match recovery, save/remove, distinct-home comparison, human heating example, questions and text download.
- Five homes, all evidence/commutes and two profiles are fictional. No live data import, login, AI API, payment or messages.
- Shared components/data contracts avoid repeated facts and controls. Added short Syntax / Logic / Connection comments and the combined code guide.
- Fixed: a filtered fallback home initially could open the old detail ID; committing the visible ID before navigation keeps them aligned.
- Fixed: implicit textarea labeling made the field's name unclear; explicit label resolves keyboard/browser access. The test's shortlist locator also needed the real accessible spacing.
- Fixed: the property subtitle overlapped a border; moved it into the shared heading. Matched the source's landing/title line breaks.
- Tooling: initial npm cache access failed; installed with a project cache. Cached test browser was absent; checks used isolated headless Chrome, not the user's browsing session.
- Verified: npm run lint; npm run build; git diff --check; 12 Playwright checks passed at 1440×960 and 390×844. Visually reviewed source-screen captures. Original SVG files are nonempty and render at 30/46/34/44px in their design slots.
- Dependencies added: Prettier for readability, Playwright for repeatable behavior checks. No runtime dependency added. CI now checks this demo; remote CI result pending.
- Remaining: teammate review, mentor feedback, final branding and later permitted data/backend integration. This is a local frontend demo, not a hosted production release.

## Publication
- Branch mvp1Demo pushed to GitHub; main unchanged. Local preview runs at http://127.0.0.1:4175/.
- Font license text retained; trailing spaces normalized so the committed diff check is clean.
- Remote CI result remains pending.

## CI verified — October 13
GitHub push and pull-request checks passed for application commit c046a885b2565b0dd28cee4dd89de33966b21e35. [Run](https://github.com/VedantKejariwal/xc475Codebase/actions/runs/38439840509). This supersedes the pending-CI notes above. Only documentation changes follow this check; no app behavior changed. Human mentor/team review remains.

## October 13 — evidence extension started
Read all four supplied emails, all four repository trees/relevant files and live Boston dataset schemas. Repo/page browser failures were resolved through public APIs. Recorded source and ownership limits in docs/data-review.md before changing app behavior. No raw email or contact data shared. Implementation/checks are next.

### Data stage
Extracted pinned Spark snapshots and live Boston API data. Historical CSV: 8,636 rows → 7,048 records after 1,588 identical case/code/date/SAM signatures removed. Current BPV: 17,470 rows → 17,451 signatures. Added 12 recent RentSmart examples and 10 unique FY2026 assessment parcel rows; matching names do not establish responsibility. Source JSON is separate from fictional homes. Recharts renders graphs; csv-parse supports a manual repeatable importer. Raw emails, phone/email contacts, mailing addresses and voter data stay out of the app.

### UI and verification stage
- Added LANDLORDS and AREAS views, reusable Recharts graphs with readable tables, public-source links and searchable report examples.
- Map was dominating the page. It now starts at 38% width and stays 520px tall; slider, toggle, draggable divider and keyboard arrows resize it. Phone controls change height.
- Added four neighborhood palettes/routines as illustrative hypotheses; Brookline is explicitly outside Boston data coverage.
- Reports show owner-name agreement, unknown unit responsibility and unknown repairs. No official blacklist or owner ranking; real records stay separate from mock homes.
- Fixed checks: the separator locator originally also selected horizontal rules; narrowed it to the named divider. The area's implicit label was ambiguous to the test; added an explicit accessible name.
- Verified build and all 18 desktop/mobile Playwright checks. Reviewed all new desktop/phone screens and original Explore; no horizontal overflow at tested sizes.
- Chart pages load lazily to keep the opening bundle smaller. No backend, live AI, directions or cloud deployment added.

### Handoff stage
- Source/email review and branch learning guide now describe the real snapshot extension and remaining limits. Shared start guide will be updated in place; code remains canonical on GitHub.
- Lint/build and diff checks passed. Eighteen browser checks passed; source data is not a current blacklist and mock homes retain fictional evidence.
- Staged pushes: be42310 source review; fc81647 snapshot/importer; 237e37b new views and resizing. No merge to main.
- GitHub CI for snapshot commit fc81647 passed. New-view commit 237e37b is running; remote status must be checked before claiming success.
- Next: team reviews questions and source coverage, then chooses a permitted listing feed and validates address/unit matches. No extra data/backend task is started automatically.

### Remote checks and shared handoff confirmed
GitHub push/PR CI passed for 237e37b and 98a5aac. Latest verified run: https://github.com/VedantKejariwal/xc475Codebase/actions/runs/38449462405 . Supersedes the running/pending note above. The shared Ved start guide, chat README/memory, Ved/Universal links, team memory and AI log were updated in place and readback verified. This final log change does not alter the checked app. PR #3 is open; no merge or deployment.

## October 13 — GitHub Pages requested
- Request: publish the existing demo for others; keep source work on mvp1Demo.
- GitHub API returned 422: current plan does not support Pages on the private source repo. Use a separate public hosting repo containing only compiled frontend assets; source privacy/main stay unchanged.
- Fixed JSX asset URLs through Vite BASE_URL so marker images work below a repo path. Added a published-path browser check and explicit refresh script.
- Initial build failed because a native optional dependency was absent; npm ci restored dependencies without deleting/changing the lockfile.
- Local prefixed build passed all eight screens at both 1440px and 390px. Public publication/readback is next; do not claim live yet.

### Pages live and verified
- GitHub Pages reports built, public and HTTPS at https://vedantkejariwal.github.io/xc475-mvp1-demo/ . Public hosting gh-pages commit c8ceee7 contains built files only; the private source repo and main were not exposed/merged.
- Actual public URL passed all eight screens at 1440px and 390px, including lazy chart views, markers/fonts and no horizontal overflow/page/network errors.
- Fixed publishing script for the older Git available inside npm: rev-parse and checkout --orphan replace newer Git commands. Hosting commits use GitHub noreply identity.
- Fixed browser check timing: await image decode before testing loaded images; the first phone check had inspected a still-loading marker.
- Refresh is explicit via npm run deploy:pages; source pushes do not automatically refresh the separate public repo. Data remains a dated snapshot; no backend/live AI added.


## October 14 — Pitchfest request started
User requested a richer Landlords page only, with graphs above blue demo reviews and nested detail. Read latest Ziba forwards (Oct13: university accountability/student housing), Sept29 email data notes/ownership gaps, project Slack and original summer2023 brief. Supplied Pitch List identifies ISD 52/53 as strongest adjacent match. Raw email contacts/student-address files must not enter published assets. Implementation and checks next.

### October 14 — data and interaction stage
Fresh separate snapshot: 688 monthly category rows, 72 public examples, 65 parcel rows, 17,454 deduplicated BPV signatures. Manually reviewed 2023 report tables and 14 official designation rows. Four Spark heads unchanged. Native nested disclosure keeps detail off the initial screen. Fixed source date text handling in SQL; fixed chart-point clicks with direct point handlers rather than tooltip-state timing. Full existing-flow checks passed; focused desktop/phone graph tests passed. Final suite, visual review and live update next.

### October 14 — final checks complete
- Landlords now has linked red graphs, blue scripted reviews, year/area/type filters and nested public-record details. Added city-code and historical student-context lenses; other screens unchanged.
- Actual graph clicks and table alternatives work. Changing scope clears prior reviews; each lens uses its own source counts. Reviews are scripted examples, not live AI.
- Lint/build/diff checks passed. All 20 desktop/phone browser checks passed; visually reviewed both sizes. Neighborhoods function was verified unchanged.
- 2026 data is partial; complaint/violation records do not prove responsibility or repairs. Exact parcel/name checks remain separate from unit/owner conclusions.
- Resumed after model switch: publish checked changes to mvp1Demo and refresh GitHub Pages; public verification and shared handoff pending.

### October 14 — published and verified
- Source UI commit 18fc0ea pushed to mvp1Demo; GitHub CI and Pages-build check succeeded. Main unchanged.
- Public gh-pages build f245df88 is built/HTTPS. All eight published screens passed at desktop/phone widths; a focused live check also passed chart clicks, area/year/type filters, review resets and all three lenses.
- Live: https://vedantkejariwal.github.io/xc475-mvp1-demo/#landlords . Reviews remain scripted; records remain dated public snapshots.
- Pitchfest guide: docs/pitchfest-landlords.md. Best adjacent pitches are ISD 52/53; ask about registration, verified repairs, address/unit validation and a small pilot. Partner/funding not confirmed.
- Shared Ved/Universal handoff and PR description updated. All seven Drive files readback verified; human review remains. A transient team-memory upload failed, then succeeded on retry.
