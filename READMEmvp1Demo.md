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
- Every sample record is marked. No live login, payments, AI service, data feed or analytics is claimed.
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

Optional repeatable checks: `npx playwright install chromium`, then `npm run test:demo`. `npm run format` keeps code readable. See the progress log for fixes/reasons. Real data, live AI, true directions, SSO, referrals and cloud deployment remain later work.

## October 13 data/evidence extension
User request: use the four Spark repos and Boston data to add sourced charts and a landlord/area page; make map/sidebar adjustable; add illustrative neighborhood personalization. Read docs/data-review.md first. Keep real snapshots separate from fictional homes; never infer unit responsibility or an official scofflaw label. Make staged commits/pushes to mvp1Demo only.
