# Fix: "Here's what NestQ understood" was cut off at phone width

2026-12-08 (America/New_York). Branch `fix/understood-phone-width`, into `demo-day`. Found while checking the AI features after PR #48 (Siyu's design pass) was merged (`b764397`), at Ved's request.

## What was asked
Merge PR #48, check the AI features still fit the new design at both widths, fix only clear breakage, list design choices for Siyu.

## Files changed
- `src/styles/redesign-pages.css`: `.flow-words` and `.persona-items` columns may now be narrower than their widest child; the two buttons under the list wrap; the Remove button never shrinks.
- `tests/survey-five-steps.spec.ts`: on the "understood" screen nothing may reach past the right edge.

## Logic
- At 375 px the screen was laid out 400 px wide, because the two buttons side by side ("Use these and show homes", "Edit my words") need about 400 px and a plain grid column is as wide as its widest unbreakable child. The right edge was cut off: the Remove buttons, the end of the heading and "Edit my words" could only be reached by scrolling sideways inside the survey.
- The same is on the live site built before #48 (`1fda22d`), so the design pass did not cause it.
- Nothing else in the survey, persona panel, data notice, review card (AI-written and pre-written) or chat was broken, hidden or duplicated at 1280 or 375 px.

## What worked / what didn't
- The first fix left one Remove button 5 px off screen on a long label ("Close to BU Charles River Campus on foot"); the list needed the same column rule.

## Tests run
- After merging #48, on `demo-day`: backend 111/111, typecheck, lint, build passed.
- On this branch: lint, build; browser `survey-five-steps`, `persona-panel`, `data-notice` at both widths: all passed.
- Not run: the full `npm run verify`.

## Notes (design choices left to Siyu)
- The data notice's last line sits lower than the others, because the "What NestQ saves" link is 44 px tall for touch. Same for "Your words … Remove" in the persona panel.
- On phones the survey headings wrap to three lines beside the small icon ("Here's / what NestQ / understood").
- The round helper button overlaps the right edge of the review card on a listing page at both widths.
- The survey's header says "nestq" in lower case; the rest of the site says "NestQ".
