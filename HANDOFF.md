# HANDOFF — pre-written listing summaries

Branch: `feat/prewrite-summaries` (off `demo-day` at fe88eb3), worktree `nestq-prewrite`. Draft PR into `demo-day` at the end. No merge, no deploy.
The previous handoff (brief 11, PR #28, merged) is in git history: `git show fe88eb3:HANDOFF.md`.

## Task (Ved, 2026-12-06)
One 2–4 sentence plain-language generic summary (no persona) for each of the 1,220 shown listings, written in-session (no API), every number in the listing's record, caveats kept, missing said as missing, no advice, no score. Five areas (640) first, then the other 580. Pilot of 20, show Ved 5, wait for go-ahead. Finish: manifest row, docs, changes log, `npm run verify`, draft PR.

## State
- Tooling committed: `backend/summaries.mjs` (packet + checker), `scripts/prewrite-summaries.mjs` (status/packets/check/merge/verify).
- Guide: `docs/listing-summaries.md` (writing rules every batch follows).
- Saved: see `node scripts/prewrite-summaries.mjs status` (the file is the truth: `public/ai/listing-summaries.json`).
- Pilot approved by Ved (2026-12-06) with changes, all applied and in the checker: "The ad was matched to…" wording; no "from the door"; walk minutes or distance, never distance turned into time; "HUD's fair-rent guide (a federal benchmark)" in every summary; open building-code violations from `public/buildings/violations.json` (13 shown listings have any); output moved to `public/ai/listing-summaries.json` shaped `{ dataVersion, model, generatedAt, summaries: { id: { text, factsHash } } }`.
- Non-housing matches: `docs/review/non-housing-matches.csv` (179 listings), flagged for Dhruv; list them in the PR.
- Keep leaving out safety, the 1–10 ranks and owner names.
- **Push the branch after each batch:** `git push -u origin feat/prewrite-summaries` (the branch now tracks `origin/feat/prewrite-summaries`).

- **All 1,220 saved on 2026-12-06 (five areas first, then the other 580); `verify` passes.** Manifest row recorded.
- Review lists for Dhruv: `docs/review/non-housing-matches.csv` (179), `docs/review/shared-building-matches.csv` (38 parcels, 312 listings). Condo year 1999 treated as unknown (132 of 217 condo buildings).
- Subagent brief: each batch writer gets the rules summary from `docs/listing-summaries.md` plus three approved examples, writes `tmp/prewrite/batch-NN.drafts.json`, runs `check` until 0 fail; Claude merges, samples, commits and pushes.

## How to resume
1. `node scripts/prewrite-summaries.mjs status` → next batch N.
2. `node scripts/prewrite-summaries.mjs packets N` → `tmp/prewrite/batch-NN.packets.json`.
3. Write `tmp/prewrite/batch-NN.drafts.json` (`{ id: text }`) following `docs/listing-summaries.md`.
4. `check`, fix failures, `merge`, then commit `public/ai/listing-summaries.json` and update the batch log below.
- Node: this machine has Node 20; for `npm run verify` use `npx -y -p node@24 -c 'npm run verify'`. The summaries script runs on Node 20.

## Batch log
| Batch | Listings | Saved | Commit |
|---|---|---|---|
| pilot | 20 (4 × five areas), rewritten after Ved's review | 20 | see git log |
| 01 | 36 | 36 (total 56) | batch 01 commit |
| 03 | 40 | 40 (total 96) | batch 03 commit |
| 04 | 40 | 40 (total 136) | batch 04 commit |
| 07 | 40 | 40 (total 176) | batch 07 commit |
| 05 | 36 | 36 (total 212) | batch 05 commit |
| 06 | 40 | 40 (total 252) | batch 06 commit |
| 08 | 40 | 40 (total 292) | batch 08 commit |
| 02 | 40 | 40 (total 332) | batch 02 commit |
| 09 | 40 | 40 (total 372) | batch 09 commit |
| 10 | 40 | 40 (total 412) | batch 10 commit |
| 11 | 40 | 40 (total 452) | batch 11 commit |
| 13 | 40 | 40 (total 492) | batch 13 commit |
| 12 | 36 | 36 (total 528) | batch 12 commit |
| 14 | 40 | 40 (total 568) | batch 14 commit |
| 15 | 36 | 36 (total 604) | batch 15 commit |
| 16 | 36 | 36 (total 640) | batch 16 commit |
| 17 | 40 | 40 (total 680) | batch 17 commit |
| 18 | 40 | 40 (total 720) | batch 18 commit |
| 19 | 40 | 40 (total 760) | batch 19 commit |
| 23 | 40 | 40 (total 840) | batch 23 commit |
| 21 | 40 | 40 (total 880) | batch 21 commit |
| 22 | 40 | 40 (total 920) | batch 22 commit |
| 24 | 40 | 40 (total 960) | batch 24 commit |
| 25 | 40 | 40 (total 1000) | batch 25 commit |
| 31 | 20 | 20 (total 1020) | batch 31 commit |
| 26 | 40 | 40 (total 1060) | batch 26 commit |
| 27 | 40 | 40 (total 1100) | batch 27 commit |
| 28 | 40 | 40 (total 1140) | batch 28 commit |
| 29 | 40 | 40 (total 1180) | batch 29 commit |
| 30 | 40 | 40 (total 1220) | batch 30 commit |

## Remaining
- Done: manifest row, `docs/backend.md`, `docs/data-review.md`, `docs/listing-summaries.md`, `changes/` entry and detail log.
- `npm run verify` under Node 24: backend 44/44, lint, build, browser 78 passed / 122 skipped / 0 failed.
- Draft PR #31 into `demo-day`: https://github.com/VedantKejariwal/xc475Codebase/pull/31 (not merged, not deployed).
- Ved: review the PR; Dhruv: the two review lists in `docs/review/` and the condo-year placeholder.
