# Contributing

Keep changes small, readable and easy for the next teammate to test. Agents also follow [CLAUDE.md](CLAUDE.md).

## Branches

| Branch | Role |
| --- | --- |
| `main` | Reviewed release. Changes arrive only through a reviewed integration PR from `demo-day`. |
| `demo-day` | Integration branch for current app work (since 2026-12-06, cut from `mvp2`). Branch from here. |
| `<type>/<short-kebab-name>` | One task. Opened as a PR into `demo-day`. |

```bash
git fetch origin
git checkout demo-day && git pull --ff-only
git checkout -b feat/compare-three-homes
```

**Branch names going forward** are `<type>/<short-kebab-name>`, where type is one of `feat/`, `fix/`, `docs/`, `chore/`, `test/` (and `refactor/` for no-behaviour-change work). Examples: `fix/walk-mode-escape`, `docs/readme-quick-start`.

**Legacy branches keep their names for history**: `astra`, `astra-*` (for example `astra-map-v2`), `MVP1-Final`, `mvp1Demo`, `dhruvDemo` and `mvp2`. Do not rename them; links in PRs and docs point at them. `MVP1-Final` is a frozen baseline: do not commit to it.

## Commits

Use [Conventional Commits](https://www.conventionalcommits.org/): `type(optional-scope): imperative summary`, then a short body saying why.

```text
fix(map): stop the wheel from zooming an unfocused map

Scrolling the page over the map trapped the scroll. The map now zooms only after a click.
```

Types: `feat`, `fix`, `docs`, `chore`, `test`, `refactor`, `ci`, `release`. Never rewrite shared history or force-push a shared branch.

## Pull requests

1. Open a **draft** PR into `demo-day` early. Fill in every section of the [PR template](.github/pull_request_template.md): type, summary, linked user story (US##) and acceptance criteria, Figma node, screenshots at 1440 and 390, data/provenance impact, tests run.
2. Run `npm run verify` locally (after `npx playwright install chromium` once). CI runs the same checks on every PR; link the run.
3. Mark the PR ready and request a review. [CODEOWNERS](.github/CODEOWNERS) requests the right person automatically: Siyu for `src/styles/` and `docs/design/`, Dhruv for `scripts/`, `docs/data-review.md` and `docs/inventory.md`, Ved for everything else.

### Review rule

**One teammate approval is required before merge**, plus green CI. Never approve your own work, and never mark someone else's review as done. CI does not replace a human review.

### Merge policy

| PR | Method | Why |
| --- | --- | --- |
| Small feature, fix, docs or chore PR into `demo-day` | **Squash** | One clean commit per task on the integration branch. |
| Integration PR (`demo-day` → `main`) or a PR that merges another branch | **Merge commit** | Keeps the original commits and their PR links. |

## Code

- Keep TypeScript types and clear names. Reuse existing components and data adapters; don't copy numbers between screens.
- Every new or changed section gets a short **Syntax / Logic / Connection** comment (format in [CLAUDE.md](CLAUDE.md)). Comment sections, not lines.
- Two spaces, LF, the existing Prettier setup (`npm run format`). Format only the files you change.
- Keep every existing route, URL, screen and API response field. Add, don't rename or remove.

### Naming

| What | Convention | Example |
| --- | --- | --- |
| React component files | `PascalCase.tsx`, matching the exported component | `CityMap.tsx`, `StatusLabel.tsx` |
| TypeScript modules (non-component) | `camelCase.ts` | `mapGame.ts`, `pilotAreas.ts` |
| Scripts | `kebab-case.mjs` | `download-footprints.mjs` |
| Docs | `kebab-case.md` | `data-review.md`, `inventory.md` |
| Functions and variables | `camelCase` | `sharedMapData` |
| Types and components | `PascalCase` | `MapData`, `NeighborhoodBackend` |

Known exceptions, kept on purpose rather than mass-renamed: `src/main.tsx` (the Vite entry point), `src/screens.tsx` and `src/evidenceScreens.tsx` (modules holding several screens); conventional uppercase root files (`README.md`, `CONTRIBUTING.md`, `CLAUDE.md`, `docs/RELEASES.md`); Siyu's design documents (`docs/design/NESTQ_*.md`); the `changes/CHANGES_LOG_*` names required by CLAUDE.md; and the legacy branch files (`READMEMVP1-Final.md`, `MemoryMVP1-Final.md` and similar).

## Data, evidence and privacy

- No invented data. Missing values are `null` with a status, never a guess.
- Every dataset has a manifest: source URL, license text (or "not specified"), retrieval timestamp, sha256. Keep the observation date separate from the ingestion date. See [docs/inventory.md](docs/inventory.md) and [docs/data-review.md](docs/data-review.md).
- No secrets, raw emails, interviews, private roommate answers or student addresses in Git. `VITE_*` values ship to every browser, so they are public. Copy `.env.example` to `.env` for local settings.
- A complaint is not a repair status, and an owner of record is not the responsible landlord. Keep real records separate from sample homes.

## Releases

Only an agreed release publishes the demo, and only Ved does it. CI and Pages publication are separate steps: `npm run deploy:pages` from an authorized branch after `npm run verify`, then `npm run check:pages -- <public URL>`. Release history is in [docs/RELEASES.md](docs/RELEASES.md).
