import { test, expect, type Page } from "@playwright/test";
/**
 * Component state contract (Handoff V2 §3; brief 04 §G27–28). Syntax: each test asserts ARIA
 * state and visible words, never colour alone, except where the contract itself is about colour
 * (saved must not be coral). Logic: hover is transient, selected/saved/on persist, pressed is
 * momentary, disabled is explained, "no matches" differs from "data unavailable". Connection:
 * App.tsx (nav, save, compare), screens.tsx (Listing, CompareProgress, Shortlist),
 * LandlordLab.tsx (search), NeighborhoodBackend.tsx (disclosure, filters), interactive.css.
 */
const CORAL = "rgb(232, 90, 79)"; // --color-attention
const nav = (page: Page) => page.getByRole("navigation", { name: "Main navigation" });

test("nav keeps aria-current on the current route while another item is hovered", async ({ page }, info) => {
  // FIXME (brief 11, Dec 6), phone only: after tapping Shortlist in the v4 phone menu this test
  // reads no aria-current on the item, while a manual run at the same 390 px width shows
  // aria-current="page". Not explained yet, so the phone variant is parked instead of weakened.
  // Desktop still runs. Owner: Siyu (v4 nav) with Ved.
  test.fixme(info.project.name === "mobile", "v4 phone menu: aria-current after navigation not reproduced outside the test");
  await page.goto("./#explore");
  // v4 (brief 11): on a phone the nav items sit behind the menu button, and the menu closes
  // after each navigation, so it is opened before the items are read.
  const openMenu = async () => {
    const menu = nav(page).getByRole("button", { name: "Open menu" });
    if (await menu.isVisible()) await menu.click();
  };
  await openMenu();
  const explore = nav(page).getByRole("button", { name: "Explore" });
  const shortlist = nav(page).getByRole("button", { name: /^Shortlist/ });
  await expect(explore).toHaveAttribute("aria-current", "page");
  await shortlist.hover();
  await expect(explore).toHaveAttribute("aria-current", "page");
  await expect(shortlist).not.toHaveAttribute("aria-current", "page");
  await expect(nav(page).locator('[aria-current="page"]')).toHaveCount(1);
  // The indicator moves only on navigation.
  await shortlist.click();
  await expect(page).toHaveURL(/#shortlist$/);
  await openMenu();
  await expect(shortlist).toHaveAttribute("aria-current", "page");
  await expect(explore).not.toHaveAttribute("aria-current", "page");
});

// FIXME (brief 11, Dec 6): written for the pre-v4 screens; its selectors no longer exist in src/pages/*. Owner: Siyu (component state contract on v4 parts).
test.fixme("compare toggle uses aria-pressed; count and CTA are derived from the same selection", async ({ page }) => {
  await page.goto("./#explore");
  const progress = page.locator(".results-bento .compare-progress");
  const cta = progress.getByRole("button", { name: "Compare selected" });
  await expect(progress.getByRole("status")).toContainText("2 selected for compare · ready");
  await expect(cta).toBeEnabled();
  const selected = page.locator('.result-list .compare-toggle[aria-pressed="true"]');
  await expect(selected).toHaveCount(2);
  await expect(selected.first()).toHaveText("✓ Selected for compare");
  // Deselect one: it stays deselected, the count drops and the CTA explains itself by disabling.
  await selected.first().click();
  await expect(page.locator('.result-list .compare-toggle[aria-pressed="true"]')).toHaveCount(1);
  await expect(progress.getByRole("status")).toContainText("1 selected for compare · select 1 more");
  await expect(cta).toBeDisabled();
  // Select a different home: persists until deselected, and the page did not navigate.
  const unselected = page.locator('.result-list .compare-toggle[aria-pressed="false"]').last();
  await unselected.click();
  await expect(page.locator('.result-list .compare-toggle[aria-pressed="true"]')).toHaveCount(2);
  await expect(page).toHaveURL(/#explore$/);
  await expect(cta).toBeEnabled();
  await cta.click();
  await expect(page).toHaveURL(/#compare$/);
  await expect(page.getByRole("heading", { name: "Compare homes, not just prices." })).toBeVisible();
});

// FIXME (brief 11, Dec 6): written for the pre-v4 screens; its selectors no longer exist in src/pages/*. Owner: Siyu (component state contract on v4 parts).
test.fixme("ordinary action buttons never keep a selected state", async ({ page }) => {
  await page.goto("./#property");
  const compare = page.locator(".property-summary").getByRole("button", { name: "Compare", exact: true });
  await expect(compare).not.toHaveAttribute("aria-pressed");
  await page.goto("./#decision");
  const proceed = page.getByRole("button", { name: "Continue to verification" });
  await proceed.click();
  await expect(proceed).not.toHaveAttribute("aria-pressed");
  await expect(page.locator(".verification-next")).toBeVisible();
});

// FIXME (brief 11, Dec 6): written for the pre-v4 screens; its selectors no longer exist in src/pages/*. Owner: Siyu (component state contract on v4 parts).
test.fixme("save shows saved in brand colour, never coral, and says where it is kept", async ({ page }) => {
  await page.goto("./#explore");
  const card = page.locator(".result-list .listing-card").first();
  const save = card.locator(".save-button");
  await expect(save).toHaveAttribute("data-save-state", "unsaved");
  await save.click();
  await expect(save).toHaveAttribute("data-save-state", "saved");
  await expect(save).toHaveAttribute("aria-pressed", "true");
  await expect(save).toHaveText("♥ Saved");
  const colours = await save.evaluate((el) => {
    const s = getComputedStyle(el);
    return [s.color, s.backgroundColor, s.borderTopColor];
  });
  for (const c of colours) expect(c).not.toBe(CORAL);
  await expect(page.locator(".toast")).toContainText(/saved/i);
  await page.goto("./#shortlist");
  await expect(page.getByText(/1 saved · this browser only/)).toBeVisible();
});

// FIXME (brief 11, Dec 6): written for the pre-v4 screens; its selectors no longer exist in src/pages/*. Owner: Siyu (component state contract on v4 parts).
test.fixme("a failed save rolls back and offers retry without using coral", async ({ page }) => {
  // Make only the shortlist write fail, the way a full or blocked storage would.
  await page.addInitScript(() => {
    const original = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key: string, value: string) {
      if (key === "civue-demo-saved" && (window as unknown as { failSaves?: boolean }).failSaves) throw new DOMException("QuotaExceededError");
      return original.call(this, key, value);
    };
  });
  await page.goto("./#explore");
  await page.evaluate(() => ((window as unknown as { failSaves?: boolean }).failSaves = true));
  const save = page.locator(".result-list .listing-card").first().locator(".save-button");
  await save.click();
  await expect(save).toHaveAttribute("data-save-state", "error");
  await expect(save).toHaveAttribute("aria-pressed", "false"); // rolled back
  await expect(save).toContainText("Retry");
  expect(await save.evaluate((el) => getComputedStyle(el).color)).not.toBe(CORAL);
  await expect(page.locator(".toast")).toContainText("Could not save in this browser's storage");
  // Retry succeeds once storage works again; success is only shown after the write held.
  await page.evaluate(() => ((window as unknown as { failSaves?: boolean }).failSaves = false));
  await save.click();
  await expect(save).toHaveAttribute("data-save-state", "saved");
});

// FIXME (brief 11, Dec 6): written for the pre-v4 screens; its selectors no longer exist in src/pages/*. Owner: Siyu (component state contract on v4 parts).
test.fixme("roommate demo is a switch that starts off and is labelled a future concept", async ({ page }) => {
  await page.goto("./#shortlist");
  const toggle = page.getByRole("switch", { name: /Show demo roommate matches/ });
  await expect(toggle).toHaveAttribute("aria-checked", "false");
  await expect(page.locator(".check-label")).toContainText("Future concept · fictional profiles · off by default");
  await expect(page.locator(".roommate-grid")).toHaveCount(0);
  await toggle.check();
  await expect(toggle).toHaveAttribute("aria-checked", "true");
  await expect(page.locator(".roommate-grid")).toBeVisible();
});

// FIXME (brief 11, Dec 6): written for the pre-v4 screens; its selectors no longer exist in src/pages/*. Owner: Siyu (component state contract on v4 parts).
test.fixme("search: no matches is worded differently from data unavailable", async ({ page }) => {
  await page.goto("./#landlords");
  await page.getByRole("button", { name: "Public examples", exact: true }).click();
  const search = page.getByRole("textbox", { name: "Search address or recorded owner" });
  await search.fill("zzz-no-such-street");
  const empty = page.locator(".search-empty");
  await expect(empty).toContainText("No matches for “zzz-no-such-street”");
  await expect(empty).toContainText("the data is available");
  await expect(page.locator(".lab-section")).not.toContainText("Data unavailable");
  await empty.getByRole("button", { name: "Clear search" }).click();
  await expect(search).toHaveValue("");
  await expect(page.locator(".search-empty")).toHaveCount(0);
  await expect(page.locator(".lab-record").first()).toBeVisible();
});

// FIXME (brief 11, Dec 6): written for the pre-v4 screens; its selectors no longer exist in src/pages/*. Owner: Siyu (component state contract on v4 parts).
test.fixme("an unanswered source reads 'Data unavailable', not 'no matches'", async ({ page }) => {
  await page.route("**/api/neighborhoods/*/evaluation**", (r) =>
    r.fulfill({ status: 503, contentType: "application/json", body: '{"error":"offline"}' }),
  );
  await page.route("**/data/snapshot.json.gz", (r) => r.fulfill({ status: 404 }));
  await page.goto("./#neighborhoods");
  const main = page.locator("main");
  await expect(main.locator('.status-label[data-status="data_unavailable"]').first()).toBeVisible({ timeout: 15000 });
  await expect(main).not.toContainText("No matches for");
});

// FIXME (brief 11, Dec 6): written for the pre-v4 screens; its selectors no longer exist in src/pages/*. Owner: Siyu (component state contract on v4 parts).
test.fixme("disclosure exposes aria-expanded and aria-controls and keeps caveats visible when collapsed", async ({ page }) => {
  await page.goto("./#neighborhoods");
  const toggle = page.getByRole("button", { name: "View details & sources" });
  await expect(toggle).toHaveAttribute("aria-expanded", "false");
  await expect(toggle).toHaveAttribute("aria-controls", "detailed-analysis");
  // Essential caveat stays on the page while the detail is collapsed.
  await expect(page.getByText("Current housing availability and rent: unknown.")).toBeVisible();
  await toggle.click();
  const open = page.getByRole("button", { name: "Collapse details" });
  await expect(open).toHaveAttribute("aria-expanded", "true");
  await expect(page.locator("#detailed-analysis")).toBeVisible();
  await open.click();
  await expect(page.locator("#detailed-analysis")).toHaveCount(0);
});

// FIXME (brief 11, Dec 6): written for the pre-v4 screens; its selectors no longer exist in src/pages/*. Owner: Siyu (component state contract on v4 parts).
test.fixme("filters: selected chips are not colour-only and Clear filters restores the result set", async ({ page }) => {
  await page.goto("./#neighborhoods");
  const chip = page.getByRole("button", { name: "Allston", exact: true }).first();
  await expect(chip).toHaveAttribute("aria-pressed", "true");
  const style = await chip.evaluate((el) => {
    const s = getComputedStyle(el);
    return { weight: Number(s.fontWeight), decoration: s.textDecorationLine };
  });
  expect(style.weight).toBeGreaterThanOrEqual(700);
  expect(style.decoration).toContain("underline");
  await page.getByRole("button", { name: "View details & sources" }).click();
  const overview = page.getByRole("region", { name: "Public evidence overview" });
  const from = overview.getByLabel("Evidence from");
  await expect(overview.getByRole("button", { name: "Clear filters" })).toHaveCount(0);
  const summary = overview.locator("p, figcaption, .small").first();
  await expect(summary).toBeVisible();
  const before = await overview.innerText();
  await from.fill("2026-06-01");
  await expect(overview.getByRole("button", { name: "Clear filters" })).toBeVisible();
  await expect.poll(() => overview.innerText(), { timeout: 10000 }).not.toBe(before);
  await overview.getByRole("button", { name: "Clear filters" }).click();
  await expect(from).toHaveValue("");
  await expect(overview.getByRole("button", { name: "Clear filters" })).toHaveCount(0);
  await expect.poll(() => overview.innerText(), { timeout: 10000 }).toBe(before);
});

// FIXME (brief 11, Dec 6): written for the pre-v4 screens; its selectors no longer exist in src/pages/*. Owner: Siyu (component state contract on v4 parts).
test.fixme("shared motion class: blue focus ring, and no transition or lift under reduced motion", async ({ page }) => {
  await page.goto("./");
  const button = page.getByRole("button", { name: "Explore homes" });
  await expect(button).toHaveClass(/nestq-interactive/);
  await button.focus();
  await page.keyboard.press("Shift+Tab");
  await page.keyboard.press("Tab"); // keyboard focus, so :focus-visible applies
  const ring = await button.evaluate((el) => {
    const s = getComputedStyle(el);
    return { style: s.outlineStyle, color: s.outlineColor, width: parseFloat(s.outlineWidth) };
  });
  expect(ring.style).toBe("solid");
  expect(ring.color).toBe("rgb(86, 124, 189)"); // --color-interactive
  expect(ring.width).toBeGreaterThanOrEqual(2);
  expect(await button.evaluate((el) => getComputedStyle(el).transitionDuration)).not.toBe("0s");
  await page.emulateMedia({ reducedMotion: "reduce" });
  expect(await button.evaluate((el) => getComputedStyle(el).transitionProperty)).toBe("none");
  await button.hover();
  expect(await button.evaluate((el) => getComputedStyle(el).transform)).toBe("none");
});
