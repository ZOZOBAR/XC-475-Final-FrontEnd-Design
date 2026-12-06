# design v4.1 — unify pass (Dec 6, 00:25–01:00, Siyu away; full hand-off)

## What was asked
Implement the 11 Figma frames on page 748:859 as one consistent system: make "<Area> right now" match the mockup, unify buttons and card type, rebuild the map's inside UI, and let the Explore map be stretched.

## Files changed
- `src/components/AreaRightNow.tsx`: rebuilt 1:1 from Figma 748:884 / 748:1039 — status headline from time of day + train load, short alert line, "Open the map ›"; trains: inbound/outbound big numbers, "then…", 30-minute bars coloured by Green Line branch, legend, empty state; weather: °C superscript, NIGHT/DAY tag, three-part daylight bar, wind and gust ticks; rent: range + "n of 4 sizes listed", stacked dot strip on a whole-thousand axis, Studio/1/2/3+ size bar in the green scale; Bluebikes: two-tone bars, straight-line metres from the T stop (no walk minutes: no source).
- `src/live/weather.ts`: adds `windKmh` and `gustKmh` (NWS windSpeed / windGust; Open-Meteo wind_speed_10m). Added fields only.
- `src/styles/redesign.css`: every button 42px tall, 22px sides, 15px semibold (measured from Figma 749:375).
- `src/styles/redesign-pages.css` §28–31: right-now card styles; shared token pass (card titles 20/590 with 28px icons, sub-text 15 #686868, status card content to the top, Property top card fixed); map v4 corners and pins; Explore resizable map.
- `src/components/CityMap.tsx`: layers = Places · Transit · Homes · Records; area chip (one line); BU chip bottom-left next to "Legend"; icon-only recenter under zoom; distance label shows km only; clusters are brown count circles, pins white, selected green; preview card has no small print and is hidden on a home's own page; light day palette by default; "1 home" plural.
- `src/pages/ExplorePage.tsx`: drag handle between list and map (340–760px; drag further = full width), "Expand map" / "Side by side" pill, smooth reflow via View Transitions, both remembered.
- `src/data/demo.ts`: "Travel time not available yet" instead of "Commute unknown · routing not connected".

## Tests run
- `eslint .` clean, `tsc -b` pass, `vite build` pass (clean clone).
- Screenshots at 1440: Neighborhoods (live MBTA/NWS/Bluebikes data at 00:30), Explore (side by side and wide), Property, Landlords, Compare, Decision.
- Playwright not run. Known failing: live-city (.city-weather hidden), map-game ("Numbers and settings" hidden), listing-snapshots ("Commute unknown" text), and any test clicking the old "?" legend or "↗ Recenter" text.

## Notes
- Preview had no backend, so the map showed "Neighborhood service unavailable"; layer pills sit above that banner there. On Vercel the banner does not appear.
- Trains bar height: tall = inbound, short = outbound (legend says so).

## Update 02:15 — map module and home cards (Siyu's last request of the night)
What was asked: map controls and hover states in the v4 style, layer switches moved above the map so nothing covers it, the old-style explanation under the map replaced, home cards fixed at narrow widths (heart over the price, one word per line).
- `CityMap.tsx`: new header row above the canvas (area · T stops · homes · from $) with the four layer switches; floating area card hidden; selected-home card is one row (area photo, price · size, nearest T and BU distance, record status, See the street, View home); "observed N days ago" moved to a tooltip.
- `redesign-pages.css` §32–33: one state model for all map controls (white; hover #f3eee8; pressed #ebe3da + 0.96; selected green; 3px green focus ring); zoom as one white stack; round recenter; Legend/BU/pager chips; no grey veil (hint is a small dark pill); cream note for the load error; records picker and sources fold restyled. Home card uses a container query: one line per text with ellipsis, heart pinned top-right with space kept, photo-on-top under 420px.
- Checked: eslint, tsc, vite build pass; screenshots at 1440 (Explore with a narrow list, Neighborhoods) and 390 (Explore list and map).

## Update 02:20 — Explore map card bottom padding
- The map card in Explore was cut off at the bottom: header + fixed 520px map + home card were taller than the sticky column. `redesign-pages.css` §34 makes the card a flex column; the map takes the space left, so the card keeps equal padding on all sides, side by side and in "Expand map". The map sources fold is hidden in this column (credits stay behind the map's ⓘ).
- Checked: vite build; screenshots at 1440, side by side and full width.

## Update 02:22 — Home hero spacing
- 32px (24px on phones) between the headline and the two buttons; the gap had gone to 0 when the lead line was removed. Figma 749:169 has 26px.
