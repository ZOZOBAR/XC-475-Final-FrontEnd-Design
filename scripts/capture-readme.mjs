import { chromium } from "@playwright/test";
import { mkdir } from "node:fs/promises";

/**
 * @summary Captures every README screenshot from a running local build into docs/images/readme/.
 * Syntax: top-level `await` (ES module); `process.argv[2]` is an optional base URL; Playwright's
 *   `locator.screenshot()` crops to one element and `page.screenshot()` to the viewport.
 * Logic: 1) open the real app (default listing snapshot, live feeds on, day palette); 2) walk the
 *   "Follow Alice" path (Fenway → street level → pin → listing facts → save → compare) and take one
 *   shot per step; 3) take the feature shots (map overview, walk mode, live strip, Neighborhoods,
 *   Landlords, Shortlist, Compare) and one 1440/390 pair. Each step waits for the same attributes
 *   the Playwright specs use, so a shot is only taken once the state it shows is real.
 * Connection: run `npm run build`, then `npm run api` and
 *   `npm run preview -- --host 127.0.0.1 --port 4186` in other terminals, then
 *   `node scripts/capture-readme.mjs [http://127.0.0.1:4186/]`. README.md embeds the PNGs; selectors
 *   match tests/map-game.spec.ts and tests/state-contract.spec.ts, so a renamed control breaks both.
 */
const base = process.argv[2] || "http://127.0.0.1:4186/";
const out = "docs/images/readme";
await mkdir(out, { recursive: true });
const browser = await chromium.launch({
  executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH || undefined,
});
const consoleErrors = [];

/**
 * @summary Opens a fresh page at one width with the README's storage defaults.
 * Syntax: `addInitScript` runs before the app's own scripts on every navigation.
 * Logic: real listings (not the five samples), live feeds on, palette pinned to day so shots
 *   do not depend on the hour; reduced motion keeps the frame still.
 * Connection: the keys are read by src/App.tsx, src/live/feed.ts and CityMap.tsx.
 */
async function openPage(width, height) {
  const page = await browser.newPage({ viewport: { width, height } });
  page.setDefaultTimeout(30000); // a missing control fails the run instead of hanging it
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.addInitScript(() => {
    localStorage.setItem("nestq-home-source", "listings");
    localStorage.setItem("nestq-live", "on");
    localStorage.setItem("nestq-map-time", "day");
  });
  page.on("pageerror", (e) => consoleErrors.push(`${width}: ${e.message}`));
  return page;
}
const settle = (page, ms = 2500) => page.waitForTimeout(ms);
const mapRegion = (page) => page.getByRole("region", { name: "Real Boston neighborhood map" });

/**
 * @summary Opens Explore on Fenway and waits until the map framing has finished.
 * Syntax: `selectOption` sets the native <select>; `scrollIntoViewIfNeeded` brings the map on screen.
 * Logic: same steps as `exploreArea()` in tests/map-game.spec.ts.
 * Connection: the "Neighborhood" select lives in src/screens.tsx (Explore filters).
 */
async function exploreFenway(page) {
  await page.goto(new URL("?map=v2#explore", base).href);
  const map = mapRegion(page);
  await map.locator(".city-map canvas").waitFor();
  await page.getByLabel("Neighborhood", { exact: true }).selectOption("Fenway");
  await map.locator(".city-stage").scrollIntoViewIfNeeded();
  await settle(page, 4000);
  return map;
}
/** Logic: zoom in once and wait for the street-level flag plus tiles (as in the specs). */
async function toStreetLevel(page, map) {
  await map.getByRole("button", { name: "Zoom in" }).click();
  await map.locator('.city-stage[data-level="2"]').waitFor({ timeout: 15000 });
  await settle(page, 4000);
}
const shoot = (target, name) => target.screenshot({ path: `${out}/${name}.png`, animations: "disabled" });

