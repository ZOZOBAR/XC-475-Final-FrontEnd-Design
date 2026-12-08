import { test, expect, type Page } from "@playwright/test";

/**
 * @summary Activity recording in the browser: page views, time on page, the exit page, the two
 *   switches, resending after a failed send, and that nothing typed is sent.
 * Syntax: Playwright. `page.route` answers POST /api/ai/activity inside the test and keeps each
 *   request body. `leave(page)` fires the browser's `pagehide` event, which is what closing a
 *   tab does, so the queue is sent without waiting ten seconds.
 * Logic: with both switches on, moving through three pages records page_view, page_leave and
 *   session_end in order, numbered 1, 2, 3 ..., with the session's context sent once. With the
 *   site switch off, or the server switch off, no request is made and nothing is kept in the
 *   tab's storage. A batch that fails is sent again after a reload. A "stop" from the server
 *   ends sending. Typing in the chat box never reaches the recorder. The persona in the
 *   browser is the same before and after: recording does not touch scoring.
 * Connection: src/data/track.ts; backend/activity.mjs (the same body shape is tested there).
 */
type Body = { visitorId: string; sessionId: string; session?: Record<string, unknown>; events: { seq: number; event: string; page: string; pageSeq: number; num?: number; extra?: Record<string, unknown> }[] };
const EVENT_KEYS = ["seq", "event", "at", "page", "pageSeq", "listingId", "area", "target", "value", "num", "extra", "searchText"];

async function start(page: Page, mode: "on" | "site-off" | "server-off", reply: (n: number) => { status?: number; json?: object } | "fail" = () => ({ json: { saved: 1, dropped: 0 } })) {
  const bodies: Body[] = [];
  const others: string[] = [];
  await page.addInitScript((m) => {
    localStorage.setItem("nestq-home-source", "listings");
    // Recording is off unless this per-browser switch (or VITE_ACTIVITY=on) says so (Dec 8).
    localStorage.setItem("nestq-activity", "on");
    if (m === "on") localStorage.setItem("nestq-ai-api", "on");
    if (m === "server-off") localStorage.setItem("nestq-ai-api", "server");
  }, mode);
  await page.route("**/api/ai/**", (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path.endsWith("/api/ai/status")) return route.fulfill({ json: { status: "ok", ai: { enabled: false } } });
    if (!path.endsWith("/api/ai/activity")) {
      others.push(path);
      return route.fulfill({ json: {} });
    }
    bodies.push(route.request().postDataJSON() as Body);
    const answer = reply(bodies.length);
    return answer === "fail" ? route.abort() : route.fulfill({ status: answer.status ?? 200, json: answer.json ?? {} });
  });
  await page.goto("./#explore");
  await expect(page.locator(".home-card").first()).toBeVisible();
  return { bodies, others };
}
const go = async (page: Page, hash: string) => {
  await page.evaluate((h) => (window.location.hash = h), hash);
  await expect(page).toHaveURL(new RegExp("#" + hash + "$"));
  await expect(page.locator("main h1").first()).toBeVisible();
};
const leave = (page: Page) => page.evaluate(() => window.dispatchEvent(new Event("pagehide")));
const stored = (page: Page) => page.evaluate(() => Object.keys(sessionStorage).filter((k) => k.startsWith("nestq.session") || k.startsWith("nestq.activity")));

test("both switches on: page views in order, time on page, the exit page, context once", async ({ page }) => {
  const { bodies, others } = await start(page, "on");
  const personaBefore = await page.evaluate(() => localStorage.getItem("nestq.persona.v1"));
  await page.waitForTimeout(1100);
  await go(page, "shortlist");
  await go(page, "compare");
  await leave(page);
  await expect.poll(() => bodies.length).toBeGreaterThanOrEqual(1);
  const events = bodies.flatMap((b) => b.events);
  expect(events.map((e) => e.event + ":" + e.page)).toEqual(["page_view:explore", "page_leave:explore", "page_view:shortlist", "page_leave:shortlist", "page_view:compare", "page_leave:compare", "session_end:compare"]);
  expect(events.map((e) => e.seq)).toEqual([1, 2, 3, 4, 5, 6, 7]);
  expect(events.filter((e) => e.event === "page_view").map((e) => e.pageSeq)).toEqual([1, 2, 3]);
  expect(events[2].extra).toEqual({ from: "explore" });
  expect(events[1].num).toBeGreaterThanOrEqual(1);
  // Only the documented fields travel, and the context is coarse.
  for (const e of events) expect(Object.keys(e).every((k) => EVENT_KEYS.includes(k))).toBe(true);
  expect(Object.keys(bodies[0]).sort()).toEqual(["events", "session", "sessionId", "visitorId"]);
  expect(Object.keys(bodies[0].session ?? {}).every((k) => ["id", "startedAt", "device", "screenW", "screenH", "viewportW", "viewportH", "browser", "referrerHost", "landingPage"].includes(k))).toBe(true);
  expect(String(bodies[0].session?.browser ?? "Chrome 1")).toMatch(/^[A-Za-z ]+ \d+$/);
  expect(bodies[0].session?.landingPage).toBe("explore");
  expect(bodies[0].visitorId).toBe(await page.evaluate(() => localStorage.getItem("nestq.visitor.v1")));
  // Recording is separate from scoring: the persona is untouched and no persona event was sent.
  expect(await page.evaluate(() => localStorage.getItem("nestq.persona.v1"))).toBe(personaBefore);
  expect(others.filter((p) => p.endsWith("/api/ai/events"))).toEqual([]);
  // The next batch in the same session does not repeat the context.
  await go(page, "explore");
  await leave(page);
  await expect.poll(() => bodies.length).toBeGreaterThanOrEqual(2);
  expect(bodies[bodies.length - 1].session).toBeUndefined();
  expect(bodies[bodies.length - 1].sessionId).toBe(bodies[0].sessionId);
});

