# Change log — prewrite-summaries — 2026-12-06 21:50 (America/New_York)

Branch `feat/prewrite-summaries` (off `demo-day` at `fe88eb3`), draft PR into `demo-day`. Not merged, not deployed. Ved's instruction in chat (no prompt file).

## What was asked
One short, plain-language generic summary (no persona) for each of the 1,220 shown listings, written in the session (no API key, no API calls), saved so the site or a database can load it later. 2–4 sentences, simple words; only facts from the listing's record and every number in the record; keep "not verified" / "approximate"; missing said as missing; never say whether to rent; no overall score; a complaint is not a repair status; an owner of record is not responsibility. A pilot of 20 (show 5) before the rest; five areas (640) first, then the other 580; save after every batch and keep `HANDOFF.md` current; manifest row, docs, change log, `npm run verify`, draft PR.

Ved's review of the pilot (same day) added: "The ad was matched to…" wording; no "from the door"; walk minutes or distance, never distance turned into time; "HUD's fair-rent guide (a federal benchmark)" in every summary; open building-code violations from `public/buildings/violations.json`; output at `public/ai/listing-summaries.json` shaped `{ dataVersion, model, generatedAt, summaries: { [listingId]: { text, factsHash } } }`; list the non-housing matches for Dhruv; push after each batch. Keep leaving out safety, the 1–10 ranks and owner names.

## Files changed
- `backend/summaries.mjs` (new): `buildSummaryPacket()` (facts a summary may use, copied from the record; condo year 1999 treated as unknown; open building-code count and latest date) and `checkSummary()` (the rules, see `docs/listing-summaries.md`).
- `backend/summaries.test.mjs` (new): rule tests, packet ⊂ record for all 1,220, saved file shape, coverage and a full re-check.
- `scripts/prewrite-summaries.mjs` (new): `status`, `packets`, `check`, `merge` (atomic save), `verify`, `flags` (two review lists), `manifest`.
- `public/ai/listing-summaries.json` (new): the 1,220 summaries.
- `docs/review/non-housing-matches.csv` (new, 179 rows) and `docs/review/shared-building-matches.csv` (new, 38 parcels / 312 listings): for Dhruv.
- `docs/listing-summaries.md` (new): file contract, method, checker, writing guide, loading.
- `docs/backend.md`, `docs/data-review.md`: new sections. `backend/data/manifest.json`: `listing-summaries` row.
- `HANDOFF.md`: replaced with this task's handoff (brief 11's is in git history).

## Logic and decisions
- Packets copy values only (no sums or conversions), so "number in the packet" implies "number in the record"; a guard proves it for every listing.
- Saved after every batch with write-then-rename; each batch committed and pushed. A summary is saved only if the checker passes it.
- Writing: 20-listing pilot by Claude in the main session; batches 1–31 by Claude subagents (same model) from a fixed brief, each run through the checker before return; Claude merged, read a sample of every batch (all open-violation and non-housing cases), committed and pushed. 21 summaries in batch 25 (ads all matched to 146 Commercial St, same facts) were assembled from four hand-written variants rather than written one by one; after that, writers were told not to compose sentences in code.
- Condo year built 1999: found by the batch 1 writer on 132 of 217 condo buildings, often with an earlier remodel year. Treated as unknown and flagged.
- Left out: safety, 1–10 ranks, owner names (as agreed).

## What worked / what didn't
- The checker caught real slips (a wrong HUD figure in one draft, "built in 1999", over-long drafts) before anything was saved.
- Checker bugs found and fixed during the run: JSON arrays such as `[4,2]` read as 42; date days excusing invented numbers; "7-Eleven" read as 11; number words above fifty not checked.
- Data problems surfaced (not fixed; for Dhruv): 179 verified matches to non-housing parcels; 38 parcels with 4+ shown ads (31 on one two-family house); the condo year placeholder; a Charlestown listing whose nearest T stop is Maverick across the harbor.

## Tests run
- `node scripts/prewrite-summaries.mjs verify`: 1220 of 1220 saved; 0 problems (every summary re-checked against today's evidence, hashes unchanged).
- `npx -y -p node@24 -c 'npm run verify'` (Node v24.23.0): backend 44/44 pass (41 existing + 3 new in `backend/summaries.test.mjs`), lint pass, build pass, browser 78 passed / 122 skipped / 0 failed. Same browser result as the base branch; no app code changed.
- The browser run rewrote `tests/__screenshots__/neighborhoods-{1440,390}.png`; those are unrelated to this change and were restored, not committed.

## Notes
- Not wired to a screen. Loading notes in `docs/listing-summaries.md`.
- After any refresh of the evidence, listing-quality or violations files, `node scripts/prewrite-summaries.mjs verify` lists stale summaries and the backend test fails until they are rewritten.
