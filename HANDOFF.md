# HANDOFF — brief 12 (AI review, learning persona, Ask NestQ chat)

Brief: `prompts/12-ai-review-persona-chat.md`. Plan approved by Ved on 2026-12-06. Base branch: `demo-day`.
Rules: no merge, no deploy, no secrets in the repo, no messages to anyone. Never ask Ved to paste the API key into a session; give him the command and he types the key into its prompt.

## PR plan

| PR | Branch | Contains | Status |
|---|---|---|---|
| 1 | `feat/cf-worker-d1` | Cloudflare Worker entry, D1 schema and loader, `/api/ai/status`, POST gate | draft PR #30 (https://github.com/VedantKejariwal/xc475Codebase/pull/30), verify passed, waiting for Ved's Cloudflare steps |
| 2 | `feat/persona-learning` | Persona points and fading, events, visitor ID, `POST /api/ai/events`, "What NestQ thinks you want" panel with the paragraph box | verify passed (backend 65/65, browser 84 passed); draft PR #32 (https://github.com/VedantKejariwal/xc475Codebase/pull/32) |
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

## Done (PR 2)
1. Engine: `backend/persona.mjs` second half (points, fading, guesses, `meaningfulChange`, `personaItems`, `removeItem`, `cleanEvent`, `cleanPersona`); tests in `backend/persona-learning.test.mjs`.
2. Server: migration `0002_visitors_events.sql`; `POST /api/ai/events`.
3. Browser: `src/data/aiApi.ts` (off unless `VITE_AI_API=on`), `src/data/persona.ts`, `src/components/PersonaPanel.tsx`, event recording in `src/App.tsx`.
4. Docs: `docs/backend.md` "Learning persona"; change log "Update 23:16".
5. For Ved to confirm: paragraph box lives in the panel (not a fifth question); the panel needs Siyu's review; after PR 2 is on the Worker run `npm run d1:remote` again (it applies migration 0002).

## Next
- **Ved:** the four Cloudflare commands in `docs/backend.md` → "Steps only Ved can do", then report what `/api/health` and `/api/ai/status` answer on the deployed Worker (the CPU-limit question).
- **Then PR 3** (`feat/ai-review`, from `feat/persona-learning`): model client (official `@anthropic-ai/sdk`, `claude-haiku-5-5` from `AI_MODEL`), `checkAnswer` guardrails, caps and the $5 daily budget in D1 (`0003_…`), review route and card, model reading of the paragraph, check-fail logging, `scripts/eval-ai.mjs` reporting the fail and fallback rate, the "AI generation is paused" line in `CLAUDE.md`. Use `meaningfulChange()` before regenerating a review. Needs Ved to run `wrangler secret put ANTHROPIC_API_KEY` himself; code and tests can be written first with a fake model client.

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
