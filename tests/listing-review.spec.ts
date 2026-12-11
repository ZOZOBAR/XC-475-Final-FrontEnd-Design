import { test, expect, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
/**
 * @summary The review card on a listing page (brief 12, PR 3; an AI box since brief 13), at both widths.
 * Syntax: Playwright; `page.route` answers /api/ai/review inside the test, so no model and no
 *   key are involved; `localStorage["nestq-ai-api"] = "on"` switches one browser to the new API.
 * Logic: 1) with the API off the card shows the rules' points, says so, opens the full text
 *   inside the card, and sends nothing; 2) with the API on it shows Claude's points, labelled,
 *   with the records beneath, and never swaps them by itself: a meaningful persona change offers
 *   "Update review", and a version that arrives while the visitor reads waits behind "Show it";
 *   3) "Dig deeper" and a question typed in the box open Ask NestQ in one conversation;
 *   4) when the API fails, the rules' points stand in and the page still works.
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

test("API off: the rules' points, labelled, Dig deeper opens the full text in the card, and no request", async ({ page }) => {
  let calls = 0;
  await page.route("**/api/ai/**", (route) => {
    calls++;
    return route.fulfill({ json: {} });
  });
  await openFirstListing(page);
  await expect(card(page).getByRole("heading", { name: "About this home" })).toBeVisible();
  // Brief 13: points, not a paragraph; the rules' points say where they come from.
  const points = card(page).locator(".ai-box-points li");
  expect(await points.count()).toBeGreaterThanOrEqual(2);
  expect(await points.count()).toBeLessThanOrEqual(4);
  await expect(points.first()).toContainText("$");
  await expect(card(page).locator(".ai-box-source")).toHaveText("From NestQ's records");
  // No chat in this build: the full text opens inside the card, and there is no question box.
  await expect(card(page).getByLabel("Ask about this home")).toHaveCount(0);
  await card(page).getByRole("button", { name: "Dig deeper" }).click();
  await expect(card(page).locator(".ai-box-full")).toBeVisible();
  await expect(page.locator(".helper-panel")).toHaveCount(0);
  // Disclaimers are gone from the box (Ved, brief 13 part E); data labels stay in the records.
  await expect(card(page).getByText("not advice")).toHaveCount(0);
  await expect(card(page).getByText(/It can be wrong/)).toHaveCount(0);
  await expect(card(page).getByText(/Records this is based on \(\d+\)/)).toBeVisible();
  // Dec 7 (Siyu): the records start closed on every width; one tap shows them.
  const fold = card(page).locator("details");
  expect(await fold.evaluate((el) => (el as HTMLDetailsElement).open)).toBe(false);
  await fold.locator("summary").click();
  await expect(card(page).getByText("Questions to ask")).toBeVisible();
  expect(calls).toBe(0);
  expect(await card(page).innerText()).not.toMatch(/\bNaN\b|\bundefined\b|\[object Object\]|\bnull\b/);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  const axe = await new AxeBuilder({ page }).include(".review-card").withTags(["wcag2a", "wcag2aa"]).analyze();
  expect(axe.violations.filter((v) => ["serious", "critical"].includes(v.impact ?? "")).map((v) => v.id)).toEqual([]);
  // The card opens the persona panel.
  await card(page).getByRole("button", { name: "See what NestQ thinks you want" }).click();
  await expect(page.getByRole("dialog", { name: "What NestQ thinks you want" })).toBeVisible();
});

test("API on: Claude's points with their label; a meaningful change offers Update and never swaps by itself", async ({ page }) => {
  const bodies: { listingId: string; persona?: Record<string, unknown>; guesses?: unknown; visitorId: string }[] = [];
  let n = 0;
  await page.route("**/api/ai/events", (route) => route.fulfill({ json: { saved: 0, dropped: 0, personaSaved: false } }));
  await page.route("**/api/ai/review", async (route) => {
    bodies.push(route.request().postDataJSON());
    n++;
    await route.fulfill({ json: { source: "ai", text: "Full review number " + n + ".", points: ["AI point " + n, "Heating is unknown"], model: "claude-haiku-5-5", cached: false, reason: null, generatedAt: "2026-12-07T00:00:00Z", disclaimer: review.disclaimer, review } });
  });
  await page.addInitScript(() => localStorage.setItem("nestq-ai-api", "on"));
  await openFirstListing(page);
  const first = card(page).locator(".ai-box-points li").first();
  await expect(first).toHaveText("AI point 1");
  await expect(card(page).locator(".ai-box-source")).toHaveText("Powered by Claude");
  await card(page).locator("details summary").click();
  await expect(card(page).getByText("A record line from the test.")).toBeVisible();
  // Only an id, the persona and guesses are sent: no listing facts, no event log, no paragraph.
  expect(Object.keys(bodies[0]).sort()).toEqual(["guesses", "listingId", "persona", "visitorId"]);
  expect(Object.keys(bodies[0].persona ?? {})).not.toContain("events");
  expect(Object.keys(bodies[0].persona ?? {})).not.toContain("paragraph");
  await expect(card(page).getByRole("button", { name: "Update review" })).toHaveCount(0);
  // Saving the home changes the shortlist: Update is offered, the points stay.
  await page.getByRole("button", { name: /^Save/ }).first().click();
  await expect(card(page).getByRole("button", { name: "Update review" })).toBeVisible();
  await expect(first).toHaveText("AI point 1");
  expect(n).toBe(1);
  await card(page).getByRole("button", { name: "Update review" }).click();
  await expect(first).toHaveText("AI point 2");
  await expect(card(page).getByRole("button", { name: "Update review" })).toHaveCount(0);
});

