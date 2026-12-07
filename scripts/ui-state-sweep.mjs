/**
 * @summary Opens every NestQ screen in one data state and one width, then reports layout breaks.
 * Syntax: `node scripts/ui-state-sweep.mjs <state> <desk|phone>` with `npm run preview` running;
 *   Playwright's page.route() blocks hosts to fake outages; page.evaluate() measures in the browser.
 * Logic: states — normal; liveoff (MBTA, Bluebikes, NWS, Open-Meteo blocked); alloff (also the
 *   API and the bundled snapshot fallback blocked); empty (no saved homes); reduced (reduced motion).
 *   For each screen (and each Neighborhoods area on desktop) it saves a full-page screenshot and
 *   records page width vs viewport, elements past the right edge, broken images, console errors,
 *   and any visible "NaN" / "undefined" / "null" text. A regression is sw > iw, an error, or NaN text.
 * Connection: docs/frontend-ui-contract.md section 4; output goes to $AUDIT_DIR (default /tmp/audit),
 *   site from $BASE (default http://localhost:4173/, the `npm run preview` port).
 */
import { chromium } from "playwright";
import fs from "fs";

const BASE = process.env.BASE || "http://localhost:4173/";
const OUT = process.env.AUDIT_DIR || "/tmp/audit";
const [, , state = "normal", width = "desk"] = process.argv;
const VIEWPORT = { desk: { width: 1280, height: 800 }, phone: { width: 375, height: 812 } }[width];
const LIVE = /api-v3\.mbta\.com|gbfs\.lyft\.com|api\.weather\.gov|open-meteo\.com/;
// Six real listing ids from src/data/listings-snapshot.json, so the Shortlist badge and pages have content.
const SAVED = ["mapc-564aab17954cb5d8", "mapc-f0717706f8e8f400", "mapc-0c92e94c17699c01", "mapc-39a05e76d46941fe", "mapc-6ccd3042d6aa506f", "mapc-76fcf0c4f4fb6961"];
const ROUTES = (process.env.ROUTES || ",#explore,#property,#compare,#decision,#shortlist,#neighborhoods,#landlords").split(",");
// Brief 11 (Dec 6): the interface offers five areas; Fenway is the default tab, so the other four are
// opened here on desktop, and the two thinnest (new guides) on a phone. Brookline is no longer a tab.
const AREAS = width === "desk" ? ["Allston", "Brighton", "Back Bay", "Mission Hill"] : ["Back Bay", "Mission Hill"];

fs.mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch();
const page = await (await browser.newContext({ viewport: VIEWPORT, reducedMotion: state === "reduced" ? "reduce" : "no-preference" })).newPage();
let errors = [];
page.on("console", (m) => m.type() === "error" && errors.push(m.text().slice(0, 200)));
page.on("pageerror", (e) => errors.push("PAGEERROR " + e.message.slice(0, 200)));

/* Syntax: page.route(pattern, r => r.abort()) fails matching requests. Logic: fake each outage.
   Connection: apiGet() in src/data/api.ts (API → localApi snapshot fallback); src/live/*.ts. */
if (state === "liveoff" || state === "alloff") await page.route(LIVE, (r) => r.abort());
if (state === "alloff") {
  await page.route(/\/api\//, (r) => r.abort());
  await page.route(/localApi[^/]*\.js|snapshot\.json\.gz/, (r) => r.abort());
}
await page.goto(BASE);
await page.evaluate((s) => { localStorage.clear(); localStorage.setItem("civue-demo-saved", JSON.stringify(s)); }, state === "empty" ? [] : SAVED);

const report = [];
/**
 * @summary Measures the current screen and saves its screenshot.
 * Syntax: getBoundingClientRect() per element; innerText regex for leaked values.
 * Logic: wait for feeds, then list elements whose right edge passes the viewport (map canvases
 *   and the compare table scroll on purpose and are skipped).
 * Connection: called once per route/area below; rows end up in report_<state>_<width>.json.
 */
async function probe(tag) {
  await page.waitForTimeout(2600);
  const m = await page.evaluate(() => {
    const iw = innerWidth;
    const wide = [...document.querySelectorAll("body *")]
      .filter((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.right > iw + 2 && getComputedStyle(e).position !== "fixed" && !e.closest(".maplibregl-map, .map-layer-pills, .hero-photo, table, details:not([open])"); })
      .slice(0, 5).map((e) => e.tagName + "." + String(e.className).slice(0, 50) + ":" + Math.round(e.getBoundingClientRect().right));
    const badImages = [...document.images].filter((i) => i.complete && i.naturalWidth === 0 && i.offsetParent).map((i) => i.src.slice(-60));
    const leaked = (document.body.innerText.match(/[^\n]{0,30}\b(NaN|undefined|null|\[object)\b[^\n]{0,20}/g) || []).slice(0, 4);
    return { sw: document.documentElement.scrollWidth, iw, wide, badImages, leaked };
  });
  const file = `${OUT}/${state}_${width}_${tag}.png`;
  await page.screenshot({ path: file, fullPage: true });
  report.push({ state, width, tag, ...m, errors: [...new Set(errors)], file });
  errors = [];
}

for (const route of ROUTES) {
  await page.goto(BASE + route);
  await page.reload();
  await probe(route.replace("#", "") || "home");
  if (route !== "#neighborhoods") continue;
  for (const area of AREAS) {
    // Area tabs: role="tab" in .guide-tabs (NeighborhoodsPage.tsx). The h1 check makes a missed click visible.
    await page.locator(".guide-tabs").getByRole("tab", { name: area, exact: true }).click({ timeout: 15000 }).catch(() => {});
    await probe("neighborhoods-" + area.replace(" ", ""));
    const h1 = await page.locator("#main-view h1").first().textContent().catch(() => "");
    if (!h1?.includes(area)) report.at(-1).errors.push("TAB " + area + " not opened (h1: " + h1 + ")");
  }
}
fs.writeFileSync(`${OUT}/report_${state}_${width}.json`, JSON.stringify(report, null, 1));
const bad = report.filter((r) => r.sw > r.iw + 1 || r.errors.some((e) => !/net::|status of (4|5)\d\d/.test(e)) || r.leaked.length || r.badImages.length);
console.log(`${state} ${width}: ${report.length} screens, ${bad.length} with problems`);
for (const r of bad) console.log(" -", r.tag, r.sw > r.iw + 1 ? `page ${r.sw}px > ${r.iw}px` : "", r.leaked.join(" | "), r.errors.slice(0, 2).join(" | "));
await browser.close();
