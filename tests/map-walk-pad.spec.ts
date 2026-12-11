import { expect, test, type Page } from "@playwright/test";

/**
 * @summary Protects the overnight map work (brief 18): the game controller, both walks, the
 *   time and weather filter, and the one-time hint.
 * Syntax: `page.addInitScript` runs before the app, so it can replace `navigator.getGamepads`
 *   with a fake controller the test moves (`__press`, `__axis`); `gamepadconnected` is the
 *   browser's own event name. State is read from the `data-*` attributes on `.city-stage` and
 *   the camera from the `window.__nestqMap` handle, so nothing depends on pixels.
 * Logic: the lite tier is used (no GPU needed in CI); the controller, the walks and the
 *   pickers are plain map and DOM code and behave the same in both tiers. Desktop only.
 * Connection: src/map/gamepad.ts, GamepadUi.tsx, Walk.tsx, walk/engine.ts, TimeWeather.tsx,
 *   FirstHint.tsx. The mapping is src/map/gamepadConfig.ts (standard layout: 7 = right
 *   trigger, 9 = Options, 2 = left face button, 12 = d-pad up).
 */
type Handle = { __nestqMap: { map: { getCenter(): { lng: number; lat: number }; getZoom(): number; getBearing(): number; jumpTo(o: object): void } }; __press(n: number, v?: number): void; __axis(n: number, v: number): void; __padOn: boolean };

async function openFenway(page: Page, query: string, seenHint = true) {
  await page.addInitScript((seen) => {
    localStorage.setItem("nestq-home-source", "listings");
    if (seen) localStorage.setItem("nestq-map-hint-seen", "1");
  }, seenHint);
  await page.goto("/?" + query + "#neighborhoods");
  const stage = page.locator(".city-stage");
  await expect(stage).toHaveAttribute("data-ready", "true", { timeout: 40_000 });
  await page.getByRole("tab", { name: "Fenway" }).first().click();
  await expect(stage).toHaveAttribute("data-nx-area", "fenway", { timeout: 30_000 });
  return stage;
}

/** Syntax: runs in the page before the app. Logic: a standard-layout controller that is "unplugged" until the test plugs it in. */
function fakePad() {
  const w = window as unknown as Record<string, unknown>;
  const pad = { connected: true, id: "Test Standard Gamepad", mapping: "standard", index: 0, timestamp: 0, axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0, touched: false })) };
  w.__padOn = false;
  navigator.getGamepads = () => (w.__padOn ? [pad as unknown as Gamepad] : []);
  w.__press = (n: number, v = 1) => (pad.buttons[n] = { pressed: v > 0.5, value: v, touched: v > 0 });
  w.__axis = (n: number, v: number) => (pad.axes[n] = v);
}

const camera = (page: Page) =>
  page.evaluate(() => {
    const m = (window as unknown as Handle).__nestqMap.map, c = m.getCenter();
    return { lng: c.lng, lat: c.lat, zoom: m.getZoom(), bearing: m.getBearing() };
  });
const tap = async (page: Page, button: number) => {
  await page.evaluate((n) => (window as unknown as Handle).__press(n, 1), button);
  await page.waitForTimeout(150);
  await page.evaluate((n) => (window as unknown as Handle).__press(n, 0), button);
  await page.waitForTimeout(300);
};

test.beforeEach(({ page }, info) => {
  test.skip((page.viewportSize()?.width ?? 0) < 700, "the map upgrade is checked at desktop width");
  info.setTimeout(120_000);
});

