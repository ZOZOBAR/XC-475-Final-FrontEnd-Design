# Historical architecture proposal

Archived October 26, 2026 from the previous README. This is a planning reference; use the root README for current run commands and implementation status.

---

# CIVUE — MVP1 Final

Current branch: **MVP1-Final**. Forked from the deployed mvp1Demo at 23fd531 on October 19, 2026; same repository. Main and the previous demo branch are preserved.

- [Branch plan + run/publish steps](READMEMVP1-Final.md)
- [Short learning guide](documentationMVP1-Final.md)
- [Progress + change reasons](MemoryMVP1-Final.md)
- [Design / data / asset notes](docs/civue-design.md)

This is a React/TypeScript/Vite frontend with Recharts, dated public snapshots and scripted explanations. It does not implement the proposed Next.js/cloud backend below. The historical architecture documentation is retained for reference.

---

# Before you start: team instructions

For **Ved, Dhruv and Siyu**, and any assistant helping with this repository:

1. **Read the blueprint and the status below first.** The blueprint is a proposal for feedback. Do not treat every tool, feature or cost in it as a final team decision.
2. **Agree on a small task before editing.** Record the task, owner and acceptance criteria in the team's task tracker or an issue. Check who is working on the same files.
3. **Use a branch and a pull request.** Start from the latest `main`, make one focused change, explain what changed and how you checked it, and ask a teammate to review before merging. Never overwrite someone else's uncommitted work or force-push a shared branch.
4. **Keep code understandable.** Use clear names, small functions and comments that explain decisions. When adding a dependency, explain what it does and why the existing tools are insufficient. Update setup instructions when setup changes.
5. **Protect access and evidence.** Never commit API keys, passwords, database credentials, private interview transcripts or roommate answers. Keep private credentials on the server. Clearly label sample records; attach sources and dates to real evidence.
6. **Keep the handoff short and current.** At the end of a task, record what changed, what was checked, what remains open and the relevant commit/PR link. Follow the shared Drive protocol for your own chat memory and dated links. Do not claim tests, uploads or deployments that did not happen.
7. **Keep this repository focused on production work.** The earlier `codex-mvp1` demo is a design reference. Its fictional data and shortcuts are not the production implementation. Introduce cloud services, paid plans and deployments only as part of an agreed task.

