import { test, expect, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
/**
 * @summary The review card on a listing page (brief 12, PR 3), at both widths.
 * Syntax: Playwright; `page.route` answers /api/ai/review inside the test, so no model and no
 *   key are involved; `localStorage["nestq-ai-api"] = "on"` switches one browser to the new API.
 * Logic: 1) with the API off (the live site today) the card shows the rule-written review,
 *   says so, and sends nothing; 2) with the API on it shows the AI text, labelled, with the
 *   records beneath, and it never swaps the text by itself: a meaningful persona change offers
 *   "Update review"; 3) when the API fails, the rules stand in and the page still works.
 * Connection: src/components/ListingReviewCard.tsx, src/data/aiApi.ts, backend/ai-review.mjs.
 */
const review = {
  headline: "Of the 1 thing you told us, this home matches 1.",
  basedOn: ["up to $9,000/month"],
  fits: [{ topic: "budget", verdict: "match", text: "This is under your budget.", source: "MAPC listing" }],
  basics: [{ topic: "building", state: "records_found", text: "A record line from the test." }],
  unknowns: ["Whether it is still available."],
  questions: ["Is it still available?"],
  disclaimer: "Information from public records, not advice. Check the home yourself before you sign.",
  generatedBy: "rules",
  schemaVersion: 1,
};
const card = (page: Page) => page.locator(".review-card");
async function openFirstListing(page: Page) {
  await page.goto("./#explore");
  const home = page.locator(".home-card").first();
  await expect(home).toBeVisible();
  await home.locator("button.text-link").first().click();
  await expect(page.locator("main.property-v41")).toBeVisible();
  await expect(card(page)).toBeVisible();
}

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("nestq-home-source", "listings"));
});

test("API off: the rule-written review, labelled, with its records, and no request", async ({ page }) => {
  let calls = 0;
  await page.route("**/api/ai/**", (route) => {
    calls++;
    return route.fulfill({ json: {} });
  });
  await openFirstListing(page);
  await expect(card(page).getByRole("heading", { name: "About this home" })).toBeVisible();
  await expect(card(page).locator(".review-source")).toHaveText("Written by fixed rules from the records below, not by AI.");
  await expect(card(page).getByText(/Records this is based on \(\d+\)/)).toBeVisible();
  // The records start open on desktop and closed on phone widths; either way one tap shows them.
  const fold = card(page).locator("details");
  const wide = (page.viewportSize()?.width ?? 0) > 740;
  expect(await fold.evaluate((el) => (el as HTMLDetailsElement).open)).toBe(wide);
  if (!wide) await fold.locator("summary").click();
  await expect(card(page).getByText("Questions to ask")).toBeVisible();
  await expect(card(page).getByText("not advice")).toBeVisible();
  expect(calls).toBe(0);
  expect(await card(page).innerText()).not.toMatch(/\bNaN\b|\bundefined\b|\[object Object\]|\bnull\b/);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  const axe = await new AxeBuilder({ page }).include(".review-card").withTags(["wcag2a", "wcag2aa"]).analyze();
  expect(axe.violations.filter((v) => ["serious", "critical"].includes(v.impact ?? "")).map((v) => v.id)).toEqual([]);
  // The card opens the persona panel.
  await card(page).getByRole("button", { name: "See what NestQ thinks you want" }).click();
  await expect(page.getByRole("dialog", { name: "What NestQ thinks you want" })).toBeVisible();
});

