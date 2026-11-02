import { test, expect } from "@playwright/test";
test("neighborhood dates, comparison and map use connected evidence", async ({
  page,
}) => {
  await page.goto("./#neighborhoods");
  const panel = page.getByRole("region", {
    name: "Connected neighborhood evidence",
  });
  await expect(panel.getByText(/5470 report-derived/)).toHaveCount(0);
  await expect(panel.getByText(/recorded transit stations/)).toBeVisible();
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
test("service errors show retry and never fabricated data", async ({
  page,
}) => {
  await page.route("**/api/**", (r) =>
    r.fulfill({
      status: 503,
      contentType: "application/json",
      body: '{"error":"offline"}',
    }),
  );
  await page.goto("./#explore");
  const map = page.getByRole("region", {
    name: "Real Boston neighborhood map",
  });
  await expect(map.getByRole("alert")).toContainText("unavailable");
  await expect(map.getByRole("button", { name: "Retry map" })).toBeVisible();
  await expect(map.locator(".record-detail")).toHaveCount(0);
});
