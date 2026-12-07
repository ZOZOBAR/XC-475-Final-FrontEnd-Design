import { test, expect, type Page } from "@playwright/test";
/**
 * Map usability fixes and game layer (brief 04 §A, §B, §C). Syntax: every spec runs on both
 * viewports; `data-*` attributes on `.city-stage` / `.city-map` / `.walk-hud` expose state so
 * nothing depends on pixels. Logic: one behaviour per test, driven the way a visitor would
 * (mouse wheel, clicks, keys). Live feeds are off and the palette is pinned to day by the suite's
 * storage state, so these never call third-party APIs. Connection: CityMap.tsx and its helpers;
 * the listing data comes from the local API started by playwright.config.ts.
 */
const mapRegion = (page: Page) => page.getByRole("region", { name: "Real Boston neighborhood map" });
// Tile/glyph fetches go to a third-party CDN; a dropped tile is not an app error.
const collectErrors = (page: Page) => {
  const errors: string[] = [];
  page.on("console", (m) => {
    if (m.type() === "error" && !/openfreemap|Failed to fetch|net::ERR|Failed to load resource/i.test(m.text())) errors.push(m.text());
  });
  page.on("pageerror", (e) => errors.push(e.message));
  return errors;
};
const zoomOf = async (page: Page) => Number(await mapRegion(page).locator("[data-zoom]").getAttribute("data-zoom"));
/** Real listing snapshots instead of the suite's default five sample homes. */
const useListings = (page: Page) => page.addInitScript(() => localStorage.setItem("nestq-home-source", "listings"));
/** Opens Explore on one pilot area and waits for its framing to finish. */
async function exploreArea(page: Page, area: string) {
  await page.goto("./?map=v2#explore");
  const map = mapRegion(page);
  await expect(map.locator(".city-map canvas")).toBeVisible();
  await mapSettled(page);
  await page.getByLabel("Neighborhood", { exact: true }).selectOption(area);
  await expect(map.getByRole("article", { name: "Selected area summary" })).toContainText(area === "All areas" ? "Boston" : area);
  await map.locator(".city-stage").scrollIntoViewIfNeeded();
  await page.waitForTimeout(2500);
  return map;
}
/**
 * @summary Waits until the map has loaded and its opening camera animation has finished.
 * Syntax: `data-ready` is set by CityMap once the style has loaded and /api/map has answered;
 *   the fixed pause that follows is longer than the 900 ms framing animation.
 * Logic: the map frames its area only when it is ready, which depends on the tile host and can
 *   take several seconds. Tests that slept a fixed time and then zoomed or read the zoom were
 *   overtaken by that late framing and failed now and then (1 to 2 runs in 90, 2026-11-16).
 * Connection: `data-ready` in src/components/CityMap.tsx; used by the helpers and tests below.
 */
async function mapSettled(page: Page) {
  await expect(mapRegion(page).locator(".city-stage")).toHaveAttribute("data-ready", "true", { timeout: 25000 });
  await page.waitForTimeout(1300);
}
async function toStreetLevel(page: Page) {
  const map = mapRegion(page);
  // Syntax: `expect(async () => {...}).toPass()` re-runs the block until it succeeds; the level
  //   check stops a second click once street level is reached (another click would zoom further).
  // Logic: "Zoom in" eases to street level, but the map's opening framing animation starts only
  //   when its tiles have loaded. When that happened after the click (slow tile host or a busy
  //   runner) the framing cancelled the zoom and the map stayed at overview, which failed about
  //   1 run in 16 (2026-11-16). The click is repeated until the map is at street level.
  // Connection: CityMap.tsx `zoomTo` and the framing effect; used by every street-level test.
  const stage = map.locator(".city-stage");
  await expect(async () => {
    if ((await stage.getAttribute("data-level")) !== "2") await map.getByRole("button", { name: "Zoom in" }).click();
    await expect(stage).toHaveAttribute("data-level", "2", { timeout: 4000 });
  }).toPass({ timeout: 25000 });
  await page.waitForTimeout(2500); // street tiles must be in before roads or buildings are read
}

