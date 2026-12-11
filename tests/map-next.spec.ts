import { expect, test, type Page } from "@playwright/test";

/**
 * @summary Protects the map upgrade (brief 16): the master switch, the roof card demo path and
 *   the fallback when three.js cannot load.
 * Syntax: `?map=next` turns the upgrade on for one visit; `?tier=lite` and `?fail=chunk` are
 *   the owner's test overrides (src/map/nextFlags.ts). State is read from the `data-nx-*`
 *   attributes MapNext writes on `.city-stage`, and buildings are opened through the
 *   `window.__nestqMap` handle, so no test depends on pixel positions.
 * Logic: three short tests, desktop width only (the upgrade starts in the lite tier on narrow
 *   screens and its tools are laid out for desktop first).
 * Connection: src/map/MapNext.tsx, src/map/RoofCard.tsx, src/map/tiers.ts.
 */
const QUEENSBERRY = "0504285000"; // 58-56 Queensberry St, a tour stop in src/map/nextConfig.ts

async function openFenway(page: Page, query: string) {
  await page.addInitScript(() => localStorage.setItem("nestq-home-source", "listings"));
  await page.goto("/?" + query + "#neighborhoods");
  const stage = page.locator(".city-stage");
  await expect(stage).toHaveAttribute("data-ready", "true", { timeout: 40_000 });
  await page.getByRole("tab", { name: "Fenway" }).first().click();
  return stage;
}

test.beforeEach(({ page }, info) => {
  test.skip((page.viewportSize()?.width ?? 0) < 700, "the map upgrade is checked at desktop width");
  info.setTimeout(90_000);
});

test("switch off: the map is untouched and the upgrade is never downloaded", async ({ page }) => {
  const chunks: string[] = [];
  page.on("request", (r) => {
    if (/MapNext|three\/host|host-/.test(r.url())) chunks.push(r.url());
  });
  const stage = await openFenway(page, "");
  await page.waitForTimeout(1500);
  await expect(stage).not.toHaveAttribute("data-nx", "on");
  await expect(page.locator(".nx-overlay")).toHaveCount(0);
  expect(chunks).toEqual([]);
});

test("lite tier: a Fenway building opens a roof card with its records, and Esc closes it", async ({ page }) => {
  const stage = await openFenway(page, "map=next&tier=lite");
  await expect(stage).toHaveAttribute("data-nx-area", "fenway", { timeout: 30_000 });
  await expect(stage).toHaveAttribute("data-nx-tier", "lite");
  await page.evaluate((id) => (window as unknown as { __nestqMap: { openBuilding(id: string): void } }).__nestqMap.openBuilding(id), QUEENSBERRY);
  const card = page.locator(".nx-roof-card");
  await expect(card).toBeVisible();
  await expect(card.getByRole("heading", { level: 3 }).first()).toContainText("Queensberry St");
  await expect(card).toContainText("city reports since");
  await card.getByRole("tab", { name: "Sources" }).click();
  await expect(card).toContainText("RentSmart");
  await card.focus();
  await page.keyboard.press("Escape");
  await expect(card).toHaveCount(0);
});

test("fallback: when three.js cannot load the map stays in the lite picture and the card still works", async ({ page }) => {
  const stage = await openFenway(page, "map=next&tier=full&fail=chunk");
  await expect(stage).toHaveAttribute("data-nx-area", "fenway", { timeout: 30_000 });
  await expect(stage).toHaveAttribute("data-nx-tier", "lite");
  await expect(stage).toHaveAttribute("data-nx-layers", "");
  await page.evaluate((id) => (window as unknown as { __nestqMap: { openBuilding(id: string): void } }).__nestqMap.openBuilding(id), QUEENSBERRY);
  await expect(page.locator(".nx-roof-card")).toBeVisible();
});

/**
 * Brief 17. Syntax: the same helpers as above, in the lite tier so no GPU is needed.
 * Logic: 1) the card's grip resizes it by keyboard, the size is remembered, and "Reset size"
 *   puts the default back; 2) "Colour by" offers its modes in groups, and every legend counts
 *   the buildings with no data and names its source; "Clear" removes it; 3) with the feed
 *   unable to answer, no aircraft line is shown (live or nothing).
 * Connection: src/map/RoofCard.tsx, src/map/ColourBy.tsx, src/map/colourModes.ts, src/map/livePlanes.ts.
 */
test("brief 17: the card resizes by keyboard; colour modes have legends with a No data count; no aircraft without a feed", async ({ page }) => {
  await page.route("**/api/live/planes", (route) => route.fulfill({ json: { status: "unavailable", planes: [], source: null } }));
  const stage = await openFenway(page, "map=next&tier=lite");
  await expect(stage).toHaveAttribute("data-nx-area", "fenway", { timeout: 30_000 });
  await page.evaluate((id) => (window as unknown as { __nestqMap: { openBuilding(id: string): void } }).__nestqMap.openBuilding(id), QUEENSBERRY);
  const card = page.locator(".nx-roof-card");
  await expect(card).toBeVisible();
  const before = (await card.boundingBox())!;
  await card.locator(".nx-card-grip").focus();
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("ArrowRight");
  const after = (await card.boundingBox())!;
  expect(after.width).toBeGreaterThan(before.width + 40);
  expect(await page.evaluate(() => sessionStorage.getItem("nestq-roof-card-size"))).toContain('"w"');
  await card.getByRole("button", { name: "Reset size" }).click();
  expect(Math.round((await card.boundingBox())!.width)).toBe(Math.round(before.width));
  await card.focus();
  await page.keyboard.press("Escape");

  // Dec 11: the map tools are folded behind "Map tools" on every map size (behaviour changed by design).
  await page.locator(".nx-tools-toggle").click();
  const pick = page.getByLabel("Colour by");
  expect(await pick.locator("optgroup").count()).toBe(4);
  expect(await pick.locator("option").count()).toBeGreaterThanOrEqual(13);
  for (const mode of ["rentVsFair", "type", "tStop"]) {
    await pick.selectOption(mode);
    const legend = page.locator(".nx-legend");
    await expect(legend).toContainText("No data");
    await expect(legend).toContainText("Fenway buildings");
  }
  await page.getByRole("button", { name: "Clear" }).click();
  await expect(page.locator(".nx-legend")).toHaveCount(0);
  await expect(page.locator(".nx-note-live")).toHaveCount(0);
});
