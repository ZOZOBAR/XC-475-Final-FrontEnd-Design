import { test, expect, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

/**
 * @summary "What NestQ saves" (brief 12; one entry point since Ved's Dec 8 decision), at both widths.
 * Syntax: Playwright. The per-browser switch `nestq-ai-api` turns the AI features on; every
 *   /api/ai/ request is answered inside the test.
 * Logic: the only way in is the site footer's "What NestQ saves" link, on every page; it opens
 *   the persona panel at the list, which names exactly what the server saves when both switches
 *   are on, and says nothing is sent otherwise. No notice sentence or "Written by AI" line is
 *   shown in the chat panel, the persona panel, the survey's first step or an AI box. The link
 *   is big enough to tap and nothing overflows.
 * Connection: src/App.tsx (footer link), src/components/DataNotice.tsx (the list),
 *   backend/saved-data.mjs (wording and its own test against the migrations).
 */
const SENTENCE = "NestQ saves your answers, what you do on the site, addresses you search and your chat messages to improve its recommendations, with no name or email attached.";
const LOCAL = "Your answers and what you click are kept in this browser only.";
const list = (page: Page) => page.locator("#what-nestq-saves");
const footerLink = (page: Page) => page.locator(".site-footer").getByRole("button", { name: "What NestQ saves" });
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

test("AI on: the footer link on every page opens the full list", async ({ page }) => {
  for (const hash of ["", "#explore", "#compare", "#neighborhoods", "#landlords"]) {
    await start(page, true, hash);
    await footerLink(page).scrollIntoViewIfNeeded();
    expect((await footerLink(page).boundingBox())!.height).toBeGreaterThanOrEqual(44);
    await footerLink(page).click();
    await expectListOpen(page);
    await page.locator("dialog.persona-panel").getByRole("button", { name: "Close" }).click();
  }
  await footerLink(page).click();
  // Eleven things are listed, one per table the server keeps about a visitor (brief 13 added ai_boxes).
  await expect(list(page).locator("dt")).toHaveCount(11);
  // Searched addresses are named plainly, and every action that can be saved is listed.
  await expect(list(page).getByText("Addresses you type into the address search are saved as you typed them", { exact: false })).toBeVisible();
  await list(page).getByText(/Every action that can be saved \(\d+\)/).click();
  await expect(list(page).getByText("An address was searched: the address as typed", { exact: false })).toBeVisible();
  const panel = page.locator("dialog.persona-panel");
  expect(await panel.evaluate((el) => document.documentElement.scrollWidth > window.innerWidth || el.scrollWidth > el.clientWidth)).toBe(false);
  const axe = await new AxeBuilder({ page }).include("dialog.persona-panel").analyze();
  expect(axe.violations.filter((v) => v.impact === "serious" || v.impact === "critical").map((v) => v.id)).toEqual([]);
});

test("no notice sentence or disclaimer in the persona panel, the chat, the survey or the review box", async ({ page }) => {
  await start(page, true);
  // Persona panel: the list is there, closed; no sentence.
  await page.getByRole("button", { name: "See what NestQ thinks you want" }).first().click();
  const panel = page.locator("dialog.persona-panel");
  await expect(list(page)).toBeVisible();
  await expect(list(page)).not.toHaveAttribute("open", "");
  await expect(panel.locator(".data-notice")).toHaveCount(0);
  await expect(panel.getByText(SENTENCE)).toHaveCount(0);
  await panel.getByRole("button", { name: "Close" }).click();
  // The chat opens straight into the conversation.
  await page.getByRole("button", { name: "Open NestQ helper" }).click();
  const helper = page.locator(".helper-panel");
  await expect(helper.getByLabel("Your question")).toBeVisible();
  await expect(helper.getByText(/Written by AI|not advice|NestQ saves/)).toHaveCount(0);
  await helper.getByRole("button", { name: "Close NestQ helper" }).click();
  // The review box on a listing.
  await page.locator(".home-card").first().locator("button.text-link").first().click();
  await expect(page.locator(".review-card .ai-box")).toBeVisible();
  await expect(page.locator(".review-card").getByText(/It can be wrong|not advice|NestQ saves/)).toHaveCount(0);
  // The survey's first step.
  await page.goto("./");
  await page.getByRole("button", { name: /Find my|Get started|Start/ }).first().click();
  const flow = page.locator(".service-flow");
  await expect(flow.getByText("Question 1 of 5")).toBeVisible();
  await expect(flow.locator(".data-notice")).toHaveCount(0);
  await expect(flow.getByText(SENTENCE)).toHaveCount(0);
});

test("AI off (no AI build): the list says nothing is sent, and the chat stays scripted", async ({ page }) => {
  let calls = 0;
  await page.addInitScript(() => localStorage.setItem("nestq-home-source", "listings"));
  await page.route("**/api/ai/**", (route) => {
    calls++;
    return route.fulfill({ json: {} });
  });
  await page.goto("./#explore");
  await footerLink(page).click();
  await expect(list(page)).toHaveAttribute("open", "");
  await expect(list(page).getByText("nothing about you is sent to NestQ's server")).toBeVisible();
  await expect(list(page).locator("dt")).toHaveCount(0);
  await page.locator("dialog.persona-panel").getByRole("button", { name: "Close" }).click();
  await page.getByRole("button", { name: "Open NestQ helper" }).click();
  await expect(page.locator(".helper-panel").getByText("Scripted preview, not live AI")).toBeVisible();
  expect(calls).toBe(0);
});

/**
 * @summary The list is true in every combination of the two switches (site build, server).
 * Syntax: `nestq-ai-api` = "server" makes this browser behave like a site built with
 *   VITE_AI_API=on: it asks GET /api/ai/status and follows the server's `ai.enabled`.
 * Logic: site on + server OFF (the kill switch): nothing may be sent to be saved, the list says
 *   so, the helper is the scripted preview and the listing shows the rule-written review with no
 *   AI request. Site on + server ON: the list names the tables and a saved home really is sent.
 * Connection: aiReady() and useAiApiOn() in src/data/aiApi.ts.
 */
async function startWithServer(page: Page, enabled: boolean) {
  const posts: string[] = [];
  await page.addInitScript(() => {
    localStorage.setItem("nestq-ai-api", "server");
    localStorage.setItem("nestq-home-source", "listings");
  });
  await page.route("**/api/ai/**", (route) => {
    const url = new URL(route.request().url());
    if (url.pathname.endsWith("/api/ai/status")) return route.fulfill({ json: { status: "ok", ai: { enabled } } });
    posts.push(url.pathname);
    return route.fulfill({ json: {} });
  });
  await page.goto("./#explore");
  await expect(page.locator(".home-card").first()).toBeVisible();
  return posts;
}

test("site built for AI, server switched off: nothing is sent and the list says so", async ({ page }) => {
  const posts = await startWithServer(page, false);
  await page.locator(".home-card").first().getByRole("button", { name: /^Add to Shortlist: / }).click();
  await footerLink(page).click();
  await expect(list(page).getByText("nothing about you is sent to NestQ's server")).toBeVisible();
  await expect(page.getByText(LOCAL)).toHaveCount(0);
  await page.locator("dialog.persona-panel").getByRole("button", { name: "Close" }).click();
  // The helper is the scripted preview, not a chat that fails.
  await page.getByRole("button", { name: "Open NestQ helper" }).click();
  await expect(page.locator(".helper-panel").getByText("Scripted preview, not live AI")).toBeVisible();
  await expect(page.locator(".helper-panel textarea")).toHaveCount(0);
  await page.getByRole("button", { name: "Close NestQ helper" }).click();
  // The listing page shows the rule-written review without asking the server for one.
  await page.locator(".home-card").first().locator("button.text-link").first().click();
  await expect(page.locator(".review-card .ai-box-source")).toHaveText("From NestQ's records");
  // Events are sent 4 seconds after the last one when the features are on: wait past that.
  await page.waitForTimeout(5000);
  expect(posts).toEqual([]);
});

test("site built for AI, server switched on: the list names the tables, and a saved home is sent", async ({ page }) => {
  const posts = await startWithServer(page, true);
  const sent = page.waitForRequest((request) => request.url().endsWith("/api/ai/events") && request.method() === "POST");
  await page.locator(".home-card").first().getByRole("button", { name: /^Add to Shortlist: / }).click();
  await footerLink(page).click();
  await expect(list(page).locator("dt")).toHaveCount(11);
  const body = (await sent).postDataJSON() as { visitorId: string; events?: { type: string }[] };
  expect(body.events?.some((event) => event.type === "shortlist")).toBe(true);
  await expect.poll(() => posts.some((path) => path.endsWith("/api/ai/events"))).toBe(true);
});

/**
 * @summary The list waits for the server before it says either thing.
 * Syntax: the status route is held open by a promise the test resolves later (`release`).
 * Logic: site built for AI, server slow to answer. Until it answers, the list shows one short
 *   "Checking" line and neither version; after the answer it shows the right one.
 * Connection: useAiApiState() in src/data/aiApi.ts; WhatNestqSaves in DataNotice.tsx.
 */
for (const enabled of [true, false]) {
  test("the list says neither thing until the server answers (server " + (enabled ? "on" : "off") + ")", async ({ page }) => {
    let release = () => {};
    const held = new Promise<void>((resolve) => (release = resolve));
    await page.addInitScript(() => {
      localStorage.setItem("nestq-ai-api", "server");
      localStorage.setItem("nestq-home-source", "listings");
    });
    await page.route("**/api/ai/**", async (route) => {
      if (!new URL(route.request().url()).pathname.endsWith("/api/ai/status")) return route.fulfill({ json: {} });
      await held;
      return route.fulfill({ json: { status: "ok", ai: { enabled } } });
    });
    await page.goto("./#explore");
    await footerLink(page).click();
    await expect(list(page).getByText("Checking what this site saves…")).toBeVisible();
    await expect(list(page).locator("dt")).toHaveCount(0);
    release();
    if (enabled) await expect(list(page).locator("dt")).toHaveCount(11);
    else await expect(list(page).getByText("nothing about you is sent to NestQ's server")).toBeVisible();
    await expect(list(page).getByText("Checking what this site saves…")).toHaveCount(0);
  });
}