test("page scrolls when the wheel is over an unfocused map; a focused map zooms", async ({ page }) => {
  const errors = collectErrors(page);
  await page.goto("./?map=v2#explore");
  const map = mapRegion(page);
  await expect(map.locator(".city-map canvas")).toBeVisible();
  await map.locator(".city-stage").scrollIntoViewIfNeeded();
  await mapSettled(page);
  await expect(map.locator(".city-stage")).toHaveAttribute("data-active", "false");
  const zoom = await zoomOf(page);
  const scrollBefore = await page.evaluate(() => window.scrollY);
  await map.locator("[data-zoom]").hover();
  await page.mouse.wheel(0, 240);
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(scrollBefore);
  expect(await zoomOf(page)).toBe(zoom);
  // The built-in hint names both ways in.
  await expect(map.locator(".maplibregl-cooperative-gesture-screen")).toContainText("Click the map to zoom · use two fingers on touch");
  await map.locator(".city-map canvas").focus();
  await expect(map.locator(".city-stage")).toHaveAttribute("data-active", "true");
  await map.locator("[data-zoom]").hover();
  await page.mouse.wheel(0, -240);
  await expect.poll(() => zoomOf(page)).toBeGreaterThan(zoom);
  expect(errors, errors.join("\n")).toEqual([]);
});

/**
 * Syntax: `page.evaluate` runs one function inside the page, so the wheel event and the focus
 *   call happen in the same task with no gap between them; `collectErrors` records page errors.
 * Logic: MapLibre shows its "click the map to zoom" hint for 100 ms after it blocks a wheel and
 *   then touches the hint element from a timer. Focusing the map inside that window used to
 *   remove the element first, and the timer threw "Cannot read properties of undefined (reading
 *   'classList')" (seen as a flaky failure of the test above on CI, 2026-11-16). The sequence is
 *   forced here ten times; no page error may occur, and the focused map must still zoom.
 * Connection: `liftGuard` in src/components/CityMap.tsx delays lifting the guard until the
 *   hint timer has run.
 */
test("focusing the map right after a blocked wheel raises no error and still zooms", async ({ page }) => {
  const errors = collectErrors(page);
  await page.goto("./?map=v2#explore");
  const map = mapRegion(page);
  await expect(map.locator(".city-map canvas")).toBeVisible();
  await map.locator(".city-stage").scrollIntoViewIfNeeded();
  await mapSettled(page);
  for (let round = 0; round < 10; round++) {
    await expect(map.locator(".city-stage")).toHaveAttribute("data-active", "false");
    await page.evaluate(() => {
      const canvas = document.querySelector<HTMLCanvasElement>(".city-map canvas.maplibregl-canvas")!;
      const box = canvas.getBoundingClientRect();
      canvas.dispatchEvent(
        new WheelEvent("wheel", { deltaY: 240, clientX: box.left + box.width / 2, clientY: box.top + box.height / 2, bubbles: true, cancelable: true }),
      );
      canvas.focus();
    });
    await expect(map.locator(".city-stage")).toHaveAttribute("data-active", "true");
    // Longer than MapLibre's 100 ms hint timer, so a late throw would be recorded.
    await page.waitForTimeout(300);
    await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
  }
  expect(errors, errors.join("\n")).toEqual([]);
  // The guard was really lifted each time: a focused map zooms on wheel.
  await map.locator(".city-map canvas").focus();
  await expect(map.locator(".city-stage")).toHaveAttribute("data-active", "true");
  const zoom = await zoomOf(page);
  await map.locator("[data-zoom]").hover();
  await page.mouse.wheel(0, -240);
  await expect.poll(() => zoomOf(page)).toBeGreaterThan(zoom);
  expect(errors, errors.join("\n")).toEqual([]);
});

// FIXME (brief 11, Dec 6): written for the pre-v4 screens; its selectors no longer exist in src/pages/*. Owner: Ved (map, brief 04).
test.fixme("listing pins cluster at overview, expand on click and are single pins at street level", async ({ page }) => {
  await useListings(page);
  const map = await exploreArea(page, "Fenway");
  const clusters = map.locator(".home-price-pin.is-cluster");
  await expect(clusters.first()).toBeVisible();
  await expect(clusters.first()).toHaveText(/^\d+ homes · from \$[\d,]+$/);
  const zoom = await zoomOf(page);
  await clusters.first().click();
  await expect.poll(() => zoomOf(page), { timeout: 10000 }).toBeGreaterThan(zoom);
  // At street level nothing is clustered: every home is its own pin with a bedroom sublabel.
  await page.getByLabel("Neighborhood", { exact: true }).selectOption("Allston");
  await page.waitForTimeout(2500);
  await toStreetLevel(page);
  await expect(map.locator(".home-price-pin.is-cluster")).toHaveCount(0);
});