Shared research and chat handoffs live in the [team Drive folder](https://drive.google.com/drive/folders/1n6H6sKCO3nacRmVwzMBR_DziDhRFWfXN). Read its root README and Universal/AGENTS.md through your own account. The Universal/Docs archive is opened only when explicitly requested. Each teammate's assistant must actually read the shared files; access to this repo does not give access to another person's Mac or chat history.

---

# ABUJA - production codebase

**All the evidence. One focused map.**

ABUJA aims to help newcomers to Boston understand housing options: describe preferences, explore an area, inspect dated property evidence, compare homes and optionally find a roommate. The renter stays in control of the decision.

## Current status

This is the production repository, separate from the mentor demo. At this documentation handoff, it has no application scaffold, package scripts, database migrations, automated checks or deployment configuration. The initial tracked file is this README; local blueprint copies may also exist in individual checkouts.

There is **no working `npm install` / `npm run dev` setup here yet**. Add exact runtime versions, environment-variable names, installation steps and tested run commands when the first application scaffold lands.

## Start with the technical blueprint

- [Single-sheet technical blueprint in Drive](https://drive.google.com/file/d/1b1herNFMYgUzIEyZD1Zr6CGHK0TJYGOA/view) - the architecture reference, dated September 29, 2026.
- [Main FigJam](https://www.figma.com/board/Gpvr4ZYMdPz6vTdA9J4ULG/xc475MainWork-FOR_CODEX?node-id=0-1) - research, user flows and design work.
- [Earlier mentor demo](https://github.com/VedantKejariwal/xc475Docs/tree/codex-mvp1/demo) - a separate prototype with fictional records.

The supplied poster is one large page. Read it in this order:

| Poster section        | What to look for                                                                                                    |
| --------------------- | ------------------------------------------------------------------------------------------------------------------- |
| 01 Main stack         | Top row: the renter request, server, database, AI and returned interface. The row below shows background imports.   |
| 02 How the parts work | Data matching, AI explanations, maps/charts/roommates, and deployment examples.                                     |
| 03 Alternatives       | Three coherent alternatives and optional swaps. These are choices to evaluate, not extra tools to install together. |
| 04 Costs + review     | Usage assumptions, historical cost estimates and decisions for mentor review.                                       |
| 05 Source register    | Clickable platform documentation and four BU Spark reference repositories.                                          |

## Proposed stack, in simple terms

The poster records **MapLibre and Google Cloud Run as Ved's preferred direction**; full team review remains. The rest is the proposed baseline, with supporting choices still open.

| Area                   | Proposal                                                    | What it would do                                                                                                      |
| ---------------------- | ----------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| Screens                | Next.js, React, TypeScript, CSS Modules                     | Build the preference form, map, property panel and comparison views. TypeScript helps catch inconsistent data shapes. |
| App server             | Next.js route handlers with Zod validation                  | Check input and identity, retrieve permitted records and call external services.                                      |
| Database and accounts  | Supabase PostgreSQL, PostGIS and Auth                       | Store related records, query locations and sign users in. Access policies protect private profiles.                   |
| Map                    | MapLibre; MapTiler tiles proposed                           | Render the map and our property dots. The background-map provider is separate from our housing data.                  |
| Charts                 | Recharts proposed                                           | Display counts and comparisons computed by SQL or application code.                                                   |
| AI                     | Hosted model API; AI SDK + Zod proposed                     | Extract editable preferences and explain selected evidence. Provider/model selection remains open.                    |
| Data import            | Scheduled job; Python/pandas proposed                       | Download source files, clean them, match addresses and update the database. A TypeScript importer is an alternative.  |
| Hosting                | Google Cloud Run                                            | Run the website/server and a separate import job. Supabase still holds the application data.                          |
| Scheduling and secrets | Cloud Scheduler and Secret Manager                          | Trigger imports and supply private credentials to the appropriate service.                                            |
| Product analytics      | PostHog proposed                                            | Understand the survey-to-map-to-comparison journey without collecting private answers.                                |
| Delivery and checks    | GitHub Actions, Cloud Build, Vitest and Playwright proposed | Check changes, build a container and deploy approved code. None of this is configured yet.                            |
| Operations             | Cloud Logging; registry and snapshot storage as needed      | Investigate failures, retain deployable images and preserve source snapshots where permitted.                         |

## How a renter request would work

```text
Renter writes a preference
  -> Next.js server requests structured labels from the model
  -> Zod + application rules validate the result
  -> Renter confirms or edits the labels
  -> Server queries Supabase/PostGIS
  -> MapLibre shows the relevant area and homes
  -> Renter opens a home
  -> Server retrieves its permitted, dated evidence
  -> Hosted AI explains that evidence
  -> UI shows sources, unknowns, comparisons and next questions
```

Example: someone asks to live near BU and the T. The app asks for missing limits rather than inventing a commute. If a dated heating record is relevant, the review can explain what to ask the landlord; it must not claim the issue is still present without supporting evidence.

Charts use the same selected home and date range as the map and review. SQL/code calculates the numbers; AI does not estimate the bars. Optional roommate matching starts with explicit opt-in and understandable preference-overlap rules. Payments and affiliate agreements are later ideas.

## How the data would arrive

```text
Official API or CSV
  -> Separate scheduled import job
  -> Normalize and match address/parcel identifiers
  -> Stage, validate and deduplicate
  -> Upsert valid evidence into Supabase
  -> Website reads the refreshed records
```

SAM provides address identifiers; assessment records add building facts; violations provide dated official records; 311/RentSmart provide reports. Verify current schemas and permissions before implementing these joins. Keep identifiers as strings, and keep buildings, units and listings distinct.

Retain the source URL, record ID, event date, fetch time and matching method. Track unmatched/ambiguous records instead of silently forcing a match. A complaint is not a confirmed violation; no records found means unknown, not problem-free. Public building records do not establish rental availability, price or lease terms.

Start with a reviewed sample of 10 BU-area addresses. A permitted listing source and transit/place sources still need to be chosen. Historical Spark code and data are references, not a live rental feed; check licenses and dependencies before reuse.

## AI and data safeguards

- Send only the evidence and screen context needed for the request. The server enforces authorization before the model receives data or calls a tool.
- Validate model output and let the renter edit preferences. Do not promise a crime-free neighborhood or invent missing property facts.
- Keep provider secrets and privileged database credentials out of the browser and repository. When setup exists, commit a placeholder-only environment example and ignore local secret files.
- Start with a small sequence of scoped API calls. Training a model or introducing autonomous subagents is not required for this proposal.
- Review 20 saved examples for correct labels, supported explanations, source references, useful next actions, latency and cost.
- If AI fails, show the dated records. If an import fails validation, retain the last valid dataset and show its freshness.
- Keep raw survey text and private roommate details out of analytics and logs. Session replay starts disabled under the proposal.

## Technical Risks

1. Incomplete or stale housing data
   - Risk: Public or third-party rental information may be incomplete, outdated, or unavailable for some properties.
   - Mitigation: Show source dates and explicit unknown/unverified states instead of presenting missing information as confirmed facts.

2. AI explanation reliability
   - Risk: AI-generated explanations may overstate or misinterpret property evidence.
   - Mitigation: Ground explanations in retrieved evidence, show the underlying source, preserve uncertainty, and avoid treating AI output as verified fact.

## Alternatives to discuss before adding complexity

| Alternative                | What changes                                              | Why consider it / tradeoff                                                                                            |
| -------------------------- | --------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| A: TypeScript throughout   | Replace Python/pandas with a Node.js/TypeScript importer. | One language and shared schemas; more work to adapt pandas-based cleaning patterns.                                   |
| B: Separate Python backend | React/Vite frontend and FastAPI backend.                  | Useful if live requests need substantial Python analysis; adds API contracts and separate services.                   |
| C: Firebase-centered       | Firebase Auth and Firestore replace Supabase.             | Fits document/profile workflows; cross-source joins and geographic filtering move into more application/import logic. |

Python in the main poster is proposed for background imports. It does not replace Next.js/TypeScript for the app or Recharts for browser interactions. Pick one coherent architecture after team/mentor review.

## Costs and decisions still open

The poster's **September 29 planning estimates** are approximately **$1-$10/month for its classroom scenario** and **$76-$100.10/month for its public-pilot scenario**, with suggested buffers of $10-$20 and $100-$125 respectively. These are historical, assumption-based figures, not current quotes or an approved budget. Model availability/rates, free-tier eligibility and all provider prices must be rechecked before provisioning. Listing fees, domains, some messaging, larger imports and engineering time are excluded.

Before implementation, settle:

1. The first renter journey and a small permitted sample of homes.
2. Listing access, source freshness, address matching and unit/building scope.
3. Importer language, map-tile provider and model/provider choice.
4. Private-profile access rules and account/deletion behavior.
5. Monthly budget, billing owner and usage controls.
6. Runtime versions, repository structure and the first tested setup instructions.

## Working together after the first scaffold

Proposed delivery flow: feature branch -> pull request -> relevant checks -> teammate review -> merge to `main` -> Cloud Build -> Cloud Run. Automatic deployment becomes real only when that workflow is configured and tested. Imports run separately; refreshing data does not require redeploying the website.

For each PR, explain the user-visible change, relevant screenshots or examples, checks actually run, and known limitations. For data changes, include source/date and matching checks. For AI changes, include supported and missing-evidence examples. Update this README whenever the real setup differs from the proposal.

**Documentation basis:** the supplied single-sheet technical poster dated September 29, 2026. README prepared October 5, 2026. Architecture approval, implementation, new pricing verification and deployment are outside this documentation change.

## Local Development

```bash
git clone <repository-url>
cd xc475Codebase
npm install
npm run dev
```

Run the local checks with:

```bash
npm run lint
npm run build
```

## Environment Variables

Use `.env.example` as the documented template for any future frontend environment
variables. Never commit secrets or local `.env` files. The current starter frontend
does not require production secrets or a backend.

## Git Workflow

- Keep `main` stable.
- Create a branch for changes.
- Use descriptive branch names, such as `feature/...` or `chore/...`.
- Open a pull request before merging.
- Ensure CI passes before merge.
- Request team review before merging when practical.

## Sprint Zero Technical Readiness

This repository provides a frontend starter environment for Project ABUJA using
Vite, React, TypeScript, ESLint, and npm. GitHub Actions CI runs linting and a
production build for changes targeting `main`. Backend services, databases,
authentication, external APIs, deployment, and production rental data are not
implemented as part of this Sprint Zero setup.

## mvp1Demo branch — October 13, 2026

This branch adds a frontend mentor demo to the current React/TypeScript/Vite starter. It uses fictional homes plus separate dated public-record snapshots; it does not provision the production architecture above.

- [Demo plan and run steps](READMEmvp1Demo.md)
- [Short code guide](documentationmvp1Demo.md)
- [Progress and reasons](Memorymvp1Demo.md)

Run npm ci, then npm run dev. Node 22.12+ is required. No backend credentials needed.

[Public mentor demo](https://vedantkejariwal.github.io/xc475-mvp1-demo/) — GitHub Pages serves only built frontend files from a separate public hosting repository. Source remains on private mvp1Demo; main unchanged. See READMEmvp1Demo.md for explicit refresh steps.
