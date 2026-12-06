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

## Update 22:20 — Service (questionnaire) v4
- Asked: no Back/Next footer; one tap per question (auto-advance); multi-select auto-finishes at its limit; budget as preset amounts plus a typed amount instead of a slider; visible Back near the question. Figma first: 02v4 · Service 1–4 and Phone frames on 673:183.
- Files:
  - `src/HomeStory.tsx` `ServiceFlow`: `pick()` saves and moves on after 0.3s; Back button beside "Question n of 4" (questions 2–4); budget presets [1,500 … 4,000, $5,000+ = no limit] and a typed amount ($500–$20,000, inline error otherwise); bedrooms only (move-in left the flow); priorities: 2nd pick finishes, "Show my homes" after one pick, "Skip and show homes" with none.
  - `src/pages/ExplorePage.tsx`: move-in date added to More filters; the budget select shows a typed amount.
  - `src/styles/redesign.css` §6: removed footer, slider and `.choice-row` rules; added `.flow-meta`, `.flow-back`, `.choice-compact`, `.choice-pair`, `.flow-amount`, `.form-error`, `.flow-finish`; Close aligned with the logo.
- Tests: `tsc -b` pass. Browser at 1280 and 390: auto-advance Q1→Q4, invalid typed amount shows the error, "2,750" advances, Back keeps answers, 2nd priority opens Explore with the right summary.
