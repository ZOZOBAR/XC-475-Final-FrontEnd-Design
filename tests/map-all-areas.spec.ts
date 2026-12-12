import { expect, test, type Page } from "@playwright/test";

/**
 * @summary Protects brief 21: every area drawn and loaded at once on the Neighborhoods map.
 * Syntax: `?map=next&tier=lite` turns the living map on without a GPU (CI renders in software);
 *   state is read from the `data-nx-*` attributes on `.city-stage` and from MapLibre's
 *   "footprints" source through the `window.__nestqMap` handle. `expect.poll` retries until true.
 * Logic: 1) after one tab, every area's data arrives in the background (`data-nx-areas` lists all
 *   five) and the footprints source holds buildings of all five; 2) moving the camera into Allston
 *   while Fenway's tab stays pressed makes Allston live, and a building there opens its roof card
 *   with Allston's name, without pressing Allston's tab; 3) `?areas=one` keeps the old one-area
 *   behaviour (no `data-nx-areas`, only the selected area's footprints). Desktop only: phones keep
 *   one area by design (nextFlags.ts).
 * Connection: src/map/MapNext.tsx (indexes, decide, data attributes), src/components/CityMap.tsx
 *   (which footprint files are fetched), src/map/nextFlags.ts (`?areas=one`, phone width).
 */
type Handle = {
  __nestqMap: {
    openBuilding(id: string): void;
    map: { jumpTo(o: object): void; getSource(id: string): unknown };
  };
};
const IDS = ["fenway", "allston", "brighton", "mission-hill", "back-bay"];

async function openFenway(page: Page, extra = "") {
  await page.addInitScript(() => {
    localStorage.setItem("nestq-home-source", "listings");
    localStorage.setItem("nestq-map-hint-seen", "1");
  });
  await page.goto("/?map=next&tier=lite&time=day" + extra + "#neighborhoods");
  const stage = page.locator(".city-stage");
  await expect(stage).toHaveAttribute("data-ready", "true", { timeout: 40_000 });
  await page.getByRole("tab", { name: "Fenway" }).first().click();
  await expect(stage).toHaveAttribute("data-nx-area", "fenway", { timeout: 40_000 });
  return stage;
}

/** Syntax: reads the GeoJSON MapLibre holds for "footprints" (`serialize()` gives it back). Logic: which areas' buildings are on the map. */
const footprintAreas = (page: Page) =>
  page.evaluate(() => {
    const source = (window as unknown as Handle).__nestqMap.map.getSource("footprints") as { serialize(): { data: GeoJSON.FeatureCollection | string } } | undefined;
    const data = source?.serialize().data;
    if (!data || typeof data === "string") return [];
    return [...new Set(data.features.map((f) => String(f.properties?.area ?? "")))].sort();
  });

test.beforeEach(({ page }, info) => {
  test.skip((page.viewportSize()?.width ?? 0) < 700, "every area at once is a desktop feature; phones keep one area");
  info.setTimeout(120_000);
});

test("after one tab, every area's buildings and data load in the background", async ({ page }) => {
  const stage = await openFenway(page);
  await expect
    .poll(async () => ((await stage.getAttribute("data-nx-areas")) ?? "").split(",").filter(Boolean).sort(), { timeout: 60_000 })
    .toEqual([...IDS].sort());
  expect(await footprintAreas(page)).toEqual(expect.arrayContaining(IDS));
});

test("a roof card opens in Allston while Fenway's tab is still the one pressed", async ({ page }) => {
  const stage = await openFenway(page);
  await expect.poll(async () => (await stage.getAttribute("data-nx-areas")) ?? "", { timeout: 60_000 }).toContain("allston");
  await page.evaluate(() => (window as unknown as Handle).__nestqMap.map.jumpTo({ center: [-71.132309, 42.350469], zoom: 17, pitch: 55 }));
  await expect(stage).toHaveAttribute("data-nx-area", "allston", { timeout: 20_000 });
  await expect(page.getByRole("tab", { name: "Fenway" }).first()).toHaveAttribute("aria-selected", "true");
  await page.evaluate(() => (window as unknown as Handle).__nestqMap.openBuilding("2100873000"));
  const card = page.locator(".nx-roof-card");
  await expect(card).toBeVisible({ timeout: 15_000 });
  await expect(card.getByRole("heading", { level: 3 }).first()).toContainText("10 Glenville Av");
  await expect(card).toContainText("Allston");
});

test("?areas=one keeps one area at a time", async ({ page }) => {
  const stage = await openFenway(page, "&areas=one");
  await page.waitForTimeout(5000); // long enough for the background areas, were they coming
  await expect(stage).not.toHaveAttribute("data-nx-areas", /./);
  expect(await footprintAreas(page)).toEqual(["fenway"]);
});
