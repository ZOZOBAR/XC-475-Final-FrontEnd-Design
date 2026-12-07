import { test, expect } from "@playwright/test";

/**
 * @summary The browser tab names the product and the page in plain words on every page.
 * Syntax: Playwright; `toHaveTitle` waits for document.title to match.
 * Logic: each of the eight pages gets "NestQ — <page>", the home page gets the tagline, and no
 *   page carries the old release name ("MVP1").
 * Connection: PAGE_TITLES and the title effect in src/App.tsx.
 */
const titles: Record<string, string> = {
  landing: "NestQ — Where is your nest?",
  explore: "NestQ — Explore rentals",
  property: "NestQ — Home details",
  compare: "NestQ — Compare homes",
  decision: "NestQ — Before you decide",
  shortlist: "NestQ — Your shortlist",
  landlords: "NestQ — Check a building",
  neighborhoods: "NestQ — Neighborhoods",
};

test("every page has a plain tab title with no release name", async ({ page }) => {
  for (const [screen, title] of Object.entries(titles)) {
    await page.goto("./#" + screen);
    await expect(page).toHaveTitle(title);
  }
});
