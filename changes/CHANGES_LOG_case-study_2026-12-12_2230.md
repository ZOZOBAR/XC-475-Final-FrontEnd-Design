# Case study page · 2026-12-12 22:30

## What was asked
Siyu asked for the XC475 Case Study assignment (group, due Monday 12/14) as a public page that matches the product's look, with process images and motion.

## Files changed
- `public/case-study/index.html`: the whole page (styles, markup and one script in one file).
- `public/case-study/img/`: screenshots from nestq.org, exports from the team Figma file, FigJam boards (persona, alternative map, mood board), persona portraits, Fluent emoji (MIT licence copied).
- `README.md`: case study badge, link beside the live site, a project-structure row, a credit line.
- `changes/CHANGES.md` and this file.

## Logic
- Tokens copied from `src/styles/redesign.css` (page #f8f4f0, brown #6e5546, green #1f6b45, system font), so the page reads as part of NestQ.
- Nav is a copy of the product's floating island (TopNav.tsx): mark-only logo, orange underline, phone menu, hide on scroll down.
- Images use relative paths; a one-line script adds the trailing slash if someone opens `/case-study` without it.
- No invented data: every number is from the README data table or the posters; interview quotes are from the written session reports; participants are not named; the owner-of-record name in the listing screenshot is covered.
- Motion: reveal on scroll, word rise in the title, bars that grow, count-up numbers, a drawn timeline, pins that pop; all off under prefers-reduced-motion.

## What worked / what didn't
- Worked: both Vercel links serve the page and images (checked with curl).
- Didn't: the full 3D map tier does not render in headless capture, so the map screenshots show the simplified tier.

## Tests run
- Playwright (Chromium) at 1280 and 375 px: no console errors, no horizontal overflow.
- Playwright (WebKit): reveal animation runs (opacity 0 to 0.99 within 0.9 s).
- curl: both live URLs return 200 with the page title; images return image/webp.
- `npm run verify` not run: the change adds only static files under `public/`.

## Notes
- Teammates may want to add more detail to their own credit cards.
- Demo Day photos can be added later in section 07.
