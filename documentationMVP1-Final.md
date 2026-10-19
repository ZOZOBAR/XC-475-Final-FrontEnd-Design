# CIVUE MVP1 Final — short learning guide

## Stack

React builds reusable screens. TypeScript checks shared data shapes. Vite runs/builds the frontend. Plain CSS holds the CIVUE tokens and responsive grids. Recharts renders the public-record graphs. No new runtime dependency or backend service added.

## Read in this order

| File                                         | Syntax                                       | Logic                                                                          | Connection                                            |
| -------------------------------------------- | -------------------------------------------- | ------------------------------------------------------------------------------ | ----------------------------------------------------- |
| src/App.tsx                                  | state, props, lazy imports, URL subscription | One selection/filter/save store; browser Back works                            | Routes all eight screens                              |
| src/data/demo.ts                             | types, arrays, filter, Blob                  | Five illustrative homes; numeric filtering; text export                        | Shared renter facts; not a live listing feed          |
| src/screens.tsx                              | components, controlled inputs, handlers      | Home → Explore → Property → Compare → Decision; supporting shortlist/roommates | Uses App actions and shared evidence                  |
| src/components/CivueUI.tsx + UI.tsx          | typed props, children, native button props   | Reusable bento, photo, status, heading and controls                            | One design system                                     |
| src/index.css + App.css + feedback.css       | @font-face, tokens, grid, media queries      | DM Sans/Plex; B+ surfaces; mobile stacking                                     | Restyles core and preserved analysis views            |
| src/components/HousingMap.tsx                | local state, pointer and keyboard actions    | Select, zoom, drag, recenter                                                   | Same home IDs as the results                          |
| src/components/MapArtwork.tsx/.css           | SVG image layers, ResizeObserver             | Exact Figma vector placements, scaled to cover viewport                        | Illustrative map artwork, not geocoding or directions |
| src/data/neighborhoodEvidence.ts             | pure typed lookup                            | No source coverage → null, not zero                                            | Same counts/dates across renter screens               |
| src/components/NeighborhoodEvidence.tsx      | lazy + Suspense + flat views                 | Show review first; load charts on view selection                               | Reusable compact public context                       |
| src/components/NeighborhoodEvidencePanel.tsx | shared Scope + filters                       | Same graphs/reviews/examples; reset review on changes                          | Reuses Pitchfest functions and record cards           |
| src/LandlordLab.tsx + data/landlordLab.ts    | typed reducers and components                | Five flat evidence views, one record inspector, scripted reviews               | Preserved Pitchfest analysis                          |
| tests/demo.spec.ts                           | Playwright actions + assertions              | Renter outcomes, unknowns, scope resets, responsive assets                     | Same checks in local and branch CI                    |
| scripts/deploy-pages.mjs                     | child processes with argument arrays         | Publish built assets from MVP1-Final only                                      | Existing public URL; no source-history publication    |

## Data flow

Public API → existing reviewed importer → dated JSON snapshot → shared scope/filter functions → Recharts + source table + scripted explanation.

A fictional home only supplies its neighborhood. It does not become a matched public property. Brookline/out-of-extract areas show a coverage gap. Citywide code totals and 2023 student context retain their distinct boundaries/periods.

## Small edits

- Design tokens: App.css; neighborhood overrides: feedback.css; fonts: index.css.
- Sample facts: data/demo.ts. Keep values labeled illustrative.
- Public analysis: refresh/review importer outputs; never type invented counts into a card.
- New screen: add a typed route in screens.tsx, then map it in App.
- Figma map layers are generated artwork: re-read nodes 205:159 / 205:352 for structural changes. Do not manually redraw paths.
- New behavior: record why in MemoryMVP1-Final.md and check the relevant renter flow.

## Remaining

Production backend, real listings/map routing, auth and live AI are separate work. Notes/checklist live in this session; download to retain them. Current Boston-area demo photos have source/author/date/license metadata in data/photos.json, docs/image-sources.md and the published photo credits. They are not verified listing photos. A production listing feed and image rights remain separate work.

## October 19 feedback update

- Segmented.tsx: typed native buttons select one flat view; no disclosure tree.
- RecordBrowser.tsx: one selected ID opens one public record; parcel/source limits remain visible.
- ReviewCard.tsx: scripted facts → everyday story → next question, refreshed by scope. Never a live model call.
- AreaPersonality.tsx: one profile chooses the palette, neighborhood image and illustrative routine. App propagates the selected area; comparison cards keep separate accents.
- CivueUI.tsx / data/photos.json: reusable photos with visible demo labels. Original location/date/credit/license lives in one catalog.
- Chart / Numbers buttons share one LandlordPlot implementation. Source notes stay visible; no nested dropdowns.
