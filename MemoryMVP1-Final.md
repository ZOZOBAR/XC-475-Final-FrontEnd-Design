# CIVUE MVP1 Final — progress

2026-10-19: requested full Hi-Fi V2 implementation and evidence reuse, based on deployed mvp1Demo. Created MVP1-Final at 23fd531. New visual reference supersedes old RIAI styling; historical source branch preserved. Plan written before implementation.

## Implementation

- Rebuilt the five core screens from live Hi-Fi V2 contexts/screenshots; kept supporting routes. Added exact local DM Sans/Plex, B+ tokens, Figma SVG layers and CSS glass. No Tailwind or runtime dependency added.
- Preserved App state and data importers. Added a shared area-context adapter and lazy graph/record panel across the renter journey. Unsupported coverage stays unknown; no mock property is joined to complaints.
- Added usable home filters/date planning, bedroom filter, save migration, distinct comparison, per-home session checklist/notes and source-aware export. No live backend/model/map routing claimed.
- First run: 22 browser checks passed; visual review caught a blank phone map strip and inherited old header rules. Switched artwork to cover scaling, compacted phone controls, and removed old header overrides. Final verification follows.

## Final local verification

- Restarted Vite after discovering stale dev transformations; used polling for this agent preview. Fresh-server run passed all 22 desktop/phone tests. Old preview tests were not treated as final evidence.
- Visually reviewed all five desktop/mobile screens plus Landlords. Phone artwork now covers its viewport; source fonts, local images, controls and unknown states render correctly.
- All original public snapshot JSON contents preserved byte-for-byte. Lint/build/diff checks pass.
- Added a deterministic public build manifest and a live-test URL option. Next: push MVP1-Final, publish existing hosting branch, verify the actual public release, update shared handoff.

## Published release — October 19

- Source app: ecdff89; license normalization: b5aebea. Pushed MVP1-Final in the same private repo; remote main 4e9e4ef and mvp1Demo 23fd531 unchanged. Draft PR #4 opened for team review.
- Existing public hosting build 796de34a reports built; build-info.json confirms CIVUE / MVP1-Final / source b5aebea / snapshot 2026-10-14. No new repository.
- Actual public URL passed all 22 desktop/phone tests, including all eight screens, exact loaded fonts, assets, source scope, graphs, review resets and renter flows. First live asset pass hit a lazy-font timing race on Areas; explicit font loading made the test verify the actual faces before checking. No app failure or missing asset found.
- GitHub CI succeeded for b5aebea (run 39302334338). Test/font-wait and handoff changes follow; application assets unchanged.
- Canonical live URL: https://vedantkejariwal.github.io/xc475-mvp1-demo/ . Shared guide/log sync follows; human review and production backend/listing/AI/map/image-rights decisions remain.

## Shared handoff complete

Seven existing Drive files updated in place and readback verified: Ved chat memory/README/Links, Universal memory/Links/AI log and the shared start guide. Canonical code stays on MVP1-Final; no competing code copy. User-facing release is live and reviewed; remaining work is human feedback and separately scoped production integration.

## October 19 — feedback refinement requested

User dislikes the nested dropdown/drill-down evidence layout. Replace it with flat views and compact record selection; preserve facts and source boundaries. Add area personalities, verified Boston-area demo photos and visible contextual review cards. Reviewed Oct 5 Drive feedback, Abuja XLSX C2:C13, and #project-riai through Oct 19. Feedback favors human housing imagery, softer distinct neighborhoods, readable charts and clear next steps. No new mascot, live AI, listing feed or main merge. Implementation and deployment pending.

### Refinement implemented and checked

