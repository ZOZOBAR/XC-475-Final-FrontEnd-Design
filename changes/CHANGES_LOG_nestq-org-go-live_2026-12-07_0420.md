# Change log: nestq.org go-live steps (Ved's request, December 7, 04:20)

## What was asked
Finish Dhruv's switch-over list for nestq.org (PR #38), all authorised once by Ved: enforce HTTPS on the published site; merge PR #39 (data notice); redeploy the Worker so it accepts nestq.org, with AI off; make sure the live site calls an API that accepts it; update the docs. AI stays off. No DNS or Cloudflare domain changes.

## Files changed
- `docs/backend.md`: the switch-on and rollback steps rewritten for nestq.org; a table of every AI cap with its config name and value; a status line under Dhruv's switch-over list.
- `README.md`: live link and badge point to https://nestq.org; the status rows, diagram and "What's next" now say the live site calls our Worker.
- `HANDOFF.md`: PR table and next steps.
- `changes/CHANGES.md`, this file.

## Logic
- **HTTPS:** `gh api repos/VedantKejariwal/xc475-mvp1-demo/pages` showed custom domain `nestq.org`, certificate approved for `nestq.org` and `www.nestq.org`, `https_enforced: false`. One `PUT` with only `https_enforced=true`. Nothing else about Pages was changed.
- **PR #39:** merged `demo-day` into `feat/data-notice`; conflicts in `docs/backend.md` and `changes/CHANGES.md` were two sections added at the same place, both kept. Merged with a merge commit (`fee5145`).
- **Worker:** deployed from `demo-day` at `fee5145` (version `bf74dda3`), `AI_ENABLED` still `"false"`.
- **Which API:** `https://nestq.org/build-info.json` and the published bundle both named the older `…chatgpt.site` host. That host answered a request from `https://nestq.org` with `access-control-allow-origin: https://vedantkejariwal.github.io`, so the browser would block it and the site was running on its bundled snapshot. Republished with `VITE_API_BASE_URL` set to the Worker and no `VITE_AI_API`, using `npm run deploy:pages` (base `/`, `CNAME` file written).

## What worked / what didn't
- Worked: HTTPS enforcement (the redirect appeared a few minutes after the setting; the first checks still got a cached 200). CORS for all three origins. The republish; `build-info.json` shows `fee5145` and the Worker address; the custom domain and HTTPS setting were unchanged afterwards.
- The first CORS check, seconds after the deploy, got the old version's answer for some requests. Repeated after 20 seconds: 27 of 27 correct.
- **Did not pass:** `npm run check:pages -- https://nestq.org/` stops at its first assertion. It expects `.wordmark` to contain the text "NestQ"; since December 6 the wordmark is a logo image, so the text is empty. The check is out of date; the site is not at fault. Not changed here: reported to Ved.
- Mistake: a shell loop variable named `path` wiped the shell's PATH (zsh), so the first CORS check printed "command not found". Renamed and reran. The deploy before it had already succeeded.

## Tests run
- Before merging #39: `npm run test:backend` 97/97, `npm run typecheck`, `npm run lint`, `npm run build`: all passed.
- CORS, `GET /api/health`, `/api/ai/status`, `/api/listings?limit=1`, three times each: `https://nestq.org`, `https://www.nestq.org` and `https://vedantkejariwal.github.io` each got their own origin back, with `vary: Origin`.
- `/api/ai/status`: `ai.enabled: false`, 1,220 listings.
- `http://nestq.org/` → 301 `https://nestq.org/`; `http://www.nestq.org/` → 301 `https://nestq.org/`.
- Live site, read-only Playwright script at 1280 and 375 px: Explore (387 homes, map drawn), one listing page (rule-written review), Neighborhoods (map drawn). Every `/api/` call went to the Worker and returned 200; no page errors, console errors, failed requests or sideways scrolling.
- This PR: `npm run lint`, `npm run build` passed.

## Notes
- The browser tab title on the live site still ends "/ MVP1".
- The older hosted API still refuses nestq.org. Rolling the site back to it means the bundled snapshot until it is redeployed.
- `scripts/check-pages.mjs` needs its wordmark line updated (for example, check the logo's alt text).