test("API on: AI text with its label; a meaningful change offers Update and never swaps by itself", async ({ page }) => {
  const bodies: { listingId: string; persona?: Record<string, unknown>; guesses?: unknown; visitorId: string }[] = [];
  let n = 0;
  await page.route("**/api/ai/events", (route) => route.fulfill({ json: { saved: 0, dropped: 0, personaSaved: false } }));
  await page.route("**/api/ai/review", async (route) => {
    bodies.push(route.request().postDataJSON());
    n++;
    await route.fulfill({ json: { source: "ai", text: "AI review number " + n + ".", model: "claude-haiku-5-5", cached: false, reason: null, generatedAt: "2026-12-07T00:00:00Z", disclaimer: review.disclaimer, review } });
  });
  await page.addInitScript(() => localStorage.setItem("nestq-ai-api", "on"));
  await openFirstListing(page);
  await expect(card(page).locator(".review-text")).toHaveText("AI review number 1.");
  await expect(card(page).locator(".review-source")).toContainText("Written by AI from the records below");
  // On phone widths the records start closed: open them first.
  if ((page.viewportSize()?.width ?? 0) <= 740) await card(page).locator("details summary").click();
  await expect(card(page).getByText("A record line from the test.")).toBeVisible();
  // Only an id, the persona and guesses are sent: no listing facts, no event log, no paragraph.
  expect(Object.keys(bodies[0]).sort()).toEqual(["guesses", "listingId", "persona", "visitorId"]);
  expect(Object.keys(bodies[0].persona ?? {})).not.toContain("events");
  expect(Object.keys(bodies[0].persona ?? {})).not.toContain("paragraph");
  // Opening the listing was one click: no Update button.
  await expect(card(page).getByRole("button", { name: "Update review" })).toHaveCount(0);
  // Saving the home changes the shortlist: Update is offered, the text stays.
  await page.getByRole("button", { name: /^Save/ }).first().click();
  await expect(card(page).getByRole("button", { name: "Update review" })).toBeVisible();
  await expect(card(page).locator(".review-text")).toHaveText("AI review number 1.");
  expect(n).toBe(1);
  await card(page).getByRole("button", { name: "Update review" }).click();
  await expect(card(page).locator(".review-text")).toHaveText("AI review number 2.");
  await expect(card(page).getByRole("button", { name: "Update review" })).toHaveCount(0);
});

test("API on but failing, or over a limit: the rules stand in and say why", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("nestq-ai-api", "on"));
  await page.route("**/api/ai/events", (route) => route.fulfill({ json: {} }));
  let mode = "down";
  await page.route("**/api/ai/review", (route) => (mode === "down" ? route.abort() : route.fulfill({ json: { source: "rules", text: null, model: null, cached: false, reason: "budget", generatedAt: null, disclaimer: review.disclaimer, review } })));
  await openFirstListing(page);
  await expect(card(page).locator(".review-source")).toHaveText("The AI review isn't available right now, so this one is written by fixed rules, not AI.");
  await expect(card(page).getByText(/Records this is based on/)).toBeVisible();
  mode = "budget";
  await page.reload();
  await expect(card(page).locator(".review-source")).toHaveText("AI reviews have reached today's limit, so this one is written by fixed rules, not AI.");
  await expect(card(page).getByText("This is under your budget.")).toBeVisible();
});

test("API on: the survey's fifth step shows the model's checked reading, and falls back to rules", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("nestq-ai-api", "on"));
  await page.route("**/api/ai/events", (route) => route.fulfill({ json: {} }));
  const sent: { text: string }[] = [];
  let up = true;
  await page.route("**/api/ai/paragraph", (route) => {
    sent.push(route.request().postDataJSON());
    return up ? route.fulfill({ json: { source: "ai", reason: null, answers: { budget: 2800, areas: ["Fenway"], priorities: { parks: 2 } } } }) : route.abort();
  });
  const flow = page.getByRole("dialog", { name: "Find my neighborhood" });
  const toStepFive = async () => {
    await page.goto("./");
    await page.getByRole("button", { name: "Find my neighborhood" }).first().click();
    await flow.getByRole("button", { name: "Not sure yet" }).click();
    await expect(flow.getByText("Question 2 of 5")).toBeVisible();
    await flow.getByRole("button", { name: "Up to $3,000" }).click();
    await expect(flow.getByText("Question 3 of 5")).toBeVisible();
    await flow.getByRole("button", { name: "1 bedroom +" }).click();
    await expect(flow.getByText("Question 4 of 5")).toBeVisible();
    await flow.getByRole("button", { name: "Skip this question" }).click();
    await flow.getByLabel("What you're looking for").fill("Fenway, by a park, under $2,800");
    await flow.getByRole("button", { name: "Finish" }).click();
    await expect(flow.getByRole("heading", { name: "Here's what NestQ understood" })).toBeVisible();
  };
  await toStepFive();
  expect(sent[0].text).toBe("Fenway, by a park, under $2,800");
  const items = flow.locator(".persona-items li");
  await expect(items.filter({ hasText: "Budget: up to $2,800 a month" })).toBeVisible();
  await expect(items.filter({ hasText: "Fenway" })).toBeVisible();
  await expect(items.filter({ hasText: "must-have" })).toBeVisible();
  // The API unreachable: the rules still read the budget.
  up = false;
  await toStepFive();
  await expect(items.filter({ hasText: "Budget: up to $2,800 a month" })).toBeVisible();
});
