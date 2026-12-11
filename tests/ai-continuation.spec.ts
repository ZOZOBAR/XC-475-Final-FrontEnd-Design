import { test, expect, type Page } from "@playwright/test";

/**
 * @summary "Ask about this home" continues from what the visitor was reading, and the AI boxes
 *   work for someone who never did the survey (brief 18 section 4, items 3, 5 and 6).
 * Syntax: Playwright; every /api/ai/ request is answered inside the test and recorded (`sent`),
 *   so no model and no key are involved; `localStorage["nestq-ai-api"] = "on"` switches one
 *   browser to the AI routes without asking the server. `ndjson` builds the chat's streamed reply.
 * Logic:
 *   1. A question typed from the short points opens Ask NestQ with THOSE points as NestQ's first
 *      message (a list), then the question, then the answer. The full review is not drawn, and
 *      for a listing's box it is not stored on the server either (the listing id goes with the
 *      question; POINTS_BACKGROUND in src/data/chat.ts says why). A second question from the
 *      same box is just asked: nothing is repeated.
 *   2. "Dig deeper" shows the full review, as before; a question typed in the box afterwards is
 *      the next line of the same conversation.
 *   3. The same holds for a page box (Neighborhoods) and for the map's roof card, where the
 *      thread inside the card starts with the question (the points are just above it) and
 *      "Continue in sidebar" opens the sidebar on the points.
 *   4. A visitor with no stated wants gets the general review with its question box, a truthful
 *      source line, and a "Make this about you" link that opens the persona panel; nothing is
 *      gated. With AI off none of this is drawn and the old link stays.
 *   5. The roof card names the source of each violations figure.
 * Connection: src/data/chat.ts useChat().dig(), src/components/AiBox.tsx, HelperChat.tsx,
 *   ListingReviewCard.tsx, PageAiBox.tsx, AboutYouLink.tsx, src/map/RoofCard.tsx.
 */
const POINTS = ["Asking rent is under the area's benchmark", "Matched building has City reports on file", "Not known: heating and fees"];
const FULL = "The full review from the server, several sentences long.";
const ANSWER = "Heat is not in NestQ's records.";
const review = {
  headline: "What the records say about this home.",
  basedOn: [],
  fits: [],
  basics: [{ topic: "building", state: "records_found", text: "A record line from the test." }],
  unknowns: ["Whether it is still available."],
  questions: ["Is it still available?"],
  disclaimer: "Information from public records, not advice. Check the home yourself before you sign.",
  generatedBy: "rules",
  schemaVersion: 1,
};
type Sent = { path: string; body: Record<string, unknown> };
const ndjson = (...lines: object[]) => ({ status: 200, contentType: "application/x-ndjson", body: lines.map((l) => JSON.stringify(l)).join("\n") + "\n" });

/** Syntax: one route handler for every AI path. Logic: `reviewBody` lets a test choose what the
 *  review route returns (the general box by default). Connection: every test below. */
async function start(page: Page, options: { ai?: boolean; reviewBody?: object } = {}) {
  const sent: Sent[] = [];
  await page.addInitScript((ai) => {
    localStorage.setItem("nestq-home-source", "listings");
    if (ai) localStorage.setItem("nestq-ai-api", "on");
  }, options.ai !== false);
  await page.route("**/api/ai/**", (route) => {
    const path = new URL(route.request().url()).pathname;
    sent.push({ path, body: (route.request().postDataJSON() ?? {}) as Record<string, unknown> });
    if (path.endsWith("/review")) return route.fulfill({ json: options.reviewBody ?? { source: "summary", text: FULL, points: POINTS, model: "m", cached: true, reason: null, generatedAt: null, disclaimer: review.disclaimer, review } });
    if (path.endsWith("/box")) return route.fulfill({ json: { source: "summary", points: POINTS, text: FULL, reason: null } });
    if (path.endsWith("/dig")) return route.fulfill({ json: { text: FULL, source: "summary" } });
    if (path.endsWith("/chat")) return route.fulfill(ndjson({ type: "sentence", text: ANSWER }, { type: "done", listings: [] }));
    return route.fulfill({ json: {} });
  });
  return sent;
}
const count = (sent: Sent[], end: string) => sent.filter((s) => s.path.endsWith(end)).length;
const panel = (page: Page) => page.locator(".helper-panel");
const card = (page: Page) => page.locator(".review-card");
async function openFirstListing(page: Page) {
  await page.goto("./#explore");
  await page.locator(".home-card").first().locator("button.text-link").first().click();
  await expect(card(page).locator(".ai-box-points li").first()).toHaveText(POINTS[0]);
}
/** On a phone the panel is a full-width sheet over the page: close it before using the page again. */
async function backToPage(page: Page) {
  if ((await page.locator(".assistant-sidebar.is-sheet").count()) > 0) await panel(page).getByRole("button", { name: "Close NestQ helper" }).click();
}

