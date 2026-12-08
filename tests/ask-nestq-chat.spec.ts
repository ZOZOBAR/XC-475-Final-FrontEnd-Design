import { test, expect, type Page, type Route } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

/**
 * @summary The Ask NestQ chat in the helper panel (brief 12, part D), at both widths.
 * Syntax: Playwright. `page.route(...)` on the chat address answers the chat request inside the
 *   test, so no model and no server are needed. `ndjson(...)` builds the line-per-event reply
 *   the real route sends. The per-browser switch `nestq-ai-api` turns the AI API on.
 * Logic: with the API off the panel is the scripted preview it always was. With it on: a
 *   labelled question box; only ids, the persona and the question are sent; sentences appear;
 *   an answer that failed a check is taken back; "unavailable" shows the written answers; the
 *   conversation survives closing the panel; controls are big enough to tap.
 * Connection: src/AiHelper.tsx, src/components/HelperChat.tsx, src/data/chat.ts, src/data/aiApi.ts.
 */
const ndjson = (...events: object[]) => ({ status: 200, contentType: "application/x-ndjson; charset=utf-8", body: events.map((e) => JSON.stringify(e)).join("\n") + "\n" });
const panel = (page: Page) => page.locator(".helper-panel");
const box = (page: Page) => page.getByLabel("Your question");
async function openHelper(page: Page, on = true) {
  if (on) await page.addInitScript(() => localStorage.setItem("nestq-ai-api", "on"));
  await page.addInitScript(() => localStorage.setItem("nestq-home-source", "listings"));
  await page.route("**/api/ai/events", (route) => route.fulfill({ json: {} }));
  await page.goto("./#explore");
  await page.getByRole("button", { name: "Open NestQ helper" }).click();
  await expect(panel(page)).toBeVisible();
}

test("API off: the scripted preview is unchanged and nothing is sent", async ({ page }) => {
  let calls = 0;
  await page.route("**/api/ai/**", (route) => {
    calls++;
    return route.fulfill({ json: {} });
  });
  await openHelper(page, false);
  await expect(panel(page).getByText("Scripted preview, not live AI")).toBeVisible();
  await expect(panel(page).locator("textarea")).toHaveCount(0);
  await panel(page).getByRole("button", { name: "What should I ask the landlord?" }).click();
  await expect(panel(page).locator(".helper-answer")).toContainText("Ask who handles repairs at night");
  expect(calls).toBe(0);
});

test("API on: a labelled box, a checked answer in sentences, and only ids and the question sent", async ({ page }) => {
  const bodies: Record<string, unknown>[] = [];
  await page.route("**/api/ai/chat", (route: Route) => {
    bodies.push(route.request().postDataJSON());
    return route.fulfill(
      ndjson(
        { type: "tool", name: "search_listings" },
        { type: "sentence", text: "NestQ has 114 one-bedroom listings in Allston." },
        { type: "sentence", text: "Whether any is still available is unknown." },
        { type: "done", listings: [{ id: "mapc-test", area: "Allston", rent: 2350, beds: 1, address: "90 Gardner St" }] },
      ),
    );
  });
  await openHelper(page);
  // Dec 8 (Ved): no source line or notice; the panel opens straight into the conversation.
  await expect(panel(page).getByText(/Written by AI|not advice|NestQ saves/)).toHaveCount(0);
  await expect(panel(page).getByText("Scripted preview")).toHaveCount(0);
  await expect(box(page)).toBeVisible();
  await expect(panel(page).getByText("0 / 500")).toBeVisible();

  // An empty send explains itself; the button is never disabled.
  const send = panel(page).getByRole("button", { name: "Send" });
  await expect(send).toBeEnabled();
  await send.click();
  await expect(panel(page).getByRole("alert")).toHaveText("Type a question first.");
  expect(bodies.length).toBe(0);
  await box(page).fill("What 1-bedrooms are in Allston?");
  await expect(panel(page).getByRole("alert")).toHaveCount(0);
  await expect(panel(page).getByText("31 / 500")).toBeVisible();
  await box(page).press("Enter");

  await expect(panel(page).locator(".helper-chat-you")).toContainText("What 1-bedrooms are in Allston?");
  await expect(panel(page).locator(".helper-chat-answer p").first()).toHaveText("NestQ has 114 one-bedroom listings in Allston. Whether any is still available is unknown.");
  await expect(panel(page).getByRole("button", { name: "90 Gardner St · 1 bed · $2,350" })).toBeVisible();
  await expect(box(page)).toHaveValue("");

  // Only ids, the persona and the question: no facts, no history, no event log, no paragraph.
  expect(Object.keys(bodies[0]).sort()).toEqual(["conversationId", "guesses", "message", "page", "persona", "shortlist", "visitorId", "web"]);
  expect(bodies[0].message).toBe("What 1-bedrooms are in Allston?");
  expect(bodies[0].page).toEqual({ screen: "explore" });
  const persona = bodies[0].persona as Record<string, unknown>;
  expect(Object.keys(persona)).not.toContain("events");
  expect(Object.keys(persona)).not.toContain("paragraph");

  // The conversation survives closing and reopening the panel; "New chat" starts again.
  await page.getByRole("button", { name: "Close NestQ helper" }).click();
  await expect(panel(page)).toHaveCount(0);
  await page.getByRole("button", { name: "Open NestQ helper" }).click();
  await expect(panel(page).locator(".helper-chat-answer")).toHaveCount(1);
  await box(page).fill("And Brighton?");
  await send.click();
  await expect(panel(page).locator(".helper-chat-answer")).toHaveCount(2);
  expect(bodies[1].conversationId).toBe(bodies[0].conversationId);
  await panel(page).getByRole("button", { name: "New chat" }).click();
  await expect(panel(page).locator(".helper-chat-answer")).toHaveCount(0);
  await box(page).fill("Start again");
  await send.click();
  await expect(panel(page).locator(".helper-chat-answer")).toHaveCount(1);
  expect(bodies[2].conversationId).not.toBe(bodies[0].conversationId);

  // Layout: nothing overflows sideways, every control can be tapped, no serious a11y finding.
  const sizes = await panel(page).evaluate((el) => ({
    small: [...el.querySelectorAll("button, textarea")].filter((b) => (b as HTMLElement).offsetHeight < 44).map((b) => (b.textContent || b.getAttribute("aria-label")) + ":" + (b as HTMLElement).offsetHeight),
    over: document.documentElement.scrollWidth > window.innerWidth,
    inView: el.getBoundingClientRect().top >= 0 && el.getBoundingClientRect().right <= window.innerWidth,
  }));
  expect(sizes.over).toBe(false);
  expect(sizes.inView).toBe(true);
  expect(sizes.small).toEqual([]);
  const axe = await new AxeBuilder({ page }).include(".helper-panel").analyze();
  expect(axe.violations.filter((v) => v.impact === "serious" || v.impact === "critical").map((v) => v.id)).toEqual([]);
});

