# CLAUDE.md — agent instructions for xc475Codebase (NestQ)

Read this first, then `CONTRIBUTING.md`, then `docs/backend.md`. These rules apply to every coding agent session in this repo.

## Project in one paragraph
NestQ helps someone new to Boston choose a neighborhood before an apartment. React + TypeScript + Vite frontend; Node 24 backend in `backend/` with one pure `route()` in `backend/api.mjs` shared by `backend/server.mjs` (local) and `backend/worker.mjs` (Cloudflare Worker, production). Data is a reviewed, dated snapshot (`backend/data/`, `src/data/`), refreshed by scripts in `scripts/`. Live site is compiled frontend on GitHub Pages, deployed from `mvp2` or `demo-day`. AI generation is on again behind a switch (brief 12): the listing review, the reading of the visitor's own words and the Ask NestQ chat call Anthropic's API from the Cloudflare Worker (`backend/cf-worker.mjs`, facts in D1), only when `AI_ENABLED` is `"true"` and the key secret is set; every answer is checked by `backend/ai-guard.mjs` and falls back to the rule-written review (the chat takes a failed answer back and, when unavailable, shows its written answers). The older landlord and neighborhood "AI review preview" panels are still scripted and labeled.

## Branch and PR rules
- Current app work branches from `demo-day` (the working branch since 2026-12-06; it was cut from `mvp2` after the v4 interface was merged onto the citywide data, PR #28). `mvp2` and `astra` are older and no longer the base. Never commit to `main` or `MVP1-Final`.
- One task = one branch = one draft PR against `demo-day`. Do not merge, deploy, publish Pages, or send email. Ved does those.
- `npm run verify` (backend tests, lint, build, Playwright) must pass before the PR is opened. Say in the PR which checks ran.
- Keep every existing route, URL, screen and response field. Add, don't rename or remove.
- Always make several commits whenever relevant, if you have done a task (or part of a task) and if you are deciding wheather to make a commit with a messeage or not, then always incline towards making the commit with a breif yet descriptive message which explains the commit as well as the status

## Data rules
- No invented data. Missing = `null` plus a status, never a guess. Baths, heating, walk minutes, building match, current availability are unknown unless a source says otherwise.
- Every dataset has a manifest: source URL, license text (or "not specified"), retrieval timestamp, sha256. Separate observation date from ingestion date.
- Never commit secrets, raw emails, interviews, or student addresses. `VITE_*` values are public.
- A complaint is not a repair status; an owner-of-record is not responsibility. Keep real records separate from sample homes.

## Design authority
Siyu's `docs/design/NESTQ_DESIGN_SYSTEM_V2.md` and `docs/design/NESTQ_MVP2_DESIGN_DEVELOPMENT_HANDOFF_V2.md` govern the frontend (V1 is history). Approved Figma: Dashboard V2.1 `481:159`/`481:242`, Explore V1.1 `494:159`. Measure tokens from Figma nodes; label anything unmeasured `provisional`. Follow the component state contract in Handoff §3.

## Tasks live in `prompts/`
Each `prompts/NN-<name>.md` is a complete, self-contained brief. `prompts/00-START.md` is the startup prompt that runs them in order. When a brief conflicts with the code's existing contract, follow the code and note the conflict in the PR body.

---

## Documentation standards (required)

### 1. Code comment format
Every new or changed section of code (function, component, handler, JSX block, shell step) gets a short docstring with three labels, one or two lines each:

- **Syntax:** what the language features do (e.g. what `?.` or `useStageTimer()` means)
- **Logic:** what the code does, step by step, and why
- **Connection:** where it's called from, which files or attributes it links to, and what breaks if it's removed

Comment every section, not every line. Keep code minimal and comments clear.

JS/TS example:
```js
/**
 * @summary Shows the round number on the buyer summary.
 * Syntax: round.get('name') reads the round's label set in onGameStart.
 * Logic: Hide it during the tutorial, since tutorial rounds aren't numbered.
 * Connection: Rendered by BuyerSummary.jsx; label comes from server/src/callbacks.js.
 */
```
- JSX: `{/* Syntax: ... Logic: ... Connection: ... */}`
- Python: docstring under the `def`
- Shell / YAML: `#` lines above the block
- Don't comment `treatments.yaml` (if present); the admin panel rewrites it and deletes comments.

### 2. Change log
Keep a `changes/` folder with two kinds of files.

`changes/CHANGES.md` — main log, brief. One section per prompt or task, newest at the bottom:
```
## <YYYY-MM-DD HH:MM> | <prompt file name>
One paragraph: what was asked, what changed, whether tests passed, commit hash.
Detail: [link to the detail file]
```

`changes/CHANGES_LOG_<prompt name>_<YYYY-MM-DD_HHMM>.md` — one per prompt, detailed. Sections:
- What was asked
- Files changed: one line each, what changed and why
- Logic: short bullets, plus any decisions made
- What worked / what didn't
- Tests run: each command and its result
- Notes: doubts, follow-ups

Rules:
- Written for humans to read: plain and short.
- Write both files after tests run, before pushing.
- Follow-up edits on the same prompt go in an `## Update <HH:MM>` section of that prompt's detail file, not a new file.
- Use America/New_York time.

### 3. Also keep
- `docs/backend.md` and `docs/data-review.md` current when routes, scripts or data change.
- The branch `README`/`Memory` convention from `CONTRIBUTING.md` for releases.

## UI/UX skills

Taste, a11y, bans, voice, and icon library for this project live in `.ux-profile.md`.
Run `setup-ui-ux-skills` again only to change those defaults.
Before UI or microcopy work, read `.ux-profile.md`, then the matching domain skill (page-patterns, viewports, forms, surfaces, loaders, empty-states, copy, motion).
Before creating a new page, read `page-patterns` and name the pattern. Do not write page markup until the pattern is named.
Layouts must pass `viewports` at 375px and 1280px.
Before finishing UI, run `ux-audit`.
