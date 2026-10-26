# MVP1 Demo — short code guide

## Big picture

`index.html → main.tsx → App.tsx → screen → shared components`

`demo.ts → filterHomes → map/panel/compare`

The browser holds UI state. There is no server, live AI, Supabase, student login or payment. Today's React/TypeScript/Vite starter is kept; the older Next.js production proposal is unchanged.

## Learn while reading

| File/section                  | Syntax                                  | Logic                                                   | Connection                                                      |
| ----------------------------- | --------------------------------------- | ------------------------------------------------------- | --------------------------------------------------------------- |
| main.tsx                      | Imports, createRoot, JSX                | Mount React once; StrictMode checks development         | Starts App; imports shared font/reset styles                    |
| App.tsx — routing             | useSyncExternalStore, hashchange        | URL hash selects the screen; Back works                 | All screens share one navigation function                       |
| App.tsx — state               | useState; callback setters              | Keep selected ID, filters, saves and opt-in             | Screens receive the typed DemoContext                           |
| demo.ts — types               | type; unions; typed arrays              | Define what a Home/profile contains                     | Future API must return this contract                            |
| demo.ts — filtering           | filter; boolean comparisons             | Match budget, commute and selected area                 | Same result drives map dots and count                           |
| demo.ts — sentence labels     | regex; optional chaining; ??            | Read explicit dollars/minutes/areas, then let user edit | A future model replaces only extraction; validate server output |
| UI.tsx                        | Props; spread; conditional JSX          | Buttons, facts and evidence rows are shared             | Change one component to update all screens                      |
| HousingMap.tsx                | map; keys; style objects; local state   | Place Figma diagram strokes/markers; change zoom        | Emits a selected home ID to App                                 |
| PreferencesDialog.tsx         | ref; effect; form events                | Native dialog contains focus; numeric inputs validate   | Applies one editable Preferences object                         |
| screens.tsx — landing/explore | Component functions; conditional render | Introduce journey, show map or no-match recovery        | Uses shared data/actions, no duplicated fetch                   |
| screens.tsx — property/review | Props; conditional text                 | Keep fact, scenario and question separate               | Future evidence explanation must preserve unknowns              |
| screens.tsx — compare         | Table; getters; selectors               | Compare two distinct records; compute differences       | Reads the exact same Home data as the map                       |
| screens.tsx — decision        | Ordered list; download handler          | Prepare questions and a local text summary              | External rental search remains a separate next step             |
| screens.tsx — shortlist       | includes; filtered arrays               | Save/remove; hide fictional profiles until opt-in       | Introduction preview sends no message                           |
| App.css / index.css           | Variables; grid; flex; media queries    | Reuse Figma colors, local fonts and responsive layouts  | Shared tokens control all screens                               |
| tests / config                | test; expect; viewport projects         | Check outcomes at desktop and phone widths              | Guards the mentor journey as data changes                       |

## Common edits

- **Prices/homes:** edit `src/data/demo.ts` once.
- **Colors/fonts:** edit tokens in App.css / font definitions in index.css.
- **Scenario words:** edit EducationalReview in screens.tsx.
- **Add a screen:** extend Screen, the App view map and navigation.
- **Data later:** replace getDemoHomes with one async adapter. Add loading/error state in App; keep UI data shapes. Building records alone cannot supply rent or availability.
- **AI later:** server validates a hosted-model response; browser gets labels/explanations, never a secret key. Keep manual edits and evidence fallback.
- **Map later:** replace HousingMap internals with MapLibre; keep selected-ID/records props. Choose tile/routing sources separately. The present map is a schematic.

## Tools added

Prettier formats readable code. Playwright verifies browser behavior. Both are development tools; they do not add runtime UI or cloud costs. Recharts renders reusable graphs in the browser. csv-parse reads source CSVs in the manual Node importer; it is not bundled into the UI.

## Commands

```sh
npm ci
npm run dev
npm run lint
npm run build
npm run preview
# Optional: refresh public snapshots, inspect the diff, then rebuild:
npm run refresh:data
# Once, for automated browser checks:
npx playwright install chromium
npm run test:demo
npm run format
```

Use Node 22.12+ or compatible newer LTS. GitHub CI checks lint/build and browser behavior. It does not publish the site. Sources and requirements are in READMEmvp1Demo.md; progress/reasons are in Memorymvp1Demo.md.

