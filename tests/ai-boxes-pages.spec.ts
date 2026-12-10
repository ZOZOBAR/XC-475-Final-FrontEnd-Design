import { test, expect, type Page } from "@playwright/test";

/**
 * @summary The tour, Compare and Neighborhoods boxes (brief 13 PR 3), at both widths.
 * Syntax: Playwright; every /api/ai/ request is answered inside the test (`boxes` decides what
 *   POST /api/ai/box returns) and recorded, so the test sees exactly what the browser sent.
 * Logic: each box shows rule-written points at once, then Claude's points with "Powered by
 *   Claude" when the server has them; the browser sends ids or an area name, the persona and
 *   guesses, never facts; the Neighborhoods box sits directly under "Is <Area> for you?" above
 *   the cards; "Dig deeper" opens Ask NestQ with the box's full answer and stores it through
 *   /api/ai/dig with the box's kind; no box shows a disclaimer; with AI off nothing is sent and
 *   the boxes keep the records' points with no question box.
 * Connection: src/components/PageAiBox.tsx, src/data/boxRules.ts, backend/ai-boxes.mjs.
 */
type Sent = { path: string; body: Record<string, unknown> };
async function start(page: Page, on: boolean, boxes: (kind: string) => object | null = () => null) {
  const sent: Sent[] = [];
  await page.addInitScript((ai) => {
    localStorage.setItem("nestq-home-source", "listings");
    if (ai) localStorage.setItem("nestq-ai-api", "on");
  }, on);
  await page.route("**/api/ai/**", (route) => {
    const path = new URL(route.request().url()).pathname;
    const body = (route.request().postDataJSON() ?? {}) as Record<string, unknown>;
    sent.push({ path, body });
    if (path.endsWith("/api/ai/box")) {
      const box = boxes(String(body.kind));
      return route.fulfill({ json: box ?? { source: "rules", points: null, text: null, reason: "ai_off" } });
    }
    if (path.endsWith("/api/ai/dig")) return route.fulfill({ json: { text: "The full answer, stored.", source: "summary" } });
    return route.fulfill({ json: {} });
  });
  return sent;
}
const claude = (points: string[]) => ({ source: "summary", points, text: "The full answer behind the points.", reason: null });

test("tour box: questions from the records at once, Claude's when ready, and only ids are sent", async ({ page }) => {
  const sent = await start(page, true, (kind) => (kind === "tour" ? claude(["Is heat included in the rent?", "What is the exact unit address?", "When can I see the unit?"]) : null));
  await page.goto("./#explore");
  await page.locator(".home-card").first().locator("button.text-link").first().click();
  const box = page.locator("#tour-title").locator("xpath=ancestor::article[1]");
  await expect(box.locator(".ai-box-points li")).toHaveCount(3);
  await expect(box.locator(".ai-box-points li").first()).toHaveText("Is heat included in the rent?");
  await expect(box.locator(".ai-box-source")).toHaveText("Powered by Claude");
  await expect(box.getByText(/It can be wrong|not advice|NestQ saves/)).toHaveCount(0);
  const req = sent.find((s) => s.path.endsWith("/api/ai/box"))!.body;
  expect(req.kind).toBe("tour");
  expect(typeof req.listingId).toBe("string");
  expect(Object.keys(req).sort()).toEqual(["guesses", "kind", "listingId", "persona", "visitorId"]);
});

test("Compare box: after the score graphs, the compared ids in order, rules when Claude has nothing", async ({ page }) => {
  const sent = await start(page, true);
  await page.goto("./#compare");
  const box = page.locator("#compare-title").locator("xpath=ancestor::article[1]");
  await expect(box).toBeVisible();
  await expect(box.locator(".ai-box-points li")).toHaveCount(3);
  await expect(box.locator(".ai-box-points li").first()).toContainText("Lowest asking rent");
  await expect(box.locator(".ai-box-source")).toHaveText("From NestQ's records");
  // It comes after "How each home scores" (drawn when a compared home has evidence), else after the table.
  const order = await page.evaluate(() => {
    const before = document.getElementById("compare-charts-title") ?? document.querySelector("main table")!;
    const title = document.getElementById("compare-title")!;
    return before.compareDocumentPosition(title) & Node.DOCUMENT_POSITION_FOLLOWING;
  });
  expect(order).toBeTruthy();
  await expect.poll(() => sent.some((s) => s.path.endsWith("/api/ai/box"))).toBe(true);
  const req = sent.find((s) => s.path.endsWith("/api/ai/box"))!.body;
  expect(req.kind).toBe("compare");
  expect((req.listingIds as string[]).length).toBeGreaterThanOrEqual(2);
});