test("controller: nothing without one; a notice on connect; the trigger flies; Options opens the help; a face button starts the walk", async ({ page }) => {
  await page.addInitScript(fakePad);
  const stage = await openFenway(page, "map=next&tier=lite&time=day");
  await expect(page.locator(".nx-pad-notice")).toHaveCount(0);
  await page.evaluate(() => (window as unknown as Handle).__nestqMap.map.jumpTo({ center: [-71.0975, 42.3424], zoom: 16.4, pitch: 55, bearing: -20 }));
  await page.waitForTimeout(800);

  await page.evaluate(() => {
    (window as unknown as Handle).__padOn = true;
    window.dispatchEvent(new Event("gamepadconnected"));
  });
  await expect(page.locator(".nx-pad-notice")).toBeVisible();

  // A resting stick is never exactly zero: a little noise must not move the map.
  const rest = await camera(page);
  await page.evaluate(() => (window as unknown as Handle).__axis(0, 0.08));
  await page.waitForTimeout(900);
  expect(await camera(page)).toEqual(rest);
  await page.evaluate(() => (window as unknown as Handle).__axis(0, 0));

  // Right trigger: forward. Left stick: turn.
  await page.evaluate(() => (window as unknown as Handle).__press(7, 1));
  await page.waitForTimeout(1200);
  await page.evaluate(() => (window as unknown as Handle).__press(7, 0));
  const flown = await camera(page);
  expect(Math.hypot(flown.lng - rest.lng, flown.lat - rest.lat)).toBeGreaterThan(0.0002);
  await page.evaluate(() => (window as unknown as Handle).__axis(0, 1));
  await page.waitForTimeout(800);
  await page.evaluate(() => (window as unknown as Handle).__axis(0, 0));
  expect(Math.abs((await camera(page)).bearing - flown.bearing)).toBeGreaterThan(5);

  await tap(page, 9);
  await expect(page.locator(".nx-pad-help")).toBeVisible();
  await tap(page, 1);
  await expect(page.locator(".nx-pad-help")).toHaveCount(0);

  // D-pad up steps the hour; the stage shows it.
  await tap(page, 12);
  await expect(stage).toHaveAttribute("data-phase", "dusk");

  await tap(page, 2);
  await expect(stage).toHaveAttribute("data-nx-walking", /free|street/, { timeout: 10_000 });
  await tap(page, 2);
  await expect(stage).not.toHaveAttribute("data-nx-walking", /free|street/, { timeout: 10_000 });
});

test("walks: Walk freely moves with W, switches to the street and back, and Esc leaves", async ({ page }) => {
  const stage = await openFenway(page, "map=next&tier=lite&time=day");
  await page.evaluate(() => (window as unknown as Handle).__nestqMap.map.jumpTo({ center: [-71.0975, 42.3424], zoom: 16.4, pitch: 55, bearing: -20 }));
  await page.waitForTimeout(800);
  // Dec 11: the map tools are folded behind "Map tools" on every map size (behaviour changed by design).
  await page.locator(".nx-tools-toggle").click();
  await page.getByRole("button", { name: "Walk freely" }).click();
  await expect(stage).toHaveAttribute("data-nx-walking", "free", { timeout: 10_000 });
  await page.waitForTimeout(3000); // the camera flies down to street level first; keys act once it has landed
  const start = await camera(page);
  await page.keyboard.down("w");
  await page.waitForTimeout(1500);
  await page.keyboard.up("w");
  const walked = await camera(page);
  expect(Math.hypot(walked.lng - start.lng, walked.lat - start.lat)).toBeGreaterThan(0.00005);

  const bar = page.locator(".nx-walk-bar");
  await bar.getByRole("button", { name: "On the street" }).click();
  await expect(bar).toHaveAttribute("data-mode", "street");
  await expect(bar).toHaveAttribute("data-street", /.+/, { timeout: 10_000 }); // a real street name from the map's own tiles
  await page.keyboard.down("w");
  await page.waitForTimeout(1500);
  await page.keyboard.up("w");
  const onStreet = await camera(page);
  expect(Math.hypot(onStreet.lng - walked.lng, onStreet.lat - walked.lat)).toBeGreaterThan(0.00003);

  await page.keyboard.press("Escape");
  await expect(stage).not.toHaveAttribute("data-nx-walking", /free|street/, { timeout: 10_000 });
  await expect(page.getByRole("button", { name: "Walk freely" })).toBeVisible();
});

test("time and weather: ?time=night opens at night; choosing a weather shows the preview note and Back to live clears it", async ({ page }) => {
  const stage = await openFenway(page, "map=next&tier=lite&time=night");
  await expect(stage).toHaveAttribute("data-phase", "night");
  const pickers = page.locator(".nx-tw select");
  await pickers.first().selectOption({ label: "Day" });
  await expect(stage).toHaveAttribute("data-phase", "day");
  await pickers.nth(1).selectOption({ label: "Snow" });
  await expect(stage).toHaveAttribute("data-weather", "snow");
  const note = page.locator(".nx-tw-note");
  await expect(note).toContainText("Preview");
  await note.getByText("Back to live").click();
  await expect(note).toHaveCount(0);
});

test("first visit: the hint shows once and stays away after Got it", async ({ page }) => {
  await openFenway(page, "map=next&tier=lite&time=day", false);
  const hint = page.locator(".nx-hint");
  await expect(hint).toBeVisible({ timeout: 15_000 });
  await hint.getByRole("button", { name: "Got it" }).click();
  await expect(hint).toHaveCount(0);
  expect(await page.evaluate(() => localStorage.getItem("nestq-map-hint-seen"))).toBe("1");
});