test("listing page: a question typed from the points opens the sidebar on those points, not the full review", async ({ page }) => {
  const sent = await start(page);
  await openFirstListing(page);
  await card(page).getByLabel("Ask about this home").fill("Is heat included?");
  await card(page).getByLabel("Ask about this home").press("Enter");
  await expect(panel(page).getByText(ANSWER)).toBeVisible();
  // First message: the same points, as a list. Then the question, then the answer.
  const first = panel(page).locator(".helper-chat-log > *").first();
  await expect(first.locator(".helper-chat-points li")).toHaveText(POINTS);
  await expect(panel(page).locator(".helper-chat-you")).toHaveText(/Is heat included\?/);
  await expect(panel(page).getByText(FULL)).toHaveCount(0);
  // A listing's box sends no full review behind the points: the question goes with the listing's id.
  expect(count(sent, "/dig")).toBe(0);
  const chat = sent.find((s) => s.path.endsWith("/chat"))!.body;
  expect(chat.message).toBe("Is heat included?");
  expect(typeof (chat.page as { listingId?: unknown }).listingId).toBe("string");
  // A second question from the same box is the next line: no second copy of the points, no second dig.
  await backToPage(page);
  await card(page).getByLabel("Ask about this home").fill("Who pays for heat?");
  await card(page).getByLabel("Ask about this home").press("Enter");
  await expect(panel(page).locator(".helper-chat-you")).toHaveCount(2);
  await expect(panel(page).locator(".helper-chat-points")).toHaveCount(1);
  expect(count(sent, "/dig")).toBe(0);
  expect(count(sent, "/chat")).toBe(2);
  expect(sent.filter((s) => s.path.endsWith("/chat"))[1].body.conversationId).toBe(chat.conversationId);
});

test("listing page: Dig deeper shows the full review, and a question after it is the next line", async ({ page }) => {
  const sent = await start(page);
  await openFirstListing(page);
  await card(page).getByRole("button", { name: "Dig deeper" }).click();
  await expect(panel(page).locator(".helper-chat-answer").first()).toHaveText(FULL);
  await expect(panel(page).locator(".helper-chat-points")).toHaveCount(0);
  await backToPage(page);
  await card(page).getByLabel("Ask about this home").fill("Is heat included?");
  await card(page).getByLabel("Ask about this home").press("Enter");
  await expect(panel(page).getByText(ANSWER)).toBeVisible();
  await expect(panel(page).locator(".helper-chat-answer")).toHaveCount(2);
  await expect(panel(page).locator(".helper-chat-points")).toHaveCount(0);
  expect(count(sent, "/dig")).toBe(1);
});

test("Neighborhoods box: a typed question opens the sidebar on the box's points", async ({ page }) => {
  const sent = await start(page);
  await page.goto("./#neighborhoods");
  const box = page.locator("#area-title").locator("xpath=ancestor::article[1]");
  await box.scrollIntoViewIfNeeded();
  await expect(box.locator(".ai-box-points li").first()).toHaveText(POINTS[0]);
  await box.getByLabel(/^Ask/).fill("Is it noisy at night?");
  await box.getByLabel(/^Ask/).press("Enter");
  await expect(panel(page).getByText(ANSWER)).toBeVisible();
  await expect(panel(page).locator(".helper-chat-log > *").first().locator(".helper-chat-points li")).toHaveText(POINTS);
  await expect(panel(page).getByText(FULL)).toHaveCount(0);
  // The area is not in the chat's page context, so this box does store its full answer as background.
  const dig = sent.find((s) => s.path.endsWith("/dig"))!.body;
  expect(dig).toMatchObject({ kind: "area", area: "Fenway" });
  expect(sent.find((s) => s.path.endsWith("/chat"))!.body.conversationId).toBe(dig.conversationId);
});

