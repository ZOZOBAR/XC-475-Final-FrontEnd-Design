import { test, expect, type Page } from "@playwright/test";
/**
 * @summary Brief 14 §A and §B1: the Explore map moves only when asked, and the heart says what it does.
 * Syntax: Playwright tests on both projects (1440 px and 390 px). `data-center`, `data-bearing`,
 *   `data-zoom` and `data-ready` on the map expose the camera, so nothing is judged from pixels;
 *   `data-home-id` on each price pin names its home.
 * Logic: one behaviour per test, driven like a visitor: click empty map, click a pin, press Esc,
 *   type in the search field, click a cluster badge. The default suite state uses the five sample
 *   homes; the cluster test switches to the real listing snapshot because only listings cluster.
 * Connection: src/components/CityMap.tsx, MapSearch.tsx, SaveHeart.tsx; ExplorePage.tsx passes
 *   `areaClickChangesArea={false}`.
 */
const mapRegion = (page: Page) => page.getByRole("region", { name: "Real Boston neighborhood map" });
const preview = (page: Page) => mapRegion(page).getByRole("article", { name: "Selected map home" });
const centreOf = async (page: Page) =>
  ((await mapRegion(page).locator("[data-center]").getAttribute("data-center")) ?? "").split(",").map(Number);

/** Opens Explore on the 3D map and waits until its opening framing animation has finished. */
async function openExplore(page: Page) {
  await page.goto("./?map=v2#explore");
  const stage = mapRegion(page).locator(".city-stage");
  await expect(stage).toHaveAttribute("data-ready", "true", { timeout: 25000 });
  await stage.scrollIntoViewIfNeeded();
  await page.waitForTimeout(1500);
  return stage;
}
/**
 * @summary Finds a point of the map canvas with nothing on top of it (no pin, control or card).
 * Syntax: `page.evaluate` runs in the browser; `elementFromPoint` names the topmost element.
 * Logic: tries a grid of points inside the canvas and returns the first one whose topmost element
 *   is the canvas itself, so the click is a true "empty map" click.
 * Connection: used by the empty-click test below.
 */
async function emptyPoint(page: Page) {
  const point = await page.evaluate(() => {
    const canvas = document.querySelector<HTMLCanvasElement>(".city-map canvas");
    if (!canvas) return null;
    const box = canvas.getBoundingClientRect();
    for (const fy of [0.5, 0.4, 0.6, 0.3, 0.7])
      for (const fx of [0.5, 0.35, 0.65, 0.2, 0.8]) {
        const x = box.left + box.width * fx,
          y = box.top + box.height * fy;
        if (y > 0 && y < window.innerHeight && document.elementFromPoint(x, y) === canvas) return { x, y };
      }
    return null;
  });
  expect(point, "a free point on the map canvas").not.toBeNull();
  return point!;
}

test("a click on empty map keeps the area and the camera, and only closes the home card", async ({ page }) => {
  await openExplore(page);
  const map = mapRegion(page);
  await expect(preview(page)).toBeVisible();
  const area = await map.locator(".city-toolbar-area strong").innerText();
  const before = await centreOf(page);
  const point = await emptyPoint(page);
  await page.mouse.click(point.x, point.y);
  await expect(preview(page)).toHaveCount(0);
  await page.waitForTimeout(1200); // longer than the old 900 ms area framing
  const after = await centreOf(page);
  expect(Math.abs(after[0] - before[0])).toBeLessThan(0.0005);
  expect(Math.abs(after[1] - before[1])).toBeLessThan(0.0005);
  await expect(map.locator(".city-toolbar-area strong")).toHaveText(area);
});