## Data/asset boundaries

Five homes, commute values, sample record date and two profiles are fictional. RIAI is Siyu's current design label, not an adopted brand. A separate public snapshot now powers landlord and area pages; those records are not matched to the five mock homes. Saved state stores only fictional home IDs locally; survey/roommate preferences stay in memory. Reset/reload clears profile edits/opt-in.

Four exported Figma SVGs retain their intrinsic 30/46/34/44 pixel geometry. Fonts are local Google Fonts distributions; licenses are in public/fonts. Source frames: 24:267, 28:215, 28:279, 28:357 and 28:410.

## October 13 — public evidence extension

Flow: public CSV/API → manual Node importer → cleaned JSON snapshot → typed adapter → reusable Recharts graph/report card.

| Section                      | Syntax                                         | Logic                                                                      | Connection                                                           |
| ---------------------------- | ---------------------------------------------- | -------------------------------------------------------------------------- | -------------------------------------------------------------------- |
| scripts/refresh-evidence.mjs | async/await; Promise.all; Map; CSV parse       | Pin historic files; deduplicate signatures; request bounded public records | npm run refresh:data replaces the snapshot only after sources finish |
| data/evidence.ts             | inferred JSON types; filter/map                | Keep real reports separate from mock homes; choose area context            | Shared adapter supplies both new pages                               |
| EvidenceChart.tsx            | typed props; composed Recharts elements        | Display computed numbers plus table/source note                            | One graph works for violations, 311 and HUD references               |
| evidenceScreens.tsx          | local state; exact parcel comparison           | Search 12 public examples; expose owner/unit/date unknowns                 | LANDLORDS and AREAS share the adapter and chart                      |
| screens.tsx — resize         | CSS variable; pointer capture; keyboard arrows | Map starts smaller; drag or use slider/toggle                              | Desktop changes width; phone changes height                          |
| App.tsx — lazy views         | lazy; Suspense                                 | Load chart-heavy views when needed                                         | Keeps the opening screen bundle smaller                              |

Change area palettes in data/evidence.ts and theme tokens in App.css. Vibes/routes are illustrative, not verified recommendations. Historical HUD rents are voucher references, not listing prices. Refresh requires network access; review schema/count changes before committing. No automatic scheduler, backend, AI call or cloud deployment was added.

## Pages refresh

- assets.ts: Vite BASE_URL prefixes public images; local and hosted URLs share one helper.
- deploy-pages.mjs: builds dist, copies it into an isolated hosting clone, pushes gh-pages. Only compiled files become public; GitHub access is reused without saving a key.
- check-pages.mjs: opens the actual URL at two widths; checks eight screens, images, lazy chunks, network errors and overflow.
- pages.yml: verifies a prefixed build and saves an artifact. Public hosting refresh is manual because the source repository is private.

Syntax/Logic/Connection comments in these sections explain each step. npm run deploy:pages publishes files; npm run check:pages -- URL confirms the site after GitHub finishes building.

## October 14 — Landlords lab

| Section | Syntax | Logic | Connection |
| --- | --- | --- | --- |
| LandlordLab.tsx | state, keyed components, native details | One scope updates graphs/examples; changing scope clears old reviews | Landlords route only; other screens unchanged |
| LandlordPlot.tsx | Recharts, typed rows, SVG point handlers | Point/bar clicks and table buttons change the same filters | Red graphs above blue review cards |
| data/landlordLab.ts | pure filters/reducers and scripts | Counts come from source JSON; four modes × four review examples | No model call; outputs keep uncertainty and source context |
| landlord-snapshot.json | generated data | Monthly/category aggregates, 72 reports, 65 parcel checks | Separate from the older snapshot used by Areas |
| landlord-context.json | reviewed public aggregates | Published 2023 student tables and 14 listed City properties | Different years/boundaries; no student-level join |
| refresh-landlord-lab.mjs | fetch, pagination, Map | Full BPV signatures; bounded RentSmart examples and parcel lookups | Manual repeatable refresh, not a backend |
| page CSS | selectors under .landlord-lab | Show detail only when opened; keep phone layout readable | Other screens' tokens/layout stay unchanged |

Read docs/pitchfest-landlords.md for Ziba's source context and the quick demo path. Change review scripts in landlordLab.ts; never ask AI to invent chart values or legal classifications. Current month/year are partial. Keep raw university address files and email contacts out of public assets.
