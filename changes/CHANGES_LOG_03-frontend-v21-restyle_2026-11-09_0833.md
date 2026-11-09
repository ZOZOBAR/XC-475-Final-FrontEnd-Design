# Change log — 03-frontend-v21-restyle — 2026-11-09 08:33 (America/New_York)

Branch: `astra-v21-restyle` from `astra-evaluation-api` @ c320e22 (so the status fields are available). Draft PR against `astra`.

## What was asked
Restyle the existing screens to Siyu's Dashboard V2.1 (warm neumorphism, brown/cream palette, DM Sans + IBM Plex Sans) without changing data behaviour: a token layer, shared primitives, the six screens in order, Playwright + accessibility checks, a visual-smoke spec, docs and a draft PR. Hard rules: presentation only; accuracy and accessibility beat visuals; no neighborhood palettes; no new styling library; coral never means "bad" alone; sources never hover-only; scripted reviews marked "Scripted"; Implemented / Designed / Planned kept distinct.

## Files changed
- `src/styles/tokens.css` (new) — the 13 colour tokens and 2 font tokens verbatim; provisional `--shadow-raised/-hover/-pressed/-inset`, `--radius-card/-control/-pill`, 8 px spacing scale, each marked "provisional until measured in Figma"; derived accessible inks (`--color-interactive-ink`, `--color-brand-ink`, `--color-text-muted-on-soft`, `--color-interactive-on-soft`); legacy aliases kept as a safety net only.
- `src/index.css`, `src/main.tsx`, `public/fonts/ibm-plex-sans.ttf` + `LICENSE-IBMPlexSans.txt` — IBM Plex Sans (variable, OFL) as the body face; tokens imported first.
- `src/App.css`, `src/feedback.css`, `src/components/NeighborhoodForYou.css`, `src/components/GeographyMap.css` — ~290 hard-coded colours replaced by tokens; per-area palette overrides removed; primitives block (nav pill, raised cards, recessed wells, chips, CTA states, inputs, alert/empty/loading); brand-soft surfaces scope darker text tokens for contrast.
- `src/components/LandlordPlot.tsx` — chart colours via `var(--color-data)` / `--color-attention`; canvas `role="group"` (axe: focusable children inside `role="img"`).
- `src/screens.tsx` — readiness bar `role="img"` (axe); EXAMPLE tag on sample cards; Compare facts with explicit StatusLabel for missing fields and a Bathrooms row; Shortlist state pills; headings/buttons in the display face.
- `src/components/NeighborhoodBackend.tsx` (rewritten), `src/components/Dashboard.css` (new), `src/data/api.ts` (Evaluation types), `src/evidenceScreens.tsx` (dashboard first) — Dashboard V2.1 Default + Expanded on `/api/neighborhoods/:id/evaluation`.
- `src/LandlordLab.tsx` — four-step evidence flow strip.
- `tests/visual-smoke.spec.ts` (new), `tests/__screenshots__/*.png` (16), `docs/images/v21-restyle/{before,after}/` — screenshots and axe scan; `tests/demo.spec.ts` (palette assertion), `tests/backend-journey.spec.ts` (opens "View details & sources" before the filters).
- `package.json`, `package-lock.json` — `@axe-core/playwright` (dev).
- `README.md` — token layer note.

