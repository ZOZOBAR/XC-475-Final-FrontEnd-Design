import { test, expect, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

/**
 * @summary The data notice (brief 12): one sentence where data is first collected, and the
 *   "What NestQ saves" list it links to, at both widths.
 * Syntax: Playwright. The per-browser switch `nestq-ai-api` turns the AI features on; every
 *   /api/ai/ request is answered inside the test.
 * Logic: with the AI features on, the survey's first step, the chat panel and the persona panel
 *   each show the sentence, and its link opens the persona panel at the list, which names what
 *   the server saves. With them off, the sentence says the answers stay in this browser, which
 *   is what the code does. The link is big enough to tap and nothing overflows.
 * Connection: src/components/DataNotice.tsx; backend/saved-data.mjs (wording and its own test).
 */
const SENTENCE = "NestQ saves your answers, what you click and your chat messages to improve its recommendations, with no name or email attached.";
const LOCAL = "Your answers and what you click are kept in this browser only.";
const list = (page: Page) => page.locator("#what-nestq-saves");
async function start(page: Page, on: boolean, hash = "#explore") {
  if (on) await page.addInitScript(() => localStorage.setItem("nestq-ai-api", "on"));
  await page.addInitScript(() => localStorage.setItem("nestq-home-source", "listings"));
  await page.route("**/api/ai/**", (route) => route.fulfill({ json: {} }));
  await page.goto("./" + hash);
}
async function expectListOpen(page: Page) {
  await expect(page.locator("dialog.persona-panel")).toBeVisible();
  await expect(list(page)).toHaveAttribute("open", "");
  await expect(list(page).getByText("Your chat messages")).toBeVisible();
  await expect(list(page).getByText("What you click", { exact: true })).toBeVisible();
  await expect(list(page).getByText("Removing what is already saved on NestQ's server is not available yet.", { exact: false })).toBeVisible();
}

test("AI on: the persona panel shows the sentence, and its link opens the full list", async ({ page }) => {
  await start(page, true);
  await page.getByRole("button", { name: "See what NestQ thinks you want" }).first().click();
  const panel = page.locator("dialog.persona-panel");
  await expect(panel.locator(".data-notice")).toContainText(SENTENCE);
  await expect(list(page)).not.toHaveAttribute("open", "");
  await panel.getByRole("button", { name: "What NestQ saves" }).click();
  await expectListOpen(page);
  // Seven things are listed, one per table the server keeps about a visitor.
  await expect(list(page).locator("dt")).toHaveCount(7);
  const sizes = await panel.evaluate((el) => ({
    link: (el.querySelector(".data-notice-link") as HTMLElement).offsetHeight,
    over: document.documentElement.scrollWidth > window.innerWidth || el.scrollWidth > el.clientWidth,
  }));
  expect(sizes.link).toBeGreaterThanOrEqual(44);
  expect(sizes.over).toBe(false);
  const axe = await new AxeBuilder({ page }).include("dialog.persona-panel").analyze();
  expect(axe.violations.filter((v) => v.impact === "serious" || v.impact === "critical").map((v) => v.id)).toEqual([]);
});

test("AI on: the chat panel shows the sentence and links to the list", async ({ page }) => {
  await start(page, true);
  await page.getByRole("button", { name: "Open NestQ helper" }).click();
  const helper = page.locator(".helper-panel");
  await expect(helper.locator(".data-notice")).toContainText(SENTENCE);
  await helper.getByRole("button", { name: "What NestQ saves" }).click();
  await expectListOpen(page);
});

test("AI on: the survey's first step shows the sentence and links to the list", async ({ page }) => {
  await start(page, true, "");
  await page.getByRole("button", { name: /Find my|Get started|Start/ }).first().click();
  const flow = page.locator(".service-flow");
  await expect(flow.getByText("Question 1 of 5")).toBeVisible();
  await expect(flow.locator(".data-notice")).toContainText(SENTENCE);
  await flow.getByRole("button", { name: "What NestQ saves" }).click();
  await expectListOpen(page);
});

test("AI off (the live site today): the sentence says this browser only, and the chat stays scripted", async ({ page }) => {
  let calls = 0;
  await page.addInitScript(() => localStorage.setItem("nestq-home-source", "listings"));
  await page.route("**/api/ai/**", (route) => {
    calls++;
    return route.fulfill({ json: {} });
  });
  await page.goto("./#explore");
  await page.getByRole("button", { name: "See what NestQ thinks you want" }).first().click();
  const panel = page.locator("dialog.persona-panel");
  await expect(panel.locator(".data-notice")).toContainText(LOCAL);
  await expect(panel.getByText(SENTENCE)).toHaveCount(0);
  await panel.getByRole("button", { name: "What NestQ saves" }).click();
  await expect(list(page)).toHaveAttribute("open", "");
  await expect(list(page).getByText("nothing about you is sent to NestQ's server")).toBeVisible();
  await expect(list(page).locator("dt")).toHaveCount(0);
  await panel.getByRole("button", { name: "Close" }).click();
  await page.getByRole("button", { name: "Open NestQ helper" }).click();
  await expect(page.locator(".helper-panel .data-notice")).toHaveCount(0);
  expect(calls).toBe(0);
});
