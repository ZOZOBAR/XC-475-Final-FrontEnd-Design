<!--
Syntax: GitHub pre-fills every new PR body with this Markdown; HTML comments like this one are hidden.
Logic: each section answers one reviewer question, in the order a reviewer reads.
Connection: CONTRIBUTING.md → "Pull requests" explains each section; CI (.github/workflows/ci.yml) supplies the check results linked under "Tests run".
-->

## Type
<!-- Tick one. It should match the branch prefix and the PR title (Conventional Commits). -->
- [ ] feat — new user-visible behaviour
- [ ] fix — bug fix
- [ ] docs — documentation only
- [ ] chore — tooling, CI, config, dependencies
- [ ] test — tests only
- [ ] refactor — no behaviour change

## Summary
<!-- What changed and why, before → after, in 2–5 sentences. -->

## Linked user story and acceptance criteria
<!-- e.g. US06 Neighborhoods. Copy the criteria and tick the ones this PR meets. -->
User story: US__ —

- [ ] Acceptance criterion:
- [ ] Missing-data / edge case:

## Design reference
<!-- Exact Figma node, e.g. Dashboard V2.1 `481:159`. Write "N/A — non-visual" if none. -->

## Screenshots
<!-- Required for UI changes: one at 1440 px and one at 390 px. -->
| 1440 | 390 |
| --- | --- |
|  |  |

## Data / provenance impact
<!-- New or changed source? Give URL, license, retrieval date, manifest + sha256, and what stays unknown. Write "None" if no data changed. -->

## Tests run
<!-- Real commands and results, not assumptions. Link the CI run. -->
- [ ] `npm run verify` (backend tests, lint, build, Playwright 1440/390, axe) — result:
- [ ] Other:

## Checklist
- [ ] Branch is `<type>/<short-kebab-name>` and targets the right base (`mvp2` for app work)
- [ ] Commits follow Conventional Commits
- [ ] New or changed code has Syntax / Logic / Connection comments
- [ ] `changes/CHANGES.md` and a detail file updated (agent-run tasks)
- [ ] No secrets, raw emails, interviews or student addresses
- [ ] Existing routes, URLs, screens and response fields kept
- [ ] One teammate review requested; I will not merge before an approval
