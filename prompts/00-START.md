# 00 — Startup prompt

Paste the block below as the first message in a Claude Code CLI session opened at the repo root with bypass permissions.

---

Read `CLAUDE.md`, then `CONTRIBUTING.md`, then `docs/backend.md`. Confirm you are on a clean checkout of `astra` (`git status`, `git fetch origin && git switch astra && git pull --ff-only`). Install deps with `npm ci` and `npx playwright install chromium`. Run `npm run verify` once on untouched `astra` and record the baseline result in `changes/CHANGES.md` under a section titled `baseline`.

Then run the task briefs in `prompts/` in this order, each on its own branch and draft PR against `astra`, following every rule in `CLAUDE.md` (Syntax / Logic / Connection comments on every changed section; `changes/CHANGES.md` entry plus a `changes/CHANGES_LOG_<prompt>_<timestamp>.md` detail file written after tests and before each push):

1. `prompts/01-backend-evaluation-api.md` → branch `astra-evaluation-api`
2. `prompts/02-isometric-map-build.md` → branch `astra-map-v2`, branched from `astra` (not from #1)
3. `prompts/03-frontend-v21-restyle.md` → branch `astra-v21-restyle`, branched from `astra-evaluation-api` so it has the `status` fields. Before starting it, check that `docs/design/NESTQ_DESIGN_SYSTEM_V1.md` exists; if not, stop and ask for it.

Between briefs: return to a clean `astra`, run `git status` to confirm nothing is left behind, and start the next branch. If a brief's download step fails because a site is unreachable, write the script, the GitHub Actions workflow and a fixture-based test, mark that source `coming_later` in the API, record it in the change log, and continue.

Do not merge any PR, do not run `npm run deploy:pages`, do not change `main` or `MVP1-Final`, do not send email. When all three PRs are open, print their URLs, the three `changes/` detail file names, and a one-paragraph summary of what still needs a human (data licenses to confirm, Siyu's sprites and review, phone check, Fenway before/after counts).