test("an answer that failed a check is taken back, and the visitor is told why", async ({ page }) => {
  await page.route("**/api/ai/chat", (route) => route.fulfill(ndjson({ type: "sentence", text: "The lowest rent is listed here." }, { type: "discard", reason: "check_failed" })));
  await openHelper(page);
  await box(page).fill("What is the cheapest home?");
  await box(page).press("Enter");
  const answer = panel(page).locator(".helper-chat-answer");
  await expect(answer).toHaveClass(/is-removed/);
  await expect(answer).toContainText("NestQ couldn't confirm every fact in that answer, so it isn't shown. Try asking about one home or one area.");
  await expect(panel(page).getByText("The lowest rent is listed here.")).toHaveCount(0);
  await expect(panel(page).getByRole("button", { name: "Send" })).toBeEnabled();
});

test("chat unavailable: off, over the limit or unreachable shows a clear note and the written answers", async ({ page }) => {
  let mode: "off" | "cap" | "down" = "off";
  await page.route("**/api/ai/chat", (route) => {
    if (mode === "down") return route.abort();
    return route.fulfill({ json: { source: "unavailable", reason: mode === "off" ? "ai_off" : "visitor_cap" } });
  });
  await openHelper(page);
  await box(page).fill("Is Fenway quiet?");
  await box(page).press("Enter");
  await expect(panel(page).getByText("Chat isn't available right now. You can still read the written answers below.")).toBeVisible();
  await expect(panel(page).locator(".helper-chat-answer")).toHaveCount(0);
  await panel(page).getByRole("button", { name: "Which area is quieter?" }).click();
  await expect(panel(page).locator(".helper-answer")).toContainText("How it feels");

  mode = "cap";
  await box(page).fill("Is Fenway quiet?");
  await box(page).press("Enter");
  await expect(panel(page).getByText("You've reached today's limit of 80 questions. Chat will be back tomorrow.")).toBeVisible();

  mode = "down";
  await box(page).fill("Is Fenway quiet?");
  await box(page).press("Enter");
  await expect(panel(page).getByText("Chat isn't available right now. You can still read the written answers below.")).toBeVisible();
  // The page behind is still there and usable.
  await expect(page.locator(".home-card").first()).toBeVisible();
});

/**
 * @summary The panel stays open, with the conversation, when the visitor moves to another page.
 * Syntax: `page.evaluate` sets location.hash, which is how every nav link changes the page.
 * Logic: ask a question, move from Explore to the shortlist and to Compare: the panel is still
 *   open and the question and answer are still in it. Closing is the visitor's choice (the dot).
 * Connection: src/AiHelper.tsx no longer listens for hashchange (Dec 7).
 */
test("the chat panel stays open, with the conversation, across pages", async ({ page }) => {
  await page.route("**/api/ai/chat", (route) => route.fulfill(ndjson({ type: "sentence", text: "Allston has 114 one-bedroom listings." }, { type: "done", listings: [] })));
  await openHelper(page);
  await box(page).fill("How many one-beds in Allston?");
  await box(page).press("Enter");
  await expect(panel(page).locator(".helper-chat-answer")).toContainText("Allston has 114 one-bedroom listings.");
  for (const hash of ["shortlist", "compare", "explore"]) {
    await page.evaluate((h) => (window.location.hash = h), hash);
    await expect(page).toHaveURL(new RegExp("#" + hash + "$"));
    await expect(page.locator("main h1").first()).toBeVisible();
    await expect(panel(page)).toBeVisible();
    await expect(panel(page).locator(".helper-chat-you")).toContainText("How many one-beds in Allston?");
    await expect(panel(page).locator(".helper-chat-answer")).toContainText("Allston has 114 one-bedroom listings.");
  }
  await page.getByRole("button", { name: "Close NestQ helper" }).click();
  await expect(panel(page)).toHaveCount(0);
});
