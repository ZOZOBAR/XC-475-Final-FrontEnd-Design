# PRD — NestQ Living Map

**Owner:** Ved · **Status:** Draft for team review · **Date:** 2026-11-09
**Implements:** `prompts/04-map-game-layer.md` · **Depends on:** Worker redeploy of the Nov 9 snapshot (evaluation endpoint live)
**Design authority:** Siyu — Design System V2 and MVP2 Design-to-Development Handoff V2 (both 2026-11-08); Dashboard V2.1 `481:159`/`481:242` and Explore V1.1 `494:159` approved · **Map vision:** Dhruv (Nov 8 mockups) · **Data:** Dhruv's source plan + `docs/mvp2-plan.md`

## 1. Problem

Students choosing a Boston neighborhood today use Zillow-style lists and a flat map. They can see where a listing is, but not what living there is like: how far the T really is, what the block feels like, whether it's the kind of place that floods with game-day crowds or sits quiet by the Fens, what it's like to walk home in January. The current NestQ map (shipped Nov 9) renders real buildings in 2.5D but behaves like a GIS tool: the page scroll fights the map, the overview level looks like a stock basemap, pins pile up, every building is the same height, and walk mode drops you into an alley between blank walls.

## 2. Goal

Make the map the place where a student *explores* a neighborhood the way they'd explore a game world — and make it reflect Boston as it is right now. Every number shown is sourced and dated; nothing is invented. The map stays a decision aid (neighborhood first, home second), not a toy.

**Success looks like:** a first-time user, on a phone, lands on Fenway, understands within 30 seconds where the homes, the T, the park and their campus are, drops to street level, walks one block, taps a building, sees what the records say and don't say, and saves a home — without reading instructions.

## 3. Non-goals

- Photorealistic 3D, textures, or first-person "Street View" quality. The look is deliberately low-poly and warm. The real street is one click away via Google Street View.
- Routed travel times (still "not connected" until OTP2/Valhalla exists).
- Any safety score, landlord score, or neighborhood ranking.
- Accounts, server-side state, or storing live feeds in our snapshot.
- Copying code or assets from Instant San Francisco (no license).

## 4. Users and jobs

| User | Job the map must do |
|---|---|
| First-time renter, new to Boston | "Show me where I'd live relative to campus and the T, and what the area is like." |
| International student, planning remotely | "Let me walk the block before I fly in; tell me what to ask on the tour." |
| Returning student comparing two areas | "Let me flip between Allston and Fenway and feel the difference, with numbers." |
| Siyu / Dhruv (team) | "Give me a surface I can style and a layer I can feed data into without touching the engine." |

## 5. Experience (what ships)

### 5.1 Fixes to the current map (release blockers)
- Page scroll never zooms the map unless it's focused (or Ctrl/⌘). Touch uses cooperative gestures.
- One warm style at every zoom; no stock basemap showing through.
- Pins cluster at overview with counts; readable, collision-free at street level.
- Real building heights (LiDAR → OSM levels → default), with the source stated.
- Walk mode starts on a named street with homes nearby; continuous motion; direction chips say what's each way.
- Header card collapses to a pill at street level and in walk mode.

### 5.2 Game-like navigation
- Minimap with viewport box, pins, and walker position.
- Compass to the student's chosen destination (BU, NEU, Longwood, Downtown…) with straight-line km.
- Number keys / ‹ › jump between homes by price; selected pin pulses; camera orbits to frame the building.
- Tap a building → panel with height source, nearby listings, building record status, nearest T.
- Sub-area pills (West Fens, Kenmore…) that light up and drop you to street level. Labeled informal.
- Landmark sprites (ballpark, T roundels, campus, parks, grocery/café clusters). Placeholders now; Siyu's art later.
- Commute line pin → destination with km and "routed time coming later".
- Exploration progress chip: neighborhoods explored, homes saved, compared.

### 5.3 HUD numbers (all with status + asOf)
- Per neighborhood: homes in budget / total, median rent per beds vs HUD SAFMR, T stops, km to destination, public records last 12 months (with the "reports ≠ safety" caveat).
- Per listing: rent, beds, nearest T + km, km to destination, days since observed, building badge, "See the street".

### 5.4 Live city layer
- **Weather:** NWS observation for Boston → preset `clear | cloudy | rain | snow | fog` (+ `windy`), rendered as sky/canvas tint, overcast shading, light rain/snow particles, horizon fog in walk mode, wet streets. Source and time shown.
- **Sun:** sunrise/sunset computed for today → automatic day/dusk/night palette; night adds window dots and street-light pools. Manual override kept.
- **Transit:** MBTA vehicles on the Green/Red/Orange/Blue lines moving on the map; alerts for stops in view; next arrivals at the nearest stop.
- **Bikes:** Bluebikes dock markers with bikes available.
- **Records pulse (off by default):** last-30-day public records as fading rings on buildings at street level, labeled with asOf and caveat.
- Each live item degrades independently: "feed unavailable" for that item, everything else keeps working.

## 5.5 Design conformance (Design System V2 + Handoff V2)
- Explore V1.1 `494:159` is the cross-page visual reference; Dashboard V2.1 is the token source; V1.0 is history.
- Tokens are **measured from Figma nodes**, not guessed; unmeasured values stay labeled provisional and are listed in `docs/design/TOKENS_PENDING.md`.
- Component state contract enforced and tested: nav `aria-current` persists on hover; pressed is transient; Selected ≠ Confirmed; save never coral; compare via `aria-pressed` with a single source of truth; roommate toggle OFF/future; search distinguishes no-matches from unavailable; disclosure keeps caveats visible.
- One motion vocabulary (provisional `.nestq-interactive`) shared by page components and map controls; reduced-motion honored.
- Map chrome (pill, minimap, compass, chips, HUD) uses the same raised/recessed/flat materials and light direction; the map canvas is a recessed region.
- Every deliverable tagged Draft / Visual Direction Approved / Implementation Verified in `docs/design/IMPLEMENTATION_MATRIX.md`.

