# 13-custom-domain | 2026-12-07 03:40 (America/New_York)

## What was asked
Dhruv bought nestq.org on Cloudflare and set the DNS records. Make the site publish to that
domain with the same merge-then-deploy routine.

## Files changed
- `scripts/deploy-pages.mjs`: builds with base `/`, writes a `CNAME` file with `nestq.org` on every
  publish, prints the new address.
- `backend/cf-handler.mjs`: `SITE_ORIGINS` (old Pages origin, nestq.org, www.nestq.org) is the
  default CORS list. `PAGES_ORIGIN` is unchanged.
- `backend/worker.mjs`: answers with the caller's origin when it is one of those three.
- `backend/server.mjs`, `wrangler.toml`: same three origins.
- `backend/worker.test.mjs`, `backend/cf-worker.test.mjs`: nestq.org is allowed; another site and
  plain-http nestq.org are not.
- `index.html`: comment only. `docs/backend.md`: the domain section and the switch-over steps.

## Logic and decisions
- Hosting stays on GitHub Pages; only the address changes, so the team's routine is the same.
- The old Pages origin stays first in every list, so existing behaviour and tests are unchanged.
- The domain file is written by the script because each publish replaces every file.
- Not changed: `.github/workflows/pages.yml` (it only checks the MVP1-Final branch build).

## What worked / what didn't
- Backend tests pass with the new origins.
- Not done here (needs Ved): merge, API redeploy, the publish itself, and "Enforce HTTPS".

## Tests run
- `CI=true npm run verify` (2026-12-07 04:05): backend 86/86, lint pass, build pass, browser 97
  passed, 1 flaky, 2 failed.
- The two failures are `tests/layout-baseline.spec.ts` "layout hierarchy" for explore and decision
  at 1440. Both fail the same way on an untouched `demo-day` checkout in this environment, and
  this change does not touch the interface.
- The flaky one is `tests/map-game.spec.ts:65` on mobile (the documented MapLibre timer race).

## Notes
- Between the publish and GitHub issuing the certificate, https://nestq.org can show a
  certificate warning for a short time.
- README still names the old address in places; it redirects after the switch.
