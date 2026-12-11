import { expect, test, type Page } from "@playwright/test";

/**
 * @summary Brief 21's two control fixes, with real key and wheel events: zoom inside "Walk
 *   freely" (wheel, Ctrl + wheel as a trackpad pinch, the + and - buttons) and Q / E turning
 *   the plain map, but not while typing.
 * Syntax: `page.mouse.wheel` and `page.keyboard.down/up` send the same browser events a person
 *   does; the camera is read from `window.__nestqMap.map`. `expect.poll` retries until true.
 * Logic: the lite tier (no GPU in CI); both fixes are plain map code and behave the same in every
 *   tier. Desktop only: the walk and the keys are desktop features.
 * Connection: src/map/Walk.tsx (wheel listener, "zoom" action), walk/engine.ts (zoomBy, range),
 *   src/map/rotateKeys.ts, CityMap.tsx zoomTo.
 */
type Cam = { zoom: number; bearing: number; lng: number };
const cam = (page: Page): Promise<Cam> =>
  page.evaluate(() => {
    const m = (window as unknown as { __nestqMap: { map: { getZoom(): number; getBearing(): number; getCenter(): { lng: number } } } }).__nestqMap.map;
    return { zoom: m.getZoom(), bearing: m.getBearing(), lng: m.getCenter().lng };
  });
const turned = (a: Cam, b: Cam) => ((b.bearing - a.bearing + 540) % 360) - 180;

async function openFenway(page: Page) {
  await page.addInitScript(() => {
    localStorage.setItem("nestq-map-hint-seen", "1");
    localStorage.setItem("nestq-ai-api", "on"); // the sidebar's question box exists only with AI on; nothing is sent
  });
  await page.goto("/?map=next&tier=lite&time=day#neighborhoods");
  const stage = page.locator(".city-stage");
  await expect(stage).toHaveAttribute("data-ready", "true", { timeout: 40_000 });
  await page.getByRole("tab", { name: "Fenway" }).first().click();
  await expect(stage).toHaveAttribute("data-nx-area", "fenway", { timeout: 30_000 });
  await page.waitForFunction(() => "__nestqMap" in window);
  await stage.evaluate((el) => el.scrollIntoView({ block: "start" }));
  await page.waitForTimeout(4000); // the area fit and the arrival flight
  return stage;
}

test.beforeEach(({ page }, info) => {
  test.skip((page.viewportSize()?.width ?? 0) < 700, "the walk and the keys are checked at desktop width");
  info.setTimeout(120_000);
});

test("Q and E turn the plain map while held, and not while typing in Ask NestQ", async ({ page }) => {
  await openFenway(page);
  let a = await cam(page);
  await page.keyboard.down("e");
  await page.waitForTimeout(800);
  await page.keyboard.up("e");
  await page.waitForTimeout(500);
  let b = await cam(page);
  expect(turned(a, b)).toBeGreaterThan(35);
  expect(Math.abs(b.zoom - a.zoom)).toBeLessThan(0.01);
  a = b;
  await page.keyboard.down("q");
  await page.waitForTimeout(800);
  await page.keyboard.up("q");
  await page.waitForTimeout(500);
  b = await cam(page);
  expect(turned(a, b)).toBeLessThan(-35);
  await page.getByRole("button", { name: "Open NestQ helper" }).first().click();
  const box = page.locator("textarea").first();
  await box.click();
  a = await cam(page);
  await page.keyboard.down("e");
  await page.waitForTimeout(500);
  await page.keyboard.up("e");
  await page.waitForTimeout(300);
  expect(Math.abs(turned(a, await cam(page)))).toBeLessThan(0.01);
  await expect(box).toHaveValue("e");
});

test("Walk freely: the wheel zooms out and back in without leaving the walk or snapping back; the buttons zoom too", async ({ page }) => {
  const stage = await openFenway(page);
  const toggle = page.locator(".nx-tools-toggle");
  if (await toggle.isVisible()) await toggle.click();
  await page.getByRole("button", { name: /Walk freely/ }).first().click();
  await expect(stage).toHaveAttribute("data-nx-walking", "free");
  await expect.poll(async () => (await cam(page)).zoom, { timeout: 8000 }).toBeGreaterThan(18.2);
  const start = await cam(page);
  const rect = (await page.locator(".city-stage .city-map").boundingBox())!;
  await page.mouse.move(rect.x + rect.width / 2, rect.y + rect.height / 2);
  for (let i = 0; i < 8; i++) {
    await page.mouse.wheel(0, 100);
    await page.waitForTimeout(50);
  }
  await page.waitForTimeout(900);
  const out = await cam(page);
  expect(out.zoom).toBeLessThan(start.zoom - 1.2);
  await page.waitForTimeout(1200);
  expect(Math.abs((await cam(page)).zoom - out.zoom)).toBeLessThan(0.02); // no snap back
  await expect(stage).toHaveAttribute("data-nx-walking", "free");
  await page.keyboard.down("w");
  await page.waitForTimeout(700);
  await page.keyboard.up("w");
  expect(Math.abs((await cam(page)).lng - out.lng)).toBeGreaterThan(0); // W still walks at this zoom
  await page.keyboard.down("Control");
  for (let i = 0; i < 6; i++) await page.mouse.wheel(0, -25);
  await page.keyboard.up("Control");
  await page.waitForTimeout(900);
  const pinched = await cam(page);
  expect(pinched.zoom).toBeGreaterThan(out.zoom + 0.8);
  await page.getByRole("button", { name: "Zoom out" }).click();
  await page.waitForTimeout(900);
  expect((await cam(page)).zoom).toBeLessThan(pinched.zoom - 0.5);
  await expect(stage).toHaveAttribute("data-nx-walking", "free");
  await page.keyboard.press("Escape");
  await expect(stage).not.toHaveAttribute("data-nx-walking", /./);
});