test("API on: Dig deeper opens Ask NestQ with the full review; a question typed in the box is sent after it", async ({ page }) => {
  const digs: Record<string, unknown>[] = [];
  const chats: Record<string, unknown>[] = [];
  await page.route("**/api/ai/events", (route) => route.fulfill({ json: {} }));
  await page.route("**/api/ai/review", (route) => route.fulfill({ json: { source: "ai", text: "The full review from the server.", points: ["Point one", "Point two"], model: "m", cached: true, reason: null, generatedAt: null, disclaimer: review.disclaimer, review } }));
  await page.route("**/api/ai/dig", (route) => {
    digs.push(route.request().postDataJSON());
    return route.fulfill({ json: { text: "The full review from the server.", source: "ai" } });
  });
  await page.route("**/api/ai/chat", (route) => {
    chats.push(route.request().postDataJSON());
    return route.fulfill({ status: 200, contentType: "application/x-ndjson", body: JSON.stringify({ type: "sentence", text: "Heat is not in NestQ's records." }) + "\n" + JSON.stringify({ type: "done", listings: [] }) + "\n" });
  });
  await page.addInitScript(() => localStorage.setItem("nestq-ai-api", "on"));
  await openFirstListing(page);
  await expect(card(page).locator(".ai-box-points li").first()).toHaveText("Point one");
  await card(page).getByRole("button", { name: "Dig deeper" }).click();
  const panel = page.locator(".helper-panel");
  await expect(panel).toBeVisible();
  await expect(panel.locator(".helper-chat-answer").first()).toHaveText("The full review from the server.");
  // The browser sends ids and the persona, never the text: the server finds the answer itself.
  expect(Object.keys(digs[0]).sort()).toEqual(["conversationId", "guesses", "kind", "listingId", "persona", "visitorId"]);
  expect(digs[0].kind).toBe("review");
  // A question typed in the box: the same conversation, sent after the review is in place.
  // On a phone the panel is a full-width sheet over the card: close it first, as a visitor would.
  if ((await page.locator(".assistant-sidebar.is-sheet").count()) > 0) await panel.getByRole("button", { name: "Close NestQ helper" }).click();
  await card(page).getByLabel("Ask about this home").fill("Is heat included?");
  await card(page).getByLabel("Ask about this home").press("Enter");
  await expect(panel.getByText("Heat is not in NestQ's records.")).toBeVisible();
  // Brief 18 item 3: the review is already in this conversation, so the question is simply the
  // next line; it is not shown or stored a second time (tests/ai-continuation.spec.ts).
  expect(digs.length).toBe(1);
  await expect(panel.locator(".helper-chat-answer")).toHaveCount(2);
  expect(chats.length).toBe(1);
  expect(chats[0].message).toBe("Is heat included?");
  expect(chats[0].conversationId).toBe(digs[0].conversationId);
  // An empty question explains itself.
  if ((await page.locator(".assistant-sidebar.is-sheet").count()) > 0) await panel.getByRole("button", { name: "Close NestQ helper" }).click();
  await card(page).getByRole("button", { name: "Ask" }).click();
  await expect(card(page).getByRole("alert")).toHaveText("Type a question first.");
});

test("API on: a personal version that arrives while the visitor reads waits behind 'Show it'", async ({ page }) => {
  await page.route("**/api/ai/events", (route) => route.fulfill({ json: {} }));
  await page.route("**/api/ai/review", async (route) => {
    await new Promise((r) => setTimeout(r, 7000)); // arrives after the card has been in view for more than 3 s
    await route.fulfill({ json: { source: "ai", text: "Late full review.", points: ["Late point", "Another"], model: "m", cached: false, reason: null, generatedAt: null, disclaimer: review.disclaimer, review } });
  });
  await page.addInitScript(() => localStorage.setItem("nestq-ai-api", "on"));
  await openFirstListing(page);
  await card(page).scrollIntoViewIfNeeded();
  const first = card(page).locator(".ai-box-points li").first();
  const before = await first.innerText();
  await expect(card(page).getByRole("button", { name: "Show it" })).toBeVisible({ timeout: 15000 });
  await expect(first).toHaveText(before);
  await card(page).getByRole("button", { name: "Show it" }).click();
  await expect(first).toHaveText("Late point");
});

test("API on but failing, or over a limit: the rules' points stand in", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("nestq-ai-api", "on"));
  await page.route("**/api/ai/events", (route) => route.fulfill({ json: {} }));
  let mode = "down";
  await page.route("**/api/ai/review", (route) => (mode === "down" ? route.abort() : route.fulfill({ json: { source: "rules", text: null, points: null, model: null, cached: false, reason: "budget", generatedAt: null, disclaimer: review.disclaimer, review } })));
  await openFirstListing(page);
  await expect(card(page).locator(".ai-box-source")).toHaveText("From NestQ's records");
  await expect(card(page).locator(".ai-box-points li").first()).toBeVisible();
  await expect(card(page).getByText(/Records this is based on/)).toBeVisible();
  mode = "budget";
  await page.reload();
  await expect(card(page).locator(".ai-box-source")).toHaveText("From NestQ's records");
  await expect(card(page).locator(".ai-box-points li").first()).toHaveText("Matches 1 of the 1 thing you told NestQ");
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
