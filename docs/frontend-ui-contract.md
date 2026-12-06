# NestQ frontend — UI state audit and data contract

**Date:** 2026-12-06 (America/New_York) · **Branch:** `design/v3` → `design/ultimate` · **Author:** Siyu (design), audit run with Claude

This page is for whoever wires real data or a new backend into the v4 interface. It says what the
screens expect, what they do when data is missing, and the few places where a reasonable backend
change would silently break the UI. Read sections 1 and 2 before changing an API response.

---

## 1. Two traps to read first

1. **Listings with a commute time are thrown away.**
   `src/App.tsx` accepts `/api/listings` only when every home has `commute === null`
   (plus a string `id`, finite `rent` and `beds`, and a `listing` object). If the API starts
   returning real commute minutes, the whole response fails this check and the app silently falls
   back to the packaged September 2026 snapshot. Nothing on screen says so
   (`listingServiceMessage` is set but no v4 page renders it).
   **Before** shipping commute times: change that check in `App.tsx` to accept
   `commute: number | null`, and show the minutes where Property, Compare and the map preview
   now say "Travel time not available yet".

2. **A new area without a live anchor shows Fenway's live data.**
   `src/components/AreaRightNow.tsx` has one anchor per area (T stop id, stop name, lat/lng).
   An area missing from that table falls back to Fenway (`anchors[area] ?? anchors.Fenway`),
   so the "<Area> right now" cards would show Kenmore trains and Fenway bikes under another
   area's name. Add the anchor in the same change that adds the area.

## 2. Contract by data source

### 2.1 Hosted API (`backend/api.mjs` `route()`), read through `src/data/api.ts` `apiGet()`

`apiGet()` calls `VITE_API_BASE_URL + path`. On any failure except a 400 it runs the same
`route()` over the site's own `data/snapshot.json.gz`, which **only exists after `npm run build`**
(`scripts/build-snapshot-asset.mjs`). Running `vite build` alone ships a site whose maps and
records fail as soon as the API is down. Only when both fail does the page show the single
sentence "Neighborhood service unavailable. Please retry." with a Retry button.

| Route | Used by | UI expects |
|---|---|---|
| `GET /api/listings?limit=100` | App (all home lists) | `{ homes: Home[] }`, non-empty; see trap 1. `baths`, `heating`, `commute` stay `null` unless a source says otherwise. |
| `GET /api/listings/:id` | Property "Building record" | `{ building: Block<…> }` |
| `GET /api/map` | maps (shared, cached once) | `MapData` |
| `GET /api/neighborhoods/:id/evaluation?from=` | Neighborhoods map, Mission Hill dashboard | `Evaluation` (each section a `Block`) |
| `GET /api/reports?neighborhood=&from=&limit=` | map record pulse, Records explorer | `ReportsPage` |
| `GET /api/buildings?address=` | address search on the map | `Block<{ items }>` |

**`Block<T>`** = `{ status, asOf, source, note, data }`. `data` must be `null` unless
`status` is `records_found` or `not_verified`. `StatusLabel.tsx` turns status into the only
empty-state words the UI uses:

| status | Shown as |
|---|---|
| `records_found` | (the data) |
| `no_records_found` | No records found |
| `data_unavailable` | Data unavailable |
| `not_verified` | Not verified |
| `coming_later` | Coming later |

Do not invent other status strings; an unknown one renders nothing useful. Records keep
`ownerStatus: "not_verified"` and `repairStatus: "not_provided"` (CLAUDE.md: a complaint is not
a repair status; an owner of record is not responsibility).

### 2.2 Live feeds (browser → public APIs, no backend)

| Feed | File | Failure state on screen |
|---|---|---|
| MBTA predictions + alerts | `src/live/mbta.ts` | Trains/Alerts rows: "Not available right now."; trains card shows dashes |
| Bluebikes GBFS | `src/live/bluebikes.ts` | Bikes row: "Not available right now."; dock list empty |
| NWS (KBOS) → NWS forecast → Open-Meteo | `src/live/weather.ts` | Weather row: "Not available right now."; big icon falls back to day/night |

Checked with all four hosts blocked: every card still renders, no console errors from the UI,
nothing shows `NaN` or `undefined`. An MBTA API key (open item) only raises rate limits; the
UI does not change.

The weather card picks its icon from the feed's text (`skyIcon()` in `AreaRightNow.tsx`):
storm, snow, rain, fog, cloudy, mostly sunny, partly cloudy, clear. If a new weather source is
added, map its text into `Weather.description` with words like those (e.g. "Partly Cloudy").

### 2.3 Packaged data (`src/data/`)

