# Retroactive PR record: mvp2 map game layer (commits 0b59617..15db42f)

**Why this file exists.** These ten commits went straight onto `mvp2` (pushed from `astra-map-game`) for the November 9 Pages release, without a pull request or review. This file is the spec a reviewer would have seen. It is written after the fact from the brief, the change log and a fresh test run, and it changes no code. It is referenced from the readiness PR (`chore/repo-review-readiness` → `mvp2`) and the integration PR (`mvp2` → `main`), where a teammate can review this work.

| | |
| --- | --- |
| **Type** | feat (plus test, docs, chore) |
| **Base / head** | `astra` @ `99b4ac6` (after PR #14) → `mvp2` @ `15db42f` |
| **Brief** | [prompts/04-map-game-layer.md](../../prompts/04-map-game-layer.md) |
| **Change log** | [changes/CHANGES_LOG_04-map-game-layer_2026-11-09_1604.md](../../changes/CHANGES_LOG_04-map-game-layer_2026-11-09_1604.md) |
| **Size** | 93 files, +6,339 / −558 lines |
| **Author** | Ved (with Claude Code) |
| **Review** | none at the time; requested now through the PRs above |

## Commits

| Commit | Message |
| --- | --- |
| `0b59617` | feat: map game-layer helpers, minimap, live city feeds and shared motion class |
| `8fef83c` | feat: map usability fixes, game navigation layer, HUD numbers and live city on CityMap |
| `e92b767` | feat: real building heights and OSM grocery/cafe points in the footprints refresh |
| `bdf79ac` | feat: component state contract, listing facts and exploration progress |
| `c05b899` | test: map game layer, live city (mocked feeds) and component state contract specs |
| `3b7ecf4` | docs: heights, amenities and live-layer provenance; measured Figma tokens and pending list |
| `48940ef` | docs: implementation matrix, change log for brief 04 and refreshed smoke screenshots |
| `4836023` | chore: authorize mvp2 as a Pages release branch with the same checks as astra |
| `77b95e6` | docs: record the mvp2 branch and its Pages release |
| `15db42f` | docs: make mvp2 the base branch in CLAUDE.md |

## User stories served

The story IDs are the team backlog's; their full text is not stored in this repository.

- **US06 Neighborhoods**: compare pilot areas on dated evidence. Served by HUD numbers on the map (C15), the building panel (B10), real heights (A4), sub-area pills (B11) and the state contract on the Neighborhoods dashboard (filters, disclosure, "Data unavailable").
- **US03 Shortlist**: save homes and come back to them. Served by the save states with rollback, the "this browser only" label (G27) and the exploration chip (C17).
- **US09 Compare**: compare two homes side by side. Served by the `aria-pressed` compare toggle, the count and the CTA derived from one selection (G27).
- **Map exploration** (no story ID): scroll and zoom fixes, clustering, walk mode, minimap, compass, pin jumping, time of day and the live city layer (A, B, F).

## Acceptance criteria and results

Results are from `npm run verify` on `chore/repo-review-readiness` (which contains these commits unchanged), November 9, 2026, Node 24.22.2: every listed test passed at both 1440 and 390 unless noted. **Pass** means a named Playwright test asserts the behaviour. **Untested** means it is built but no test asserts it. **Not done** means it was not built.

### A. Live-site usability fixes

| # | Criterion | Result | Evidence |
| --- | --- | --- | --- |
| A1 | Wheel over an unfocused map scrolls the page; focused map zooms; hint shown | Pass | `map-game` › page scrolls when the wheel is over an unfocused map |
| A2 | One warm style at every zoom | Untested (visual) | No console errors while styling (`city-map` › renders pins…); needs Siyu's eye |
| A3 | Pins cluster below z16 with "n homes · from $x"; click zooms | Pass | `map-game` › listing pins cluster at overview… |
| A4 | Real heights with source; footer states the default share | Pass | `map-game` › building heights vary… (labelled City of Boston roofprints, not LiDAR) |
| A5 | Walk starts on a named street near a listing; holding Forward moves ≥ 20 m | Pass | `map-game` › walk mode starts on a named street…; `walk-mode` › enters, steps, turns and exits |
| A6 | Header collapses to a pill at street level; legend behind "?" | Pass | `map-game` › header collapses to a pill… |

### B. Game navigation layer

| # | Criterion | Result | Evidence |
| --- | --- | --- | --- |
| B7 | Minimap renders; click jumps | Pass | `map-game` › minimap renders and a click moves the map |
| B8 | Compass shows straight-line km and "routed time: not connected"; follows the picker | Pass | same test |
| B9 | Number keys and ‹ › select pins in ascending price | Pass | `map-game` › number keys and the arrow buttons cycle pins. Camera orbit not asserted. |
| B10 | Building panel: height source, listings within 30 m, record status, nearest T | Pass | `map-game` › building panel shows height source and status labels |
| B11 | Sub-area pills drop to street level | Pass (click) | `walk-mode` uses "Drop to street level at …"; character text not written (no reviewed source) |
| B12 | Landmark sprites | Untested | Placeholder outlines; Siyu's art pending |
| B13 | Time-of-day toggle persists | Pass | `map-game` › time-of-day toggle changes the palette and persists |
| B14 | Commute line | Untested | Built; no test |

### C. HUD numbers

| # | Criterion | Result | Evidence |
| --- | --- | --- | --- |
| C15 | Numbers from the evaluation endpoint with keyboard-reachable as-of notes and the fixed caveat | Pass | `map-game` › HUD numbers come from the evaluation endpoint |
| C16 | Listing cards: nearest T, destination km, days since observed, building badge, Street View link | Pass | `map-game` › listing cards show nearest T… |
| C17 | Exploration progress chip | Pass | `map-game` › exploration chip counts visited pilot areas… |

### F. Live city layer

| # | Criterion | Result | Evidence |
| --- | --- | --- | --- |
| F18 | NWS weather → preset (snow, fog, windy); particles ≤ 400; none under reduced motion | Pass | three `live-city` weather tests (mocked NWS) |
| F19 | Computed sun; manual override | Pass | `live-city` › with live feeds off the strip … still shows computed sun times |
| F20 | MBTA vehicle dots, alerts and attribution | Pass | `live-city` › MBTA vehicles render as dots from a mocked payload |
| F21 | Bike-share docks | Pass | `live-city` › a failed feed… asserts "7 at Test Dock at Kenmore" from a mocked GBFS feed |
| F22 | Records pulse off by default, dated, with caveat | Pass | `live-city` › recent records pulse is off by default… |
| F23 | Live strip degrades per item ("feed unavailable") | Pass | `live-city` › a failed feed shows 'feed unavailable' for that item only |
| F24 | Browser-only live calls, documented in data-review | Pass (docs) | `docs/data-review.md` → Live layers; no CSP exists |
| D | Pause when hidden, exponential backoff, frame-rate guard | Untested | In code, no dedicated test |

### G. Design System V2 and the component state contract

| # | Criterion | Result | Evidence |
| --- | --- | --- | --- |
| G25 | Explore reference node `494:159` | Not done as written | Node does not exist in Figma; `491:243` measured. Siyu to confirm. |
| G26 | Measured tokens, unmeasured values labelled provisional | Pass (docs) | `src/styles/tokens.measured.css` (not imported), `docs/design/TOKENS_PENDING.md` |
| G27 | Nav, buttons, compare, save, toggle, search, filters, disclosure, async | Pass | all eleven `state-contract` tests |
| G28 | Shared `.nestq-interactive` motion class with reduced-motion override | Pass | `state-contract` › shared motion class… |
| G29 | Map chrome materials | Untested (visual) | Provisional shadows; needs design review |
| G30 | Cross-page QA screenshots | Partial | `tests/__screenshots__/` at both widths; Figma exports not embedded |
| G31 | Implementation matrix | Pass (docs) | [docs/design/IMPLEMENTATION_MATRIX.md](../design/IMPLEMENTATION_MATRIX.md) |
| G32 | Handoff §8 open questions answered from code | Pass (docs) | change log → Notes |

## Design references

Dashboard V2.1 `481:159` / `481:242`; Explore V1.1 `491:243` (briefs say `494:159`); interaction boards `531:159`, `544:183`, `539:171`, `542:183`. No Figma frame exists for the map itself; the map vision mockups in `docs/design/map-vision-*.png` were the reference.

## Screenshots

Before/after at 1440 and 390 for Fenway and Allston (overview, street, walk) are in [docs/images/map-game/](../images/map-game/). For example:

| Before | After |
| --- | --- |
| ![Fenway street level before](../images/map-game/before/fenway-street-1440.png) | ![Fenway street level after](../images/map-game/after/fenway-street-1440.png) |

## Tests run

- At the time (change log, 16:03): `npm run verify` exit 0: 22 backend, lint clean, build ok, Playwright 132 passed, 8 skipped by design.
- Re-run for this record: see "Tests run" in the readiness PR body (same commits plus docs/CI changes; no app code changed).
- Bundle: JS + CSS gzip +22.0 KB (limit 150 KB).

## Known gaps

- The hosted Cloudflare Worker still returns 404 for `/api/neighborhoods/:id/evaluation`; the bundled snapshot answers instead, after one console error.
- Routed commute times are not connected (straight-line km only).
- Sub-area character text, Siyu's final sprites and a real-phone feel check are pending.
- Pause-when-hidden, backoff, commute line, camera orbit and the frame-rate guard have no dedicated test.
- Team decisions open: compare min/max (`COMPARE_SLOTS = 2` records today's behaviour), card click target, save rollback, roommate toggle, records pulse, "bike-share" wording, nav colours, the Explore node id.
