# HANDOFF — brief 13 (AI everywhere: one AI box, docked sidebar)

Brief: `prompts/13-ai-everywhere-sidebar.md`. Plan sent to Ved on 2026-12-08 (seven answers; no decision needed). Base: `demo-day`. Worktree for this brief: `../outputs/ai-sidebar`. Rules as brief 12: no merge, no deploy, no publish; `.dev.vars` (key for evals) is in the main folder, git-ignored, used with `node --env-file=<main folder>/.dev.vars`, never printed or staged.

| PR | Branch | Contains | Status |
|---|---|---|---|
| 1 | `feat/ai-box-review` | Shared `AiBox`; review returns 3 points + full answer in one structured reply (`ai_boxes`, migration 0006); `POST /api/ai/dig`; listing review card as a box; "Dig deeper" opens today's Ask NestQ panel; limits raised (900 tokens, 25 s, 10 s gap) | merged (#53, `a26870f`, Dec 8); review eval 98/100 kept, chat eval 46/47, 0 leaks |
| 2 | `feat/ai-sidebar` (stacked on PR 1) | Docked, resizable sidebar replacing the pop-up, by Ved's Dec 8 rule (margins first, then reflow; centred; never under it). 320 to 560 px, page keeps 800 px, docks from 1,120 px, else full-width sheet. Measured by `tests/assistant-sidebar.spec.ts`; screenshots in `docs/images/brief13-sidebar/` | merged (#54, `77e21fd`, Dec 8), with Ved's Dec 8 changes (no notice lines, footer link, 280 ms slide, the bird, the 1800 px fix) |
| 3 | `feat/ai-boxes-pages` | Tour questions, Compare box, Neighborhoods box: `POST /api/ai/box` (`backend/ai-boxes.mjs`), `PageAiBox`, rules-first points, the bird, no disclaimers | merged (#55, `3b5e897`) and live since Dec 8; box eval 70/70 kept |
| 4 | `feat/powered-by-claude` | Text-only "Powered by Claude" (trademark guidelines: logo needs Anthropic's approval); last "written by AI" string; bird trial on a light launcher and a disc in Dig deeper (before/after in `docs/images/brief13-bird/`) | merged (#56, `32e41f9`) |
| 4b | `feat/ai-limits-fixes` | Demo Day limits (`CAPS`, budget $10), busy fallback, Neighborhoods retry, area wording, money format | merged (#57), live |
| 5 | `feat/web-search` | Web search in Ask NestQ: on by default (`AI_WEB_SEARCH`), visitor switch, three-tier rule, marker; migration 0007; `scripts/eval-web.mjs`. Live fixes #59, #60 | merged (#58), live since Dec 8 |
| 5 | `feat/ai-web-search` | Web search in the sidebar, own switch `AI_WEB_SEARCH` off; $0.01 a search plus result tokens | last |

Dec 8: PR #51 merged (`800c216`); `demo-day` merged into both brief-13 branches; `ai_boxes` added to `scripts/lib/clear-test-rows.mjs`. **Recording gate:** `src/main.tsx` starts activity recording only for a build with `VITE_ACTIVITY=on` (Ved: off until the per-page hooks exist). Ved's Dec 8 changes on #54: no notice/disclaimer lines (one footer link "What NestQ saves"), 280 ms one-motion slide, the NestQ bird on every AI feature, the 1800 px fix.
**Live since Dec 8 (Ved's one-time authorisation):** migrations 0005 and 0006 applied to the live D1; Worker `ee53a54c` deployed from `77e21fd` (AI on, 900 tokens); nestq.org published from `77e21fd` with `VITE_AI_API=on`, no `VITE_ACTIVITY` (nothing records). Walk-through clean. Second round Dec 8: #55 merged, Worker `b6f6d794`, site from `3b5e897`. Third round Dec 8: #56 to #60 merged, migration 0007, Worker `d86d7572`, site from `8ddfa76`; web search ON (`AI_WEB_SEARCH`), budget $10. **Friday:** set `AI_DAILY_BUDGET_USD = "20"` in `wrangler.toml` and run `npm run cf -- deploy`. Rules for everything after this: back to no merge, no deploy, no publish.
Known before this brief: `tests/layout-baseline.spec.ts` fails on `demo-day` itself for explore@390 and decision (2 tests, same result on a clean `aef06b9`).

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
- **AI is ON for the live site since Dec 7** (PR #45 fixed what the first live test found; second walk-through passed). `AI_ENABLED = "true"`, site built with `VITE_AI_API=on`. Kill switch: set `AI_ENABLED = "false"` in `wrangler.toml` and deploy the Worker; the site follows on the next page load. Detail in `changes/CHANGES_LOG_nestq-org-go-live_2026-12-07_0420.md`.
- **Ved:** switch the AI on when ready: steps, rollback and the table of caps are in `docs/backend.md` → "Switching the AI features on for the live site, and back off".
- **Polish, Dec 7 (branch `polish/chat-notice-cleanup`):** the chat panel stays open across pages; the data notice waits for the server before showing a sentence; softer note for an unconfirmed chat answer; `npm run check:pages -- https://nestq.org/` passes again; `scripts/clear-test-rows.mjs` (dry run by default) clears test rows. Detail in `changes/CHANGES_LOG_polish-chat-notice-cleanup_2026-12-07_1120.md`.
- **Ved, before Demo Day:** clear the test data with `scripts/clear-test-rows.mjs` (steps in `docs/backend.md` → "Clearing test rows"). It has not been run on the live database.
- **Activity recording, part 1 (Dec 8, branch `feat/activity-recording-core`, draft PR, not merged, not deployed):** tables (migration 0005), `POST /api/ai/activity` with caps and the 60,000-row ceiling (`ACTIVITY_DAILY_ROWS`), browser queue `src/data/track.ts` recording page_view / page_leave / session_end, event catalogue, new notice sentence, export script, clear-test-rows for the new tables. Nothing is recorded until Ved applies migration 0005, deploys the Worker and publishes (steps in `docs/backend.md` → "Activity recording"). **Part 2, later:** per-page hooks, after the map and AI-review sessions have merged; do not edit `src/pages/*`, `HomeStory.tsx`, `TopNav.tsx`, `HomeCard.tsx`, `CityMap.tsx`, `ListingReviewCard.tsx` or `backend/ai-*` before then.
- **Fast mode until Demo Day (Ved, Dec 8):** desktop first; before a merge run lint, build and only the tests for what changed; after a publish one short desktop walk-through. Safety rules unchanged.
- **Design pass live (Dec 8):** PR #48 and the phone fix #50 are merged and published (`aef06b9`).
- **Earlier plan note (done above):** record more events for analysis after Demo Day (navigation, clicks, filters, reading, hover, map, survey, AI, outbound, context). One PR into `demo-day`, no merge or deploy without asking.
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
