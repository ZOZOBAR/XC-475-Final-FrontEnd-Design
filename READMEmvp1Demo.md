# MVP1 Demo — plan before code

Date: October 13, 2026 · Owner: Ved · Branch: `mvp1Demo`

## Goal

Give mentors a working student housing journey today. Match Siyu's Figma, use sample data, and make the code easy to learn and change. This branch is a demo; it does not replace production planning.

## Sources and precedence

- [Siyu's design](https://www.figma.com/design/8or8MacZe9zexbX5asF8x1/XC475-Design-Workspace?node-id=24-289): the link selects a map layer. Implement its Explore parent (`24:267`) plus Property (`28:215`), Compare (`28:279`), Decision (`28:357`) and Landing (`28:410`).
- [October 5 feedback](https://docs.google.com/document/d/170mR0pHlz2kU1JeUt7QY5Jr9baH6V21zfNwBoPwyuBA/edit): students first; explanations inside the page; no mascot; dated evidence, unknowns and useful questions; opt-in roommates.
- Main README/package: the current starter is React + TypeScript + Vite + plain CSS. Keep it. The older Next.js/Supabase/MapLibre/Cloud Run diagram remains the production proposal, not a reason to replace today's starter.

## Build order

1. Capture this plan and a progress log before coding.
2. Reuse the starter, design colors and Figma assets; install no unnecessary UI framework.
3. Put typed homes, evidence and opted-in fictional profiles behind one data adapter.
4. Build shared navigation, buttons, evidence rows and property facts once.
5. Connect landing → editable preferences → map → property → comparison → decision.
6. Add save/remove, no-results recovery, roommate opt-in and a sample listing handoff.
7. Check lint/build, desktop/mobile, keyboard and the full mentor path. Push the branch and open a review PR; leave main alone.

## Acceptance criteria

- Five source screens keep the dark map, warm paper, lime actions, thin rules and specified typefaces.
- Map dots change the selected home; filters change results; no matches has an editable recovery.
- Save and compare work across screens; comparison shows two different chosen homes.
- Explanations separate the sample fact, everyday scenario and landlord question. No safety guarantee or invented landlord verdict.
- Roommates appear only after opt-in; a sample introduction never contacts a real person.
- Every mock record is marked; real public snapshots carry sources and dates. No live login, payments, AI service, continuous data feed or analytics is claimed.
- Core sections have short **Syntax / Logic / Connection** comments; combined notes live in `documentationmvp1Demo.md`.
- `Memorymvp1Demo.md` records changes, checks, mistakes and why they were corrected.

## Boundaries

No real backend or private data. Preference extraction is a deterministic demo, not an LLM call. The diagram map is schematic, not accurate directions. Future APIs replace the data adapter; UI receives the same typed shape. Neighborhood colors/routes are explorations. RIAI matches Figma's working label, not an approved name.

## Mentor walkthrough

Start with the landing, explore the default BU map, edit one preference, open Commonwealth Ave, read the heating example, save two homes, compare them, review questions, download a summary, then try roommate opt-in.

## Run

Node 22.12+ (or a compatible newer LTS).

```sh
npm ci
npm run dev
```

Open the URL printed by Vite. `npm run lint`, `npm run build`, then `npm run preview` check the release build. Exact verified results are kept in Memorymvp1Demo.md.

## Checks and limits

Lint, build and all 12 desktop/mobile browser checks passed October 13. The original Figma SVGs/fonts are local. Screenshots were reviewed; responsive behavior adds a stacked phone layout and the feedback-driven review/roommate flows.

Optional repeatable checks: `npx playwright install chromium`, then `npm run test:demo`. `npm run format` keeps code readable. See the progress log for fixes/reasons. Live feeds, AI, true directions, SSO, referrals and cloud deployment remain later work. The extension below adds bounded public snapshots.

## October 13 data/evidence extension

User request: use the four Spark repos and Boston data to add sourced charts and a landlord/area page; make map/sidebar adjustable; add illustrative neighborhood personalization. Read docs/data-review.md first. Keep real snapshots separate from fictional homes; never infer unit responsibility or an official scofflaw label. Make staged commits/pushes to mvp1Demo only.

### Current extension and walkthrough

- EXPLORE: map defaults to 38% of desktop width. Drag the divider, use keyboard arrows, slider or expand/focus toggle. On phones the controls adjust map height.
- AREAS: Allston, Brookline, Fenway and Brighton palettes and everyday routines are demo hypotheses; select an area to refine sample homes.
- LANDLORDS: dated City records, source-status and area charts; search by address/recorded owner and record type. No score or official blacklist.
- Real examples: six recent RentSmart rows each from Allston/Brighton, checked against FY2026 parcel-owner names. A name match is not proof of unit responsibility or ownership at the event date.
- Historical charts: deduplicated Spring 2023 Spark violations and 2023 HUD ZIP rent benchmarks. Boston 311 charts use the new system only.

Read [data/email review](docs/data-review.md) for coverage, source links and limitations. Mock prices, homes, commutes and roommate profiles remain fictional. Real area records are not silently attached to those homes.

Use npm run refresh:data only when updating the public snapshot. Then inspect the diff, run checks and rebuild. The normal demo opens without live API requests or keys.

## GitHub Pages publication — October 13

Ved requested a public demo. GitHub rejected Pages on the private source repo under the current account plan. Keep source/history on mvp1Demo; publish only the built frontend in the separate public xc475-mvp1-demo hosting repo, gh-pages branch. Do not change source visibility or merge main.

Refresh: commit the reviewed demo changes, then npm run deploy:pages. This builds with the repository URL prefix and pushes generated assets to the hosting repo. It requires existing GitHub push access; no new token is stored. npm run check:pages -- URL checks all eight screens at desktop/phone widths. Wait for the Pages build before claiming the URL is live.

The Pages-build workflow checks and stores an artifact; it does not automatically publish across repositories. Hosting updates are explicit. Source imports and backend/AI remain separate tasks.

Live preview: https://vedantkejariwal.github.io/xc475-mvp1-demo/ . Hosting: https://github.com/VedantKejariwal/xc475-mvp1-demo/tree/gh-pages . GitHub reports built/public/HTTPS; all eight live screens checked at 1440px and 390px without broken assets, page/network errors or horizontal overflow.


## October 14 — Pitchfest Landlords-only plan
Read Ziba's latest housing emails, relevant Slack and original City brief. Improve only Landlords: linked area/year/type graphs, expandable source/record detail and many scripted AI-review modes. Keep real counts, uncertain ownership and private student addresses separate. Target ISD pitch 52 (registration) and 53 (complaint follow-up); do not claim a live City system. Add only page-scoped styles/data/components; preserve other pages. Verify old flows + new controls, push mvp1Demo, then republish the existing Pages URL.
