import { test, expect, type Page } from "@playwright/test";
/**
 * City map (v2) checks. Syntax: `?map=v2` before the hash forces the MapLibre map; the WebGL
 * canvas is awaited through `.city-map canvas`. Logic: pins render and share selection with the
 * cards, + drops to street level, header/legend/footer exist, a 503 shows the alert and retry, and
 * no console errors fire. Connection: NeighborhoodMap.tsx picks CityMap for `?map=v2`;
 * screenshots at both viewports go to test-results for the PR.
 */
const collectErrors = (page: Page) => {
  const errors: string[] = [];
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text());
  });
  page.on("pageerror", (e) => errors.push(e.message));
  return errors;
};
const mapRegion = (page: Page) =>
  page.getByRole("region", { name: "Real Boston neighborhood map" });
test("city map renders pins, header, legend and drops to street level", async ({ page }, info) => {
  const errors = collectErrors(page);
  await page.goto("./?map=v2#explore");
  const map = mapRegion(page);
  await expect(map.locator(".city-map canvas")).toBeVisible();
  await expect(map.getByRole("article", { name: "Selected area summary" })).toContainText("NESTQ · YOU PICKED");
  await expect(map.getByRole("list", { name: "Map legend" })).toContainText("Home for rent");
  await expect(map.getByText("Stylized · real geometry · sample listings")).toBeVisible();
  const pin = map.getByRole("button", { name: "Select Beacon St sample home on map" });
  await expect(pin).toBeVisible();
  await pin.click();
  await expect(map.getByRole("article", { name: "Selected map home" })).toContainText("Beacon St");
  await expect(page.locator('[data-home-id="018"]')).toHaveClass(/is-selected/);
  await page.locator('[data-home-id="021"]').getByRole("button", { name: "◎ Show on map" }).click();
  await expect(map.getByRole("article", { name: "Selected map home" })).toContainText("Brighton Ave");
  await expect(map.getByRole("button", { name: "Select Brighton Ave sample home on map" })).toHaveAttribute("aria-pressed", "true");
  await page.screenshot({ path: info.outputPath("explore-level1.png"), fullPage: false });
  // Public-record points are listed for the current view; check at the overview, where the
  // framing includes the whole pilot area, before dropping to one street on a small canvas.
  await map.getByRole("button", { name: "◌ Public records", exact: true }).click();
  const addresses = map.getByLabel(/Recorded addresses in this map view/);
  await expect(addresses.locator("option")).not.toHaveCount(1);
  await map.getByRole("button", { name: "Zoom in" }).click();
  await expect(map.locator(".city-stage")).toHaveAttribute("data-level", "2", { timeout: 10000 });
  await expect(map.locator(".home-price-pin small").first()).toContainText("BD");
  await page.screenshot({ path: info.outputPath("explore-level2.png"), fullPage: false });
  await map.getByRole("button", { name: "Zoom out" }).click();
  await expect(map.locator(".city-stage")).toHaveAttribute("data-level", "1", { timeout: 10000 });
  expect(errors, errors.join("\n")).toEqual([]);
});
test("Fenway and Allston overview and street screenshots for review", async ({ page }, info) => {
  const errors = collectErrors(page);
  await page.goto("./?map=v2#neighborhoods");
  const map = mapRegion(page);
  await expect(map.locator(".city-map canvas")).toBeVisible();
  for (const area of ["Fenway", "Allston"]) {
    await page.getByRole("button", { name: area, exact: true }).first().click();
    await expect(map.getByRole("article", { name: "Selected area summary" })).toContainText(area);
    await expect(map.getByRole("button", { name: /Drop to street level at/ }).first()).toBeVisible();
    await page.waitForTimeout(1500);
    await map.locator(".city-stage").screenshot({ path: info.outputPath(`${area.toLowerCase()}-overview.png`) });
    await map.getByRole("button", { name: /Drop to street level at/ }).first().click();
    await expect(map.locator(".city-stage")).toHaveAttribute("data-level", "2", { timeout: 10000 });
    await page.waitForTimeout(1500);
    await map.locator(".city-stage").screenshot({ path: info.outputPath(`${area.toLowerCase()}-street.png`) });
    await map.getByRole("button", { name: "Zoom out" }).click();
    await expect(map.locator(".city-stage")).toHaveAttribute("data-level", "1", { timeout: 10000 });
  }
  expect(errors, errors.join("\n")).toEqual([]);
});
test("city map shows the alert and retry when the API is down", async ({ page }) => {
  await page.route("**/api/**", (r) =>
    r.fulfill({ status: 503, contentType: "application/json", body: '{"error":"offline"}' }),
  );
  await page.goto("./?map=v2#explore");
  const map = mapRegion(page);
  await expect(map.getByRole("alert")).toContainText("unavailable");
  await expect(map.getByRole("button", { name: "Retry map" })).toBeVisible();
  await expect(map.locator(".record-detail")).toHaveCount(0);
});
test("flat map stays reachable with ?map=v1", async ({ page }) => {
  await page.goto("./?map=v1#explore");
  const map = mapRegion(page);
  await expect(map.locator(".leaflet-container")).toBeVisible();
  await expect(map.locator(".city-map")).toHaveCount(0);
});
