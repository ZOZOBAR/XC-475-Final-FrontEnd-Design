import { test, expect, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
/**
 * @summary The persona panel, "What NestQ thinks you want" (brief 12, PR 2), at both widths.
 * Syntax: Playwright tests; `addInitScript` puts the app in real-listing mode before it starts;
 *   `page.route` answers a request inside the test instead of letting it reach a server.
 * Logic: a visitor can open the panel, add their own words and see what was understood, remove
 *   an item, and watch a guess appear after saving a home, labelled as a guess. Reset asks first
 *   with Cancel focused. Nothing is sent to /api/ai unless the site is switched to the new
 *   Worker; when it is, events carry a random visitor id and only the checked fields.
 * Connection: src/components/PersonaPanel.tsx, src/data/persona.ts, src/data/aiApi.ts,
 *   backend/persona.mjs. Both Playwright projects run this (1440 px and 390 px).
 */
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("nestq-home-source", "listings"));
});

const panel = (page: Page) => page.getByRole("dialog", { name: "What NestQ thinks you want" });
async function openPanel(page: Page) {
  await page.goto("./#explore");
  await expect(page.locator(".home-card").first()).toBeVisible();
  await page.getByRole("button", { name: "See what NestQ thinks you want" }).click();
  await expect(panel(page)).toBeVisible();
}

test("empty panel explains itself; the visitor's words become removable items", async ({ page }) => {
  await openPanel(page);
  await expect(panel(page).getByText("Nothing yet.")).toBeVisible();
  await expect(panel(page).getByRole("button", { name: "Answer five questions" })).toBeVisible();
  // The button is never disabled: an empty box explains what to write.
  await panel(page).getByRole("button", { name: "Read my words" }).click();
  await expect(panel(page).getByRole("alert")).toContainText("Write a few words first");
  await panel(page).getByLabel("Tell NestQ more, in your own words").fill("I need a quiet 2 bed near BU under $2,800");
  await expect(panel(page).getByRole("alert")).toHaveCount(0);
  await panel(page).getByRole("button", { name: "Read my words" }).click();
  const items = panel(page).locator(".persona-items li");
  await expect(items.filter({ hasText: "Budget: up to $2,800 a month" })).toContainText("You said");
  await expect(items.filter({ hasText: "Size: 2 bedrooms" })).toBeVisible();
  await expect(items.filter({ hasText: "A quiet street (must-have)" })).toBeVisible();
  await expect(panel(page).getByText("Your words: “I need a quiet 2 bed near BU under $2,800”")).toBeVisible();
  await panel(page).getByRole("button", { name: "Remove Size: 2 bedrooms" }).click();
  await expect(items.filter({ hasText: "Size: 2 bedrooms" })).toHaveCount(0);
  await expect(items.filter({ hasText: "Budget: up to $2,800 a month" })).toBeVisible();
  // No sideways scroll, nothing raw on screen, no serious accessibility finding.
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  expect(await panel(page).innerText()).not.toMatch(/\bNaN\b|\bundefined\b|\[object Object\]|\bnull\b/);
  const axe = await new AxeBuilder({ page }).include(".persona-panel").withTags(["wcag2a", "wcag2aa"]).analyze();
  expect(axe.violations.filter((v) => ["serious", "critical"].includes(v.impact ?? "")).map((v) => v.id)).toEqual([]);
  // Esc closes and focus returns to the button that opened the panel.
  await page.keyboard.press("Escape");
  await expect(panel(page)).toHaveCount(0);
  await expect(page.getByRole("button", { name: "See what NestQ thinks you want" })).toBeFocused();
  // The persona survives a reload (this browser only).
  await page.reload();
  await page.getByRole("button", { name: "See what NestQ thinks you want" }).click();
  await expect(panel(page).locator(".persona-items li").filter({ hasText: "Budget: up to $2,800 a month" })).toBeVisible();
});

test("saving a home produces a labelled guess; reset asks first and clears everything", async ({ page }) => {
  await page.goto("./#explore");
  const card = page.locator(".home-card").first();
  await expect(card).toBeVisible();
  await card.getByRole("button", { name: /^Add to Shortlist: / }).click();
  await page.getByRole("button", { name: "See what NestQ thinks you want" }).click();
  const guess = panel(page).locator(".persona-items li").filter({ hasText: /^Area: / });
  await expect(guess).toContainText("Guessed from 1 home you saved");
  // Removing a guess keeps it away.
  await guess.getByRole("button", { name: /^Remove Area: / }).click();
  await expect(panel(page).locator(".persona-items li").filter({ hasText: /^Area: / })).toHaveCount(0);
  await expect(panel(page).locator(".persona-items li").filter({ hasText: /^Size: / })).toContainText("Guessed from");
  // Reset: named confirmation, Cancel focused, cancel changes nothing.
  await panel(page).getByRole("button", { name: "Reset", exact: true }).click();
  await expect(panel(page).getByRole("heading", { name: "Reset what NestQ thinks you want?" })).toBeVisible();
  await expect(panel(page).getByRole("button", { name: "Cancel" })).toBeFocused();
  await panel(page).getByRole("button", { name: "Cancel" }).click();
  await expect(panel(page).locator(".persona-items li").first()).toBeVisible();
  await panel(page).getByRole("button", { name: "Reset", exact: true }).click();
  await panel(page).getByRole("button", { name: "Reset everything" }).click();
  await expect(panel(page).getByText("Nothing yet.")).toBeVisible();
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem("nestq.persona.v1") ?? "{}").events)).toEqual([]);
});

test("nothing is sent to /api/ai by default; with the Worker switch on, events go with a random id", async ({ page }) => {
  const sent: { visitorId: string; events?: { type: string; listingId: string }[]; persona?: Record<string, unknown> }[] = [];
  let calls = 0;
  await page.route("**/api/ai/**", async (route) => {
    calls++;
    sent.push(route.request().postDataJSON());
    await route.fulfill({ json: { saved: 1, dropped: 0, personaSaved: false } });
  });
  await page.goto("./#explore");
  const card = page.locator(".home-card").first();
  await card.getByRole("button", { name: /^Add to Shortlist: / }).click();
  await page.waitForTimeout(5000);
  expect(calls).toBe(0);
  await page.evaluate(() => localStorage.setItem("nestq-ai-api", "on"));
  await card.getByRole("button", { name: /^Saved to Shortlist: / }).click();
  await expect.poll(() => sent.length, { timeout: 8000 }).toBeGreaterThan(0);
  expect(sent[0].visitorId).toMatch(/^[a-z0-9-]{16,64}$/);
  expect(sent[0].events?.[0].type).toBe("unshortlist");
  expect(Object.keys(sent[0]).sort()).toEqual(["events", "visitorId"]);
});
