import { test, expect, type Page, type Route } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

/**
 * @summary Web search in the Ask NestQ chat (brief 13 D, Ved's Dec 8 changes), at both widths.
 * Syntax: Playwright; the chat route is answered inside the test with the line-per-event reply
 *   the real route sends, including a "done" event with `web.sources` for an answer that searched.
 * Logic: the "Search the web" switch is on by default and sent as `web: true`; turning it off
 *   sends `web: false` and survives a reload; a web answer shows "Found on the web · site ·
 *   date" with the site linked (new tab, https only); an answer from NestQ's records shows no
 *   marker; the switch is a labelled 44 px switch with no axe violations.
 * Connection: src/components/HelperChat.tsx, src/data/chat.ts, backend/ai-chat.mjs.
 */
const ndjson = (...events: object[]) => ({ status: 200, contentType: "application/x-ndjson; charset=utf-8", body: events.map((e) => JSON.stringify(e)).join("\n") + "\n" });
const panel = (page: Page) => page.locator(".helper-panel");
async function openHelper(page: Page) {
  await page.addInitScript(() => {
    localStorage.setItem("nestq-ai-api", "on");
    localStorage.setItem("nestq-home-source", "listings");
  });
  await page.route("**/api/ai/events", (route) => route.fulfill({ json: {} }));
  await page.goto("./#explore");
  await page.getByRole("button", { name: "Open NestQ helper" }).click();
  await expect(panel(page)).toBeVisible();
}
async function ask(page: Page, question: string) {
  await page.getByLabel("Your question").fill(question);
  await panel(page).getByRole("button", { name: "Send" }).click();
}
const SOURCE = { url: "https://www.example.org/boston-broker-fees", title: "Boston broker fees explained", site: "example.org", date: "2026-12-06" };

test("web search: on by default, the answer is marked with the source and date, records-only answers are not", async ({ page }) => {
  const bodies: Record<string, unknown>[] = [];
  await page.route("**/api/ai/chat", (route: Route) => {
    const body = route.request().postDataJSON() as Record<string, unknown>;
    bodies.push(body);
    if (String(body.message).includes("broker"))
      return route.fulfill(ndjson({ type: "tool", name: "web_search" }, { type: "sentence", text: "According to example.org, a typical broker fee is about one month's rent." }, { type: "done", listings: [], web: { sources: [SOURCE, { url: "javascript:alert(1)", site: "bad", title: "", date: null }] } }));
    return route.fulfill(ndjson({ type: "sentence", text: "NestQ has 114 one-bedroom listings in Allston." }, { type: "done", listings: [] }));
  });
  await openHelper(page);
  const toggle = panel(page).getByRole("switch", { name: "Search the web when NestQ's records don't have it" });
  await expect(toggle).toHaveAttribute("aria-checked", "true");
  expect((await toggle.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  await ask(page, "What is a typical broker fee in Boston?");
  const marker = panel(page).locator(".helper-chat-web");
  await expect(marker).toHaveText("Found on the web · example.org (opens in a new tab) · Dec 6, 2026");
  const link = marker.getByRole("link", { name: /example\.org/ });
  await expect(link).toHaveAttribute("href", SOURCE.url);
  await expect(link).toHaveAttribute("target", "_blank");
  await expect(link).toHaveAttribute("rel", "noopener noreferrer");
  await expect(panel(page).getByText(/verified by the internet/i)).toHaveCount(0);
  expect(bodies[0].web).toBe(true);
  await ask(page, "What 1-bedrooms are in Allston?");
  await expect(panel(page).getByText("NestQ has 114 one-bedroom listings in Allston.")).toBeVisible();
  await expect(panel(page).locator(".helper-chat-web")).toHaveCount(1);
  const axe = await new AxeBuilder({ page }).include(".helper-panel").analyze();
  expect(axe.violations).toEqual([]);
});

test("web search: the visitor turns it off, it is sent as off, and it stays off after a reload", async ({ page }) => {
  const bodies: Record<string, unknown>[] = [];
  await page.route("**/api/ai/chat", (route: Route) => {
    bodies.push(route.request().postDataJSON() as Record<string, unknown>);
    return route.fulfill(ndjson({ type: "sentence", text: "NestQ does not have that." }, { type: "done", listings: [] }));
  });
  await openHelper(page);
  const toggle = panel(page).getByRole("switch", { name: /Search the web/ });
  await toggle.click();
  await expect(toggle).toHaveAttribute("aria-checked", "false");
  await ask(page, "What is a typical broker fee in Boston?");
  await expect(panel(page).getByText("NestQ does not have that.")).toBeVisible();
  expect(bodies[0].web).toBe(false);
  await page.reload();
  // The panel may reopen by itself after a reload; open it only if it is closed.
  const launcher = page.getByRole("button", { name: "Open NestQ helper" });
  if (!(await panel(page).isVisible()) && (await launcher.isVisible())) await launcher.click();
  await expect(panel(page).getByRole("switch", { name: /Search the web/ })).toHaveAttribute("aria-checked", "false");
});

test("web search: pages read but not cited are listed as 'Searched the web'", async ({ page }) => {
  await page.route("**/api/ai/chat", (route: Route) => route.fulfill(ndjson({ type: "tool", name: "web_search" }, { type: "sentence", text: "Listings for this building say heat is included." }, { type: "done", listings: [], web: { sources: [{ ...SOURCE, date: null, cited: false }] } })));
  await openHelper(page);
  await ask(page, "Is heat included at this building?");
  await expect(panel(page).locator(".helper-chat-web")).toHaveText("Searched the web · example.org (opens in a new tab) · no date given");
});
