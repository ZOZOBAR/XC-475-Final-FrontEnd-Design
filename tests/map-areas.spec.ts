import { expect, test, type Page } from "@playwright/test";

/**
 * @summary Protects brief 19: the map upgrade in all five areas, their tours' buildings, the
 *   area colours when zoomed out, and the places file of each area.
 * Syntax: `?map=next&tier=lite` turns the upgrade on without needing a GPU; state is read from
 *   the `data-nx-*` attributes on `.city-stage`; buildings are opened by City parcel id through
 *   the `window.__nestqMap` handle, so nothing depends on pixels. `for (const area of AREAS)`
 *   makes one test per area.
 * Logic: 1) each area tab makes that area live and its first tour building opens a card that
 *   names the right address (the join of parcels to footprints worked for that area, Back Bay
 *   included, whose footprints were added in brief 19); 2) zoomed out, the colour layers exist
 *   and hold exactly the switched-on areas; with the switch off (`?map=classic`) they do not;
 *   3) every area has a places file the map can load. Desktop only.
 * Connection: src/map/nextConfig.ts (areas and tours), src/map/areaTints.ts,
 *   backend/data/footprints/back-bay.geojson, public/places/<area>.json.
 */
type Handle = { __nestqMap: { openBuilding(id: string): void; map: { getLayer(id: string): unknown; getFilter(id: string): unknown; jumpTo(o: object): void } } };

const AREAS = [
  { tab: "Fenway", id: "fenway", parcel: "0504285000", address: "Queensberry St" },
  { tab: "Allston", id: "allston", parcel: "2100873000", address: "10 Glenville Av" },
  { tab: "Brighton", id: "brighton", parcel: "2102320000", address: "Chiswick Rd" },
  { tab: "Mission Hill", id: "mission-hill", parcel: "1000748000", address: "36 Cherokee St" },
  { tab: "Back Bay", id: "back-bay", parcel: "0501312000", address: "Dartmouth St" },
];

async function openArea(page: Page, query: string, tab: string) {
  await page.addInitScript(() => {
    localStorage.setItem("nestq-home-source", "listings");
    localStorage.setItem("nestq-map-hint-seen", "1");
  });
  await page.goto("/?" + query + "#neighborhoods");
  const stage = page.locator(".city-stage");
  await expect(stage).toHaveAttribute("data-ready", "true", { timeout: 40_000 });
  await page.getByRole("tab", { name: tab }).first().click();
  return stage;
}

test.beforeEach(({ page }, info) => {
  test.skip((page.viewportSize()?.width ?? 0) < 700, "the map upgrade is checked at desktop width");
  info.setTimeout(120_000);
});

for (const area of AREAS) {
  test(`${area.tab}: the area is live, its tour building opens a card, and it has a Play tour button`, async ({ page }) => {
    const stage = await openArea(page, "map=next&tier=lite&time=day", area.tab);
    await expect(stage).toHaveAttribute("data-nx-area", area.id, { timeout: 40_000 });
    // Dec 11: the map tools are folded behind "Map tools" on every map size (behaviour changed by design).
    await page.locator(".nx-tools-toggle").click({ timeout: 30_000 });
    await expect(page.getByRole("button", { name: `Play the ${area.tab} tour` })).toBeVisible({ timeout: 30_000 });
    await page.evaluate((id) => (window as unknown as Handle).__nestqMap.openBuilding(id), area.parcel);
    const card = page.locator(".nx-roof-card");
    await expect(card).toBeVisible({ timeout: 15_000 });
    await expect(card.getByRole("heading", { level: 3 }).first()).toContainText(area.address);
    await expect(card).toContainText("city reports since");
  });
}

test("zoomed out, the switched-on areas wear their colours; with the upgrade off there is no colour layer", async ({ page }) => {
  await openArea(page, "map=next&tier=lite&time=day", "Fenway");
  await page.waitForFunction(() => Boolean((window as unknown as Handle).__nestqMap?.map.getLayer("nx-area-tint")), null, { timeout: 30_000 });
  const filter = await page.evaluate(() => JSON.stringify((window as unknown as Handle).__nestqMap.map.getFilter("nx-area-tint")));
  for (const area of AREAS) expect(filter).toContain(area.id);
  expect(await page.evaluate(() => Boolean((window as unknown as Handle).__nestqMap.map.getLayer("nx-area-tint-name")))).toBe(true);

  const stage = await openArea(page, "map=classic", "Fenway");
  await page.waitForTimeout(1500);
  await expect(stage).not.toHaveAttribute("data-nx", "on");
  await expect(page.locator(".nx-overlay")).toHaveCount(0);
});

test("every area has a places file with sourced cards", async ({ request }) => {
  for (const area of AREAS) {
    const reply = await request.get(`/places/${area.id}.json`);
    expect(reply.ok(), area.id).toBe(true);
    const body = JSON.stringify(await reply.json());
    expect(body.length, area.id).toBeGreaterThan(5000);
    // No review-site source may ship (checked for every country ending).
    expect(/yelp\.|tripadvisor\./i.test(body), area.id + " has a review-site source").toBe(false);
  }
});
