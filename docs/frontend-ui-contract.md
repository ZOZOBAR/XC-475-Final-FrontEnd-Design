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
   *Update, brief 11 (Dec 6):* the check is unchanged on purpose. `Home.commute` stays reserved
   for sample homes; routed walk times for real listings arrive through the evidence layer
   (`evidence.transit`, `evidence.commute`) and are shown on Property, Compare and the walk
   section. The fallback is no longer silent: Explore's ⓘ prints `listingServiceMessage`.

2. **A new area without a live anchor shows Fenway's live data.**
   `src/components/AreaRightNow.tsx` has one anchor per area (T stop id, stop name, lat/lng).
   An area missing from that table falls back to Fenway (`anchors[area] ?? anchors.Fenway`),
   so the "<Area> right now" cards would show Kenmore trains and Fenway bikes under another
   area's name. Add the anchor in the same change that adds the area.
   *Update, brief 11:* Back Bay has its anchor (Copley, `place-coecl`); a test checks it.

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
| `listings-snapshot.json` | Explore fallback (the rent card now reads the shown listings, see section 6) | Keep the manifest fields (`source`, `sourceUrl`, `period`, `retrievedAt`, `sha256`, `coverage`). Rent card filters by exact `area` name. An area with no rows shows "No listings for <Area> in this snapshot." (Brookline today, since the MAPC file is Boston only). |
| `neighborhoodGuides.ts` | Neighborhoods guide sections | One `Guide` per area. Areas without a guide fall back to the old evidence dashboard — Siyu's rule: every area must use the Allston/Fenway template. Researched copy comes from the team, not from AI. *Brief 11:* all five offered areas have a guide; Mission Hill and Back Bay are Dec 6 drafts authorised by Ved, awaiting Siyu's and Dhruv's line-by-line review. |
| `landlord-snapshot.json`, `evidence-snapshot.json` | Landlords page, records | Dated public records; keep separate from sample homes. |
| `photos.json`, `public/civue/photos/` | Home card photos | **Demo street photos, not listing photos** (see `credits.html`). Do not present them as the unit. |

### 2.4 Adding a neighborhood (checklist)