try {
  // ---- Follow Alice + map feature shots (1440 wide) ----
  const page = await openPage(1440, 900);
  const map = await exploreFenway(page);
  await shoot(page, "alice-1-pick-fenway");
  await shoot(map.locator(".city-stage"), "map-overview-1440");

  await toStreetLevel(page, map);
  await shoot(map.locator(".city-stage"), "hero-fenway-street-1440");
  await shoot(map.locator(".city-stage"), "alice-2-street-level");

  // Street level preselects the cheapest home, so tap a different pin to show the change.
  // Only a pin fully inside the visible stage can be tapped (others sit under the page chrome).
  const stageBox = await map.locator(".city-stage").boundingBox();
  const pins = map.locator('.home-price-pin:not(.is-cluster)[aria-pressed="false"]');
  let tapped = false;
  for (let i = 0; i < (await pins.count()) && !tapped; i++) {
    const b = await pins.nth(i).boundingBox();
    const inside = b && stageBox && b.x > stageBox.x + 40 && b.y > stageBox.y + 120 &&
      b.x + b.width < stageBox.x + stageBox.width - 200 && b.y + b.height < stageBox.y + stageBox.height - 80;
    if (inside) {
      await page.mouse.click(b.x + b.width / 2, b.y + b.height / 2);
      tapped = true;
    }
  }
  if (!tapped) await map.getByRole("button", { name: "Next home by price" }).click();
  await map.locator('.home-price-pin[aria-pressed="true"]').waitFor();
  const preview = map.getByRole("article", { name: "Selected map home" });
  await preview.getByText(/Building record: (Not verified|No records found|Data unavailable|found)/).waitFor({ timeout: 15000 }).catch(() => {});
  await settle(page, 1500);
  await shoot(map, "alice-3-tap-pin");
  // Live strip after the arrivals feed has had time to answer (it shows "loading…" before).
  const strip = page.getByRole("region", { name: "Boston right now" }).first();
  await strip.locator('[data-feed="arrivals"]').filter({ hasNotText: "loading" }).waitFor({ timeout: 20000 }).catch(() => {});
  await shoot(strip, "live-strip-1440");

  const card = page.locator(".result-list .listing-card").first();
  await card.scrollIntoViewIfNeeded();
  await card.locator(".listing-facts").getByText(/Building record:/).waitFor({ timeout: 15000 });
  await settle(page, 800);
  await shoot(card, "alice-4-building-badge");

  await card.locator(".save-button").click();
  await card.locator('.save-button[data-save-state="saved"]').waitFor();
  await shoot(card, "alice-5-save");

  // The default compare pair is the first two homes in any area, which the Fenway filter hides,
  // and a third pick replaces the last slot (App.tsx toggleCompare). So clear the pair under
  // "All areas" first, then pick two Fenway homes.
  const pressed = page.locator('.result-list .compare-toggle[aria-pressed="true"]');
  await page.getByLabel("Neighborhood", { exact: true }).selectOption("All areas");
  await settle(page, 1500);
  for (let i = 0; i < 4 && (await pressed.count()) > 0; i++) await pressed.first().click();
  await page.getByLabel("Neighborhood", { exact: true }).selectOption("Fenway");
  await settle(page, 1500);
  // First and last Fenway result, so the two columns differ (the first two are both studios).
  const toggles = page.locator(".result-list .listing-card .compare-toggle");
  await toggles.first().click();
  await toggles.last().click();
  await page.locator(".results-bento .compare-progress").getByRole("button", { name: "Compare selected →" }).click();
  await page.locator("main h1").first().waitFor();
  await settle(page, 1200);
  await shoot(page, "alice-6-compare");
  await shoot(page, "compare-1440");

  // Walk mode from a fresh Fenway street view.
  const walkMap = await exploreFenway(page);
  await toStreetLevel(page, walkMap);
  await walkMap.getByRole("button", { name: "Walk this street" }).click();
  const hud = walkMap.getByRole("group", { name: "Walk mode" });
  await hud.waitFor({ timeout: 15000 });
  for (let i = 0; i < 2; i++) await hud.getByRole("button", { name: "Step forward" }).click();
  await settle(page, 2500);
  await shoot(walkMap.locator(".city-stage"), "walk-mode-1440");
  await page.keyboard.press("Escape");

  for (const screen of ["neighborhoods", "landlords", "shortlist"]) {
    await page.goto(new URL("#" + screen, base).href);
    await page.locator("main h1").first().waitFor();
    await page.evaluate(() => document.fonts.ready);
    await settle(page, 3000);
    await shoot(page, `${screen}-1440`);
  }
  await page.close();

  // ---- Phone pair (390 wide) ----
  const phone = await openPage(390, 844);
  for (const screen of ["neighborhoods", "explore"]) {
    await phone.goto(new URL("#" + screen, base).href);
    await phone.locator("main h1").first().waitFor();
    await phone.evaluate(() => document.fonts.ready);
    await settle(phone, 3000);
    await shoot(phone, `${screen}-390`);
  }
  await phone.close();
} finally {
  await browser.close();
}
if (consoleErrors.length) console.log("page errors:\n" + consoleErrors.join("\n"));
console.log("README screenshots written to " + out);