for (const mode of ["site-off", "server-off"] as const) {
  test("nothing is recorded with the " + (mode === "site-off" ? "site" : "server") + " switch off", async ({ page }) => {
    const { bodies } = await start(page, mode);
    await go(page, "shortlist");
    await go(page, "compare");
    await leave(page);
    await page.waitForTimeout(1500);
    expect(bodies).toEqual([]);
    expect(await stored(page)).toEqual([]);
  });
}

test("a batch that did not arrive is sent again after a reload, with the same numbers", async ({ page }) => {
  const { bodies } = await start(page, "on", (n) => (n === 1 ? "fail" : { json: { saved: 1, dropped: 0 } }));
  await go(page, "shortlist");
  await leave(page);
  await expect.poll(() => bodies.length).toBe(1);
  const first = bodies[0].events.map((e) => e.seq);
  await page.reload();
  await expect(page.locator("main h1").first()).toBeVisible();
  await leave(page);
  await expect.poll(() => bodies.length).toBeGreaterThanOrEqual(2);
  const again = bodies[1].events.map((e) => e.seq);
  for (const seq of first) expect(again).toContain(seq);
  expect(bodies[1].sessionId).toBe(bodies[0].sessionId);
  expect(bodies[1].session).toBeDefined();
  expect(new Set(again).size).toBe(again.length);
});

test("the server's stop ends sending for this tab", async ({ page }) => {
  const { bodies } = await start(page, "on", () => ({ json: { saved: 0, dropped: 0, stop: "daily_ceiling" } }));
  await go(page, "shortlist");
  await leave(page);
  await expect.poll(() => bodies.length).toBe(1);
  await go(page, "compare");
  await go(page, "explore");
  await leave(page);
  await page.waitForTimeout(1500);
  expect(bodies.length).toBe(1);
});

test("what is typed in the chat box never reaches the recorder", async ({ page }) => {
  const { bodies } = await start(page, "on");
  await page.getByRole("button", { name: "Open NestQ helper" }).click();
  await page.getByLabel("Your question").fill("ZEBRAWORD my address is 12 Main St");
  await go(page, "shortlist");
  await leave(page);
  await expect.poll(() => bodies.length).toBeGreaterThanOrEqual(1);
  expect(JSON.stringify(bodies)).not.toContain("ZEBRAWORD");
  expect(JSON.stringify(bodies)).not.toContain("Main St");
});

/**
 * @summary Recording stays off on a normal build, even with both AI switches on (Ved, Dec 8).
 * Syntax: no `nestq-activity` switch; the AI API is on for this browser. Logic: browse two pages
 *   and leave; not one request may reach /api/ai/activity. Connection: src/main.tsx activityOn.
 */
test("without the activity switch nothing is recorded, even with AI on", async ({ page }) => {
  let calls = 0;
  await page.addInitScript(() => {
    localStorage.setItem("nestq-home-source", "listings");
    localStorage.setItem("nestq-ai-api", "on");
  });
  await page.route("**/api/ai/**", (route) => {
    if (new URL(route.request().url()).pathname.endsWith("/api/ai/activity")) calls++;
    return route.fulfill({ json: {} });
  });
  await page.goto("./#explore");
  await expect(page.locator(".home-card").first()).toBeVisible();
  await page.goto("./#neighborhoods");
  await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
  await page.waitForTimeout(1500);
  expect(calls).toBe(0);
  expect(await page.evaluate(() => sessionStorage.getItem("nestq.session.v1"))).toBeNull();
});
