import { test, expect } from "@playwright/test";
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() =>
    localStorage.setItem("nestq-home-source", "listings"),
  );
});
// FIXME (brief 11, Dec 6): written for the pre-v4 screens; its selectors no longer exist in src/pages/*. Owner: Dhruv (listing rules; core path now in v4-demo-path.spec.ts).
test.fixme("real dated MAPC records power cards, pins and home details without invented facts", async ({
  page,
}) => {
  await page.goto("./#explore");
  await expect(page.getByLabel("Home data", { exact: true })).toHaveValue(
    "listings",
  );
  await expect(
    page.getByRole("region", { name: "Home data source" }),
  ).toContainText("SEPTEMBER 2026");
  const card = page.locator(".listing-card").first();
  await expect(card).toContainText("availability unknown");
  // Logic: every shown listing is matched to a building, and the card names it in plain words.
  await expect(card).toContainText(/Building: .+ \(matched to City records\)/);
  await expect(card).not.toContainText("Not verified");
  await card.getByRole("button", { name: "◎ Show on map" }).click();
  await expect(
    page.getByRole("article", { name: "Selected map home" }),
  ).toContainText("MAPC Sept 2026");
  await page.getByRole("button", { name: "View home", exact: true }).click();
  await expect(page.getByRole("main")).toContainText(
    "September 2026 listing snapshot",
  );
  await expect(page.getByRole("main")).toContainText("unknown bath");
  // Syntax: `count()` reads how many links exist right now. Logic: a listing MAPC recorded
  // without a public ad URL shows no link at all (never a made-up one); when a link exists it
  // must be https. Connection: Home.listing.url in src/data/demo.ts; screens.tsx Property.
  const recorded = page.getByRole("link", { name: /Recorded listing link/ });
  if (await recorded.count()) await expect(recorded).toHaveAttribute("href", /^https:\/\//);
  await expect(page.getByRole("main")).toContainText(
    "Building records are shown below only where the listing could be matched to a parcel",
  );
  // Logic: a matched building also shows the City's open/closed building-code violation record
  // (or "None on record"), loaded from public/buildings/violations.json.
  await expect(page.locator(".listing-evidence")).toContainText("Building-code violations (City inspectors)", { timeout: 15000 });
});
// FIXME (brief 11, Dec 6): written for the pre-v4 screens; its selectors no longer exist in src/pages/*. Owner: Dhruv (listing rules; core path now in v4-demo-path.spec.ts).
test.fixme("sample mode stays separate and dated listings do not claim a commute match", async ({
  page,
}) => {
  await page.goto("./#explore");
  await page
    .getByLabel("Neighborhood", { exact: true })
    .selectOption("Allston");
  await page.getByLabel("Commute", { exact: true }).selectOption("15");
  await expect(
    page.getByRole("region", { name: "Home data source" }),
  ).toContainText("Commute goals are not used to filter");
  await page.getByLabel("Home data", { exact: true }).selectOption("sample");
  await expect(page.locator('[data-home-id="024"]')).toBeVisible();
  await expect(
    page.getByRole("region", { name: "Home data source" }),
  ).toContainText("Five fictional homes");
});
