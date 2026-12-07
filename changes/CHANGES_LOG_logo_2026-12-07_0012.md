# Logo into the app — 2026-12-07 00:12

## What was asked
Dhruv: make the logo background transparent, drop the "nestq" name from the nav bar, keep the name on the first page. Siyu: deploy once the logo is in; audit it and keep it clean (clear hierarchy, blends with the photo).

## Files changed
- `public/brand/nestq-mark.svg`: transparent mark for light backgrounds (from Figma "Logo v2" v7).
- `public/brand/nestq-mark-nav.svg`: same mark with light twigs, for the brown nav and the home photo.
- `public/brand/nestq-app-icon.svg`: mark on dark brown rounded square, for the tab icon.
- `src/TopNav.tsx`: `.wordmark` button shows the nav mark instead of the text; aria-label kept.
- `src/HomeStory.tsx`: decorative `.hero-lockup` (mark + nest**Q**) above the h1, `aria-hidden`.
- `src/styles/redesign.css`: sizes for the nav mark (40px, 32px on phones) and the lockup (48px mark, 26px text, Q 1.3x, soft shadow).
- `index.html`: `<link rel="icon">` with `%BASE_URL%` so it works on Pages.

## Logic
- Kept the `.wordmark` class so existing CSS and `tests/security.spec.ts` still work.
- First try had "nestQ" at 40px; it fought the h1. Cut to 26px so the brand is a signature and the headline leads; this also keeps the layout baseline unchanged.
- Shadow via `drop-shadow()` / `text-shadow` instead of a backing box, so the mark sits in the photo.
- The mark shows in both the nav and the home lockup on the first screen; kept, since the nav mark is the home button on every page.

## What worked / what didn't
- Worked: build, both viewports (1280, 375) checked by screenshot.
- Didn't: a later rule kept the lockup at 16px; fixed with a `#main-view .home-hero` selector.

## Tests run
- `npx tsc -b`: pass
- `npm run lint`: pass
- `npm run build`: pass
- `npm run test:backend`: pass
- `npx playwright test tests/security.spec.ts tests/layout-baseline.spec.ts`: pass except `decision` (desktop), which also fails on clean `mvp2`
- other Playwright specs: see Update below

## Notes
- `decision` baseline: someone on mvp2 moved "Save decision summary" off the first screen; the team should update that baseline or move the button back.
- Posters and talk deck still use the old logo; swap after the interface is final.

## Update 00:49
- Rebased onto `demo-day` (the team's new working branch); code merged clean, only `CHANGES.md` needed both entries kept.
- Home lockup removed (Siyu): it repeated the nav mark; the h1 now leads alone. The name stays in the tab title.
