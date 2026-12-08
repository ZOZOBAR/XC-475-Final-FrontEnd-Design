# wind-fallback — 2026-12-07 14:02

## What was asked
Siyu: it is very windy outside but the weather card shows no wind ("—"). Is the data fake or stale?

## Files changed
- `src/live/weather.ts`: new `recentWind()`; `fromNws()` uses it when the newest KBOS observation has no wind speed.
- `changes/CHANGES.md`, this file: log.

## Logic
- Data was real. KBOS 18:35Z (13:35 ET) reported gust 64.8 km/h with windSpeed null; 17:54Z reported 33.5 km/h gusting 50 km/h.
- Special 5-minute reports often omit sustained wind. Reading only `/observations/latest` turned that gap into "—".
- Fallback: fetch `/observations?limit=6`, take the newest report within 90 minutes of the latest that has a wind speed. Older than that stays null ("not reported"), so we never show a stale value as current.
- Failure of the extra request is swallowed (unless aborted); the tile just keeps "—".

## What worked / what didn't
- Worked: live build shows "Wind 33 km/h · Breezy".
- Not changed: gusts are still used only for the weather preset (rain tile replaced the gust tile earlier today).

## Tests run
- `npx tsc -b`: pass
- `npm run lint`: pass
- `npm run build`: pass
- `npx playwright test tests/security.spec.ts tests/live-city.spec.ts`: 26 passed, 12 skipped (test mocks cover all of api.weather.gov, so the new request is mocked too)

## Notes
- Web is frozen; this is a visible-bug fix, allowed by the freeze rule.
