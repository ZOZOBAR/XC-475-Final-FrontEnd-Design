import { test, expect } from "@playwright/test";
// FIXME (brief 11, Dec 6): written for the pre-v4 screens; its selectors no longer exist in src/pages/*. Owner: Siyu (Explore map and cards) with Ved.
test.fixme("price pins and listing cards share selection while wheel zoom retains the map", async ({
  page,
}, info) => {
  await page.goto("./#explore");
  const map = page.getByRole("region", {
    name: "Real Boston neighborhood map",
  });
  await expect(
    map.getByRole("button", { name: "Select Beacon St sample home on map" }),
  ).toBeVisible();
  await map
    .getByRole("button", { name: "Select Beacon St sample home on map" })
    .click();
  await expect(
    map.getByRole("article", { name: "Selected map home" }),
  ).toContainText("Beacon St");
  await expect(page.locator('[data-home-id="018"]')).toHaveClass(/is-selected/);
  const canvas = map.locator("[data-zoom]");
  await canvas.evaluate((el) => el.setAttribute("data-original-canvas", "yes"));
  const before = Number(await canvas.getAttribute("data-zoom"));
  await canvas.hover();
  await page.mouse.wheel(0, -220);
  await expect
    .poll(async () => Number(await canvas.getAttribute("data-zoom")))
    .toBeGreaterThan(before);
  const zoom = Number(await canvas.getAttribute("data-zoom"));
  await page
    .locator('[data-home-id="021"]')
    .getByRole("button", { name: "◎ Show on map" })
    .click();
  await expect(
    map.getByRole("article", { name: "Selected map home" }),
  ).toContainText("Brighton Ave");
  await expect(canvas).toHaveAttribute("data-original-canvas", "yes");
  await expect
    .poll(async () => Number(await canvas.getAttribute("data-zoom")))
    .toBe(zoom);
  await expect(map.getByText(/Locations show approximate areas/)).toBeVisible();
  await map.getByRole("button", { name: "Recenter map" }).click();
  await map.getByRole("button", { name: "View home" }).click();
  await expect(
    page.getByText("Brighton Ave · Allston", { exact: true }),
  ).toBeVisible();
  await page.screenshot({
    path: info.outputPath("selected-home.png"),
    fullPage: true,
  });
});
// FIXME (brief 11, Dec 6): written for the pre-v4 screens; its selectors no longer exist in src/pages/*. Owner: Siyu (Explore map and cards) with Ved.
test.fixme("neighborhood edit follows preferences and gives area-specific questions", async ({
  page,
}, info) => {
  await page.goto("./");
  await page.getByLabel("Monthly budget", { exact: true }).fill("2500");
  await page
    .getByRole("button", {
      name: "Understand neighborhoods first",
      exact: true,
    })
    .click();
  const edit = page.getByRole("region", { name: "Allston for you" });
  await expect(edit).toContainText("$2,500");
  await edit
    .getByRole("button", { name: "Before you sign", exact: true })
    .click();
  await expect(edit).toContainText("after 10 pm");
  await page.getByRole("button", { name: "Brookline", exact: true }).click();
  const brookline = page.getByRole("region", { name: "Brookline for you" });
  await expect(page.locator(".neighborhood-edit")).toHaveCount(1);
  await brookline
    .getByRole("button", { name: "Before you sign", exact: true })
    .click();
  await expect(brookline).toContainText("Brookline municipal records");
  await brookline
    .getByRole("button", { name: "Your budget", exact: true })
    .click();
  await expect(brookline).toContainText("illustrative home cards");
  await page.screenshot({
    path: info.outputPath("neighborhood-edit.png"),
    fullPage: true,
  });
});