- Replaced all details/summary UI with flat evidence views, chart/number switches and a single record inspector. Reviews now show by default and recompute when source scope changes.
- Added neighborhood palette propagation, four personality panels and five locally stored, licensed Boston-area photos; demo labels and full published credits distinguish them from fictional listings.
- Kept original snapshot JSON and importers unchanged. Added no live model, public ranking or property-to-complaint attribution.
- Lint/build passed. All 26 desktop/phone browser checks passed, including palettes, eight pages, photos/credits, scope resets, records and renter flows. Palette test initially sampled the CSS transition too early; now waits for the final computed color. Screenshots were inspected; thumbnail labels shortened and photo space increased.
- Push / live publication / shared handoff pending below.

### Public checks and transport fix

Public build a485039 / source d64fb66 passed all 26 desktop/phone checks and the eight-screen Pages asset check. Source push and hosting push initially failed with HTTP 400; a per-command 500 MB Git upload buffer succeeded. Added that setting to the publisher without changing global Git configuration. Corrected the Brookline coverage link to the verified official /building URL; its site may challenge automated requests. Final link/publisher commit and re-publication follow. Main and mvp1Demo remain unchanged.

### Final publication and handoff complete

Build 7760868 / source 8275ec6 reports built and its public manifest matches. All 26 final live desktop/phone checks passed, including the corrected Brookline source link; GitHub CI 39309044649 and Pages check 39309037242 succeeded. No application or source-data changes after these checks. Eight existing Drive files updated in place and exact-content readbacks verified: Ved chat memory/README/folder README/Links/start guide, Universal memory/Links/AI log. No new repo, main merge, backend or live AI. Human visual/mentor validation remains the next step. Source and public build are published; no sync pending.

Separate context: Asad's October 19 project-channel message flags a missing Sprint 1 Blackboard submission. No submission or outreach was performed; the team should confirm this independently.


## October 26 — repository review
Current app remains MVP1-Final. Replaced stale root documentation with branch/setup/image guide; archived blueprint text. Added contributor/PR conventions and CI artifacts. Fixed Brighton preference omissions with one shared area list and accessible label; direct Node data checks use JSON import attributes. Compatible build-tool/Zod lock updates resolve audit advisories. Fresh remote clone: lint/build passed, 36 production-build checks passed (28 browser + 8 data runs). Source snapshots unchanged. Main documentation is a separate review branch; no merge or public deployment. Human review remains. See docs/repository-review.md.


## October 26 — NestQ branding and public release
Ved confirmed the final name NestQ and tagline “Where is your nest?”. One brand.json supplies the live name/tagline across screens and downloads; metadata, credit page, release manifest and checks updated. Internal asset paths/storage keys stay compatible. Fetched origin/main and fast-forwarded this branch to the human-merged PR3/4 baseline (3e1e79d); corrected README branch status. Existing screenshots/Figma history kept labeled. Test/release results follow.

NestQ local validation: npm ci (audit zero), lint/build and all 36 production-preview checks passed. Branding/download expectations updated; app README screenshots refreshed and reviewed. Public deployment verification follows.

Public NestQ release verified: compiled hosting commit 54510da, app source 5c75f78, manifest name/tagline correct. All eight live screens passed at 1440px/390px with fonts/assets/new branding checked. Same URL; source private; snapshots unchanged. Branding PR #6 awaits human merge review. No main merge performed by this task.

## November 2 — astra neighborhood backend checkpoint

- Created astra from origin/MVP1-Final 49b2cbf after fetching all remote heads; no existing astra work was reset. User authorized implementation and remote pushes, then prioritized map/data/charts/neighborhood pages and paused AI.
- Confirmed cloud runner running/connected. Imported all 26 Boston planning polygons, 66,974 RentSmart source rows for four pilot areas, 5,470 report-derived parcel/address points and 90 station locations. Retained source dates, coverage, approximate-boundary caveat and explicit housing unknowns.
- Added shared read-only HTTP API, SQLite snapshot persistence, spatial/date/type filters, local address search, straight-line distance, chart calculations, neighborhood details and comparisons. React/Vite remains; Leaflet adds real map interaction. Fictional homes never receive complaint attribution.
- Added backend tests, desktop/phone connected-journey checks, cloud CI support for astra and an import-artifact workflow. Public backend hosting and Pages release remain pending; no live AI/key or release claimed. See docs/backend.md for setup and limitations. Verification/push results follow.