## 6. Data and licensing

| Layer | Source | Terms | Join |
|---|---|---|---|
| Buildings, heights | MassGIS Building Structures; LiDAR heights; OSM `building:levels` | Open / ODbL | polygon, pilot areas |
| Streets, parks, water | OpenFreeMap vector tiles (or Boston PMTiles) | OSM ODbL; OpenFreeMap "as-is" | — |
| Amenities | OSM Overpass → nightly mirror | ODbL attribution | lat/lon |
| Weather | NWS `api.weather.gov` (primary), Open-Meteo (fallback) | US public domain; CC BY 4.0 | Boston point / KBOS |
| Sun | computed | — | date, lat/lon |
| Transit live | MBTA V3 API vehicles, alerts, predictions | MassDOT Developers License: attribution, no logos | stop id |
| Bikes | Bluebikes GBFS | Bluebikes data license (read and record) | station id |
| Listings, evidence, records | NestQ API (`/evaluation`, `/listings`, `/reports`) | our snapshot, dated | neighborhood id |
| Benchmarks | HUD FY2027 SAFMR | public domain | ZIP → area |

All live calls are browser → public API, no secrets. Nothing live is persisted server-side. Instant San Francisco is a design reference only.

## 7. Constraints

- Design: Siyu's tokens and empty-state vocabulary; coral never means "bad"; no neighborhood-specific palettes; caveats never hover-only.
- Data: `null` + status, never a guess; observation vs ingestion dates separate.
- Performance: bundle growth < 150 KB gz; < 1 live request/s per tab; polls pause when hidden; 30 fps guard drops to a simplified view.
- Accessibility: every control keyboard-reachable with visible focus; reduced-motion disables particles and animations; status text, not color, carries meaning.
- Process: branch `astra-map-game`, draft PR, `npm run verify` green, `changes/` log, no deploy from the agent.

## 8. Metrics (how we'll know)

Instrumentation is not built yet; these are the questions for the renter test sessions the team still owes:
- Time to first "I get it" on Fenway (target < 30 s, phone).
- % of testers who reach street level and walk at least one block unprompted.
- % who tap a building and correctly describe what "not verified" means afterward.
- Homes saved per session; compare opened per session.
- Zero reports of "the map stole my scroll".

## 9. Milestones

| When | What | Owner |
|---|---|---|
| Now | Worker redeploy; evaluation endpoint live | Ved |
| Session 04 (one Claude Code run) | Sections A–G of prompt 04; draft PR with screenshots and implementation matrix | Ved (agent) |
| +1–2 days | Visual review vs V2.1 and Explore V1.1; approve measured tokens; sprite handoff list | Siyu |
| +1–2 days | Pin accuracy, heights sanity, ZIP crosswalk check | Dhruv |
| Before MVP2 demo | Phone test on two devices; release per `docs/backend.md` | Ved + team |
| Later | Routed commutes (OTP2), Siyu's final sprites, MAPC terms → more listings | — |

## 10. Risks

- **WebGL on low-end phones.** Mitigation: fps guard, simplified view, reduced-motion.
- **Live feeds flake or rate-limit.** Mitigation: per-item degradation, caching, backoff, keyless limits respected.
- **Visual drift from V2.1.** Mitigation: tokens only, Siyu reviews before flip.
- **Reading live weather/transit as a judgment about a neighborhood.** Mitigation: live strip is context, never in compare or fit; copy says what it is.
- **Scope.** If Session 04 runs long, ship A + B + F.18–19 (weather and sun) first; transit/bikes/pulse can follow in a second PR.

## 11. Open questions

From Handoff V2 §8 (answer from code in the PR; team decides where code is silent):
- Canonical endpoints for each Explore filter and each Neighborhoods/Compare field — which are real-data-backed today?
- Compare selection min/max (the Figma example shows 2 for illustration only).
- Is the whole property card clickable, or only "View details"?
- Save Home persistence: localStorage today — label it so; error/undo behavior?
- Roommate toggle: remains a clearly marked nonfunctional concept in MVP2?
- Which Figma components are authoritative for typography/shadow/radius, and who approves deviations (Siyu)?

Living-map specific:
- Which destinations ship in the picker by default (BU Charles River assumed)?
- OpenFreeMap vs self-hosted PMTiles — decide before the amenities layer grows.
- Does the team want the records pulse at all, even off by default?
- Bluebikes license wording for display — read at implementation.

## 12. References

- Prompt: `prompts/04-map-game-layer.md` · Plan: `docs/mvp2-plan.md` · Design: `docs/design/NESTQ_DESIGN_SYSTEM_V2.md`, `docs/design/NESTQ_MVP2_DESIGN_DEVELOPMENT_HANDOFF_V2.md` (V1 kept for history) · Figma: Dashboard V2.1 `481:159`/`481:242`, Explore V1.1 `494:159`, interaction boards `531:159`, `544:183`, `539:171`, `542:183` · Map vision: `docs/design/map-vision-*.png`
- Instant San Francisco (reference only): https://github.com/digitallawyer/instant-sf · Instant Gent: https://instantgent.be
- NWS API: https://www.weather.gov/documentation/services-web-api · Open-Meteo: https://open-meteo.com · MBTA V3: https://www.mbta.com/developers/v3-api · MassDOT license: https://www.mass.gov/doc/developers-license-agreement-11132009/download · Bluebikes data: https://blog.bluebikes.com/system-data · OpenFreeMap: https://openfreemap.org · MassGIS structures: https://www.mass.gov/info-details/massgis-data-building-structures-2-d
