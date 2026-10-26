# Contributing
Keep changes small, readable and easy for the next teammate to test.

## Pick the correct base
- Current app: branch from `MVP1-Final`.
- Starter/shared repository docs: branch from `main`.
- Do not merge the entire demo into main as part of a docs-only PR.

```bash
git fetch origin
git switch MVP1-Final
git pull --ff-only
git switch -c fix/short-description
```

Use `feat/`, `fix/`, `docs/`, `test/` or `chore/` for new branches. Existing branch names are retained to preserve links/history.

## Before a PR
1. State the user story, owner and observable acceptance criteria in an issue or PR.
2. Reuse existing components/data adapters; avoid copying numbers between screens.
3. Keep TypeScript types and clear names. Add short **Syntax / Logic / Connection** comments where they teach a non-obvious section; don't narrate every line.
4. On MVP1-Final run `npm run verify` after installing Chromium. On main run `npm run verify` for the reviewed baseline.
5. Attach screenshots for visual changes and link the exact Figma frame. State which checks ran and which did not.
6. Ask a teammate/mentor to review. Resolve feedback and keep approval evidence in GitHub before merge.

CI does not replace human review. Never mark someone else's review as complete or approve your own work as a teammate.

## Naming and formatting
- React components/types: `PascalCase`; functions/variables: `camelCase`.
- Scripts and source snapshots: descriptive `kebab-case`; component filenames match their exported component.
- Keep existing branch-specific README/Memory names for continuity.
- Use two spaces, LF and the existing formatter; format changed files.
- Commits: `feat: ...`, `fix: ...`, `docs: ...`, `test: ...`, `chore: ...`. Say what changed; do not rewrite shared history.

## Evidence and privacy
No secrets, raw emails/interviews, private roommate answers or student addresses in Git. Public frontend assets and VITE_ values are visible to users. Keep mock listings separate from real records. Data PRs include source URL, capture date, dedup/aggregation checks and unresolved address/unit matches. Do not equate a complaint with an unresolved repair or rank owners from raw counts.

## Releases
Only an agreed release should publish the demo. Source CI and public Pages publication are separate. Follow the README's build-only publisher and verify the published path. Record changes, reasons, tests and limits in the current branch Memory file. Keep research/chat handoffs in Drive.