test("roof card: the thread starts with the question, and Continue in sidebar opens on the points", async ({ page }, info) => {
  test.skip((page.viewportSize()?.width ?? 0) < 700, "the map upgrade is checked at desktop width");
  info.setTimeout(90_000);
  await start(page);
  await page.goto("/?map=next&tier=lite#neighborhoods");
  const stage = page.locator(".city-stage");
  await expect(stage).toHaveAttribute("data-ready", "true", { timeout: 40_000 });
  await page.getByRole("tab", { name: "Fenway" }).first().click();
  await expect(stage).toHaveAttribute("data-nx-area", "fenway", { timeout: 30_000 });
  await page.evaluate(() => (window as unknown as { __nestqMap: { openBuilding(id: string): void } }).__nestqMap.openBuilding("0504285000"));
  const roof = page.locator(".nx-roof-card");
  // Item 6: each violations figure names its source, so the two counts read as two records.
  await expect(roof.locator(".nx-card-summary")).toContainText("RentSmart");
  await expect(roof.locator(".nx-card-summary")).toContainText("City Inspectional Services cases");
  await roof.getByRole("button", { name: "AI review" }).first().click();
  await expect(roof.locator(".ai-box-points li").first()).toHaveText(POINTS[0]);
  await roof.getByLabel("Ask about this home").fill("Is heat included?");
  await roof.getByLabel("Ask about this home").press("Enter");
  const thread = roof.locator(".ai-box-thread");
  await expect(thread.getByText(ANSWER)).toBeVisible();
  // Inside the card the points are already on screen above: the thread is the question and the answer.
  await expect(thread.locator(".helper-chat-points")).toHaveCount(0);
  await expect(thread.getByText(FULL)).toHaveCount(0);
  await expect(thread.locator(".helper-chat-you, .helper-chat-answer")).toHaveCount(2);
  await roof.getByRole("button", { name: "Continue in sidebar" }).click();
  const first = panel(page).locator(".helper-chat-log > *").first();
  await expect(first.locator(".helper-chat-context")).toContainText("From the map");
  await expect(first.locator(".helper-chat-points li")).toHaveText(POINTS);
  await expect(panel(page).getByText(ANSWER)).toBeVisible();
  await expect(panel(page).getByText(FULL)).toHaveCount(0);
  // Dig deeper first, in a new conversation in the card: the full review is the first message.
  await roof.getByRole("button", { name: "Start a new one here" }).click();
  await roof.getByRole("button", { name: "Dig deeper" }).click();
  await expect(thread.locator(".helper-chat-answer").first()).toHaveText(FULL);
});

test("no survey: the general review, its question box and a gentle 'Make this about you' link; nothing is gated", async ({ page }) => {
  await start(page);
  await openFirstListing(page);
  await expect(card(page).getByRole("heading", { name: "About this home" })).toBeVisible();
  await expect(card(page).locator(".ai-box-source")).toHaveText("Powered by Claude");
  await expect(card(page).getByLabel("Ask about this home")).toBeVisible();
  await expect(card(page).getByRole("button", { name: "Dig deeper" })).toBeEnabled();
  await expect(card(page).locator(".ai-box-general")).toContainText("This is the general version.");
  // The tour box on the same page offers it too.
  const tour = page.locator("#tour-title").locator("xpath=ancestor::article[1]");
  await expect(tour.getByRole("button", { name: "Make this about you" })).toBeVisible();
  await card(page).getByRole("button", { name: "Make this about you" }).click();
  const dialog = page.getByRole("dialog", { name: "What NestQ thinks you want" });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole("button", { name: "Answer five questions" })).toBeVisible();
});

test("no survey: when the stored summary stands in, the source line says who wrote which part", async ({ page }) => {
  // The general box could not be written: the server sends the summary Claude wrote ahead of
  // time as the full text and no points, so the page shows its own points from the records.
  await start(page, { reviewBody: { source: "summary", text: FULL, points: null, model: "m", cached: true, reason: "budget", generatedAt: null, disclaimer: review.disclaimer, review } });
  await page.goto("./#explore");
  await page.locator(".home-card").first().locator("button.text-link").first().click();
  await expect(card(page).locator(".ai-box-source")).toHaveText("Points from NestQ's records · full review written by Claude");
  expect(await card(page).locator(".ai-box-points li").count()).toBeGreaterThanOrEqual(2);
});

test("AI off: no 'Make this about you' line, the old link stays, and nothing is sent", async ({ page }) => {
  const sent = await start(page, { ai: false });
  await page.goto("./#explore");
  await page.locator(".home-card").first().locator("button.text-link").first().click();
  await expect(card(page).locator(".ai-box-source")).toHaveText("From NestQ's records");
  await expect(page.locator(".ai-box-general")).toHaveCount(0);
  await expect(card(page).getByRole("button", { name: "See what NestQ thinks you want" })).toBeVisible();
  expect(sent).toEqual([]);
});
