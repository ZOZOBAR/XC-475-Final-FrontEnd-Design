# CIVUE design and evidence handoff

October 19, 2026 · MVP1-Final

## Visual reference

[Hi-Fi V2](https://www.figma.com/design/8or8MacZe9zexbX5asF8x1/XC475-Design-Workspace?node-id=202-159), not the old RIAI or rejected V1.

| Browser view   | Figma screen |
| -------------- | ------------ |
| Home           | 202:160      |
| Explore        | 202:205      |
| Property       | 202:254      |
| Compare        | 202:292      |
| Decision Check | 202:343      |

DM Sans + IBM Plex Mono; warm #F8F7F3, Andover #6D7E77, sand #EBDCC7, supporting #A5C8D1 and #D8A37B. Native Figma Glass is approximated with CSS blur/translucency only on floating captions/controls. Smaller buttons use a darker green for readable white text. Responsive grids preserve desktop composition and stack on phones.

Intentional adaptations: replace placeholder bars with useful sample values; actual sample counts replace 24/100%-to-10% examples; add direct Neighborhoods / Landlords links to retain existing routes; add flat Review / Charts / Records context; checklist starts unmarked rather than suggesting verification already happened.

## Assets

132 nonempty local files downloaded from the supplied Figma contexts: two illustrative building PNGs plus vector map layers. Map vectors remain external SVG files in public/civue; root dimensions/paths were not rewritten. Generated layer components preserve the placements for 205:159 and 205:352; cover scaling prevents blank strips on phones. The Figma screen screenshots are QA references, never an implemented page image.

Building slots now use five credited Wikimedia Commons neighborhood photographs with verified location/license metadata. See image-sources.md and the published credits page. These are not the fictional listings or current condition evidence. The original supplied PNGs are retained as design assets, but no longer used in housing slots.

Local fonts from the official Google Fonts repository:

- https://github.com/google/fonts/tree/main/ofl/dmsans
- https://github.com/google/fonts/tree/main/ofl/ibmplexmono

OFL license files included beside fonts. No temporary Figma URL in runtime code.

## Evidence across the journey

- Home: historical Boston student context + Allston review card.
- Explore: selected area/month/type context beside filtered sample homes.
- Property: public area data, flat record selection and a clearly illustrative educational scenario.
- Compare: separate A/B coverage; no city score or invented property match.
- Decision: source context, questions, user-marked checklist and notes/export.
- Shortlist/Areas/Landlords: same source adapters and original analysis preserved.

Current public snapshots remain October 13/14, not refreshed silently on October 19. RentSmart: four neighborhoods, 2024–2026; 72 bounded report examples. Assessment: exact parcel/name comparison only. BPV code totals citywide; student tables historical 2023. No raw student addresses, email contacts or court data published.

Unknown ≠ negative. Complaint ≠ verified violation or unresolved repair. Source rows ≠ unique homes. A public owner name does not establish responsibility. Real records are not assigned to mock listing IDs.

## Publishing

Source: same private xc475Codebase repository, branch MVP1-Final forked at 23fd531.
Hosting: existing public xc475-mvp1-demo/gh-pages, compiled files only.
Old mvp1Demo and main remain untouched. Re-run build/checks before npm run deploy:pages.

## Feedback applied October 19

Sources: Oct 5 instructor Doc; supplied Fall_2026_XC475_Feedback_Abuja.xlsx, Abuja C2:C13; #project-riai (Oct 15 feedback file and MVP scope clarification), checked through Oct 19.

- C3/C5/C8: human neighborhood/home imagery, visible dummy labels and credits; AI sits inside the page.
- C2/C4/C8/C9: distinct Allston green, Brookline coffee/sand, Fenway blue and Brighton warm-earth themes. Design hypotheses, not measured safety or resident labels.
- C6/C7/C13: flat evidence views, a single record inspector, larger graph labels and clear next actions; schematic map keeps its visible no-directions label.
- C3/C5/C11/C12: keep DM Sans/Plex and the Figma grid. Sentence-case neighborhood headlines, softer surfaces and consistent controls.
- User override: remove all nested details/summary UI. Standard native selects remain for year, budget and area values; these are inputs, not drill-down navigation.
- Five original public snapshots/importers remain dated Oct 13/14. No invented fresh count, listing availability, verified repair or legal classification.
