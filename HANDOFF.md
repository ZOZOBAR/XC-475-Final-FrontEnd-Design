# HANDOFF — brief 12 (AI review, learning persona, Ask NestQ chat)

Brief: `prompts/12-ai-review-persona-chat.md`. Plan approved by Ved on 2026-12-06. Base branch: `demo-day`.
Rules: no merge, no deploy, no secrets in the repo, no messages to anyone. Never ask Ved to paste the API key into a session; give him the command and he types the key into its prompt.

## PR plan

| PR | Branch | Contains | Status |
|---|---|---|---|
| 1 | `feat/cf-worker-d1` | Cloudflare Worker entry, D1 schema and loader, `/api/ai/status`, POST gate | draft PR #30 (https://github.com/VedantKejariwal/xc475Codebase/pull/30), verify passed, waiting for Ved's Cloudflare steps |
| 2 | `feat/persona-learning` | Persona points and fading, events, visitor ID, "What NestQ thinks you want" panel, paragraph step | not started |
| 3 | `feat/ai-review` | Model client, guardrails, caps and budget, review route and card, model paragraph parse, `CLAUDE.md` line | not started; needs the API key secret |
| 4 | `feat/ask-nestq-chat` | Streaming chat (sentence by sentence, number check) with D1 tools | not started |
| 5 | `feat/sign-in` | Optional sign-in | last; first to be cut |

Stacking: a PR branches from the previous PR's branch when that one is not merged yet, and still targets `demo-day`.

## Done (PR 1)
1. `.gitignore`: `.dev.vars`, `.wrangler/`, `.cf-build/`.
2. D1: `backend/d1/migrations/0001_listing_facts.sql`; `scripts/lib/d1-facts.mjs` + `scripts/load-d1.mjs` (1,220 listings, 26 areas, building-code violations in each listing's facts, summaries only when `factsHash` matches); `backend/d1-local.mjs` for tests.
3. Worker: `wrangler.toml`, `backend/cf-worker.mjs`, `backend/cf-handler.mjs`, `backend/ai-routes.mjs`. Old routes unchanged; `GET /api/ai/status`; POST gate with no route yet.
4. Checked locally: `npm run d1:local`, `wrangler dev`, `npm run cf:check` (2,033 KiB gzip).
5. Docs: `docs/backend.md` "Cloudflare Worker and D1", `docs/data-review.md`, `changes/`.

## Next
- **Ved:** the four Cloudflare commands in `docs/backend.md` → "Steps only Ved can do", then report what `/api/health` and `/api/ai/status` answer on the deployed Worker (the CPU-limit question).
- **Then PR 2** (`feat/persona-learning`, from `feat/cf-worker-d1`): extend `backend/persona.mjs` with an observed layer. Call the scoring "points", never "weights"; the model only ever sees the resulting persona facts. Points: shortlist 5, compare 3, open 1, 30 s on a listing +1 (max +2), map area 0.5, hover 0.1; halve every 7 days; a guess needs 5 points and a 40% share; stated beats guessed; a removed guess stays removed. Migration `0002` for `visitors`, `persona_snapshots`, `events`.

## Decisions from Ved (Dec 6)
- Budget $5 a day as a config value (`AI_DAILY_BUDGET_USD`); keep the kill switch (`AI_ENABLED`).
- Chat streams sentence by sentence with the number check.
- Log how often answers fail the check and fall back; `scripts/eval-ai.mjs` reports that rate (PR 3).
- Summaries: `public/ai/listing-summaries.json`, `{ dataVersion, model, generatedAt, summaries: { [listingId]: { text, factsHash } } }`, written by the `feat/prewrite-summaries` session. Build for it being absent or partial; a `factsHash` mismatch means "no summary".
- Not in this brief (list in every PR as follow-ups): the data notice, the "delete my data" button, the instructor check.

## Open risk
Existing routes parse a 24.9 MB snapshot on a Worker instance's first request (about 130 ms CPU locally; free plan allows about 10 ms). AI routes are not affected and the site falls back to its bundled snapshot. Decide after the first deploy: Workers Paid ($5 a month) or leave the old routes to the site.

## How to resume
- This machine defaults to Node 20; the repo and wrangler need Node 24: `npx -y -p node@24 -c 'npm run verify'` (same for `d1:local`, `cf:dev`, `cf:check`).
- `git checkout feat/cf-worker-d1 && npm ci`, then continue at the first item under "Next".
- The untracked `prompts/*.md` and the two PDFs are Ved's; do not commit them.