test("selecting a home leaves the other pins where they were; Esc closes its card", async ({ page }) => {
  await openExplore(page);
  const map = mapRegion(page);
  const pins = map.locator(".home-price-pin:not(.is-cluster)");
  await expect(pins.first()).toBeVisible();
  /** Screen position of every pin, keyed by home id. */
  const positions = () =>
    pins.evaluateAll((nodes) =>
      Object.fromEntries(nodes.map((n) => [(n as HTMLElement).dataset.homeId ?? "", [Math.round(n.getBoundingClientRect().x), Math.round(n.getBoundingClientRect().y)]])),
    );
  const target = map.locator('.home-price-pin:not(.is-cluster)[aria-pressed="false"]').first();
  const id = await target.getAttribute("data-home-id");
  const price = (await target.innerText()).split("\n")[0];
  const before = await positions();
  await target.click();
  await expect(map.locator(`.home-price-pin[data-home-id="${id}"]`)).toHaveAttribute("aria-pressed", "true");
  await expect(preview(page)).toContainText(price);
  await page.waitForTimeout(800); // a camera-retention pan, if any, has finished
  const centre = await centreOf(page);
  const after = await positions();
  // If the camera had to pan to bring the pin into view, every pin moved by the same amount; the
  // test is about pins moving against each other, so compare positions relative to the chosen pin.
  const shift = [after[id!][0] - before[id!][0], after[id!][1] - before[id!][1]];
  for (const key of Object.keys(before)) {
    expect(Math.abs(after[key][0] - before[key][0] - shift[0]), "pin " + key + " x").toBeLessThanOrEqual(2);
    expect(Math.abs(after[key][1] - before[key][1] - shift[1]), "pin " + key + " y").toBeLessThanOrEqual(2);
  }
  await map.locator(`.home-price-pin[data-home-id="${id}"]`).focus();
  await page.keyboard.press("Escape");
  await expect(preview(page)).toHaveCount(0);
  expect(await centreOf(page)).toEqual(centre);
});

test("search finds a home by its street and selects it; no match says so", async ({ page }) => {
  await openExplore(page);
  const map = mapRegion(page);
  const search = map.getByRole("combobox", { name: "Search an address or building" });
  await search.fill("park d");
  const option = map.getByRole("option").first();
  await expect(option).toContainText("Park Dr");
  await page.keyboard.press("Enter");
  await expect(map.locator('.home-price-pin[aria-pressed="true"]')).toHaveAttribute("aria-label", /Park Dr/);
  await expect(preview(page)).toBeVisible();
  await search.fill("zzzz-no-such-street");
  await expect(map.locator(".map-search-empty")).toHaveText("No listed homes match ‘zzzz-no-such-street’.");
  // Syntax: `.map-search` scopes the count to the search's own list.
  // Logic: with the map upgrade on, the map also holds native <select>s (Colour by, Time, Weather)
  //   whose <option>s have the same role; the claim here is only that the search lists nothing.
  // Connection: src/components/MapSearch.tsx renders the list; src/map/TimeWeather.tsx the selects.
  await expect(map.locator(".map-search").getByRole("option")).toHaveCount(0);
});

test("a cluster click zooms in gently, keeps the bearing and lists its homes", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("nestq-home-source", "listings"));
  await openExplore(page);
  const map = mapRegion(page);
  const cluster = map.locator(".home-price-pin.is-cluster").first();
  await expect(cluster).toBeVisible();
  const view = map.locator("[data-center]");
  const bearing = await view.getAttribute("data-bearing");
  const zoom = Number(await view.getAttribute("data-zoom"));
  const count = Number(await cluster.getAttribute("data-count"));
  await cluster.click();
  const list = map.locator(".map-cluster-list");
  await expect(list).toBeVisible();
  await expect(list.getByRole("button")).toHaveCount(Math.min(count, 6));
  await page.waitForTimeout(700);
  expect(await view.getAttribute("data-bearing")).toBe(bearing);
  const zoomed = Number(await view.getAttribute("data-zoom"));
  expect(zoomed).toBeGreaterThan(zoom + 1);
  expect(zoomed).toBeLessThanOrEqual(zoom + 2.01);
  const row = list.getByRole("button").first();
  const price = (await row.innerText()).split(" · ")[0];
  await row.click();
  await expect(list).toHaveCount(0);
  await expect(preview(page)).toContainText(price);
});

test("the save heart says what it does, before and after saving", async ({ page }) => {
  await page.goto("./#explore");
  const heart = page.locator(".home-card").first().locator(".save-heart");
  await expect(heart).toHaveAccessibleName(/^Add to Shortlist: /);
  await heart.focus();
  await expect(heart.locator(".save-heart-tip")).toHaveText("Add to Shortlist");
  await expect(heart.locator(".save-heart-tip")).toHaveCSS("opacity", "1");
  await heart.click();
  await expect(heart).toHaveAccessibleName(/^Saved to Shortlist: /);
  await expect(heart.locator(".save-heart-tip")).toHaveText("Saved to Shortlist");
});
