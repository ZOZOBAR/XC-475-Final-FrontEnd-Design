# Design v4 polish — nav underline, weather icon, live dot (2026-12-06 16:50)

## What was asked
- The orange active-page underline in the top nav flew around the page when scrolling or when the bar slid away and back. Pin it to the nav so it only moves left/right inside the bar.
- The big weather icon was only a sun or a moon (day/night), so "Cloudy" showed a sun. Show the real sky; keep day/night as a small mark that does not compete.
- Give the red Live dot a small animation so it reads as live.

## Files changed
- src/TopNav.tsx: removed Motion `layoutId="nav-underline"` spans; one plain span inside `.nav-links`, placed by a useLayoutEffect from the current link's offsetLeft/offsetWidth (no page coordinates); ResizeObserver keeps it under the link when widths change.
- src/styles/redesign.css: `.nav-links` is position: relative; `.nav-underline` is absolute inside it with a 320ms transform transition.
- src/components/AreaRightNow.tsx: new `skyIcon(desc, night)`; big weather icon and the status card's Weather row use it; small sun/moon before the DAY/NIGHT tag; `.is-on` class on the Live pill.
- src/styles/redesign-pages.css: 20px daylight-head icon; Live dot breathing ring (`live-ring`, 2s), off for reduced motion and when live data is off.
- public/design/emoji/: 7 Fluent Emoji 3D PNGs (MIT) for cloud, partly cloudy, rain, showers, snow, storm, fog; README table.

## Logic
- Cause of the flying line: Motion's shared-layout animation measures the line against the page, so scrolling, the nav's hide/show transform and page changes all made it tween from an old page position. Measuring inside the nav removes the page from the maths.
- Icon order: storm, snow, rain, fog, cloudy, mostly sunny, partly cloudy, clear. No description yet → the old day/night icon (never a sky the feed did not report).
- Day/night still shown twice in words (DAY/NIGHT tag) plus a 20px icon, so the big icon can be the sky.

## What worked / what didn't
- Playwright check: underline stays 14px above the nav bottom while scrolling up/down and while the bar hides; switching Neighborhoods → Explore slides 790 → 460px inside the bar.
- Live feed at 16:40 said "Cloudy" at night → cloud icon, small moon + NIGHT in the daylight bar.
- The full Playwright suite was not run here (it timed out in the sandbox); 4 old specs were already failing before this change.

## Tests run
- npx eslint . → pass
- npx tsc -b → pass
- npx vite build → pass
- Ad-hoc Playwright scripts (nav underline position while scrolling/switching; weather card and Live pill screenshots) → as above
- skyIcon table test over 15 descriptions (day and night) → as expected

## Notes
- Hover Text (macOS accessibility) draws a grey box with large text; the big "Neighborhoods" box in the Dec 6 screenshot is that, not the app.
- Status card title still says "Quiet afternoon" until 17:00 even after sunset (time-of-day words use clock hours); left as is.

## Update 16:55
- Moved the small sun/moon from before the DAY/NIGHT tag to the empty right end of the daylight row, 28px (was 20px), so the tag and title keep their old place and the row stays balanced (Siyu's note). Checked at 1440px and 375px; eslint, tsc, build pass.

## Update 17:05
- Shortlist count is now an amber corner badge (Siyu chose option C of four rendered on the real nav: centered green, quiet glass, corner badge, plain number). It sat on the text baseline before, so it dropped below the label.
- src/styles/redesign.css: nav buttons are inline-flex; `.saved-count` is absolute at the button's top-right, 18px, amber #e8a33d with dark text and a 2px brown ring, tabular numbers; ring off on the transparent/glass Home bar; inline after the word in the phone menu; pops (scale 0.4 → 1, 360ms) when the number changes, off for reduced motion.
- src/TopNav.tsx: `key={savedCount}` replays the pop; aria-label "N saved".
- Because the badge is out of the text flow, the orange underline now centres on the word (measured 556 vs 557 px).
- Checked at 1440px (other page, Shortlist, Home hero) and 375px menu; eslint, tsc, build pass.
