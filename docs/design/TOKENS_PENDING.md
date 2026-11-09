# NestQ tokens: measured vs pending

Measured 2026-11-09 from Figma file `8or8MacZe9zexbX5asF8x1` through the Figma MCP (`get_metadata`, `get_variable_defs`, `get_design_context`). Figma access worked. Measured values are in `src/styles/tokens.measured.css` (prefix `--m-`, not imported anywhere yet). Nothing was read off a screenshot.

## Read this first

- **Nodes opened:** Dashboard Default `481:159`, Dashboard Expanded `481:242`, Explore V1.1 `491:243`, boards `531:159`, `544:183`, `539:171`, `542:183`.
- **Wrong node id in the docs:** `494:159` (cited for Explore V1.1 in Design System V2 §09) does not exist in the file ("The provided node ID was not found in the file"). The frame named `NESTQ / MVP2 / EXPLORE V1.1 / VISUAL ALIGNED` is `491:243`. `490:159` (Explore V1.0) is also not found.
- **No Figma variables or styles exist.** `get_variable_defs` returned `{}` for every node. All values are raw layer properties, so there are no token names to import from Figma.
- **Scale is an assumption.** The page frames are 6449 units wide and flat (absolute rectangles and text, no auto layout). Lengths are divided by `k = 4.47877` (height of the one-hairline divider `481:218`), which makes the frame 1439.9 px wide and puts type sizes on whole pixels. The raw numbers are measured; "the frame stands for a 1440 px page" is inferred.
- **Board lengths are not scaled.** The four interaction boards have no scale reference, and the button master component `530:183` could not be opened ("This is an invalid node selection"). Board colours and opacities are usable; board lengths are kept in board units as `--m-raw-*`.
- Padding and gap values are differences between layer positions (text box edge to card edge), since no frame uses auto layout.

## Status by category

