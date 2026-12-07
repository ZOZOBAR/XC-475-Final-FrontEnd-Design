import { test, expect, type Page } from "@playwright/test";
/**
 * Walk mode (brief 02 §6a), one spec that runs on both viewports. Syntax: data-steps and
 * data-heading on the HUD expose state. Logic: enter from the card button at street level, step
 * forward twice, take a turn when one is offered (or face another way via ArrowRight), exit with
 * Escape, and check the map is back at street level with no walk HUD and no app console errors.
 * Connection: CityMap.tsx walk state; roads come from the OpenFreeMap tiles already loaded.
 */
const mapRegion = (page: Page) => page.getByRole("region", { name: "Real Boston neighborhood map" });
// FIXME (brief 11, Dec 6): written for the pre-v4 screens; its selectors no longer exist in src/pages/*. Owner: Ved (map, brief 04).
test.fixme("walk mode enters, steps, turns and exits restoring the street-level map", async ({ page }) => {
  const errors: string[] = [];
  page.on("console", (m) => {
    if (m.type() === "error" && !/openfreemap|Failed to fetch|net::ERR/i.test(m.text())) errors.push(m.text());
  });
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("./?map=v2#neighborhoods");
  const map = mapRegion(page);
  await expect(map.locator(".city-map canvas")).toBeVisible();
  // The map frames its area only once it is ready (CityMap sets data-ready); a zoom made before
  // that is overtaken by the late framing, so wait for it and for the 900 ms animation to end.
  await expect(map.locator(".city-stage")).toHaveAttribute("data-ready", "true", { timeout: 25000 });
  await page.waitForTimeout(1300);
  await page.getByRole("button", { name: "Fenway", exact: true }).first().click();
  await map.getByRole("button", { name: /Drop to street level at/ }).first().click();
  await expect(map.locator(".city-stage")).toHaveAttribute("data-level", "2", { timeout: 10000 });
  // Tiles for the street must be loaded before roads can be read; the road label layer is the signal.
  await page.waitForTimeout(2500);
  await map.getByRole("button", { name: "Walk this street" }).click();
  const hud = map.getByRole("group", { name: "Walk mode" });
  await expect(hud).toBeVisible({ timeout: 10000 });
  await expect(hud).toHaveAttribute("data-steps", "0");
  await hud.getByRole("button", { name: "Step forward" }).click();
  await hud.getByRole("button", { name: "Step forward" }).click();
  await expect(hud).toHaveAttribute("data-steps", "2");
  const heading = await hud.getAttribute("data-heading");
  const turns = hud.getByRole("group", { name: "Turns" }).getByRole("button");
  if (await turns.count()) {
    await turns.first().click();
    await expect(hud).toHaveAttribute("data-steps", "3");
    expect(await hud.getAttribute("data-heading")).not.toBe(heading);
  } else {
    await page.keyboard.press("ArrowUp");
    await expect(hud).toHaveAttribute("data-steps", "3");
  }
  await expect(hud.getByRole("link", { name: /See the street/ })).toHaveAttribute("href", /google\.com\/maps/);
  await expect(hud.getByRole("button", { name: "Back to map" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(map.getByRole("group", { name: "Walk mode" })).toHaveCount(0);
  await expect(map.locator(".city-stage")).toHaveAttribute("data-level", "2", { timeout: 10000 });
  await expect(map.getByRole("button", { name: "Walk this street" })).toBeVisible();
  expect(errors, errors.join("\n")).toEqual([]);
});
