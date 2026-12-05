# 07 — Citywide data: building index, context layers, persona review

Branch `feat/all-boston-evidence` (continues commit `23595da`). Author: Dhruv, with AI assistance (AI-C). Draft PR against `mvp2`; Ved merges and deploys.

## What was asked
Finish the data lead's checklist so only UI work remains: real listings instead of a 70-row sample, verified building matches, routed commute and walk times, owner and year built for all buildings, a quiet/safety category, parks, real Census data, the "explain this" layer, a flag-threshold fix, and an address lookup as an extra feature. Serve the evidence per neighbourhood so the Worker stays under 3 MB.

## Files changed
- `scripts/build-building-index.mjs` (new): one record per residential parcel from the FY2026 assessment, Parcels 2025 and RentSmart; matches each MAPC listing to a parcel; writes `public/buildings/*` and `backend/data/listing-buildings.json`.
- `scripts/import-context-layers.mjs` (new): police incidents → `safety-context.json`; 311 + police noise → `noise-reports.json`; Open Space → `parks.json`; MassDOT arterials → `major-roads.json`.
- `scripts/import-commute-destinations.mjs` (new): walk and bike times to 7 destinations, merged into `routed-times.json`.
- `scripts/import-area-amenities.mjs` (new): cafes and groceries for one area from the OSM API (used for Back Bay).
- `scripts/import-acs.mjs`: `--source censusreporter`, `--cr-file`, `--all-areas`, population variable. Real ACS now ships.
- `scripts/refresh-listing-evidence.mjs`: rewritten. Writes `public/evidence/<area>.json`, `index.json`, `neighborhoods.json`, the slim `src/data/listings-evidence.json` and `src/data/evidence-meta.json`.
- `scripts/build-citywide.py`, `backend/data/citywide-parcels.json`, `backend/data/assessment-citywide.json`: removed (26 MB), replaced by `listing-buildings.json` (3.5 MB).
- `backend/persona.mjs`, `backend/address.mjs` (+ `.d.mts`, tests): persona signals, rule-written review, model packet; address parsing and lookup.
- `backend/api.mjs`: `nearbyParcel` reports verified / approximate / none; `/api/listings` gains optional `sample=N` and `totalMatching`; stale "70-listing" notes corrected.
- `src/data/listingEvidence.ts`: evidence is loaded on demand (card chunk, then per-neighbourhood file) instead of bundled.
- `src/data/buildingLookup.ts`, `src/data/persona.ts` (new): loaders and browser storage; no screen yet.
- `src/data/demo.ts`, `src/App.tsx`, `src/screens.tsx`, `src/components/ListingEvidence.tsx`: nullable listing URL, starter set, lazy evidence, filters feed the persona, labels that were no longer true ("routing not connected", "no noise data yet", "approximate" on verified matches).
- `backend/*.test.mjs`, `tests/listing-snapshots.spec.ts`: updated for the new rule and counts; 12 new backend tests.
- `docs/backend.md`, `docs/data-review.md`, `package.json` (four `refresh:*` scripts), `backend/data/manifest.json`.

## Logic and decisions
- **Match rule.** Verified = MAPC's parcel id and the listing's point agree on one City parcel, and the ZIPs match (1,360). MAPC parcel only = approximate (97). No MAPC parcel = no building attached (1,035). The earlier draft matched against complaint-bearing parcels only and reported 1,925 verified; that could attach a neighbour's complaints. Needs Ved's confirmation because it is stricter than the rule he agreed to.
- **Maintenance.** Violation records since 2021-12-30 vs same-size-class buildings in the neighbourhood. Flag at 3+ records and above 9 in 10 peers.
- **Quiet.** Proxy from road class and noise reports; always `not_verified`.
- **Safety.** Counts panel plus a provisional 1–10 neighbourhood rank, at Dhruv's request. Conflicts with the "no safety rating" product rule; flagged in `docs/data-review.md` for Ved, Siyu and Professor Villegas.
- **Explore list.** Still starts from a small set (up to 4 newest per bedroom count per pilot area, 89 homes) because drawing 2,492 cards and pins stalls the page. All listings are reachable through `/api/listings` paging and the evidence files. A paged or per-neighbourhood list is UI work.
- **Featured areas.** Data treats Allston, Brighton, Fenway and Back Bay as featured (daily-life amenities). The Explore dropdown and `geo.coverage` still use Mission Hill; switching needs Back Bay footprints (`npm run refresh:footprints`, Overpass required).
- **Review text.** Written by rules from evidence fields; `buildModelPacket()` is ready for a model endpoint. No model is called.

## What worked / what didn't
- Worked: all 2,492 listings have routed walk and bike times to 7 destinations; every Boston residential parcel is indexed; real ACS for 26 areas.
- Did not work: Overpass (three mirrors) and Geofabrik were unreachable, so cafes and groceries exist for five areas only; no keyless transit-time source; the Census API needs a key (Census Reporter used instead).
- Owner of record is known for 1,185 listings, not all 2,492: the rest have no reliable building match, and condominiums have no single owner.

## Tests run
See the Update section below for commands and results.

## Notes
- Worker bundle 2,798,902 bytes (limit 3 MB). The hosted Worker must be redeployed to serve the new snapshot and accept `sample=`.
- `public/buildings` (27 MB) and `public/evidence` (16 MB) are committed generated files.
- Two map specs (`city-map.spec.ts:33`, `:63`) run 28–36 s on a software-WebGL machine and time out at the local 30 s limit; they pass with the CI limits.

## Update 06:45 — tests
- `npm run test:backend`: 39 passed, 0 failed (27 existing, updated where the rule changed; 12 new for persona, address lookup, evidence files and `sample=`).
- `npm run lint`: clean. `npm run build` (includes `tsc -b`): clean.
- `CI=true npm run verify` (backend tests, lint, build, Playwright desktop + mobile with the CI time limits): exit 0; Playwright 158 passed, 8 skipped by design, 0 failed, 27.5 min.
- A first local run without the CI limits had 11 failures: 8 came from drawing all 2,492 listings at once (fixed by the starter set), 2 from the test still expecting every listing to have a public URL (test updated), 1 from a slow map screenshot spec that passes with the CI limits.
- Screenshots under `tests/__screenshots__` are rewritten by the run on this machine and were restored, not committed.
