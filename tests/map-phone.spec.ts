import { expect, test, type Locator, type Page } from "@playwright/test";

/**
 * @summary Protects the compact map (brief 20 §2): on a small map the upgrade's tools fold behind
 *   one button, nothing overlaps, and a walk can always be left; a large map keeps the full tools.
 * Syntax: runs in both Playwright projects. "mobile" is 390 px wide, where the map stage is about
 *   290 px (compact, "narrow"); "desktop" is 1440 px, where the Neighborhoods stage is about
 *   1150 px (never compact). State is read from `data-*` attributes on `.city-stage` and from
 *   element boxes, never from pixels.
 * Logic: the lite tier is forced so no GPU is needed; the fold, the chips and the walk bar are
 *   plain DOM and CSS and behave the same in every tier. The other map specs skip below 700 px;
 *   this one is the phone's.
 * Connection: the ResizeObserver effect in src/map/MapNext.tsx writes `data-nx-compact`;
 *   src/map/compact.css holds every rule checked here.
 */
async function openFenway(page: Page) {
  await page.addInitScript(() => {
    localStorage.setItem("nestq-home-source", "listings");
    localStorage.setItem("nestq-map-hint-seen", "1");
  });
  await page.goto("/?map=next&tier=lite&time=day#neighborhoods");
  const stage = page.locator(".city-stage");
  await expect(stage).toHaveAttribute("data-ready", "true", { timeout: 40_000 });
  await page.getByRole("tab", { name: "Fenway" }).first().click();
  await expect(stage).toHaveAttribute("data-nx-area", "fenway", { timeout: 30_000 });
  return stage;
}

/** Syntax: two bounding boxes in page pixels. Logic: true when they share more than a 2 px sliver. */
async function overlap(a: Locator, b: Locator) {
  const [x, y] = [await a.boundingBox(), await b.boundingBox()];
  if (!x || !y) return false;
  return Math.min(x.x + x.width, y.x + y.width) - Math.max(x.x, y.x) > 2 && Math.min(x.y + x.height, y.y + y.height) - Math.max(x.y, y.y) > 2;
}

test("small map: tools fold behind one button, chips do not overlap, and a walk can be left", async ({ page }, info) => {
  info.setTimeout(120_000);
  const phone = (page.viewportSize()?.width ?? 0) < 700;
  const stage = await openFenway(page);
  const toggle = stage.locator(".nx-tools-toggle");
  const walk = stage.getByRole("button", { name: "Walk freely" });

  if (!phone) {
    // A large map: no compact mark. Dec 11: the map tools are folded behind "Map tools" on every map size (behaviour changed by design).
    // Folded first, then one click shows the tools.
    await expect(stage).not.toHaveAttribute("data-nx-compact", /.+/);
    await expect(toggle).toHaveAttribute("aria-expanded", "false");
    await expect(walk).toBeHidden();
    await toggle.click();
    await expect(walk).toBeVisible();
    await expect(stage.getByRole("button", { name: /Play the Fenway tour/ })).toBeVisible();
    return;
  }

  await expect(stage).toHaveAttribute("data-nx-compact", "narrow");
  // The page itself never scrolls sideways.
  expect(await page.evaluate(() => document.scrollingElement!.scrollWidth <= window.innerWidth)).toBe(true);
  // Folded: one button, and the map is not under the tools.
  await expect(toggle).toBeVisible();
  await expect(toggle).toHaveAttribute("aria-expanded", "false");
  await expect(walk).toBeHidden();
  await expect(stage.locator(".nx-tools select").first()).toBeHidden();
  // The bottom left corner: Places, compass and Legend each have their own row.
  const places = stage.locator(".nxp-legend-toggle");
  const legend = stage.locator(".city-legend-toggle");
  await expect(places).toBeVisible();
  expect(await overlap(places, legend)).toBe(false);
  expect(await overlap(places, stage.locator(".city-compass"))).toBe(false);

  // Unfolded: the tools are back, one tap away.
  await toggle.click();
  await expect(toggle).toHaveAttribute("aria-expanded", "true");
  await expect(walk).toBeVisible();

  // Walking: the bar is a strip inside the map, with "Leave walk" on it, clear of the switch.
  await walk.click();
  await expect(stage).toHaveAttribute("data-nx-walking", "free");
  const bar = stage.locator(".nx-walk-bar");
  const leave = bar.getByRole("button", { name: "Leave walk" });
  await expect(leave).toBeVisible();
  const [s, b] = [await stage.boundingBox(), await bar.boundingBox()];
  expect(b!.x).toBeGreaterThanOrEqual(s!.x);
  expect(b!.x + b!.width).toBeLessThanOrEqual(s!.x + s!.width + 1);
  expect(b!.y + b!.height).toBeLessThanOrEqual(s!.y + s!.height + 1);
  expect(await overlap(leave, bar.locator(".nx-walk-switch"))).toBe(false);
  await expect(toggle).toHaveCount(0);

  // And out again: the walk ends and the fold button returns.
  await leave.click();
  await expect(stage).not.toHaveAttribute("data-nx-walking", /.+/);
  await expect(toggle).toBeVisible();
});