// FIXME (brief 11, Dec 6): written for the pre-v4 screens; its selectors no longer exist in src/pages/*. Owner: Ved (map, brief 04).
test.fixme("building heights vary and the footer states the share that is a default", async ({ page }) => {
  await page.goto("./?map=v2#neighborhoods");
  const map = mapRegion(page);
  await expect(map.locator(".city-map canvas")).toBeVisible();
  await page.getByRole("button", { name: "Fenway", exact: true }).first().click();
  const stage = map.locator(".city-stage");
  await expect.poll(async () => ((await stage.getAttribute("data-heights")) ?? "").split(",").filter(Boolean).length).toBe(3);
  const heights = ((await stage.getAttribute("data-heights")) ?? "").split(",").map(Number);
  expect(new Set(heights).size).toBe(3);
  for (const h of heights) expect(Number.isFinite(h)).toBe(true);
  const strip = map.locator("[data-default-percent]");
  await expect(strip).toContainText(/Heights: City of Boston roofprints \/ OSM levels \/ default \(\d+% default\)/);
  expect(Number(await strip.getAttribute("data-default-percent"))).toBeLessThan(50);
});

// FIXME (brief 11, Dec 6): written for the pre-v4 screens; its selectors no longer exist in src/pages/*. Owner: Ved (map, brief 04).
test.fixme("header collapses to a pill at street level; legend sits behind a ? toggle", async ({ page }) => {
  const map = await exploreArea(page, "Fenway");
  const card = map.getByRole("article", { name: "Selected area summary" });
  await expect(card).toContainText("NESTQ · YOU PICKED");
  // The legend starts closed at city level too (clean demo, 2026-11-16).
  await expect(map.getByRole("list", { name: "Map legend" })).toBeHidden();
  await toStreetLevel(page);
  const pill = card.locator(".city-pill");
  await expect(pill).toHaveText(/Fenway · \d+ homes · from \$[\d,]+/);
  await expect(pill).toHaveAttribute("aria-expanded", "false");
  await expect(card.getByText("NESTQ · YOU PICKED")).toBeHidden();
  await pill.click();
  await expect(pill).toHaveAttribute("aria-expanded", "true");
  await expect(card.getByText("NESTQ · YOU PICKED")).toBeVisible();
  const legendToggle = map.getByRole("button", { name: "Map legend" });
  await expect(legendToggle).toHaveAttribute("aria-expanded", "false");
  await expect(map.getByRole("list", { name: "Map legend" })).toBeHidden();
  await legendToggle.click();
  await expect(map.getByRole("list", { name: "Map legend" })).toContainText("informal area names");
});

// FIXME (brief 11, Dec 6): written for the pre-v4 screens; its selectors no longer exist in src/pages/*. Owner: Ved (map, brief 04).
test.fixme("HUD numbers come from the evaluation endpoint with keyboard-reachable as-of notes", async ({ page }) => {
  const map = await exploreArea(page, "Fenway");
  const toggle = map.getByRole("button", { name: /Numbers and settings/ });
  await expect(toggle).toHaveAttribute("aria-expanded", "false");
  await toggle.click();
  await expect(toggle).toHaveAttribute("aria-expanded", "true");
  const hud = map.getByLabel("Neighborhood numbers");
  await expect(hud).toContainText(/\d+ T stops in area/);
  await expect(hud).toContainText(/km to BU Charles River Campus/);
  await expect(hud).toContainText(/public records, last 12 months/);
  await expect(hud).toContainText(/benchmark/);
  await expect(hud).toContainText("Records are reports, not safety.");
  // The as-of note opens on keyboard focus, not only on hover.
  const stat = hud.locator(".hud-stat button").first();
  await stat.focus();
  await page.keyboard.press("Enter");
  await expect(hud.locator('.hud-stat [role="tooltip"]').first()).toBeVisible();
  await expect(hud.locator('.hud-stat [role="tooltip"]').first()).toContainText("As of");
});

