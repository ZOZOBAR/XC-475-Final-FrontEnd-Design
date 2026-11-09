# NestQ — Design System V1

**Status:** Working handoff standard · Dashboard V2.1 visual direction approved  
**Date:** 2026-11-08  
**Audience:** Design, frontend, and AI-assisted implementation teams  
**Scope:** Shared UI/UX rules for NestQ pages; **not** a backend redesign or a declaration that future features are built.

## Source of truth and decision order

1. Approved **Dashboard V2.1** frames define the visual direction: [Default](https://www.figma.com/design/8or8MacZe9zexbX5asF8x1/XC475-Design-Workspace?node-id=481-159) · [Expanded](https://www.figma.com/design/8or8MacZe9zexbX5asF8x1/XC475-Design-Workspace?node-id=481-242).
2. Existing [MVP1 demo](https://vedantkejariwal.github.io/xc475-mvp1-demo/) defines the working behavior/data baseline. Preserve its supported functionality and evidence provenance.
3. Product story and team scope govern content and prioritization. If a visual rule conflicts with accurate data or accessibility, **accuracy and accessibility win**.
4. Values and colors below are the currently agreed visual baseline. Exact shadows, dimensions, breakpoints, and component variants require inspection of the Figma implementation before being called final.

**Central rule:** Use the Dashboard as the **visual source of truth, not a layout template**. Shared design language; different page structures.

## 01 · Design philosophy

**Brand story:** *Where is your nest? — From Uncertainty to Belonging.*

**Product direction:** A rental decision-support experience for students and newcomers. Help people understand evidence and trade-offs before making decisions; do not pretend to make the decision for them.

- **Evidence Before Judgment:** Show source, time, scope, limitations, and uncertainty. A complaint is not proof of an unsafe property; missing evidence is not a negative rating.
- **Hierarchy Before Symmetry:** Make the next decision and most useful facts easy to find; visual balance is secondary.
- **Feedback Before Friction:** Every action should have a comprehensible response.
- **Visual Hierarchy Before Visual Styling:** Decorative effects must support comprehension.
- **Progressive Disclosure:** Begin with essential facts; reveal depth on demand.
- **Warm · Approachable · Trustworthy:** Soft material cues, readable text, calm information density.

**MVP1 → MVP2 experience shift:** From *making data available* toward *making data understandable and approachable*, while keeping the existing functional baseline intact.

## 02 · Visual identity and semantic tokens

### Colors

| Token | Hex | Intended use |
|---|---|---|
| `--color-canvas` | `#F8F4F0` | Page background |
| `--color-surface` | `#FFFFFF` | Raised content cards |
| `--color-recessed` | `#F0E6DF` | Inset controls and bounded data surfaces |
| `--color-brand-primary` | `#6E5546` | Primary CTA and brand emphasis |
| `--color-brand-soft` | `#E5D1C4` | Warm supporting surfaces |
| `--color-taupe` | `#C9B7A7` | Quiet borders/accents |
| `--color-interactive` | `#567CBD` | Links, selected filters, interaction cues |
| `--color-data` | `#577C8D` | Data visualization |
| `--color-attention` | `#E85A4F` | Evidence requiring attention, with explanatory text |
| `--color-slate` | `#8E9CA3` | Muted secondary visualizations |
| `--color-text` | `#2E2E2E` | Main text |
| `--color-text-muted` | `#686868` | Secondary text |
| `--color-divider` | `#DEDEDC` | Dividers and separators |

**Color semantics:** Coral must not automatically label a neighborhood, landlord, or person “bad.” Never rely on color alone to convey meaning. Check contrast for all states before shipping. Neighborhood-specific palettes are **not approved**.

### Type

- **DM Sans:** Brand, navigation, headings, key actions.
- **IBM Plex Sans:** Body copy, labels, evidence, dense data.
- Maintain distinct heading/body/caption hierarchy. Prefer readable data labels to decorative large numbers.
- Exact font sizes, weights, line heights, and responsive scales: **TBD from Figma**; do not invent final design tokens.

## 03 · Material and depth

Use restrained **warm neumorphism** to communicate affordance and grouping—not to decorate every element.

### Interactive material reference

**Neumorphism.io (interactive CSS generator):** https://neumorphism.io/#55b9f3

Use this reference to explore **light direction, shadow distance, blur, intensity, border radius, and raised versus inset surfaces**. The URL's `#55b9f3` is the generator's example blue background, **not an approved NestQ color token**. Reproduce the *material behavior* using NestQ's warm palette and the approved Dashboard V2.1 Figma frames. Do not copy the site's sample CSS, blue color, or shadow values directly into production.

**Practical handoff workflow:** Choose a NestQ surface color → preview a subtle raised or inset treatment in the generator → compare it with Dashboard V2.1 → document the approved CSS shadow values only after visual and accessibility review.

| Surface | Purpose | Guidance |
|---|---|---|
| Raised | Main cards, primary actions | White/warm surface, subtle consistent light and shadow |
| Recessed | Search, inset controls, bounded map/data region | Slightly darker warm fill; clear boundaries and labels |
| Flat | Text, metadata, dense tables, small tags | Keep crisp; avoid excessive shadows |

- Use one coherent light direction throughout the app.
- Reserve strong visual emphasis for meaningful actions and critical evidence.
- Interactive controls must be recognizable without shadows; provide visible borders/focus indicators as needed.
- **Shadow values, radii, and elevation levels are provisional** until measured in the approved frames.

## 04 · Layout and spacing

- Each page must have one clear primary task, visible navigation, and an obvious content hierarchy.
- Prefer **Overview → Supporting context → Detailed evidence** where appropriate.
- Use consistent card padding, gutters, header alignment, and content widths across pages.
- An 8px-based spacing scale (`8/16/24/32/48/64`) is a **proposal**, not a measured Figma specification.
- A 12-column desktop grid and responsive breakpoints are **implementation proposals**, not approved facts. Validate against existing layouts and real content.
- On narrow screens, prioritize reading order, filter access, table overflow behavior, and touch target usability.

## 05 · Reusable UI components

| Component | Shared requirement |
|---|---|
| Global navigation | Consistent NestQ branding, active page, keyboard access |
| Primary CTA | Brand-brown, unmistakable action state |
| Secondary CTA | Lower emphasis, clear label and focus/disabled states |
| Card | Shared surface/radius/depth treatment; content-specific layout |
| Search | Accessible label, visible input state, clear/reset behavior |
| Filter/chips | Selected state, removable selection, understandable result changes |
| Data chart | Units, period, source, labels, and non-color interpretation |
| Evidence row | Source, date, category, record scope, and details affordance |
| Tooltip/expand | Discoverable trigger, keyboard support, no hidden essential facts |
| Loading/empty/error | Explain status accurately and give useful next action |

**Empty-state vocabulary must stay distinct:**

- **No records found:** A completed search/filter returned no matching records; this is not a safety judgment.
- **Data unavailable:** Source coverage is absent or inaccessible.
- **Not verified:** A claim or association has not been independently established.
- **Coming later:** Planned feature, not a working feature.

## 06 · Interaction and accessibility

- **Progressive disclosure:** The Dashboard’s Default → Expanded behavior keeps the default overview visible and reveals detail **on the same page**. Other pages may use a different pattern if their task requires it.
- Every interactive element needs hover (where relevant), pressed, focus-visible, disabled, loading, success, and error states as applicable.
- Filters must update the correct underlying records; charts and counts must stay synchronized.
- Preserve direct navigation to useful pages where possible; do not force users through a survey/intake flow.
- Ensure keyboard navigation, readable contrast, sensible focus order, semantic labels, and screen-reader-friendly status messages.
- Do not hide sources or caveats inside hover-only tooltips.

## 07 · Page-specific design guidance

These are **design guidelines**, not claims that all pages or functions are currently implemented.

### Dashboard / Neighborhood Evaluation
- **Role:** Understand the current area or housing context and inspect evidence.
- **Pattern:** High-priority overview → expandable detail; preserve public-record categories, filters, trends, source notes, and existing MVP1 capabilities.
- **Avoid:** Turning evidence into an unsupported safety score.

### Explore
- **Role:** Find neighborhoods or candidate housing contexts.
- **Pattern:** Search/filter-first with appropriate map or result-list layout; use real available data only.
- **Avoid:** A Zillow-like shopping interface that implies NestQ brokers or completes rental transactions.

### Neighborhoods
- **Role:** Explain neighborhood context and trade-offs.
- **Pattern:** Summary, transport/lifestyle context where verified, evidence with scope and source.
- **Avoid:** Presenting unverified rent, commute, or amenity estimates as facts.

### Landlord & Property Evidence
- **Role:** Support **before-you-rent** checks using sourced records.
- **Pattern:** Entity identification → records and timelines → source and uncertainty → follow-up questions.
- **Avoid:** Converting complaints into a definitive landlord reputation score or making unverified allegations. “Landlord Reputation” is a product direction; evidence-led review is the responsible current framing.

### Compare
- **Role:** Reveal differences and trade-offs among selected options.
- **Pattern:** Aligned side-by-side attributes; show missing fields explicitly.
- **Avoid:** Fabricated apples-to-apples comparisons where coverage differs.

### Shortlist
- **Role:** Help users revisit and organize candidate options.
- **Pattern:** Compact scannable items, saved state, links back to evidence.
- **Avoid:** Implying persistence or synchronization unless implemented.

### Roommate Matching — Future / CONNECT
- **Role:** Long-term vision for matching compatible budgets, needs, and living preferences.
- **Current status:** **Not a completed MVP2 feature.** Only create clearly labeled concept/roadmap UI if the team explicitly chooses to show it.
- **Avoid:** Fake match percentages, fake user profiles, or implying active matching.

## 08 · Developer handoff and implementation guardrails

**Priority:** Preserve the existing working MVP1 behavior and data integrity; update the presentation layer incrementally.

1. Audit current routes/components before editing. Reuse existing components and data contracts.
2. Create a centralized token layer (CSS variables or existing theme system), but **do not** impose a new styling library solely for this handoff.
3. Implement shared primitives (navigation, buttons, cards, inputs, filter states) without forcing identical layouts.
4. Keep existing filters, category counts, record detail, trend views, links, and provenance working after restyling.
5. Do not modify backend/data-processing behavior unless a separately approved functional bug requires it.
6. Mark scripted AI previews as **scripted**; do not describe them as live model output.
7. Never invent rental, transit, landlord, roommate, or map data to fill visual gaps.
8. Run visual, functional, responsive, and accessibility checks on each updated route.
9. Distinguish **Implemented**, **Designed**, and **Planned** in demos and presentations.

### Suggested token starter (illustrative; not a complete final theme)

```css
:root {
  --color-canvas: #F8F4F0;
  --color-surface: #FFFFFF;
  --color-recessed: #F0E6DF;
  --color-brand-primary: #6E5546;
  --color-brand-soft: #E5D1C4;
  --color-taupe: #C9B7A7;
  --color-interactive: #567CBD;
  --color-data: #577C8D;
  --color-attention: #E85A4F;
  --color-slate: #8E9CA3;
  --color-text: #2E2E2E;
  --color-text-muted: #686868;
  --color-divider: #DEDEDC;
  --font-display: "DM Sans", sans-serif;
  --font-body: "IBM Plex Sans", sans-serif;
}
```

### Per-page acceptance checklist

- [ ] Preserves existing functional paths and truthful data behavior.
- [ ] Matches V2.1 brand palette, typography, and restrained depth language.
- [ ] Maintains page-specific hierarchy rather than copying Dashboard layout.
- [ ] Exposes sources, dates, caveats, and missing data honestly.
- [ ] Supports keyboard, responsive layout, readable contrast, and visible interaction feedback.
- [ ] Uses no fake features, scores, profiles, or unsupported claims.

## Deferred decisions / not in V1 scope

- Exact Figma-measured spacing, radii, shadow, type scale, and breakpoint tokens.
- Full component library or exhaustive Figma variants.
- Neighborhood-specific color systems.
- Backend, matching algorithm, or AI service architecture.
- Full redesign of every page or a new Dashboard V2.2.
- MVP2 slide deck or presentation script.

---

**Design freeze rule:** Dashboard V2.1 is the approved visual baseline. Reopen it only for verified usability/accessibility issues, factual/data problems, or explicit team decisions—not cosmetic iteration for its own sake.