### astra verification and remote checkpoint

- Final cloud-runner verification: 8 backend checks passed; lint/type/build passed; all 40 production-preview desktop/phone/data checks passed. Inspected the real map visually. Rapid navigation exposed a Leaflet move-end callback after teardown; removed the listener and guarded observer callbacks, then the full browser suite passed.
- Source checkpoints: 0d157f7 (persistent geographic/evidence API) and 9359f77 (connected maps/pages/CI). Both pushed to origin/astra; no changes to main or MVP1-Final. AI remains paused. No public backend deployment or live-site update claimed.
- Cloud daily digest configured to send from/to the owner's university address only when work progresses; actual milestone email delivery is recorded separately in chat/Drive. GitHub scheduled imports are not enabled: the branch contains a review-artifact workflow, with its default-branch limitation documented.

## November 2 — reviewed deployment

- User requested review/comments then deployment; daily digest disabled. Future emails only for meaningful updates/required attention, under 300 words/five minutes.
- PR #8 now contains explicit Codex self-review comments, not teammate approval. Fixed upstream text interpreted as Leaflet HTML and cancellation bypassing API request deadlines; browser regression checks exercise a malicious source label. Human approval is not claimed; no merge authorized/performed.
- Public API deployed via Sites/Cloudflare Workers at https://nestq-neighborhood-api.snowyoasis13.chatgpt.site . Same API handlers, compressed reviewed snapshot; production data persists in the versioned deployment, not a hosted writable SQLite database. Node/SQLite remains local import/development. Health, neighborhood, date-filtered chart and spatial-map endpoints verified anonymously over HTTPS. No model service or secrets.
- API deployment source mirror c58c856, Sites version 1. Canonical source/adapter/build code stays on astra. Existing Pages release verification follows.

### Live release verified

- Existing Pages URL now serves app source dbf8949, hosting commit 45f3e3, branch astra, API origin https://nestq-neighborhood-api.snowyoasis13.chatgpt.site and snapshot 2026-11-02T19:49:02.339Z. Pages build reports built. Backend remains Sites version 1 / deployment appgdep_6ae8edb011f4819189ad62331df54d66.
- Actual public release passed all 42 desktop/phone/data checks, including real cross-origin map/evidence/comparison requests and malicious-label regression. Published-path asset/font/width checks passed for all eight screens at desktop/phone sizes. Nine backend/Worker checks and lint/build passed; GitHub release CI passed. No production writable DB, live listing/routing/model service or human approval is claimed.
- Fixed two test harness requests that bypassed this cloud runner's required proxy: adversarial tooltips now use a self-contained fixture, and photo-credit verification uses browser fetch. No app behavior changed after the released build. AI remains paused. Email only meaningful milestones, failures or decisions; daily digest disabled.

## November 2 — linked home pins and neighborhood redesign

- User requested connected home matches, a more interactive map with cursor zoom/drag and more customized neighborhood pages. No approved live listing feed is connected; proceeded with clearly labeled sample homes and approximate area pins. Public-record points remain a separate optional layer and are never attached to fictional homes.
- Map/card selection now shares App state, with price pins, selected-home preview, show-on-map actions and detail navigation. Leaflet stays mounted during selection/filter updates; wheel/pinch/keyboard zoom, fractional zoom, inertia and recenter replace button-only map controls. Transit/records toggle independently. New sage/lime map styling preserves source attribution and visible uncertainty. Property maps use the same geographic component; legacy schematic artwork is no longer loaded.
- Added distinct neighborhood edits with existing photos/palettes, live preference summaries, routine/budget/viewing-question lenses and shared filtered sample counts. Area-specific prompts are editorial, not inferred lifestyle/safety ratings. Unresearched areas get a generic truthful profile; missing Brookline/record coverage stays unknown. Fixed duplicate sibling keys found by the area-switch regression.
- Checks cover pin/card synchronization, preserved camera/zoom, custom budget and neighborhood questions, source-label injection and desktop/phone layouts. Review/push/live validation follows. AI remains paused; no new listing availability/routing claim.

