# Change log — bundled snapshot fallback (release follow-up), 2026-11-09 11:30

## What was asked

After the merged site went live, the Neighborhoods page showed "Neighborhood service unavailable. Please retry." Ved asked why and for the simplest fix inside the website, not a redeploy through Codex.

## Why it happened

The dashboard calls `/api/neighborhoods/:id/evaluation`. That route exists in `backend/api.mjs` on astra, but the public Worker on ChatGPT Sites is still the November 2 build and returns 404. The client turned that into the retry alert. Explore, Compare and the maps worked because they use routes the old Worker already had.

## Files changed

- `scripts/lib/snapshot.mjs` (new): `compactSnapshot()` builds the RentSmart snapshot plus optional datasets with report rows compacted to `propertyId`, moved here from the Worker builder so both outputs share one definition.
- `scripts/build-api-worker.mjs`: uses `compactSnapshot()`; output unchanged (Worker test still passes, bundle 2.3 MB).
- `scripts/build-snapshot-asset.mjs` (new): writes `public/data/snapshot.json.gz` (1,708,227 bytes) on every build.
- `package.json`: `build` runs the asset script before `tsc -b && vite build`.
- `.gitignore`: ignores `public/data/` (generated).
- `backend/api.d.mts` (new): type declarations for `route` and `InputError` so TypeScript can import the backend module.
- `src/data/localApi.ts` (new): fetches the gzip from the site's base path, inflates it with `DecompressionStream` (or parses directly if the host already decoded it), runs the same `route()`.
- `src/data/api.ts`: `apiGet()` tries the hosted API, then the bundled snapshot; 400s and caller aborts are not retried locally.
- `tests/backend-journey.spec.ts`: new test "hosted API down: the bundled snapshot answers the same routes"; the existing offline test now also blocks the snapshot file so it still proves the retry alert.
- `docs/backend.md`: "Bundled snapshot fallback" section.

## Logic and decisions

- Same code, same data: the browser runs the identical pure `route(url, data)` the server and Worker run, over the identical reviewed snapshot, so nothing is invented on the client and every status and date is unchanged.
- API first: the hosted Worker still wins when it answers, so a future Worker redeploy with newer data takes effect without a Pages rebuild.
- Lazy: API code and the 1.7 MB file load only when the API fails, so normal page loads are unchanged.
- Rejected alternatives: redeploying the Worker (needs the Codex/Sites publisher or a Cloudflare account, neither available here); a client-side rebuild of the evaluation from old routes (duplicated server logic and still no SAFMR or destination data).

## What worked / what didn't

- Production-style build (`--base=/xc475-mvp1-demo/`, live API origin) in a local preview: the live API call fails, the snapshot loads with status 200 and the three cards, the snapshot badge and the map source links all render; no alert.
- First lint run failed on `preserve-caught-error` in localApi.ts; fixed by passing `{ cause }`.

## Tests run

- `node --test backend/worker.test.mjs`: pass 1, fail 0.
- `npx playwright test tests/backend-journey.spec.ts --project=desktop`: 4 passed.
- `npm run verify`: see the Update below.

## Notes

- `scripts/check-pages.mjs` still counts the Worker's 404 on the evaluation route as a network error, so the post-publish check reports that one URL until the Worker is redeployed; the page itself now renders fully.
- When the Worker is eventually rebuilt from astra, nothing here needs to change.

## Update 14:45 — verify and publish

- `tests/city-map.spec.ts`: the "API is down" test now also blocks the snapshot file, like the journey spec, so it still proves the alert and retry path.
- `npm run verify`: first full run had six timeouts while the laptop's load average was above 60 (other apps running); the two offline tests passed in that run. Rerun after the load settled: 22 backend tests pass, lint and build clean, 72 Playwright runs passed, 8 mobile smoke skipped by design. Exit 0.
- Published to Pages from astra after merging (commit recorded in `changes/CHANGES.md`).

## Update 15:00 — live result

Merged as PR #15 (astra 6553c3c) and published with `npm run deploy:pages`; `build-info.json` on the public site reports 6553c3c. Checked the live Neighborhoods page at 1440 and 390 px: no alert, Rental market / Commute / Transit cards filled, snapshot badge 2026-11-09, map source links present; the snapshot file is served as `application/gzip` with no transport encoding and inflates in the browser. `npm run check:pages` passed all eight screens at 1440 px and reports one expected network error: the hosted Worker's 404 on the evaluation route, which the site now recovers from. PR #14 (docs: prompt 04, Living Map PRD, Design V2) was opened separately and was left untouched.
