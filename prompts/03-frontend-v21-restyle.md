# Ved — Brief: apply Siyu's Dashboard V2.1 design system (one Claude Code session)

**For:** Claude Code (CLI, Cursor), Ved's GitHub, local clone of `VedantKejariwal/xc475Codebase`.
**Goal:** Restyle the existing screens to Siyu's approved Dashboard V2.1 (warm neumorphism, brown/cream palette, DM Sans + IBM Plex Sans) without changing data behavior. Branch `astra-v21-restyle` off `astra`. Draft PR against `astra`. **Run after** `astra-evaluation-api` lands or rebase on it, because the evidence cards need the `status` fields.
**Source of truth:** Siyu's `NESTQ_DESIGN_SYSTEM_V1.md` (ask Ved to drop it in `docs/design/` first) and Figma frames [V2.1 Default](https://www.figma.com/design/8or8MacZe9zexbX5asF8x1/XC475-Design-Workspace?node-id=481-159) · [V2.1 Expanded](https://www.figma.com/design/8or8MacZe9zexbX5asF8x1/XC475-Design-Workspace?node-id=481-242) · Explore V1.1 (491-243) · Compare V1.1 (505-159) · Landlord Evidence V1.0 (513-159) · Shortlist V1.1 (520-159, 520-206). Use the Figma MCP if connected; otherwise work from the markdown and the PDFs.

Paste everything below the line as the first message.

---

Follow `CLAUDE.md` at the repo root for comment format (Syntax / Logic / Connection) and the `changes/` log. Prompt file name for the log: `03-frontend-v21-restyle.md`.

You are restyling NestQ (`xc475Codebase`, branch `astra`, React + TypeScript + Vite, plain CSS). Read `docs/design/NESTQ_DESIGN_SYSTEM_V1.md` in full, then `src/App.tsx`, `src/screens.tsx`, `src/evidenceScreens.tsx`, `src/LandlordLab.tsx`, `src/components/*.css`, `src/index.css` and `tests/demo.spec.ts`.

Hard rules from the design doc: presentation only — do not change API calls, data logic, filters, counts or routes; accuracy and accessibility beat visuals; no neighborhood-specific palettes; no new styling library; coral never means "bad" on its own; sources and caveats never hidden in hover-only tooltips; mark scripted reviews "Scripted"; distinguish Implemented / Designed / Planned.

## Step 1 — token layer
Create `src/styles/tokens.css` with exactly the V1 tokens (`--color-canvas #F8F4F0`, `--color-surface #FFFFFF`, `--color-recessed #F0E6DF`, `--color-brand-primary #6E5546`, `--color-brand-soft #E5D1C4`, `--color-taupe #C9B7A7`, `--color-interactive #567CBD`, `--color-data #577C8D`, `--color-attention #E85A4F`, `--color-slate #8E9CA3`, `--color-text #2E2E2E`, `--color-text-muted #686868`, `--color-divider #DEDEDC`, `--font-display "DM Sans"`, `--font-body "IBM Plex Sans"`). Add provisional `--shadow-raised`, `--shadow-inset`, `--radius-card`, `--radius-control` and an 8px spacing scale, each commented "provisional until measured in Figma". Replace hard-coded colors across `src/**/*.css` with tokens; leave chart colors mapped to `--color-data` / `--color-slate` / `--color-attention`.

## Step 2 — primitives
Implement shared classes (or small components) for: global nav (tan pill bar, active underline, keyboard focus), primary CTA (brand brown), secondary CTA (white raised), card (raised), recessed well (search, map, data regions), chip/filter (selected + removable), evidence row, tooltip/expand (keyboard), loading/empty/error. Raised = one consistent light direction, soft shadow; recessed = `--color-recessed` fill with clear border. Every interactive element needs hover, pressed, focus-visible, disabled states. Check contrast for text on brand-soft and recessed surfaces; adjust the text token used, not the surface.

## Step 3 — screens, in this order
1. **Neighborhoods** → V2.1 Default + Expanded: "At a glance" cards (Rental market, Commute to campus, Transit access), recessed map region with Belief review / Evidence snapshot panel, CTA "View details & sources" that expands Detailed analysis on the same page (Public evidence overview, trend chart, categories, Public record explorer, Rental analysis, Neighborhood comparison, Evidence & sources collapsed). Every card reads `status` from the API and shows one of: No records found / Data unavailable / Not verified / Coming later.
2. **Explore** → V1.1: raised search/preferences well, grouped result cards with EXAMPLE tag, recessed location panel.
3. **Compare** → V1.1 layered cards, aligned attributes, missing fields shown explicitly.
4. **Landlords** → Landlord Evidence V1.0: entity → records/timeline → source/uncertainty → follow-up questions. No reputation score.
5. **Shortlist** → V1.1 empty and saved states.
6. Landing, Property, Decision: apply tokens and primitives; no layout redesign.
Keep existing `data-*` hooks and ARIA that tests rely on; if a selector must change, update the spec in the same commit.

## Step 4 — checks
- Playwright: all existing specs pass at both viewports; add a visual-smoke spec that screenshots each screen at 1440 and 390 into `tests/__screenshots__/` for the PR.
- Axe or Playwright accessibility scan on each screen; fix contrast and focus-order issues you introduce.
- `prefers-reduced-motion` respected; no essential fact only in a tooltip.
- `npm run verify` green.

## Step 5 — hand back
Push `astra-v21-restyle`, draft PR against `astra` with before/after screenshots per screen, the token file, the per-page acceptance checklist from the design doc ticked honestly, and open items (exact Figma-measured spacing/shadows, sprites, Siyu's review). Do not deploy, merge, or email.
