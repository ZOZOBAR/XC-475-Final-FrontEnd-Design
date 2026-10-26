# Landlords demo — October 14, 2026

## What Ziba is pointing us toward

- A trackable, neighborhood-first view of housing records and trends; clear source connections and ownership gaps.
- A dated prototype is useful; an authoritative City system would need City review and maintenance.
- October 13 forwards add university accountability reports and student-housing context. They are historical reports, not 2026 live counts.
- Her Pitchfest thread says she is working on a partner. No partner or funding is confirmed here.

Reviewed Ziba's relevant email threads and project/mentor Slack; the original [summer 2023 brief](https://docs.google.com/document/d/1sm8cncks5XutnbF69ahXFVaS2Ik_GGAjkyRM_JkP3GU/edit); the four forwarded EMLs from the prior review; the new aggregate statistics and full student-trends PDF. Raw university address rows and email contacts are not published.

## Today's pitch fit

From Ved's supplied Pitch List: **ISD #52**, earlier rental-registration identification; **ISD #53**, stronger housing complaint follow-up. The demo supports exploring patterns and questions, not verified registration status or a staff case queue.

Ask: which registry, inspection outcomes and verified-repair fields could a small pilot use? Who checks ambiguous address/unit matches? How should success be measured?

## Data actually added

| Source | Extract | Limit |
| --- | --- | --- |
| [RentSmart](https://data.boston.gov/dataset/rentsmart) | 688 month/type aggregate rows, 2024–2026; four neighborhoods; 72 bounded public examples | Source rows, not unique incidents; six latest examples per area/year; current month/year partial. |
| [Building/property violations](https://data.boston.gov/dataset/building-and-property-violations1) | 17,454 deduplicated case/code/date/SAM signatures; citywide code families | Recorded dates and source labels do not prove repairs or responsibility. |
| [Assessment FY2026](https://data.boston.gov/dataset/property-assessment) | 65 exact parcel rows for examples | Name agreement is not owner-at-event-date or unit responsibility. |
| [Student Housing Trends 2023](https://www.boston.gov/sites/default/files/file/2024/06/Boston%20Student%20Housing%20Report_Final.pdf) | Tables 7/11: historical city trend and five ZIP totals | 41,123 city total versus 36,859 located students; incomplete locations. ZIPs differ from neighborhoods; no student/property join. |
| [City problem-property page](https://www.boston.gov/government/cabinets/operations-cabinet/problem-properties-boston) | 14 rows as displayed when reviewed October 14 | City designation only; page freshness/repair status not independently established. |

The older Clerk 2021–2022 statistics were reviewed but not mixed into the 2023 trend: definitions/years differ. The student report's executive summary has inconsistent older figures; the demo cites its explicit Tables 7/11.

## References and gaps

All four Spark repository heads match the prior reviewed commits; retained the prior review and pinned references. New graphs use official Boston data, rather than the undated/fuzzy owner joins in historic software exports. No external pipeline code executed/copied.

Toronto's official RentSafeTO page separates evaluation, violations and tenant resources; that distinction informs the lenses. Chicago/NY and the old Netlify site are references, not Boston datasets. MAPC is a JavaScript portal without a verified export in this task. Court status, live SAM matching and rental registration remain unverified; no court scraping or automatic owner merging. The 2023 scofflaw proposal is historical, not a legal classification applied here.

## Quick demo

1. Change neighborhood/year; click a month or report-type bar.
2. Generate a blue demo review; switch perspective or show another example.
3. Open an example → trace parcel → inspect responsibility gaps → generate its scenario.
4. Switch to City code or Student context, then open the Pitchfest questions.

Reviews are deterministic demo scripts grounded in the selected counts. No live AI call. Only Landlords changed; the other screens and their older snapshots are preserved.

Refresh this page's data: `node scripts/refresh-landlord-lab.mjs`. Published report/problem-page aggregates are manually reviewed in landlord-context.json; review source changes before replacing them. Republish using `npm run deploy:pages` and check the live URL.

## Checked release

[Open Landlords](https://vedantkejariwal.github.io/xc475-mvp1-demo/#landlords). Source 18fc0ea: lint/build, 20 desktop/phone checks and GitHub CI passed. Published build f245df88 passed all eight screens and focused graph/review interactions at both widths. Main unchanged; team/City review remains.