## Logic and decisions
- **No neighborhood palettes.** Removing the per-area `--paper`/accent overrides changed a visible behaviour the old spec asserted (four shell colours); the spec now asserts one canvas colour and that `data-area-theme` still follows the selection. This follows the design doc's explicit "not approved".
- **Contrast.** Muted text (#686868) is 3.8:1 and link ink (#3F5F99) 4.3:1 on brand-soft (#E5D1C4); those surfaces re-point the two text tokens to darker inks (text token adjusted, not the surface). Footer text size raised from 11 to 12 px with the muted token (pre-existing 4.4:1 failure).
- **CSS variable scoping.** Legacy aliases like `--muted: var(--color-text-muted)` resolve once at `:root`, so scoped overrides never reached them; every stylesheet now reads the V1 names directly.
- **Dashboard.** One evaluation call feeds the three cards, the Belief review and the detailed section; filters, charts, comparison and the record explorer keep their previous behaviour but live inside the same-page expansion (button + `aria-expanded`, not `<details>`, which four specs forbid on every route). Brookline shows "Data unavailable" everywhere; the MAPC sample shows "Not verified" because each bedroom bucket has ≤ 4 rows.
- **Map on this branch** is the Leaflet GeographyMap; the 2.5D city map is PR #11 and will replace it when both land.
- **Axe.** Added `@axe-core/playwright` as a dev dependency (the brief allows "Axe or Playwright accessibility scan"; it is a test tool, not a styling library). Serious/critical fail the run; minor/moderate are logged. All 8 screens pass at both widths.
- **Not changed:** API calls, filters, counts, routes, data adapters, scripted-review wording ("Scripted · not live AI" kept), photo credits.

## Per-page acceptance checklist (design doc §08), ticked honestly
| page | preserves function & truthful data | V2.1 palette/type/depth | own hierarchy, not a Dashboard copy | sources/dates/caveats exposed | keyboard, responsive, contrast, feedback | no fake features/scores |
|---|---|---|---|---|---|---|
| Neighborhoods (Dashboard) | ✅ | ✅ | ✅ (is the Dashboard) | ✅ | ✅ axe clean at 1440/390 | ✅ |
| Explore | ✅ | ✅ | ✅ EXAMPLE tags, raised well, recessed map | ✅ | ✅ | ✅ |
| Compare | ✅ | ✅ | ✅ aligned rows, explicit missing fields | ✅ | ✅ | ✅ no forced winner |
| Landlords | ✅ | ✅ | ✅ entity → records → source → questions strip | ✅ | ✅ | ✅ no reputation score |
| Shortlist | ✅ | ✅ | ✅ saved/empty states | ✅ | ✅ | ✅ "this browser only" |
| Landing / Property / Decision | ✅ | ✅ tokens + primitives only | ✅ layouts unchanged | ✅ | ✅ | ✅ |
Not ticked anywhere: exact Figma-measured spacing, shadows and type scale (provisional values), and Siyu's review.

## What worked / what didn't
- Worked: the alias remap re-themed most of the app in one step; axe caught the brand-soft contrast gap the brief predicted.
- Didn't, then fixed: the first scoped contrast override had no effect because aliases resolve at `:root`; the dashboard initially imported a map component that only exists on the map branch.
- Interruption: the laptop went off mid-run after the Step 1/2 edits were on disk; work resumed from the working tree, nothing was redone.

## Tests run
- `npm run lint` — clean. `npx tsc -b` — ok.
- `npx playwright test tests/visual-smoke.spec.ts --project=desktop` — 8 passed (16 screenshots, axe clean).
- `npm run verify` — exit 0 at 08:33: 22 backend tests, lint, build, 58 Playwright runs passed (8 mobile smoke runs skipped by design).

## Notes and follow-ups
- Siyu's review of the material values; replace provisional shadows/radii/spacing with Figma-measured tokens.
- Sprites/icons from Siyu; a real-device phone check.
- When PR #11 lands, point the dashboard's map at `NeighborhoodMap`.
- Brief 03 asked for an EXAMPLE tag; listing records intentionally do not get it.

## Update 10:40 — release check before publishing the merged site

Ved asked to merge the three PRs and republish the Pages demo. While checking the built site against the public API, two small gaps showed up and were fixed on branch `astra-release-check`:

- `src/components/NeighborhoodBackend.tsx`: when the evaluation request fails (service down, or the published Worker not yet serving `/api/neighborhoods/:id/evaluation`), the three At-a-glance cards and the Belief review status row now show "Data unavailable" instead of staying on "Loading…". The alert with "Retry evidence" is unchanged. While a request is in flight the cards still say "Loading…".
- `scripts/check-pages.mjs`: the post-publish check waited for Leaflet tiles only; it now also accepts the MapLibre canvas, which is the default map since the city-map release.

Tests: `npm run verify` exit 0 (backend tests, lint, build, 70 Playwright runs, 8 mobile smoke skipped by design).

Open item: the public API Worker on ChatGPT Sites was deployed from the Codex environment and cannot be redeployed from this laptop. Until it is rebuilt from current `astra` (`node scripts/build-api-worker.mjs <dir>` and the documented Sites archive layout), the published Neighborhoods page shows "Data unavailable" cards and the retry alert; Explore, Property, Compare and the maps keep working because they use routes the live Worker already serves.