test("Neighborhoods box: directly under the heading, above the cards; Dig deeper continues in Ask NestQ", async ({ page }) => {
  const sent = await start(page, true, (kind) => (kind === "area" ? claude(["Fenway is mostly renters", "Close to the T", "116 homes, $1,650 to $7,601"]) : null));
  await page.goto("./#neighborhoods");
  const box = page.locator("#area-title").locator("xpath=ancestor::article[1]");
  await box.scrollIntoViewIfNeeded();
  await expect(box.locator(".ai-box-source")).toHaveText("Powered by Claude");
  const layout = await page.evaluate(() => {
    const h2 = [...document.querySelectorAll("h2")].find((h) => /for you\?$/.test(h.textContent ?? ""))!;
    const boxEl = document.getElementById("area-title")!.closest("article")!;
    const cards = document.querySelector(".fit-row-v4")!;
    const b = boxEl.getBoundingClientRect();
    const c = cards.getBoundingClientRect();
    return { afterHeading: h2.getBoundingClientRect().bottom <= b.top, aboveCards: b.bottom <= c.top, sameWidth: Math.abs(b.width - c.width) <= 2 };
  });
  expect(layout).toEqual({ afterHeading: true, aboveCards: true, sameWidth: true });
  const req = sent.find((s) => s.path.endsWith("/api/ai/box"))!.body;
  expect(req).toMatchObject({ kind: "area", area: "Fenway" });
  await box.getByRole("button", { name: "Dig deeper" }).click();
  const panel = page.locator(".helper-panel");
  await expect(panel.getByText("The full answer, stored.")).toBeVisible();
  const dig = sent.find((s) => s.path.endsWith("/api/ai/dig"))!.body;
  expect(dig).toMatchObject({ kind: "area", area: "Fenway" });
});

test("AI off: the boxes keep the records' points, draw no question box and send nothing", async ({ page }) => {
  const sent = await start(page, false);
  await page.goto("./#neighborhoods");
  const area = page.locator("#area-title").locator("xpath=ancestor::article[1]");
  await expect(area.locator(".ai-box-points li").last()).toContainText(/homes? .*here|No homes/);
  await expect(area.locator(".ai-box-source")).toHaveText("From NestQ's records");
  await expect(area.locator(".ai-box-ask")).toHaveCount(0);
  await page.goto("./#compare");
  await expect(page.locator("#compare-title")).toBeVisible();
  await page.goto("./#explore");
  await page.locator(".home-card").first().locator("button.text-link").first().click();
  await expect(page.locator("#tour-title")).toBeVisible();
  await page.waitForTimeout(500);
  expect(sent.filter((s) => s.path.endsWith("/api/ai/box"))).toEqual([]);
});

/**
 * @summary A personal box refused with "wait" is asked for again, not left on the records' points.
 * Syntax: `page.clock.install()` takes over the page's timers; `runFor(ms)` moves time forward.
 * Logic (Dec 8 walk-through): the server writes one personal box of a kind per visitor every
 *   10 seconds, so a second Neighborhoods tab opened right away is refused with "wait". The box
 *   keeps the records' points, asks again after about 10.5 seconds, and shows Claude's (behind
 *   "Show the new version" if the visitor has been reading the points for over 3 seconds).
 * Connection: WAIT_MS and WAIT_TRIES in src/components/PageAiBox.tsx; CAPS.minGapSeconds.
 */
test("Neighborhoods box: refused with 'wait', it asks again after the gap and shows Claude's points", async ({ page }) => {
  await page.clock.install();
  let asked = 0;
  await start(page, true, (kind) => {
    if (kind !== "area") return null;
    asked++;
    return asked === 1 ? { source: "rules", points: null, text: null, reason: "wait" } : claude(["Fenway is mostly renters", "Close to the T", "116 homes, $1,650 to $7,601"]);
  });
  await page.goto("./#neighborhoods");
  const box = page.locator("#area-title").locator("xpath=ancestor::article[1]");
  await expect(box.locator(".ai-box-source")).toHaveText("From NestQ's records");
  await expect.poll(() => asked).toBe(1);
  await page.clock.runFor(11000);
  await expect.poll(() => asked).toBe(2);
  // A visitor who has been reading the points for over 3 seconds gets them behind a button
  // instead of a swap under their eyes (the box's reading rule); either way Claude's are shown.
  const newer = box.getByRole("button", { name: "Show the new version" });
  if (await newer.isVisible()) await newer.click();
  await expect(box.locator(".ai-box-source")).toHaveText("Powered by Claude");
});