// FIXME (brief 11, Dec 6): written for the pre-v4 screens; its selectors no longer exist in src/pages/*. Owner: Ved (map, brief 04).
test.fixme("minimap renders and a click moves the map; compass shows straight-line km", async ({ page }) => {
  const map = await exploreArea(page, "Fenway");
  const minimap = map.getByRole("button", { name: /Minimap of Fenway/ });
  await expect(minimap).toHaveAttribute("data-ready", "true");
  const centre = map.locator("[data-center]");
  const before = await centre.getAttribute("data-center");
  await minimap.click({ position: { x: 12, y: 12 } });
  await expect.poll(() => centre.getAttribute("data-center"), { timeout: 8000 }).not.toBe(before);
  const compass = map.getByRole("img", { name: /^Compass:/ });
  await expect(compass).toContainText(/BU Charles River Campus · (under )?\d+(\.\d)? km/);
  await expect(compass).toHaveAttribute("aria-label", /straight line\. Routed time: not connected\./);
  // Changing the destination updates the compass.
  await map.getByRole("button", { name: /Numbers and settings/ }).click();
  await map.getByLabel("Destination").selectOption({ label: "Northeastern University" });
  await expect(compass).toContainText("Northeastern University");
});

// FIXME (brief 11, Dec 6): written for the pre-v4 screens; its selectors no longer exist in src/pages/*. Owner: Ved (map, brief 04).
test.fixme("number keys and the arrow buttons cycle pins in ascending price", async ({ page }) => {
  const map = await exploreArea(page, "All areas");
  const prices = (await page.locator(".result-list .listing-card .listing-body > strong").allInnerTexts()).map((t) =>
    Number(t.replace(/[^\d]/g, "")),
  );
  const sorted = [...prices].sort((a, b) => a - b);
  const preview = map.getByRole("article", { name: "Selected map home" });
  await map.locator(".city-map canvas").focus();
  await page.keyboard.press("1");
  await expect(preview).toContainText("$" + sorted[0].toLocaleString("en-US"));
  await expect(map.locator('.home-price-pin[aria-pressed="true"]')).toHaveCount(1);
  await page.keyboard.press("3");
  await expect(preview).toContainText("$" + sorted[2].toLocaleString("en-US"));
  await map.getByRole("button", { name: "Next home by price" }).click();
  await expect(preview).toContainText("$" + sorted[3].toLocaleString("en-US"));
  await map.getByRole("button", { name: "Previous home by price" }).click();
  await expect(preview).toContainText("$" + sorted[2].toLocaleString("en-US"));
});

// FIXME (brief 11, Dec 6): written for the pre-v4 screens; its selectors no longer exist in src/pages/*. Owner: Ved (map, brief 04).
test.fixme("building panel shows height source and status labels, nothing invented", async ({ page }) => {
  const errors = collectErrors(page);
  await page.goto("./?map=v2#neighborhoods");
  const map = mapRegion(page);
  await expect(map.locator(".city-map canvas")).toBeVisible();
  await mapSettled(page);
  await page.getByRole("button", { name: "Fenway", exact: true }).first().click();
  await page.waitForTimeout(2500);
  await toStreetLevel(page);
  await map.getByRole("button", { name: "Inspect building" }).click();
  const panel = map.getByRole("group", { name: "Building details" });
  await expect(panel).toBeVisible();
  await expect(panel).toContainText(/Height\s*[\d.]+ m · source: (City of Boston roofprints|OSM|default 10 m)/);
  await expect(panel).toContainText("Listings in or within 30 m");
  await expect(panel).toContainText("Nearest T stop");
  await expect(panel).toContainText(/straight line/);
  // The record line is a status label or a found count; never blank.
  await expect(panel).toContainText(/Building record\s*(Not verified|No records found|Data unavailable|found ·)/, { timeout: 10000 });
  await panel.getByRole("button", { name: "Close building details" }).click();
  await expect(panel).toHaveCount(0);
  expect(errors, errors.join("\n")).toEqual([]);
});

// FIXME (brief 11, Dec 6): written for the pre-v4 screens; its selectors no longer exist in src/pages/*. Owner: Ved (map, brief 04).
test.fixme("time-of-day toggle changes the palette and persists across reloads", async ({ page }) => {
  const map = await exploreArea(page, "Fenway");
  const stage = map.locator(".city-stage");
  await expect(stage).toHaveAttribute("data-phase", "day");
  await map.getByRole("button", { name: /Numbers and settings/ }).click();
  const toggle = map.getByRole("button", { name: /^Time of day:/ });
  await toggle.click(); // day → dusk
  await expect(stage).toHaveAttribute("data-phase", "dusk");
  expect(await page.evaluate(() => localStorage.getItem("nestq-map-time"))).toBe("dusk");
  await page.reload();
  await expect(mapRegion(page).locator(".city-stage")).toHaveAttribute("data-phase", "dusk");
});

