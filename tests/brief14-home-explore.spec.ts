import { test, expect } from "@playwright/test";
/**
 * @summary Brief 14 §B4 and §D: Explore says the listings are real; Home's fact numbers roll together.
 * Syntax: Playwright tests on both projects; `addInitScript` switches the app to the real listing
 *   snapshot. The roll test samples the two big numbers on every animation frame inside the page
 *   (`requestAnimationFrame`), because polling from the test process would be too coarse.
 * Logic: (1) the count card carries "Real Sept 2026 listings" for real listings and nothing for
 *   the sample homes; (2) the listings and buildings numbers are both mid-roll at the same moment
 *   and reach their final values on the same frame (within two frames); (3) with reduced motion
 *   the final numbers are there at once; (4) screen readers get the final value only.
 * Connection: realListingsLine in src/data/demo.ts; FactTiles in src/HomeStory.tsx; CountUp in
 *   src/motion/MotionParts.tsx.
 */
const useListings = () => localStorage.setItem("nestq-home-source", "listings");

test("Explore says up front that the listings are real and from when", async ({ page }) => {
  await page.goto("./#explore"); // suite default: the five sample homes
  await expect(page.locator(".home-card").first()).toBeVisible();
  await expect(page.locator(".real-note")).toHaveCount(0);
  await page.addInitScript(useListings);
  await page.reload();
  await expect(page.locator(".nq-status .real-note")).toHaveText("Real Sept 2026 listings");
});

test("What's real here: the numbers start together and end together", async ({ page }) => {
  await page.addInitScript(useListings);
  await page.goto("./");
  const tiles = page.locator(".fact-tiles li");
  await expect(tiles).toHaveCount(4);
  const samples = await page.evaluate(
    () =>
      new Promise<[number, number][]>((resolve) => {
        const spans = [...document.querySelectorAll<HTMLElement>(".fact-tiles .big-number > [aria-hidden]")];
        const read = (el: HTMLElement) => Number((el.textContent ?? "").replace(/\D/g, ""));
        const out: [number, number][] = [];
        const started = performance.now();
        const tick = () => {
          out.push([read(spans[0]), read(spans[1])]);
          if (performance.now() - started < 2600) requestAnimationFrame(tick);
          else resolve(out);
        };
        document.querySelector(".fact-tiles")!.scrollIntoView({ block: "center" });
        requestAnimationFrame(tick);
      }),
  );
  const [homes, buildings] = samples[samples.length - 1];
  expect(homes).toBeGreaterThan(100);
  expect(buildings).toBeGreaterThan(10000);
  // Both are mid-roll on at least one common frame…
  expect(samples.some(([a, b]) => a > 0 && a < homes && b > 0 && b < buildings)).toBe(true);
  // …and both arrive within two frames of each other.
  const doneAt = (index: 0 | 1, final: number) => samples.findIndex((s) => s[index] === final);
  expect(Math.abs(doneAt(0, homes) - doneAt(1, buildings))).toBeLessThanOrEqual(2);
  // Screen readers get the final value only; the date tile does not roll.
  await expect(tiles.nth(0).locator(".sr-only")).toHaveText(String(homes));
  await expect(tiles.nth(3).locator(".big-number")).toHaveText("Oct 14");
});

test("What's real here: reduced motion shows the final numbers at once", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.addInitScript(useListings);
  await page.goto("./");
  const first = page.locator(".fact-tiles li").first();
  await first.scrollIntoViewIfNeeded();
  const final = await first.locator(".sr-only").innerText();
  await expect(first.locator(".big-number > [aria-hidden]")).toHaveText(final, { timeout: 500 });
});
