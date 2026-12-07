import { test, expect, type Page } from "@playwright/test";
// FIXME (brief 11, Dec 6): written for the pre-v4 screens; its selectors no longer exist in src/pages/*. Owner: Dhruv (evidence journey).
test.fixme("neighborhood dates, comparison and map use connected evidence", async ({
  page,
}) => {
  await page.goto("./#neighborhoods");
  const panel = page.getByRole("region", {
    name: "Connected neighborhood evidence",
  });
  await expect(panel.getByText(/5470 report-derived/)).toHaveCount(0);
  await expect(panel.getByText(/recorded transit stations/)).toBeVisible();
  // V2.1: the at-a-glance cards read their status from the API; details expand on the same page.
  await expect(panel.locator(".glance-card .status-label").first()).toBeVisible();
  await panel.getByRole("button", { name: "View details & sources" }).click();
  await panel.getByLabel("Evidence from", { exact: true }).fill("2025-01-01");
  await panel
    .getByLabel("Evidence through", { exact: true })
    .fill("2025-12-31");
  await expect(panel.getByText(/Source dates/)).toBeVisible();
  await panel.getByLabel("Compare evidence with").selectOption("brighton");
  await panel.getByRole("button", { name: "Compare neighborhoods" }).click();
  await expect(panel.getByRole("status")).toContainText(
    "raw counts do not rank",
  );
  await expect(panel.getByRole("status")).toContainText("brighton:");
  await page.getByRole("button", { name: "Brighton", exact: true }).click();
  await expect(
    panel.getByRole("heading", { name: "Brighton · shared public evidence" }),
  ).toBeVisible();
  await expect(
    panel.getByText(/Current housing availability and rent: unknown/),
  ).toBeVisible();
});
// Syntax: page.route intercepts matching requests; r.fulfill answers them without a server.
// Logic: with the hosted API down the site answers from the bundled snapshot (same route()
//   code, same reviewed data), so the map and the dashboard still show dated records and no
//   alert. Only when the snapshot file is also missing does the retry alert appear.
// Connection: src/data/api.ts apiGet() → src/data/localApi.ts; the asset is written by
//   scripts/build-snapshot-asset.mjs during npm run build.
const offline = (page: Page) =>
  page.route("**/api/**", (r) =>
    r.fulfill({
      status: 503,
      contentType: "application/json",
      body: '{"error":"offline"}',
    }),
  );
// FIXME (brief 11, Dec 6): written for the pre-v4 screens; its selectors no longer exist in src/pages/*. Owner: Dhruv (evidence journey).
test.fixme("hosted API down: the bundled snapshot answers the same routes", async ({
  page,
}) => {
  await offline(page);
  await page.goto("./#neighborhoods");
  const live = page.getByRole("region", {
    name: "Connected neighborhood evidence",
  });
  await expect(live.getByText("Snapshot 2026-")).toBeVisible();
  await expect(live.getByRole("alert")).toHaveCount(0);
  await expect(live.getByText("Transit access")).toBeVisible();
  const map = page.getByRole("region", {
    name: "Real Boston neighborhood map",
  });
  await expect(map.locator(".map-source-links a").first()).toBeAttached();
});
test("service errors show retry and never fabricated data", async ({
  page,
}) => {
  await offline(page);
  await page.route("**/data/snapshot.json.gz", (r) => r.fulfill({ status: 404 }));
  await page.goto("./#explore");
  const map = page.getByRole("region", {
    name: "Real Boston neighborhood map",
  });
  await expect(map.getByRole("alert")).toContainText("unavailable");
  await expect(map.getByRole("button", { name: "Retry map" })).toBeVisible();
  await expect(map.locator(".record-detail")).toHaveCount(0);
});
test("upstream map labels are text, never executable markup", async ({
  page,
}) => {
  const label = '<img src=x onerror="window.nestqInjected=true">';
  // The map now requests /api/map?neighborhood=… or ?bbox=…, so match the path with any query.
  await page.route(/\/api\/map(\?|$)/, async (r) => {
    const data = {
      capturedAt: "2026-11-02T00:00:00Z",
      sources: [],
      coverage: ["allston"],
      properties: [],
      amenities: [],
      neighborhoods: {
        type: "FeatureCollection",
        features: [
          {
            type: "Feature",
            properties: { id: "allston", name: "" },
            geometry: {},
          },
        ],
      },
    };
    data.neighborhoods.features[0].properties.name = label;
    data.neighborhoods.features[0].geometry = {
      type: "Polygon",
      coordinates: [
        [
          [-71.15, 42.34],
          [-71.1, 42.34],
          [-71.1, 42.37],
          [-71.15, 42.37],
          [-71.15, 42.34],
        ],
      ],
    };
    data.properties = [];
    data.amenities = [];
    await r.fulfill({
      json: data,
      headers: { "access-control-allow-origin": "*" },
    });
  });
  await page.goto("./#neighborhoods");
  // Works for both maps: the container carries data-zoom; the hover label is a MapLibre popup
  // (.map-tooltip) on v2 and a Leaflet tooltip on v1.
  const map = page
    .getByRole("region", { name: "Real Boston neighborhood map" })
    .locator("[data-zoom]");
  await expect(map.locator("canvas").first()).toBeVisible();
  const tooltip = page.locator(".map-tooltip, .leaflet-tooltip");
  // Hover the map centre (the v2 header card overlays the top-left corner) and nudge the pointer
  // so both maps emit a mousemove over the polygon.
  await expect(async () => {
    await map.hover();
    await page.mouse.move(5, 5, { steps: 2 });
    await map.hover();
    await expect(tooltip).toContainText(label, { timeout: 500 });
  }).toPass({ timeout: 15000 });
  await expect(tooltip.locator("img")).toHaveCount(0);
  expect(
    await page.evaluate(() => Object.hasOwn(window, "nestqInjected")),
  ).toBe(false);
});