| Category | Token / role | Status | Measured value (node) | Provisional value in `tokens.css` |
|---|---|---|---|---|
| Colour | canvas, surface, recessed, brand-primary, brand-soft, interactive, data, attention, slate, text, text-muted, divider | measured (`481:159`) | Identical to `tokens.css` | Same 12 hex values |
| Colour | taupe | pending — needs Dev Mode export | Not used on any opened node | `#C9B7A7` |
| Colour | navigation bar fill | measured (`514:167`, `514:175`, `514:159`) | `#DAA275`, text `#FFFFFF`, active text `#2E2E2E` | No token exists |
| Colour | tertiary text, caption surface, neutral well, map ring | measured (`481:221`, `481:220`, `481:261`, `481:211`) | `#8E8E8E`, `#FAF7F4`, `#F7F7F6`, `#D7E2E5` | No tokens exist |
| Colour | shadow ink and highlight | measured (`481:185`) | `rgb(89,69,58)` and `rgb(255,253,249)` | `rgb(110,85,70)` and `rgb(255,255,255)` |
| Colour | interactive-ink, brand-ink, muted-on-soft, interactive-on-soft, font-mono | pending — needs Dev Mode export | Not present in Figma (code-side derivations) | `#3F5F99`, `#5A4438`, `#555555`, `#2F4B7F`, IBM Plex Mono |
| Type | display / page title | measured (`481:170`; `481:437`; `491:254`) | DM Sans 900, 62.87/54 px, -0.02em; Expanded 62.52 px; Explore 39 px, line-height auto | None (sizes "TBD from Figma") |
| Type | section heading | measured (`481:194`; `481:378`, `481:256`; `491:265`) | DM Sans 600, 26/32 px, -0.01em; Expanded DM Sans 500 at 31.93 and 24.57 px; Explore 23 px | None |
| Type | card title | measured (`481:177`, `481:223`; `481:382`, `481:259`; `491:271`) | DM Sans 500, 20/28 px and 18/26 px; Expanded 27.91 px (one card uses IBM Plex Sans 500, 21.4 px); Explore DM Sans 700, 21 px | None |
| Type | metric, callout title | measured (`481:178`, `481:235`) | IBM Plex Sans 500, 24/32 px; DM Sans 500, 24/30 px | None |
| Type | body, body-small | measured (`481:171`, `481:188`) | IBM Plex Sans 400, 16/24 px and 15/22 px | None |
| Type | eyebrow, label, caption, chip | measured (`481:174`, `481:226`, `481:183`, `481:229`) | DM Sans 500 14/20; Plex 400 14/20; Plex 400 13/18; Plex 500 13/18 | None |
| Type | button label | measured, frames disagree (`481:173`, `481:238`; `481:436`; `491:261`) | Default: DM Sans 500 and 600, 15/20 px. Expanded: IBM Plex Sans 500, 14.26 px. Explore: DM Sans 500, 15 px | None |
| Type | navigation | measured (`514:169`, `514:172`, `514:168`) | DM Sans 400, 12.28 px; active DM Sans 700; brand DM Sans 700, 25.9 px; line-height auto | None |
| Type | line-height where Figma is set to auto | pending — needs Dev Mode export | Expanded lower sections, Explore, all boards report `normal` | None |
| Radii | card | measured, frames disagree (`481:185`; `481:381`; `491:268`) | 16.17 px; 16.08 px; 14.5 px | `--radius-card: 20px` |
| Radii | navigation bar | measured (`514:167`) | 16.52 px | None |
| Radii | button | measured, frames disagree (`481:172`; `491:260`; `531:166`) | 21.55 px on 46 and 53.9 px high buttons; Explore 19.33 px on 55 px; boards are a full pill (radius = half height) | `--radius-control: 12px` |
| Radii | chip, input, small controls | measured (`481:228`; `481:426`, `491:257`; `481:216`) | Chip 16 px (pill); input 8.93 and 8.05 px; map controls 14 px | `--radius-pill: 999px`, `--radius-control: 12px` |
| Borders | raised white card | measured, frames disagree (`481:185`; `481:381`; `491:268`) | 0.8 px `rgba(222,222,220,0.68)`; 0.79 px at 0.7; Explore 1 px `#DEDEDC`. Three Expanded cards (`481:328`, `481:332`, `481:365`) have no border | None |
| Borders | hairline divider | measured (`481:225`; `481:272`) | 1 px `#DEDEDC`; Expanded lower half 0.79 px | `--color-divider` only |
| Shadow | raised card | measured (`481:185`; `481:381`; `491:268`) | `4.04px 4.04px 8.98px rgba(89,69,58,.22), -3.59px -3.59px 7.19px rgba(255,253,249,.48)`; Explore `3.62/8.05` and `-3.22/6.44` | `6px 6px 14px rgba(110,85,70,.12), -4px -4px 10px rgba(255,255,255,.9)` |
| Shadow | flatter card (second elevation) | measured (`481:393`, `481:281`, `481:311`) | `0 2.68px 6.7px rgba(139,123,112,.1)` | None |
| Shadow | navigation bar | measured (`514:167`) | `4.02px 4.02px 8.48px rgba(89,69,58,.22), -3.57px -3.57px 7.59px rgba(255,253,249,.48)` | None |
| Shadow | recessed well / search input | measured (`481:176`; `481:426`; `491:257`) | `inset -3.37px -3.37px 7.63px rgba(255,253,249,.54), inset 3.37px 3.37px 7.63px rgba(89,69,58,.28)`; Explore 3.02/6.85 | `--shadow-inset: inset 2px 2px 6px rgba(110,85,70,.1), inset -2px -2px 6px rgba(255,255,255,.7)` |
| Shadow | button on the page frames (neutral and primary) | measured (`481:172`, `481:237`) | `4.94px 4.94px 10.33px rgba(89,69,58,.22), -4.49px -4.49px 8.53px rgba(255,253,249,.48)` for both | `--shadow-raised` |
| Shadow | button default / hover / pressed, 4 colours | measured in board units only (`531:166` to `531:191`) | Full stacks recorded as `--m-raw-button-*`; primary/danger use a compact stack that differs from the page-frame primary button | `--shadow-raised-hover`, `--shadow-pressed` |
| Shadow | button selected, focus-visible, disabled | measured in board units only (`541:193` to `541:218`) | Selected: one inner shadow `rgba(110,85,70,.27)`. Focus: `#567CBD` stroke, 3.85% of button height, no offset. Disabled: opacity 0.42 | Handoff §3.1 proposes `3px` outline, `3px` offset |
| Shadow | nav hover, property card, compare, save, toggle | measured in board units only (`539:171`) | Recorded as `--m-raw-*`; hover changes only the dark shadow opacity (card 0.12 to 0.24) | None |
| Shadow | search, chip, disclosure, compare progress | measured in board units only (`542:183`) | One `4 5 12 rgba(110,85,70,.14)` shadow, inner for search and selected chip. Chip and disclosure hover are identical to default in the data | None |
| Shadow | board-to-CSS-px scale for every row marked "board units" | pending — needs Dev Mode export | Not derivable; master `530:183` unreadable | n/a |
| Spacing | content width and gutters | measured (`481:234`; `491:256`) | 1314 px wide, 62 px left, 63.9 px right; Explore 1320 px, 60 px each side | None |
| Spacing | grid gaps | measured (`481:185`/`481:176`, `481:189`; `491:292`, `491:276`) | Column 22.19 px, row 20.61 px; Explore column 26 px, row 18 px | `--space-3: 24px`, `--space-2: 16px` |
| Spacing | card padding | measured (`481:186`; `481:382`; `491:269`) | 30.27 px side, 28.37 px top; Expanded 32.37 and 31.26 px; Explore 19 and 18 px | `--space-3: 24px` |
| Spacing | section gap | measured (`481:193`) | 49.93 px | `--space-6: 48px` |
| Spacing | the 8/16/24/32/48/64 scale itself | pending — needs Dev Mode export | Measured gaps do not sit on the 8 px scale; no spacing variables exist in Figma | `--space-1` to `--space-8` |
| Component sizes | navigation bar | measured (`514:167`) | 75.91 px high, 1310.63 px wide, 64.64 px side inset, 40.19 px from top, avatar 23.44 px, underline 2.68 px | None |
| Component sizes | buttons | measured (`481:172`, `481:237`; `491:260`, `491:274`) | 46 px and 53.89 px high; Explore 55 px and 40 px | None |
| Component sizes | chip, search, map controls, track | measured (`481:228`; `481:426`, `491:257`; `481:214`, `481:216`; `481:180`) | Chip 32 px; search 42.42 px (Expanded) and 55 px (Explore); toolbar 43 px; zoom 42 x 90 px; track 7 px | None |
| Component sizes | toggle, save, compare, filter chip, disclosure | measured in board units only (`539:171`, `542:183`) | Recorded as `--m-raw-*` | None |
| Component states | loading, success, error, retry, tooltip, toggle disabled, search error | pending — needs Dev Mode export | Not drawn on any opened board | None |
| Breakpoints | tablet and mobile | pending — needs Dev Mode export | Only one desktop width (1440 px, assumed) exists | None |
| Motion | duration, easing, hover/press transforms | provisional (engineering proposal, Handoff §3.1; not in Figma) | Not measurable: no prototype timing was read | Proposal: 180ms ease-out; hover `translateY(-2px)`; active `translateY(1px) scale(.985)` at 90ms; disclosure/toggle 180 to 220ms |

## Conflicts to resolve before wiring up

1. Card radius: 16.17 px (Default), 16.08 px (Expanded), 14.5 px (Explore). All below the provisional 20 px.
2. Card border: translucent 0.8 px (Dashboard) vs opaque 1 px (Explore) vs none (three Expanded cards).
3. Primary button shadow: page frames use the large two-sided halo (`481:237`); board `531:180` uses a compact contact shadow, which is what Handoff §2.3 asks for.
4. Button label font: DM Sans on Default and Explore, IBM Plex Sans on Expanded (`481:436`, `481:255`).
5. Navigation: page frames show a `#DAA275` bar with white text; board `539:171` shows the nav states on `#F0E6DF` with `#567CBD` / `#6E5546` text.
6. Section and card title sizes differ between Default, the lower half of Expanded, and Explore (see Type rows).
7. Explore V1.1 footer text (`491:311`) still reads "Explore V1.0 • Visual mockup only • Existing MVP1 logic and routes unchanged".