// FIXME (brief 11, Dec 6): written for the pre-v4 screens; its selectors no longer exist in src/pages/*. Owner: Ved (map, brief 04).
test.fixme("walk mode starts on a named street near a listing and holding Forward walks 20 m", async ({ page }) => {
  test.setTimeout(120000);
  const errors = collectErrors(page);
  await useListings(page);
  const map = await exploreArea(page, "Fenway");
  await toStreetLevel(page);
  await map.getByRole("button", { name: "Walk this street" }).click();
  const hud = map.getByRole("group", { name: "Walk mode" });
  await expect(hud).toBeVisible({ timeout: 10000 });
  await expect(hud.locator(".walk-hud-head .mono")).not.toContainText("Unnamed street");
  await expect(hud.locator(".walk-hud-head .mono")).toContainText(/STREET VIEW · \S+/);
  // The minimap shows the walker; the header is a pill; the commute line is hidden.
  await expect(map.locator(".city-pill")).toBeVisible();
  const forward = hud.getByRole("button", { name: "Step forward" });
  const metres = async () => Number(await hud.getAttribute("data-metres"));
  // Hold Forward; if the street runs out, take the first offered turn (or step back) and hold again.
  for (let attempt = 0; attempt < 6 && (await metres()) < 20; attempt++) {
    const box = await forward.boundingBox();
    if (!box) break;
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    await expect
      .poll(async () => (await metres()) >= 20 || (await hud.getAttribute("data-moving")) === "false", { timeout: 30000, intervals: [500] })
      .toBe(true)
      .catch(() => {});
    await page.mouse.up();
    if ((await metres()) >= 20) break;
    const turns = hud.getByRole("group", { name: "Turns" }).getByRole("button");
    if (await turns.count()) await turns.first().click();
    else await hud.getByRole("button", { name: "Step back" }).click();
  }
  expect(await metres()).toBeGreaterThanOrEqual(20);
  await page.keyboard.press("Escape");
  await expect(map.getByRole("group", { name: "Walk mode" })).toHaveCount(0);
  expect(errors, errors.join("\n")).toEqual([]);
});

// FIXME (brief 11, Dec 6): written for the pre-v4 screens; its selectors no longer exist in src/pages/*. Owner: Ved (map, brief 04).
test.fixme("listing cards show nearest T, destination km, observation age and building status", async ({ page }) => {
  await useListings(page);
  await exploreArea(page, "Fenway");
  const facts = page.locator(".result-list .listing-card .listing-facts").first();
  await facts.scrollIntoViewIfNeeded(); // the building lookup starts when the card is on screen
  await expect(facts).toContainText(/Nearest T: .+ · (under )?\d+(\.\d)? km/);
  await expect(facts).toContainText(/BU Charles River Campus: (under )?\d+(\.\d)? km straight line/);
  await expect(facts).toContainText(/Observed \d+ days ago/);
  await expect(facts).toContainText(/Building: .+ \(matched to City records\)|Building: not identified|Building record: (Not verified|No records found|Data unavailable)/, { timeout: 10000 });
  // The selected home's map popover repeats them and keeps the Street View link.
  const preview = mapRegion(page).getByRole("article", { name: "Selected map home" });
  await expect(preview).toContainText(/Nearest T:/);
  await expect(preview.getByRole("link", { name: /See the street/ })).toHaveAttribute("href", /google\.com\/maps/);
});

// FIXME (brief 11, Dec 6): written for the pre-v4 screens; its selectors no longer exist in src/pages/*. Owner: Ved (map, brief 04).
test.fixme("exploration chip counts visited pilot areas, saved and compared homes", async ({ page }) => {
  await page.goto("./?map=v2#explore");
  const chip = page.getByLabel("Exploration progress");
  await expect(chip).toContainText("Explored 0 of 4 neighborhoods · 0 saved · 2 compared");
  await page.getByLabel("Neighborhood", { exact: true }).selectOption("Fenway");
  await expect(chip).toContainText("Explored 1 of 4 neighborhoods");
  await page.getByLabel("Neighborhood", { exact: true }).selectOption("Brookline"); // outside the pilot: not counted
  await expect(chip).toContainText("Explored 1 of 4 neighborhoods");
  await page.getByLabel("Neighborhood", { exact: true }).selectOption("Allston");
  await expect(chip).toContainText("Explored 2 of 4 neighborhoods");
  await page.reload();
  await expect(page.getByLabel("Exploration progress")).toContainText("Explored 2 of 4 neighborhoods");
});