| File | Feeds | Rule |
|---|---|---|
| `listings-snapshot.json` | Rent card, Explore fallback | Keep the manifest fields (`source`, `sourceUrl`, `period`, `retrievedAt`, `sha256`, `coverage`). Rent card filters by exact `area` name. An area with no rows shows "No listings for <Area> in this snapshot." (Brookline today, since the MAPC file is Boston only). |
| `neighborhoodGuides.ts` | Neighborhoods guide sections | One `Guide` per area. Areas without a guide (Mission Hill today) fall back to the old evidence dashboard — Siyu's rule: every area must use the Allston/Fenway template. Researched copy comes from the team, not from AI. |
| `landlord-snapshot.json`, `evidence-snapshot.json` | Landlords page, records | Dated public records; keep separate from sample homes. |
| `photos.json`, `public/civue/photos/` | Home card photos | **Demo street photos, not listing photos** (see `credits.html`). Do not present them as the unit. |

### 2.4 Adding a neighborhood (checklist)

1. Guide in `neighborhoodGuides.ts` (same fields as Allston).
2. Live anchor in `AreaRightNow.tsx` (trap 2).
3. Tab and colour in `NeighborhoodsPage.tsx` (`tabs`, colour map).
4. Listings rows with that exact `area` string, or accept the empty rent card.
5. Check it at 375 px and 1280 px (section 4).

## 3. What the audit found (Dec 6)

Scope: 8 screens (Home, Explore, Property, Compare, Decision, Shortlist, Neighborhoods ×5
areas, Landlords) × 2 widths (1280 px, 375 px) × 5 states (normal; live feeds blocked; API
and snapshot both blocked; empty shortlist; reduced motion). Checked for horizontal overflow,
broken images, console errors, text showing `NaN` / `undefined` / `null`, and error wording.

### Fixed in this pass

| # | Where | Problem | Fix |
|---|---|---|---|
| 1 | Explore, 375 px | Page scrolled sideways (493 px wide): the one-column grid used `1fr`, which grows to the widest card | `.explore-split` uses `minmax(0, 1fr)` under 900 px |
| 2 | Property, 375 px | Page 417 px wide: the bottom button row could not wrap | `#main-view .page-actions { flex-wrap: wrap }` |
| 3 | Landlords, 375 px | Page 391 px wide: `.lr-result`, `.records-explorer` and the phone bento grid used `1fr` | All three use `minmax(0, 1fr)`; explorer pill rows wrap |
| 4 | Explore map, Mission Hill, any API box | With API and snapshot both down, the page showed the browser's raw "Failed to fetch dynamically imported module: http://…/assets/localApi-….js" | `apiGet()` catches the failed import and throws the standard sentence (original error kept as `cause`) |

After the fixes: every screen and state fits 375 px and 1280 px with no sideways scroll, no
console errors from the app, no `NaN`/`undefined` text.

### Still open (not changed — design or team decisions)

| Priority | Where | What | Suggestion |
|---|---|---|---|
| High | Neighborhoods → Mission Hill | Old evidence dashboard and purple tab; breaks the one-template rule | Guide from team research (2.4) |
| High | Listings API | Trap 1 (commute) and the unseen `listingServiceMessage` | Change the check before adding commutes; show the message as a small note on Explore |
| Medium | Phone, all pages | The floating AI helper button covers content as you scroll (e.g. the first save heart on Explore) | Smaller button or hide while scrolling down; design call |
| Medium | Map layer pills, phone | Places / Transit / Homes / Records scroll inside their bar; "Records" starts off screen | Shorter labels or two rows on phones |
| Low | Neighborhoods → Brookline | Map shows "Recorded addresses in this map view (0)" and an empty address picker; Brookline is a separate town with no Boston records | Hide the picker when the count is 0, or say "Brookline is outside Boston's records" |
| Low | Rent card with no listings | One line of text in a tall card | Optional short hint or smaller card |
| Low | Status card title | Uses clock hours, so 16:40 after sunset still says "afternoon" | Use sunset for "evening" |

Not bugs: "Travel time not available yet" / "Route unverified" on Property and Decision are the
intended missing-data copy. Aborted `.geojson` requests in the log come from leaving a page
mid-load.

## 4. Before you merge a data or backend change

- `npm run build` (not `vite build`), then `npm run preview`.
- `node scripts/ui-state-sweep.mjs <state> <desk|phone>` with the preview running; states:
  `normal`, `liveoff`, `alloff`, `empty`, `reduced`. It writes full-page screenshots and a JSON
  report to `/tmp/audit/` (or `AUDIT_DIR`). Any `sw > iw`, console error, or `NaN` text is a regression.
- Keep every route, screen and response field (CLAUDE.md). Add fields; don't rename them.
- Don't edit `src/styles/redesign.css` / `redesign-pages.css` to make data fit; if a value is
  longer than the design allows, raise it with Siyu.