Validation for redesign: final cloud-runner npm run verify passed all 9 backend and 46 desktop/phone/data checks, plus lint/type/build. Visually inspected desktop Explore and phone neighborhood edits; one neighborhood panel remains after switching areas. Existing source snapshots/API unchanged. Sample pin/card state and wheel zoom retain the same mounted map. No live housing feed was available or represented as connected.

### Redesign live verification and listing-source discovery

- Redesigned frontend released from 9e4d89a; public hosting build 7fabde9 reports built and its manifest matches astra/API/snapshot. Actual public website passed all 46 desktop/phone/data checks, including card/pin selection, zoom retention and personalized questions. Nine backend checks, lint/build and GitHub CI passed. Eight-screen desktop/phone asset checks passed after separating moving map tiles from static-photo completeness checks; loaded live tiles are checked separately.
- User confirmed a listing feed/file among shared Drive links. Read the project link indexes, source brief, story-map source recap and Dhruv's November 2 data plan (1NNW_vFBbCgrCQ3NvMspfHSf9mrcs8mI-tRNF7-Du56Q). They identify MAPC rental listings, member login for record-level access, and BU-Spark/MAPC-Rental-Listings as processing/scraping code, not a live listing feed. MAPC's public API session reports unauthenticated; records endpoint /api/units returned 502 Bad Gateway during verification. Public links/download access investigated separately. No protected data imported, fabricated live listings or private contacts/credentials copied.

### MAPC public export found and connected

Further ShareFile inspection found current-year folders and individual-unit CSVs, superseding the initial member-API access concern above. Public September 2026/Boston `listings_BOSTON_unique_clean_full_units_2026-9.csv` downloaded without authentication; 2,542 raw rows. Import validates/cleans IDs, dates, price/bedrooms and point-in-boundary membership; 458 eligible pilot records, 70 reviewed examples selected across four areas/bedroom groups. No ad text, photos or contacts copied. Reproducible public download/import scripts and source checksum retained; raw file remains outside Git.

Real snapshot cards/pins now share these records and source URLs, with unknown current availability, baths, heating, unit address and commute. Real source points replace area pins only for these records; no complaint association. `/api/listings` exposes bounded price/bedroom/area/bbox filters, pagination and source dates, plus record detail. Default app mode uses the MAPC snapshot, fetching the shared API with a labeled packaged fallback; old fictional examples remain separate. Commute goals do not filter unknown routes. Local/Worker adapters share the normalized contract; deployment and live verification follow.

### MAPC release complete

Frontend app source 896abdc and hosting build 405c8f3 are live at the existing URL. The manifest records listing period 2026-09, 70 examples and raw-file SHA-256 85f035462151f210560b6d8b1cdc40c92171ade7a3d941e60c373e3223f562ca. API Sites version 2 / deployment appgdep_6ae8fbc165008191a758fb6bc71e340b uses deployment mirror 509f73b. Anonymous listing endpoint filtering returned real records with commute null and availability unknown.

Final checks: 11 backend/Worker tests; lint/type/build; all 50 actual-public desktop/phone/data checks; eight-screen asset checks at desktop/phone sizes; both GitHub release CI runs passed. Visually reviewed the default real-record Explore view. Sample-mode regressions use an explicit stored dataset choice; dedicated MAPC tests exercise the real dataset. No production runtime code changed after these checks. All source remains on astra, with review comments on PR #8; no merge. AI stays paused and no current availability or routed commute is claimed.
