# Brief 14 · B2 and B3 — notes for whoever picks them up (Dec 9)

Siyu handed these two to the team so the Demo Day build could ship faster. This is what the code shows today (branch `design/dec8-polish` after merging `demo-day` 08249bb). Nothing below has been changed.

## B2 · "Quiet streets" as a real Explore filter
- **State already exists.** `Preferences.quiet` (`src/data/demo.ts`) is set by the survey's "Quiet streets" priority (`HomeStory.tsx`), the preferences dialog and the persona panel (`App.tsx`, `priority:quiet`).
- **But it filters nothing.** `App.tsx` builds `visible` from area, budget and beds only; `quiet` is not read there. The only reader is the old roommate list in `screens.tsx` (ordering). So turning it on today changes no home in the list.
- **Data per home:** each listing's evidence has `ratings.quiet` (`score` 0–10 or `null`, `state`, `basis` such as "N m from a major road"), from `backend/address.mjs` / `refresh-listing-evidence.mjs`. Some homes have `score: null` → they must stay "no reading", never guessed.
- **Suggested work (~40 min):** a "Quiet streets" toggle in Explore's More filters bound to `preferences.quiet`; the `visible` filter keeps homes with a quiet score at or above an agreed cut-off (decide the number with Dhruv, it is not in the brief); an active chip "Quiet streets ✕" with the tooltip "Based on <basis source>; N homes have no reading".

## B3 · Chat → filter bar sync
- **Cause:** the chat never writes the page's filters. `backend/ai-chat.mjs` runs its own `search_listings` tool with its own arguments and returns listing cards in the `done` event (`listings`). The frontend (`src/data/aiApi.ts`, `HelperChat.tsx`, `AiHelper.tsx`) only shows those cards; no code path calls `updatePreferences`. So "the chat changed the budget" only ever happened inside the chat's search.
- **Fix needs the backend (Ved's area):** send the search arguments the model used (area, budget, beds, quiet) with the `done` event, then in the frontend apply them through `context.updatePreferences` (or offer an "Apply to Explore" button, which avoids surprising the visitor). The 600 ms highlight on the changed control comes after that.
- Not attempted here, as the brief asks when the fix needs backend changes.
