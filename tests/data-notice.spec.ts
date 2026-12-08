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
const SENTENCE = "NestQ saves your answers, what you do on the site, addresses you search and your chat messages to improve its recommendations, with no name or email attached.";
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
  // Ten things are listed, one per table the server keeps about a visitor.
  await expect(list(page).locator("dt")).toHaveCount(10);
  // Searched addresses are named plainly, and every action that can be saved is listed.
  await expect(list(page).getByText("Addresses you type into the address search are saved as you typed them", { exact: false })).toBeVisible();
  await list(page).getByText(/Every action that can be saved \(\d+\)/).click();
  await expect(list(page).getByText("An address was searched: the address as typed", { exact: false })).toBeVisible();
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

/**
 * @summary The notice is true in every combination of the two switches (site build, server).
 * Syntax: `nestq-ai-api` = "server" makes this browser behave like a site built with
 *   VITE_AI_API=on: it asks GET /api/ai/status and follows the server's `ai.enabled`.
 * Logic: site on + server OFF (the kill switch): nothing may be sent to be saved, the sentence
 *   says "this browser only", the helper is the scripted preview and the listing shows the
 *   rule-written review with no AI request. Site on + server ON: the sentence says "NestQ
 *   saves…" and a saved home really is sent. (Site off is the last test above.)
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

test("site built for AI, server switched off: nothing is sent and the notice says this browser only", async ({ page }) => {
  const posts = await startWithServer(page, false);
  await page.locator(".home-card").first().getByRole("button", { name: /^Save / }).click();
  await page.getByRole("button", { name: "See what NestQ thinks you want" }).first().click();
  const panel = page.locator("dialog.persona-panel");
  await expect(panel.locator(".data-notice")).toContainText(LOCAL);
  await expect(panel.getByText(SENTENCE)).toHaveCount(0);
  await panel.locator("button.icon-button").first().click();
  // The helper is the scripted preview, not a chat that says "Written by AI" and then fails.
  await page.getByRole("button", { name: "Open NestQ helper" }).click();
  await expect(page.locator(".helper-panel").getByText("Scripted preview, not live AI")).toBeVisible();
  await expect(page.locator(".helper-panel textarea")).toHaveCount(0);
  await page.getByRole("button", { name: "Close NestQ helper" }).click();
  // The listing page shows the rule-written review without asking the server for one.
  await page.locator(".home-card").first().locator("button.text-link").first().click();
  await expect(page.locator(".review-card .review-source")).toHaveText("Written by fixed rules from the records below, not by AI.");
  // Events are sent 4 seconds after the last one when the features are on: wait past that.
  await page.waitForTimeout(5000);
  expect(posts).toEqual([]);
});

test("site built for AI, server switched on: the notice says NestQ saves, and a saved home is sent", async ({ page }) => {
  const posts = await startWithServer(page, true);
  const sent = page.waitForRequest((request) => request.url().endsWith("/api/ai/events") && request.method() === "POST");
  await page.locator(".home-card").first().getByRole("button", { name: /^Save / }).click();
  await page.getByRole("button", { name: "See what NestQ thinks you want" }).first().click();
  await expect(page.locator("dialog.persona-panel .data-notice")).toContainText(SENTENCE);
  const body = (await sent).postDataJSON() as { visitorId: string; events?: { type: string }[] };
  expect(body.events?.some((event) => event.type === "shortlist")).toBe(true);
  await expect.poll(() => posts.some((path) => path.endsWith("/api/ai/events"))).toBe(true);
});


/**
 * @summary The notice waits for the server before it shows either sentence.
 * Syntax: the status route is held open by a promise the test resolves later (`release`).
 * Logic: site built for AI, server slow to answer. While it has not answered, the persona
 *   panel's notice shows neither sentence (the link is there, the sentence is not visible).
 *   After the answer it shows the right one, and the link has not moved.
 * Connection: useAiApiState() in src/data/aiApi.ts; DataNotice.tsx.
 */
for (const enabled of [true, false]) {
  test("the notice shows neither sentence until the server answers (server " + (enabled ? "on" : "off") + ")", async ({ page }) => {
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
    await page.getByRole("button", { name: "See what NestQ thinks you want" }).first().click();
    const notice = page.locator("dialog.persona-panel .data-notice");
    const link = notice.getByRole("button", { name: "What NestQ saves" });
    await expect(link).toBeVisible();
    await expect(notice).toHaveAttribute("aria-busy", "true");
    await expect(notice.locator(".data-notice-text")).toHaveCount(0);
    await expect(notice.locator(".data-notice-wait")).toBeHidden();
    const before = await link.boundingBox();
    release();
    await expect(notice.locator(".data-notice-text")).toHaveText(enabled ? SENTENCE : LOCAL);
    await expect(notice).not.toHaveAttribute("aria-busy", "true");
    // The longer sentence's space was held, so with the server on the link stays where it was.
    if (enabled) expect((await link.boundingBox())?.y).toBe(before?.y);
  });
}
