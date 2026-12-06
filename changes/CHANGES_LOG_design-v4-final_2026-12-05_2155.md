# design/v4 final pass — 2026-12-05 21:55

## What was asked
Class feedback: the fold-to-dot nav animation was too much. Siyu's fix: keep the brown capsule, hide it while reading down, show it on any scroll up (like Facebook mobile). Hero states on Home stay as they are. Mockup first, then code.

## Files changed
- `src/TopNav.tsx`: removed fold/unfold, dot, fold button and their state; added `hidden` state with an 8px scroll anchor; never hides on short pages (<400px to scroll), over the hero, with keyboard focus, phone menu open, or reduced motion. Scroll position is clamped so bottom bounce does not count as scroll up.
- `src/styles/redesign.css` §3: removed `.nav-collapsed`, `.nav-folding`, `navIn`, `.nav-fold`, `.nav-dot` and the phone override; added `.nav-hidden` (translateY, 0.25s) and a transform transition.
- `src/motion/ClickSpark.tsx`: dropped `.nav-dot` from the targets.
- `src/motion/presets.ts`: comment only.
- Figma: new frame "10b · Navigation v4 — hide on scroll" (732:727) on page 673:183.

## Logic
- One movement only: slide up / slide back. Colour, size and place never change while reading.
- 8px threshold stops flicker on tiny scrolls.

## What worked / what didn't
- First version flickered on short pages (hide, then bottom bounce brought it back). Fixed with the clamp and the 400px rule.

## Tests run
- `tsc -b`: pass.
- Browser (localhost, 1280px, wheel): Landlords and Shortlist never hide; Compare and Neighborhoods hide on scroll down, show after one wheel tick up, stay hidden at and past the bottom.

## Notes
- Lint, build and Playwright not run.
