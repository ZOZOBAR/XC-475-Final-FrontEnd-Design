# NestQ — MVP2 Design-to-Development Handoff V2

**To:** Vardan and the NestQ engineering team  
**Status:** Implementation-ready *specification draft*; **not** implementation-verified  
**Basis:** `NESTQ_DESIGN_SYSTEM_V2(2).md` (2026-11-08), the current interaction-state boards, and the approved design decisions.  
**Scope:** Incremental React UI implementation and integration with **existing, verified** data/API behavior. Not a backend redesign.

> **Core principle:** *Where is your nest? — From Uncertainty to Belonging.* Build a warm, approachable, trustworthy **rental decision-support** interface. **Evidence before judgment; feedback before friction.** Do not imply NestQ brokers rentals, verifies individual properties from neighborhood statistics, or has built planned features.

## 0. Read this first — precedence and approvals

1. **Approved visual foundation:** [Dashboard V2.1 Default](https://www.figma.com/design/8or8MacZe9zexbX5asF8x1/XC475-Design-Workspace?node-id=481-159) and [Expanded](https://www.figma.com/design/8or8MacZe9zexbX5asF8x1/XC475-Design-Workspace?node-id=481-242).
2. **Approved cross-page styling:** [Explore V1.1 Visual Aligned](https://www.figma.com/design/8or8MacZe9zexbX5asF8x1/XC475-Design-Workspace?node-id=494-159).
3. **Existing behavior and data:** [MVP1 working demo](https://vedantkejariwal.github.io/xc475-mvp1-demo/), plus the **actual current repository and API contracts**, which Vardan must inspect. Demo behavior must not be silently replaced with mock behavior.
4. **Interaction visual references:** [Button default/hover/pressed](https://www.figma.com/design/8or8MacZe9zexbX5asF8x1/XC475-Design-Workspace?node-id=531-159), [additional button states](https://www.figma.com/design/8or8MacZe9zexbX5asF8x1/XC475-Design-Workspace?node-id=544-183), [navigation/cards/save/toggle](https://www.figma.com/design/8or8MacZe9zexbX5asF8x1/XC475-Design-Workspace?node-id=539-171), [search/filter/disclosure/compare](https://www.figma.com/design/8or8MacZe9zexbX5asF8x1/XC475-Design-Workspace?node-id=542-183).
5. **Truthfulness and accessibility outrank visual fidelity.** If the sources conflict, flag the conflict to the team before implementing.

**Figma workspace:** [MVP2-design](https://www.figma.com/design/8or8MacZe9zexbX5asF8x1/XC475-Design-Workspace?node-id=119-159). **Do not use old Explore V1.0 styling** as the target. Visual approval does **not** mean the feature, API, or responsiveness is implemented.

## 1. Implementation boundaries / non-goals

- Audit routes, framework version, components, styling approach, state management, API client, and test coverage **before writing code**. Do not assume a particular router, library, backend, or database.
- Keep existing MVP1 filters, counts, trends, record detail, evidence provenance, and direct routes functional. Refactor in small, reviewable changes; no full rewrite.
- **Frontend React:** layout, type, CSS, navigation state, hover/pressed/focus, transitions, form state, temporary compare selection, loading/error presentation, and accessible announcements.
- **Backend:** authoritative records and only those persisted actions actually supported by verified APIs. **CSS effects and UI animation are not backend tasks.** Do not invent endpoints or persistence.
- Roommate matching / CONNECT is **future concept only**, not a functioning matching feature; do not fabricate profiles or match percentages.
- Avoid fabricated listings, rent estimates, travel times, map markers, landlord scores, complaint verdicts, or “live AI” claims. Clearly label demo placeholders and scripted previews.
- Do not add a UI library, state manager, motion library, or API framework unless the existing project genuinely needs it and the team approves.

## 2. Visual tokens — approved colors, typography and material

### 2.1 Color tokens (approved baseline)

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

**Semantics:** brand brown = primary action; blue = links, interaction and focus; coral = attention/destructive action **with explanatory text**; teal = data visualization. Coral is **not** an automatic unsafe-neighborhood or bad-landlord judgment. Never use color as the only state indicator. Check actual contrast against final surfaces, including disabled text.

### 2.2 Font use (approved families; metrics must be measured)

- **DM Sans:** logo/brand, global navigation, section headings, major CTAs, concise high-priority labels.
- **IBM Plex Sans:** body, descriptions, evidence/source notes, metadata, dense tables, charts and data labels.
- Establish a reusable typography scale after **inspecting the actual Figma text nodes**: record family, weight, size, line-height, letter spacing and responsive changes in a `tokens` file. **No final px typography numbers have been measured/approved in this document.**
- Keep a clear heading → section → body → caption hierarchy; prevent truncation of critical evidence and sources. Load fonts explicitly and define robust fallbacks.

### 2.3 Depth / warm neumorphism

- **Raised:** cards and primary actionable surfaces; restrained top-left light and bottom-right shadow.
- **Recessed:** search, inputs, bounded data areas and pressed controls; use inner shadows with readable boundaries.
- **Flat:** long text, labels, dense tables, evidence rows. Not everything needs elevation.
- **Dark solid Primary and Danger:** use compact contact shadows, not a large detached floating halo. Hover is perceptibly different from default, but still attached to the page. Pressed changes to inset treatment.
- Keep a **single light direction** across the product. Use the [neumorphism generator](https://neumorphism.io/#55b9f3) only as a lighting exploration tool: its example blue and CSS are **not NestQ tokens**.
- **Measurements still required from Figma:** actual fills, radius, border, blur, offsets, spreads, opacities, component dimensions, paddings and shadow stack for each variant. Do not copy guessed shadow numbers from screenshots.

### 2.4 Layout and responsive spacing

- Dashboard sets the **visual language, not a universal layout template**. Each page retains its own information hierarchy.
- Keep navigation treatment, content gutters, card radii, internal padding, alignment and spacing consistent **where functionally comparable**.
- `8/16/24/32/48/64px` spacing and a 12-column desktop grid are **proposals only**, not measured approvals. Inspect Figma and existing code before finalizing tokens.
- Validate desktop, tablet and narrow mobile: reading order, touch targets, overflow, tables, search/filter access, focus visibility and long text. Do not invent breakpoints as approved design values.
- Preserve source notes, caveats and missing-data labels when space is tight; don't hide essential facts behind hover-only UI.

## 3. Component state contract (React behavior + visual intent)

**Important distinction:** `hover` is transient; `pressed` is momentary; `focus-visible` is input-modality feedback; `selected`/`saved`/`on` are persistent UI states; `success` is an action outcome; `disabled` means action unavailable. **Do not conflate Selected with Confirmed or apply a persistent inset state to ordinary action buttons.**

| Component | Required states | Behavior / visual handoff | Accessibility / caveat |
|---|---|---|---|
| Neutral / secondary / primary / danger button | Default, Hover, Pressed, Focus Visible, Disabled; Loading/Success/Error when relevant | Default raised; hover slightly lifted/stronger contact shadow; pressed inset; blue focus ring; disabled readable but clearly unavailable | Use real `<button>`; native `disabled` where appropriate. A generic `Continue`, `Remove`, or `Change Neighborhood` **does not** stay selected after click. |
| Navigation | Current route, other item Hover, Focus Visible, route change | **Current route remains marked while another item is hovered**; route indicator moves only after actual navigation | Semantic `<nav>` and `aria-current="page"`; keyboard operable. |
| Property/result card | Default, Hover (if interactive), Focus, Details action | Card may lift subtly; link gets clearer emphasis. **Only animate the whole card as clickable if the whole card is actually a click target.** | Prefer explicit “View details” link; do not nest conflicting click targets. Opening details is a navigation outcome, not `Selected`. |
| Compare selection | Unselected, Hover, Pressed, Selected, Deselected | Selected persists; text + check icon; clicking again deselects; count updates immediately | Announce selection state (`aria-pressed` for toggle buttons); do not equate `Selected` with permanent confirmation. |
| Save / shortlist | Unsaved, Saving, Saved, Error/Retry | Show text/icon status; use brand brown/blue for saved, **not danger red**; rollback if save fails | Persistence only if real API/storage exists; don't claim cross-device sync otherwise. |
| Toggle | OFF, Hover/Focus, ON, Disabled | Thumb moves; ON remains until toggled; warm surface and clear label | `<button role="switch" aria-checked>` or accessible native checkbox. **Roommate demo remains OFF / future-only unless approved.** |
| Search | Idle, Focus, Typing, Results, No Results, Error | Recessed input, visible blue focus, clear action; truthful empty state | Visible label; keyboard submit/clear; distinguish zero matches from unavailable source. |
| Filter chips | Default, Hover, Selected, Clear | Selected remains and updates **real** result set/count; clear reverses filter | Keyboard-operable; selected state not color-only. |
| Expand / collapse | Collapsed, Hover/Focus, Expanded | In-page progressive disclosure; chevron changes direction; content appears without changing evidence scope | `aria-expanded`, `aria-controls`; essential caveats must remain available. |
| Compare progress / CTA | 0, 1, eligible selection count, action | Show count and next step. Example board illustrates **0/1/2** but **does not approve a 2-home maximum or minimum** | Derive eligibility from **confirmed product requirements**, not Figma sample numbers. Explain disabled CTA. |
| Tooltip / evidence details | Closed, Trigger Focus/Hover, Open | Explain definitions, data scope and source; do not bury essential limitations | Accessible trigger, dismissible, readable on touch/keyboard. |
| Async feedback | Idle, Pending, Success, Error, Retry | Prevent duplicate actions; show progress and actionable failure | Accessible status/live region; never show success before server confirmation unless clearly optimistic and reversible. |

### 3.1 Motion specification — **provisional engineering proposal**

Use CSS transitions rather than a new animation library for simple effects. Suggested starting values, **not Figma-measured or approved tokens**:

```css
.nestq-interactive {
  transition: transform 180ms ease-out, box-shadow 180ms ease-out,
              background-color 180ms ease-out, border-color 180ms ease-out;
}
@media (hover: hover) and (pointer: fine) {
  .nestq-interactive:hover:not(:disabled) { transform: translateY(-2px); }
}
.nestq-interactive:active:not(:disabled) { transform: translateY(1px) scale(.985); transition-duration: 90ms; }
.nestq-interactive:focus-visible { outline: 3px solid var(--color-interactive); outline-offset: 3px; }
@media (prefers-reduced-motion: reduce) {
  .nestq-interactive { transition: none; }
  .nestq-interactive:hover, .nestq-interactive:active { transform: none; }
}
```

Use **component-specific** shadow tokens measured from Figma; don't use the example CSS as a final full style. Hover should be perceptible without excessive floating; pressed must feel inset; focus should not depend on shadow alone. Typical disclosure/toggle transition starting range **180–220ms**, subject to prototype review. Never require hover for touch functionality.

### 3.2 Interaction rules for frontend state

- Navigation: derive active item from actual route; hover must not overwrite it.
- Compare: maintain a single source of truth for selected IDs; derive count and CTA eligibility; selection persists until deselection or explicit reset; do not hard-code 2 unless the team confirms the rule.
- Save: determine if persistence is local, session-based or server-backed; label behavior accordingly; handle pending/error/rollback.
- Search/filter: keep query, filters, results and counts synchronized; distinguish **no matches**, **unavailable data**, **not verified**, and **coming later**.
- Disclosure: maintain expanded state per relevant panel; preserve meaningful context and scroll/focus behavior.
- Buttons: selected/pressed/success/disabled are separate states; destructive `Remove` should show an appropriate result or undo flow, not “Selected.”

## 4. Page-by-page reproduction map

| Page | Main job | Visual / interaction priorities | Evidence boundary |
|---|---|---|---|
| Dashboard V2.1 | Understand current area evidence | Warm nav; overview-first; default → expanded on same page; filters/charts/trends; clear source notes | Never generate an unsupported “safety score.” |
| Explore V1.1 | Search and evaluate candidate contexts | Search/filter-first, result cards, relevant map/list treatment; consistent raised/recessed materials | Do not imply rental brokerage or fabricate listings/map pins. |
| Neighborhoods | Understand area trade-offs | Summary + verified lifestyle/transit context + evidence | Area context **not** a verdict about a particular listing. |
| Shortlist V1.1 | Save and revisit candidates | Empty/saved states; selected-for-compare; selection count; explicit details links | No fake persistence or commute-to-property claim. |
| Compare | Compare supported attributes side-by-side | Clear alignment; selected candidates; missing-field indicators; back to evidence | Never fabricate comparable data where coverage differs. |
| Landlord & Property Evidence | Review before-you-rent records | Entity identification, sourced records, timeline, caveats, link to original source | Complaints ≠ verified misconduct; no invented reputation score. |
| Roommate / CONNECT | Future concept only | Clearly labeled optional demo OFF, if approved | No live matching, fabricated people or percentages. |

**Cross-page QA:** compare each route side-by-side with Dashboard V2.1 **and** Explore V1.1 at similar zoom; check navigation height and style, type hierarchy, content width, radius, depth, gutters, evidence labels, loading/error behavior and responsive variants. Do **not** force Dashboard's exact card arrangement onto other routes.

## 5. Data provenance and product language

For every evidence-related record or metric, preserve available **source, date/period, geographical/entity scope, method/coverage and limitations**. Use these distinct states:

- **No records found:** completed query returned zero matches; not proof of safety.
- **Data unavailable:** source missing, offline, or outside coverage.
- **Not verified:** association/claim lacks verification.
- **Coming later:** design/roadmap only, not implemented.

Never infer individual property quality, landlord culpability or roommate compatibility from area-level statistics. No fake precision, invented safety ratings, or claims that a visual prototype is connected to live services.

## 6. Practical engineering plan for Vardan

**Phase A — audit (no UI rewrite):**
1. Identify actual repo, app entry points, routes, component inventory, CSS framework/theme, font loading, state management and responsive setup.
2. Inventory existing MVP1 behaviors and API/data contracts. Mark each desired MVP2 action as **already supported / frontend-only / needs team decision / unsupported**.
3. Measure Figma nodes for font metrics, spacing, dimensions, radius, borders and effects; record the measurements in a shared token sheet. **If Figma access is unavailable, request exported Dev Mode measurements; do not invent exact tokens.**
4. Confirm product rules: compare eligibility/max, card click target, save persistence, search coverage, toggle/roommate scope, and allowed placeholders.

**Phase B — shared frontend primitives:**
5. Add approved color/font tokens; implement accessible Nav, Button, Card, Input, FilterChip, Toggle, Disclosure and status feedback using the existing stack.
6. Wire visual variants to actual state, including `:hover`, `:active`, `:focus-visible`, `disabled`, selection, pending, success and error. Avoid adding CSS state that does not correspond to behavior.
7. Preserve existing APIs, record IDs, links, counts, charts and source provenance.

**Phase C — route-by-route integration:**
8. Implement and review **one route at a time**, prioritizing the existing working core flow. Avoid changing multiple routes and backend contracts in the same unreviewed patch.
9. Compare screenshots at consistent viewport sizes with approved Figma references; inspect interactions manually with mouse, keyboard and touch.
10. Run regression tests, accessibility checks and a demo walkthrough before marking anything verified.

**Phase D — sign-off:**
11. Produce a short implementation matrix: component/page, design reference, implemented status, verified behavior, outstanding deviations, API dependency and screenshot.
12. Obtain design approval for deviations; tag each deliverable **Draft**, **Visual Direction Approved**, or **Implementation Verified**. Only the last means tested in the running app.

## 7. Acceptance criteria / QA checklist

- [ ] Exact color tokens used; measured Figma font, padding, radius and shadows documented (or explicitly pending).
- [ ] DM Sans/IBM Plex Sans roles consistent; headings and evidence labels readable; no invented font metrics passed off as approved.
- [ ] Nav active persists while another item hovers; `aria-current` correct; keyboard focus visible.
- [ ] Button default/hover/pressed visibly different; pressed transient; selected persistent only for selectable controls; disabled truly non-actionable.
- [ ] Dark CTA shadows remain close to surface, not exaggerated floating; warm light direction consistent.
- [ ] Cards only signal clickability where click targets exist; details navigation works.
- [ ] Search/filter results and counts stay synchronized; empty/unavailable/error states distinct.
- [ ] Compare selection and CTA eligibility match **confirmed** requirements; selected count updates and deselection works.
- [ ] Save states reflect actual persistence, with error handling; no false success or cross-device-sync claim.
- [ ] Expand/collapse, toggle, focus, keyboard, reduced-motion and touch paths work.
- [ ] All charts/records retain sources, dates, scope, limitations; no unsupported safety/landlord/roommate conclusions.
- [ ] Existing MVP1 paths remain functional; responsive and accessibility regression tests pass.
- [ ] Figma visual boards are not misrepresented as interactive prototypes or production functionality.

## 8. Questions that must be resolved before implementing dependent behavior

1. Which repository/branch and frontend framework/router are canonical now? Which endpoints are actually available?
2. What are the approved **compare selection** min/max rules? The visual example uses two only for illustration.
3. Is the **whole property card** clickable or only the explicit details link?
4. Is **Save Home** persisted on a server, local storage, or demo-only? What is the error/undo behavior?
5. Which Explore searches/filters and Neighborhoods/Compare evidence fields are backed by real data?
6. Should the **Roommate** toggle remain a clearly marked, nonfunctional concept in MVP2?
7. Which Figma components are authoritative for final typography/shadow/radius measurements, and who approves deviations?

## 9. Explicit design freeze / change control

Dashboard V2.1 remains the foundational visual direction; Explore V1.1 is the approved cross-page adaptation. Do not silently overwrite approved designs, rebuild MVP1, create additional mock features, or change data contracts. Reopen decisions only for **verified usability/accessibility issues, data integrity, implementation constraints, or explicit team approval**. Prefer targeted corrections over cosmetic iteration.

---

**Handoff note:** This document tells engineering *what to reproduce and what to verify*, not that the implementation is already complete. Figma = design reference; React = interactive browser UI; backend = validated data/persistence services. Confirm unresolved rules with the team before coding them into product behavior.
