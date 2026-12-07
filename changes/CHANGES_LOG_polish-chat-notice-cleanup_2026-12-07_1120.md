# Polish: chat stays open, notice waits, softer note, page check, clear-test-rows

2026-12-07 11:20 (America/New_York). Branch `polish/chat-notice-cleanup`, into `demo-day`. Asked by Ved in chat (no prompt file).

## What was asked
1. Keep the chat panel open when the visitor moves to another page, with the conversation in place.
2. The data notice waits for the server's answer before showing either sentence.
3. Soften the "took it back" note.
4. Fix the wordmark assertion in `npm run check:pages` so it passes on nestq.org.
5. A script that clears test rows from the visitor, persona, event, chat and review tables, by date range or visitor id, with a dry-run mode. Not to be run.
Also: merge draft PR #46. It was already merged (`3e7746b`) when this started, so nothing was done there.

## Files changed
- `src/AiHelper.tsx`: removed the listener that closed the panel on every page change. A home link inside an answer keeps the panel open on a wide screen and closes it at phone width (740 px and under).
- `src/data/aiApi.ts`: new `useAiApiState()` returning "waiting", "on" or "off". Nothing that sends data changed.
- `src/components/DataNotice.tsx`, `src/styles/redesign-pages.css`: while "waiting" the sentence is not shown (its space is held, the link stays); the "What NestQ saves" fold shows one "Checking…" line.
- `src/data/chat.ts`: the two notes for an answer that is not shown.
- `scripts/check-pages.mjs`: four out-of-date checks.
- `scripts/clear-test-rows.mjs`, `scripts/lib/clear-test-rows.mjs`, `backend/clear-test-rows.test.mjs`: the new script, its SQL builder and tests.
- `tests/ask-nestq-chat.spec.ts`, `tests/data-notice.spec.ts`: one new test each (two cases for the notice), and the new wording.
- `docs/backend.md`, `HANDOFF.md`, `changes/`.

## Logic
- **Chat open across pages.** `AiHelper` is drawn once by `App.tsx`, outside the pages, so its open state and the conversation already outlive a page change; only the `hashchange` listener was closing it. The dot, the ✕ and Esc still close it.
- **Decision (mine, say if you want it changed):** at phone width the panel covers most of the screen, so tapping a home in an answer still closes it there, or the home just opened would be hidden. The conversation is back when the dot is tapped. Moving with the menu keeps it open at every width.
- **Notice.** A site not built for AI knows the answer at once ("this browser only"). A site built for AI shows no sentence until `/api/ai/status` answers (8 seconds at most, then it counts as off). The longer sentence's space is held so the link does not jump.
- **Note wording.** "NestQ couldn't confirm that answer from its records, so it isn't shown. Try asking about one home or one area." The unfinished-answer note was changed to match: "That answer didn't finish, so it isn't shown. Ask again in a moment."
- **Page check.** Four things were out of date, not one: the wordmark has no text since Dec 6 (now checks the button's name and that the mark loaded); the home headline is no longer the tagline (now checks the tab title); headings use the system font stack, not DM Sans; and a lazy image that is never on screen at phone width was waited on for ever (now only images the browser asked for are checked, and each must load).
- **clear-test-rows.** Dry run is the default; `--apply` deletes. `--local` or `--remote` is required. Dates are UTC and `--to` includes its day. A visitor's own row goes only when first and last seen inside the range. `usage` and `ai_checks` are never touched. Inputs are checked against strict patterns because wrangler takes whole SQL statements.

## What worked / what didn't
- Worked: everything above.
- Didn't at first: the script called `npx wrangler`, which fails when the script itself is started through `npx -p node@24`; it now calls `node_modules/.bin/wrangler`. The page check hung for minutes after the first three fixes; a trace showed the lazy image.

## Tests run
- `npm run test:backend`: 103 of 103 passed (5 new).
- `npm run lint`: passed. `npm run build`: passed.
- Browser, both widths: `ask-nestq-chat`, `data-notice`, `survey-five-steps`, `persona-panel`: 38 passed, 0 failed. The full `npm run verify` browser run was not done (Ved asked for lint, build and the chat and survey tests).
- `node scripts/check-pages.mjs https://nestq.org/`: passed at 1440 and 390 px (before the publish).
- `clear-test-rows`: dry run on the local copy only (0 rows; the local copy has no visitor rows). Not run with `--apply` anywhere, not run on the live database.
- UX audit of the three UI changes with screenshots at 1280 and 375 px: no failures.

## Notes
- The script's `--apply` path (the `--file` call to wrangler) has not been executed; the DELETE statements themselves are tested on an in-memory database.
- The conversation does not survive a full reload of the tab (it never did); it survives moving between pages.
