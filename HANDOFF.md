# HANDOFF — brief 12 (AI review, learning persona, Ask NestQ chat)

Brief: `prompts/12-ai-review-persona-chat.md`. Plan approved by Ved on 2026-12-06. Base branch: `demo-day`.
Rules: no merge, no deploy, no secrets in the repo, no messages to anyone. Never ask Ved to paste the API key into a session; give him the command and he types the key into its prompt.

## PR plan

| PR | Branch | Contains | Status |
|---|---|---|---|
| 1 | `feat/cf-worker-d1` | Cloudflare Worker entry, D1 schema and loader, `/api/ai/status`, POST gate | merged (PR #30) |
| 2 | `feat/persona-learning` | Persona points, events, `POST /api/ai/events`, the panel, the survey's fifth step | PR #32; Ved said he is merging it (Dec 7) |
| 3 | `feat/ai-review` | Model client, guardrails, caps and budget, review and paragraph routes, review card, eval script | merged (PR #34, Dec 7). Live eval: 97 of 100 reviews kept. Worker deployed once with AI off |
| 4 | `feat/ask-nestq-chat` | Plain-English dates; streaming chat with three D1 tools; chat panel; never confirms a visitor's own number | merged (PR #37, Dec 7). Migration 0004 applied; Worker deployed with AI off |
| 4b | `feat/data-notice` | Data notice sentence in the survey, chat and persona panel; "What NestQ saves" list checked against the migrations | merged (PR #39, Dec 7) |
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
5. Ved confirmed PR #32 decisions 2 to 5 (Dec 7) and changed 1: the paragraph is a fifth survey step (`src/HomeStory.tsx`, tests in `tests/survey-five-steps.spec.ts`), shared with the panel. Verify passed after it (backend 68/68, browser 90 passed). The step and the panel need Siyu's review. After PR 2 is on the Worker run `npm run d1:remote` again (it applies migration 0002).

## Next
- **Live now (Dec 7):** https://nestq.org, HTTPS enforced, built from `demo-day` at `fee5145` without `VITE_AI_API`, calling our Worker (AI off). The Worker accepts nestq.org, www.nestq.org and the github.io origin.
- **AI was switched on and off again on Dec 7.** Live test passed except: on a listing page the chat turns away a question about a different area (visitor would notice), and the pre-written summaries are never served (fingerprint mismatch in `reviewRoute`). `AI_ENABLED` is `"false"`; the live site build still has `VITE_AI_API=on`. Detail in `changes/CHANGES_LOG_nestq-org-go-live_2026-12-07_0420.md`. Waiting for Ved before fixing.
- **Ved:** switch the AI on when ready: steps, rollback and the table of caps are in `docs/backend.md` → "Switching the AI features on for the live site, and back off".
- **Open:** `npm run check:pages` fails on an out-of-date wordmark assertion. The tab title is fixed in `demo-day` but the live site shows it only after the next publish.
- **Then PR 5** (`feat/sign-in`, first to cut): accounts that can own a visitor's rows (`account_id` is already on every visitor table). Also still open from the brief: the data notice, the "delete my data" button, the instructor check.

## Decisions from Ved (Dec 6)
- Budget as a config value (`AI_DAILY_BUDGET_USD`, $15 a day since Dec 7, was $5); keep the kill switch (`AI_ENABLED`).
- Chat streams sentence by sentence with the number check.
- Log how often answers fail the check and fall back; `scripts/eval-ai.mjs` reports that rate (PR 3).
- Summaries: `public/ai/listing-summaries.json`, `{ dataVersion, model, generatedAt, summaries: { [listingId]: { text, factsHash } } }`, written by the `feat/prewrite-summaries` session. Build for it being absent or partial; a `factsHash` mismatch means "no summary".
- Not in this brief (list in every PR as follow-ups): the data notice, the "delete my data" button, the instructor check.

## Cloudflare: done (Dec 6, by Ved and another session)
- Deployed on the free plan: `https://nestq-api.vedantkejariwal.workers.dev`. Real `database_id` is in `wrangler.toml` (commit `3b3b39a`). Remote D1: 1,220 listings, 1,220 summaries.
- Measured (47 requests in `wrangler tail`): no error 1102; old routes 200; CPU warm 0-69 ms, cold 157-372 ms (over the stated 10 ms, tolerated, not guaranteed); `/api/map` 2.3-5.3 s.
- Decision: stay on the free plan, keep the old routes on the Worker, keep the site's bundled-snapshot fallback. Details: `docs/backend.md` "CPU limit".
- Do not deploy without asking Ved. Do not point the live site at the new address yet.
- PR #31 (summaries) is merged into `demo-day` and merged into this branch; the D1 load takes all 1,220 summaries (0 stale).

## How to resume
- This machine defaults to Node 20; the repo and wrangler need Node 24: `npx -y -p node@24 -c 'npm run verify'` (same for `d1:local`, `cf:dev`, `cf:check`).
- `git checkout feat/cf-worker-d1 && npm ci`, then continue at the first item under "Next".
- The untracked `prompts/*.md` and the two PDFs are Ved's; do not commit them.