1. Guide in `neighborhoodGuides.ts` (same fields as Allston).
2. Live anchor in `AreaRightNow.tsx` (trap 2).
3. Name and colour in `src/data/pilotAreas.ts` → `interfaceAreas` (brief 11: the tabs, the Explore picker, the Home question and the Landlords buttons all read this one list).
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
| ~~High~~ done (brief 11) | Neighborhoods → Mission Hill | Old evidence dashboard and purple tab; breaks the one-template rule | Guide added (draft, to review); Back Bay too |
| ~~High~~ half done (brief 11: message shown in Explore's ⓘ) | Listings API | Trap 1 (commute) and the unseen `listingServiceMessage` | Change the check before adding commutes; show the message as a small note on Explore |
| Medium | Phone, all pages | The floating AI helper button covers content as you scroll (e.g. the first save heart on Explore) | Smaller button or hide while scrolling down; design call |
| Medium | Map layer pills, phone | Places / Transit / Homes / Records scroll inside their bar; "Records" starts off screen | Shorter labels or two rows on phones |
| Low (Brookline no longer offered; Back Bay had the same problem and now shows "Data unavailable") | Neighborhoods → Brookline | Map shows "Recorded addresses in this map view (0)" and an empty address picker; Brookline is a separate town with no Boston records | Hide the picker when the count is 0, or say "Brookline is outside Boston's records" |
| Low | Rent card with no listings | One line of text in a tall card | Optional short hint or smaller card |
| Low | Status card title | Uses clock hours, so 16:40 after sunset still says "afternoon" | Use sunset for "evening" |
| ~~Medium~~ fixed (brief 11, section 6.4) | Small grey text (WCAG AA) | axe `color-contrast`, serious: card source lines and Landlords filter labels `#8A8580` on white 3.65:1; inactive map layer pill 3.16:1; Compare "same" cells `#A39D97` 2.68:1; "Map sources" summary `#B37A2A` on `#FBF3E4` 3.32:1 (AA needs 4.5:1). `tests/visual-smoke.spec.ts` fails on these. | Siyu to choose; candidates that pass: warm grey `#6E6A65` (4.65 on `#F3EEE8`, higher on white), `--color-muted` `#686868` (5.57), amber `#94621C` (4.73 on `#FBF3E4`) |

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

## 5. Adding new data or a new table so it looks native

Rule: **new data, existing parts.** Fill the v4 components below; do not write new CSS for a
new card, list or table. If something truly does not fit, ask Siyu before styling it.

### 5.1 Which part to use

| You are adding | Use | Example in the code |
|---|---|---|
| A few numbers or facts about an area | A card in a bento grid: `<div className="nq-bento nq-bento-2">` (or `-3`) → `<article className="bento-card">` | Property "At a glance" / "Costs" (`src/pages/PropertyPage.tsx`) |
| A list of facts, each with a label | `<ul className="status-rows">` rows: emoji + `<strong>` label + `<span>` grey line | Property "At a glance" |
| One big figure | `<strong className="big-number">` + `<span className="supporting-text">` | Property "Costs" |
| Counts by type or by month (a "table" of numbers) | `BarCard` (horizontal bars + numbers). It is local to `src/components/RecordsExplorer.tsx`; add `export` to reuse it, don't copy it | Landlords "What is being recorded?" |
| Several homes or areas side by side | `.compare-table` (first column fixed; scrolls sideways on phones by design) | `src/pages/ComparePage.tsx` |
| A one-glance summary with an action | `<StatusCard icon title action>` from `src/components/BrandUi.tsx` | Explore, Shortlist and Compare headers |
| Live or near-live area data | An `.rn-card` inside the "right now" grid; follow the existing cards' order (title, value, chart, source line) | `src/components/AreaRightNow.tsx` |

Every card ends with a source line: `<p className="source-line">SOURCE · observed 2026-09-23</p>`
(small grey caps; observation date, not import date). Explanations, caveats and method notes go
into `<InfoTip label="About this">…</InfoTip>` (the ⓘ), not onto the card.

Card heading pattern: `<h3><Emoji name="bar_chart" size={28} />Title</h3>`. Icons are Fluent
Emoji 3D only. A new icon: download `assets/<Name>/3D/<name>_3d.png` from
github.com/microsoft/fluentui-emoji (MIT) into `public/design/emoji/` and add a row to that
folder's README. No other icon sets, no text emoji.

### 5.2 Missing or partial data

- A field nobody has a source for is `null`, never a guess (CLAUDE.md).
- Show missing data with `<StatusLabel status=…>` and only its five phrases (section 2.1).
- A card whose whole dataset is missing keeps its title and shows one plain line
  ("No listings for Brookline in this snapshot."), the same height rhythm as its neighbours.
- Never show `NaN`, `undefined`, `null`, `[object Object]`, or a raw error; `scripts/ui-state-sweep.mjs` flags them.

### 5.3 Visual rules (only these values)

- Colours: `var(--color-ink)` #2E2E2E text · `var(--color-muted)` #686868 secondary ·
  `var(--color-line)` #E8E1DA rules · `var(--color-brown)` #6E5546 brand · `var(--color-green)`
  #1F6B45 actions and "good" · `var(--color-page)` #F8F4F0 page · cards #FFFFFF · status card #FBF3E4.
  Amber #E8A33D is reserved for "look here" (Shortlist count). No new hex values.
- Type: `var(--font-system)` (SF). Card title 20px/600, body 16px, grey line 14px, source line 12px caps.
- Cards: white, radius 24px, padding 26px, gap 20px between cards (already in `.bento-card` / `.nq-bento`).
- Charts: green family only (#1F6B45, #3FA36B, #7CC29A, #BFE0CC), one colour per meaning, no legend
  boxes when a label next to the bar will do.

### 5.4 Where new content may go (hierarchy)

The order of each page is the design. Keep it:

1. **The first screen does not change.** Nothing new above or beside a page's h1, status card,
   hero or main map. New content starts below the page's existing primary block.
2. **Add at the end of a section, not between existing cards.** A new card goes after the last
   card of the section it belongs to; a new section goes after the last existing section and
   before "All Boston neighborhoods" / the sources fold / the footer.
3. **At most one new card per section** in one change. More than that is a new section, and a
   new section needs Siyu's OK first.
4. **No new h1 or h2 inside an existing section,** and no text 32px or larger except the one big
   number a card already allows (`big-number`, `rn-temp`). Card titles are h3.
5. **Same order on every Neighborhoods area** (Allston/Fenway template, CLAUDE.md design rule).

Two checks hold this in place:

- **`tests/layout-baseline.spec.ts`** (runs in `npm run test:demo`) records each screen's
  h1/h2/h3 order, what is on the first screen, and any 32px+ text, at 1440 and 390 px, in
  `tests/layout-baseline.json`. Numbers and time-of-day words are ignored, so data and the clock
  never fail it; fonts and pixels are not compared, so Mac and Linux agree. Any added, removed or
  reordered heading, first-screen item or big text fails with a line such as
  `+ outline: "h3 Current weather" (after "h3 Next trains · Kenmore")`. If the change is intended,
  get Siyu's OK on before/after screenshots, then run
  `UPDATE_LAYOUT=1 npx playwright test tests/layout-baseline.spec.ts --project=desktop`
  and commit the new JSON in the same pull request.
- **`tests/visual-smoke.spec.ts`** saves full-page screenshots of every screen at 1440 and 390 px
  to `tests/__screenshots__/` (refreshed to v4 on Dec 6). Commit the regenerated PNGs; GitHub shows
  each changed one as a before/after image diff in the pull request, which is where the visual
  review happens. The same test runs an axe accessibility scan (see section 3 for the known
  contrast findings).

### 5.5 Prompt for a coding agent

Paste this into Claude Code / Cursor before asking it to add data to a screen:

```text
You are adding data to the NestQ v4 frontend. Read docs/frontend-ui-contract.md (all of it) and
CLAUDE.md first. Rules:
1. New data, existing parts. Build the UI only from the parts in section 5.1 (bento-card,
   status-rows, big-number, BarCard, compare-table, StatusCard, rn-card, Emoji, InfoTip,
   StatusLabel, source-line). Do not add new CSS rules, colours, fonts, icon sets or spacing
   values. If nothing fits, stop and describe what you need instead of styling it.
2. Add fields; never rename or remove existing routes, fields, screens or class names.
3. Missing = null + StatusLabel phrase. Never estimate a value. Every card ends with a
   source-line (source + observation date); method notes go in an InfoTip.
4. Respect the two traps in section 1 (listing `commute` check in src/App.tsx; live anchors in
   src/components/AreaRightNow.tsx).
5. Every new or changed code section gets a Syntax / Logic / Connection comment; log the work in
   changes/ (CLAUDE.md).
6. Hierarchy (section 5.4): don't change the first screen; add new cards at the end of a section,
   at most one per section; no new h1/h2 or 32px+ text. If tests/layout-baseline.spec.ts fails,
   do NOT update the baseline yourself: report the diff and the screenshots for Siyu to approve.
7. Before finishing: `npm run build`, `npm run preview`, then
   `node scripts/ui-state-sweep.mjs normal desk` and `... normal phone` (and `alloff phone` if you
   touched an API). All must report 0 problems. Attach the screenshots of the screens you changed
   so Siyu can review them. Run `npx playwright test tests/layout-baseline.spec.ts tests/visual-smoke.spec.ts --project=desktop`
   and commit the regenerated tests/__screenshots__ PNGs.
```

---

## 6. v4 on citywide data — brief 11 (Dec 6)

Branch `feat/v4-on-citywide-data`: Siyu's v4 pages (this branch's interface) joined to Dhruv's
data layer from `mvp2`. This section records what the screens now read and what is new on them.

### 6.1 The five areas (one list)

`src/data/pilotAreas.ts` → `interfaceAreas` is the only place that says which areas the
interface offers: Allston, Brighton, Fenway, Back Bay, Mission Hill (name, id, colour).
Explore's picker (`demoAreas`), Home question 1, the Neighborhoods tabs, the Landlords area
buttons and the listing set (`getInterfaceHomes()` in `src/data/demo.ts`) all read it. The data
files stay citywide. A saved answer that names another area (for example Brookline from an
older visit) becomes "All areas" (`offeredArea()`).

Hidden, not deleted: the "All Boston neighborhoods" section (`SHOW_ALL_BOSTON = false` in
`NeighborhoodsPage.tsx`), Dorchester's button on Landlords, the Brookline guide object.

| Area | Shown listings | Guide | Live anchor | Area records in the backend snapshot |
|---|---|---|---|---|
| Brighton | 289 | Siyu | Washington St | yes |
| Allston | 173 | Siyu | Harvard Ave | yes |
| Fenway | 116 | Siyu | Kenmore | yes |
| Back Bay | 31 | draft (Dec 6) | Copley | **no** → map says "Data unavailable"; follow-up for Dhruv and Ved |
| Mission Hill | 31 | draft (Dec 6) | Brigham Circle | yes |

Neither Back Bay nor Mission Hill has an area photo or a guide map image; cards fall back to a
street photo with an honest alt text (`areaPhotoAlt()` in `HomeCard.tsx`).

### 6.2 What each v4 screen reads from Dhruv's layer

| Screen | Reads | Shown as |
|---|---|---|
| Explore cards | slim card evidence (`loadCardEvidence`) | second meta line: matched address · "N% below/above HUD fair rent". No pills, no scores on cards. |
| Explore map | the first 40 homes or the cards on screen, plus the selected home | price pins (`MAP_PINS` in `ExplorePage.tsx`) |
| Explore ⓘ | `listing-quality.json` counts, `listingServiceMessage` | data note |
| Property status card | `evidence.transit.nearestStop`, `evidence.commute`, `evidence.parcel` | status rows |
| Property "Costs" | `evidence.fairRent` | one line |
| Property "How it compares" (**new card**) | `evidence.ratings.*` | one row per category, score/10 or a status phrase; "There is no overall score." |
| Property "Building records" | parcel, RentSmart counts, `public/buildings/violations.json`, owner of record, flags | status rows, only for a `verified` match |
| Property "Within a 15-minute walk" | routed walk to the T stop and to BU | two of the eight cards; the other six stay "—" until a places source exists |
| Compare | same evidence | rows "Getting around", "Against fair rent", "Building" |
| Neighborhoods "Rent in <Area>" | `getInterfaceHomes()` | median and dots of the listings Explore shows |
| Neighborhoods safety card (**new card**) | `public/evidence/neighborhoods.json`, `evidence-meta.json` caveats | section 6.3 |

Wording lives in `src/data/evidenceText.ts`; the two loaders are hooks in
`src/data/useListingEvidence.ts` and `src/data/neighborhoodContext.ts`. A missing value always
goes through `StatusLabel` with one of the five phrases. A match is called verified only when
`parcel.match === "verified"`; anything else shows no building address.

### 6.3 Safety rank (Ved's decision 2 and 7)

Shown as Dhruv built it, not softened and not recomputed: the 1–10 rank of police-reported
violent and property incidents per 1,000 residents between Boston neighborhoods, labelled
"Not verified · provisional, under team review". On the card itself: the counts, the rate, the
ratio to the Boston median, "about the whole neighborhood, not a building or a street", and for
areas the data build names (Back Bay, Fenway) the visitor caveat. All five caveats open behind
the ⓘ. On Property the same rank is one row, "Safety · <Area> as a whole". The old sentence
"Not a score or a safety rating" was reworded so the page does not contradict itself; "Reports
are not safety" on the records pulse stays.

### 6.4 Contrast fix (the one authorised CSS-value change)

| Was | Ratio | Now | Ratio |
|---|---|---|---|
| `#8A8580` (13 uses) and `--rn-faint` | 3.65 on white | `var(--color-faint)` = `#6E6A65` | 5.37 on white, 4.65 on `#F3EEE8` |
| `#A39D97` (Compare "same" cells) | 2.68 | `var(--color-faint)` | 5.37 |
| `#B37A2A` (2 uses, small amber text) | 3.32 on `#FBF3E4` | `var(--color-amber-text)` = `#94621C` | 4.73 |
| source line on the sand card | 4.42 with the new grey | `var(--color-muted)` `#686868` | 4.59 on `#EFE8E1` |

Both variables are declared in `src/styles/redesign.css`. The axe scan in
`tests/visual-smoke.spec.ts` passes on all eight screens.

### 6.5 New cards and layout choices that need Siyu's review

1. Property → "How it compares": a fourth card in the three-card row, spanning the full row
   (inline `grid-column: 1 / -1`, no new CSS rule).
2. Neighborhoods → "Police reports and safety rank": a fourth card under the three fit cards,
   also spanning the row.
3. Home card: one extra meta line (address · fair rent).
4. Rent dots: a stack stops at three rows so 289 dots fit the 48 px strip.
5. The two drafted guides (text, `feels` levels, colours `#8A4B6E` and `#6B4D3E`).
