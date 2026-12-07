# README for Demo Day — 2026-12-07 02:45

## What was asked
Rewrite `README.md` so one page serves a Demo Day judge (top), a teammate who needs to run it (middle) and a coding agent (reference). Say what is true today for every feature. New screenshots from the `demo-day` build. Ved then set a 20-minute limit: no approval stop, 8 desktop and 2 phone shots in one pass, no GIF, Mermaid only, reuse old wording that is still true, skip the branch off `main`.

## Files changed
- `README.md`: rewritten. The old one (identical on `main`, `mvp2` and `demo-day`) described the November interface.
- `docs/images/readme/v4-*.png`: eleven new images (nine desktop, two phone). The November images stay in the folder for history; the README no longer links them.
- `scripts/capture-readme.mjs`: rewritten for the v4 screens; each shot is its own step, so a broken screen is reported, not hidden.
- `changes/CHANGES.md`, this file.

## Logic and decisions
- Status table first, checked on Dec 7: PR states from `gh pr list`; `AI_ENABLED = "false"` in `wrangler.toml`; the live site's `build-info.json` (built from `demo-day` @ `558e471`, API = the older hosted one); the Worker's `/api/ai/status` (1,220 listings, 1,220 summaries, `ai.enabled: false`).
- PR #34 (AI review) is an open draft, so the README calls it that, and the AI diagram is labelled as describing the PR.
- The manifest has 21 rows (18 public sources, 3 written by our scripts). The brief said 16; the README uses the count in the file.
- The listing screenshot is cropped above the "Owner of record" row, because that row prints a person's name from the tax record. The caption says so.
- Kept word for word from the old README where still true: the opening idea, the quick-start blocks, the "No API running?" note, the architecture paragraph, the credits.
- Ports 8787 and 4186 were in use by another session, so this session's API ran on 8797 and the preview on 4196 (scratch Vite config outside the repo). Nothing in the repo changed for that.

## What worked / what didn't
- The capture pass reported no problems on the first run.
- The two long pages were first saved full height and then cropped with a scratch script. The capture script now saves the same bands itself (`shootBand`); that new code passed `node --check` but was not re-run.
- Images were not compressed: no PNG optimiser is installed on this machine. Total 5.6 MB.
- The map shot is a zoomed-out view; the caption says so.

## Tests run
- `npx -y -p node@24 -c 'npm run build'`: passed.
- `node scripts/capture-readme.mjs http://127.0.0.1:4196/`: "no problems".
- Every relative link target in the README exists (shell check).
- `DEMO_BASE_URL=http://127.0.0.1:4196/ npx -y -p node@24 -c 'npm run verify'`: running when this was written; result in the PR.

## Notes
- Not done, listed as follow-ups in the PR: the same README on a branch off `main`, a GIF, Shortlist / Landlords / Decision screenshots, a street-level map shot, compression, checking the page in GitHub's dark mode by eye.
