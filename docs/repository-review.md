# Repository review — October 26, 2026

Reviewed `main` at `4e9e4ef` and `MVP1-Final` at `8480893`, then made the changes below. This is an evidence-based checklist, not a promised grade.

## Rubric results

| Area | Findings and changes |
| --- | --- |
| README · 10 | Replaced contradictory “no scaffold” text and placeholder clone URL. Added exact current-app setup, usage walkthrough, all existing branch purposes/contributors, current stack, source limitations, three Figma exports and two real app screenshots. Archived the previous architecture proposal. |
| Clone/run · 10 | Cloned MVP1-Final from GitHub into a new directory and installed from the updated lockfile. No secrets needed. Fresh main checkout also installs/builds. Added Node engines, .nvmrc and one verify command. |
| Code · 20 | Reviewed state/routing, screen/data boundaries, map controls, shared evidence/review components, import and publish scripts. Fixed inconsistent Brighton options/parsing through one shared area list. Added an explicit accessible area label, JSON import attributes for direct Node tests and pure-data regressions. Preserved existing reusable components and Syntax/Logic/Connection comments. |
| PRs · 20 | Added PR template and contribution guide covering user story, acceptance criteria, design, tests and human review. Expanded current app PR specification/evidence. Existing PRs #1/#2 are merged and #3/#4 open; GitHub returned no submitted reviews on #1/#2/#4. That historical gap cannot be repaired with a fabricated approval. |
| Conventions · 10 | Added EditorConfig, LF rules, descriptive future branch/commit conventions and stronger ignores. Updated CI to test app PRs against MVP1-Final/main, run the production build and retain HTML reports/traces. Existing manual compiled-assets publication stays separate. |

## Checks actually run

Environment: macOS, Node 24.22.1, npm 10.8.2. Clean installs use `npm ci`; no existing node_modules copied.

- Main starter: fresh dependency installation, lint and production build passed.
- Current app: fresh remote clone + updated review files, lint and production build passed.
- Playwright: **36 passed** against the local production build: 28 desktop/mobile browser checks plus four pure-data cases run in both configured projects.
- New checks cover Brighton extraction/empty-result recovery, numeric/area filters, equal graph totals and unknown geographic coverage.
- Browser coverage includes the full renter journey, download, roommate opt-in, map controls, public-record filters/inspector, graph interactions, fonts, images and all eight routes at 1440px/390px.
- Compatible lockfile updates: Vite 8.3.2 → 8.3.5 and transitive Zod 4.6.5 → 4.6.7, with related build-tool patches. **npm audit: zero reported vulnerabilities** after updates, on both installs. No runtime dependency added.
- Reviewed README images and relative links; `git diff --check` passed. Secret/dependency/build folders remain ignored.
- Headless Chrome required the local execution permission; the initial sandbox browser failure was environmental, not recorded as a passing test.
- The first new test exposed an ambiguous area label; added the explicit accessible name, then reran the full suite successfully.

## PR acceptance criteria

- [x] Exact current-app clone/run/check instructions, without credentials.
- [x] MVP1-Final marked current; all remote branch purposes and contributors explained.
- [x] Design mockups separated from actual app screenshots, with source links.
- [x] App regression checks and useful CI failure artifacts.
- [x] User story / criteria / design / test / human review fields in PR guidance.
- [ ] Teammate/mentor reviews the new changes before merge.

## Remaining team actions

1. Review the current app PR and the repository-readiness PR. Put real approval/comments in GitHub before merging.
2. Give graders access to the private source repository and point them to MVP1-Final for the complete demo. A default-main clone currently shows the starter.
3. Add actual future story acceptance/owner evidence as features ship. Do not close production stories based only on demo checks.
4. Production auth, database, live listings/AI/routing and data-match validation remain separate work. The BPV category dictionary still needs source validation; software checks do not establish every source record's accuracy.

Source pushes run CI but do not publish Pages. No main merge or live-site deployment was performed for this repository review. Data snapshots remain dated October 13/14.

Reference: [supplied Hada example](https://github.com/Project-Hada/Hada-App-Client), used for demo-first README organization only. Its code, images and branding were not copied.
