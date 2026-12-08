import { test, expect, type Page, type Route } from "@playwright/test";
/**
 * Security and resilience suite (prompts/05-security-hardening.md, Step 3).
 * Syntax: `watch(page)` attaches listeners and returns the list of problems it saw;
 *   `page.route` answers or blocks a host; `addInitScript` runs before any page script, so it
 *   can pre-load browser storage and count CSP violations; both Playwright projects (1440 and
 *   390 wide) run every test here.
 * Logic: 1) every screen is visited three ways (normal, hosted API blocked, live feeds
 *   blocked) and the test fails on any console error, page error, CSP violation or failed
 *   first-party request; 2) the CSP meta tag exists, is strict, and is enforced; 3) hostile text
 *   in every free-text box, URL parameter, hash and stored value leaves the page up and runs
 *   nothing; 4) junk from the API, the live feeds and data-driven links is contained; 5) the
 *   two error boundaries show their fallback instead of a white page.
 * Dec 6 (brief 11): the suite now drives Siyu's v4 pages (src/pages/*). The rules under test are
 *   unchanged; only the way each screen is reached changed (v4 has no preferences dialog, no
 *   "Connected neighborhood evidence" panel and no lazily loaded screen).
 * Connection: guards docs/security-review.md F1–F12 and L1–L2. The code under test is
 *   index.html (CSP), src/data/api.ts, src/data/safe.ts, src/live/*.ts and
 *   src/components/ErrorBoundary.tsx. The same checks run against the published site with
 *   `DEMO_BASE_URL=<url> npx playwright test tests/security.spec.ts -g "console-clean: normal"`.
 */
const screens = ["landing", "explore", "property", "compare", "decision", "shortlist", "landlords", "neighborhoods"] as const;
const mapScreens = ["explore", "property", "neighborhoods"];
const feedHosts = /^https:\/\/(api\.weather\.gov|api\.open-meteo\.com|api-v3\.mbta\.com|gbfs\.lyft\.com)\//;
// Third-party map tiles are real network calls in this suite (as in the other map specs). A tile
// host hiccup is not our error, so the browser's own "Failed to load resource" line for these
// hosts is tolerated; anything the app itself logs is not.
const tileHosts = /^https:\/\/(tiles\.openfreemap\.org|tile\.openstreetmap\.org)\//;
const json = (body: unknown) => ({ status: 200, contentType: "application/json", body: JSON.stringify(body) });

/**
 * @summary Records everything that should never happen on a healthy page.
 * Syntax: `allow` is a list of URL patterns the test blocked on purpose; `page.on(...)` adds a
 *   listener per event type; the init script stores CSP violations on `window` for cspCount().
 * Logic: a console error counts unless it is the browser's network-failure line for an allowed
 *   URL; every uncaught exception counts; a first-party request that fails (not merely
 *   cancelled) or answers 400+ counts unless allowed; every dialog counts, because nothing in
 *   the app opens one, so a dialog means injected script ran.
 * Connection: every test below asserts `expect(problems).toEqual([])` or inspects the list.
 */
async function watch(page: Page, allow: RegExp[] = []) {
  const problems: string[] = [];
  const origin = new URL(test.info().project.use.baseURL ?? "http://127.0.0.1:4186/").origin;
  const allowed = (url: string) => allow.some((pattern) => pattern.test(url)) || tileHosts.test(url);
  await page.addInitScript(() => {
    const store = window as unknown as { nestqCsp: string[] };
    store.nestqCsp = [];
    document.addEventListener("securitypolicyviolation", (e) => store.nestqCsp.push(e.violatedDirective + " " + e.blockedURI));
  });
  page.on("console", (message) => {
    if (message.type() !== "error") return;
    const url = message.location().url;
    if (message.text().startsWith("Failed to load resource") && allowed(url)) return;
    problems.push("console error: " + message.text().slice(0, 300) + (url ? " @ " + url.slice(0, 160) : ""));
  });
  page.on("pageerror", (error) => problems.push("page error: " + error.message));
  page.on("dialog", (dialog) => {
    problems.push("dialog opened: " + dialog.message());
    void dialog.dismiss();
  });
  page.on("requestfailed", (request) => {
    const failure = request.failure()?.errorText ?? "";
    if (request.url().startsWith(origin) && !failure.includes("ERR_ABORTED") && !allowed(request.url()))
      problems.push("first-party request failed: " + request.url() + " " + failure);
  });
  page.on("response", (response) => {
    if (response.url().startsWith(origin) && response.status() >= 400 && !allowed(response.url()))
      problems.push("first-party HTTP " + response.status() + ": " + response.url());
  });
  return problems;
}
const cspViolations = (page: Page) => page.evaluate(() => (window as unknown as { nestqCsp?: string[] }).nestqCsp ?? []);
const injected = (page: Page) => page.evaluate(() => Object.hasOwn(window, "nestqInjected"));

/**
 * @summary Fixture answers for the four live-feed hosts, healthy or junk.
 * Syntax: one `page.route` per host; `mode` picks the body. The init script turns live feeds on
 *   (the suite default is off) and clears the cached weather so each test starts clean.
 * Logic: "ok" mirrors the real feeds' shapes with one train, one dock and clear weather.
 *   "junk" answers 200 with valid JSON that is wrong in every way a feed can be wrong: a
 *   timestamp that is not a date, strings where numbers belong, script tags in text, an object
 *   where a list belongs, and a `javascript:` licence link.
 * Connection: src/live/weather.ts, mbta.ts, bluebikes.ts and their shape checks.
 */
async function mockFeeds(page: Page, mode: "ok" | "junk") {
  await page.addInitScript(() => {
    localStorage.setItem("nestq-live", "on");
    localStorage.removeItem("nestq-live-weather");
  });
  const xss = '<img src=x onerror="window.nestqInjected=true">';
  await page.route(feedHosts, (route: Route) => {
    const url = route.request().url();
    if (mode === "junk") {
      if (url.includes("weather.gov")) return route.fulfill(json({ features: [{ properties: { timestamp: "not-a-date", textDescription: 42, temperature: { value: "hot" }, visibility: xss } }, "junk", null] }));
      // Dec 7: the rain tile's hourly request gets junk too; the card must show "—", not break.
      if (url.includes("open-meteo") && url.includes("precipitation")) return route.fulfill(json({ hourly: { time: [xss], precipitation: ["lots"], precipitation_probability: [{}] } }));
      if (url.includes("open-meteo")) return route.fulfill(json({ current: { time: xss, temperature_2m: "warm", weather_code: {} } }));
      if (url.includes("/vehicles")) return route.fulfill(json({ data: [{ id: 7, attributes: { latitude: "42", longitude: null } }, { id: "v", attributes: { latitude: 9999, longitude: -71 } }, "junk", null] }));
      if (url.includes("mbta.com")) return route.fulfill(json({ data: { not: "a list" } }));
      if (url.includes("system_information")) return route.fulfill(json({ data: { license_url: "javascript:window.nestqInjected=true" } }));
      return route.fulfill(json({ last_updated: "yesterday", data: { stations: xss } }));
    }
    if (url.includes("weather.gov"))
      return route.fulfill(json({ features: [{ properties: { timestamp: "2026-11-16T19:20:00+00:00", textDescription: "Clear", temperature: { value: 6 }, windGust: { value: null }, visibility: { value: 16000 } } }] }));
    // Dec 7: the rain tile always asks Open-Meteo for this hour; the weather fallback stays unused.
    if (url.includes("open-meteo") && url.includes("precipitation")) return route.fulfill(json({ hourly: { time: ["2026-11-16T19:00"], precipitation: [0], precipitation_probability: [10] } }));
    if (url.includes("open-meteo")) return route.fulfill({ status: 503, body: "down" });
    if (url.includes("/vehicles")) return route.fulfill(json({ data: [{ id: "G-1", attributes: { latitude: 42.349, longitude: -71.1, bearing: 90, updated_at: null }, relationships: { route: { data: { id: "Green-B" } } } }] }));
    if (url.includes("/predictions"))
      return route.fulfill(json({ data: [{ id: "p1", attributes: { arrival_time: new Date(Date.now() + 4 * 60000).toISOString(), departure_time: null, direction_id: 0 }, relationships: { route: { data: { id: "Green-B" } } } }] }));
    if (url.includes("mbta.com")) return route.fulfill(json({ data: [] }));
    if (url.includes("station_information")) return route.fulfill(json({ data: { stations: [{ station_id: "s1", name: "Test Dock at Kenmore", lon: -71.0953, lat: 42.3487, capacity: 15 }] } }));
    if (url.includes("station_status")) return route.fulfill(json({ last_updated: 1794254288, data: { stations: [{ station_id: "s1", num_bikes_available: 7, num_docks_available: 8, is_installed: 1, is_renting: 1 }] } }));
    return route.fulfill(json({ data: { name: "Bike share" } }));
  });
}
/** Uses the real default home source (dated listing snapshot) instead of the suite's sample pin. */
const useListings = (page: Page) => page.addInitScript(() => localStorage.removeItem("nestq-home-source"));

/**
 * @summary Opens every screen in turn and waits until it has really rendered.
 * Syntax: the first `goto` loads the document; later ones only change the #hash, as a visitor's
 *   clicks do; `expect(...).toBeVisible()` waits. `each` runs extra checks per screen.
 * Logic: a screen counts as rendered when its <h1> is visible and, on the three map screens,
 *   the map canvas or the flat map is on the page; then a short pause lets late requests land.
 * Connection: the three console-clean tests and the storage-abuse test.
 */
async function visitAll(page: Page, query = "", each?: (screen: string) => Promise<void>) {
  for (const screen of screens) {
    await page.goto("./" + query + "#" + screen);
    await expect(page.locator("main h1").first()).toBeVisible();
    await expect(page.locator(".app-error")).toHaveCount(0);
    if (mapScreens.includes(screen)) {
      const map = page.getByRole("region", { name: "Real Boston neighborhood map" });
      await expect(map.locator("canvas, .leaflet-container").first()).toBeVisible({ timeout: 20000 });
    }
    await page.waitForTimeout(1200);
    if (each) await each(screen);
  }
}
/** Every new-tab link must cut the opener and the referrer, and no link may use a script scheme. */
async function expectSafeLinks(page: Page, where: string) {
  const bad = await page.locator("a").evaluateAll((anchors) =>
    anchors
      .map((a) => ({ href: a.getAttribute("href") ?? "", target: a.getAttribute("target"), rel: (a.getAttribute("rel") ?? "").split(/\s+/) }))
      .filter((a) => /^\s*(javascript|data|vbscript):/i.test(a.href) || (a.target === "_blank" && !(a.rel.includes("noopener") && a.rel.includes("noreferrer"))))
      .map((a) => a.href + " rel=" + a.rel.join(" ")),
  );
  expect(bad, "unsafe links on " + where).toEqual([]);
}

/**
 * @summary On Neighborhoods, the map still has its dated records when the hosted API cannot answer.
 * Syntax: a regular expression with `[1-9]` requires a count above zero. Logic: the bundled
 *   snapshot runs the same route() code, so the Fenway map shows its recorded-address picker and
 *   source links, and no alert. Connection: src/data/api.ts apiGet() → src/data/localApi.ts;
 *   the picker is in src/components/CityMap.tsx.
 */
async function expectSnapshotAnswered(page: Page) {
  const map = page.getByRole("region", { name: "Real Boston neighborhood map" });
  await expect(map.locator(".record-select-label")).toContainText(/Recorded addresses in this map view \([1-9]/, { timeout: 20000 });
  await expect(map.locator(".map-source-links a").first()).toBeAttached();
  await expect(map.getByRole("alert")).toHaveCount(0);
}

test.describe("console-clean on every screen", () => {
  test.beforeEach(() => test.setTimeout(test.info().timeout * 4));

  test("console-clean: normal (API up, live feeds answering)", async ({ page }) => {
    // Against a published URL the real feeds are used; locally and in CI they are fixtures.
    if (!process.env.DEMO_BASE_URL) await mockFeeds(page, "ok");
    else await page.addInitScript(() => localStorage.setItem("nestq-live", "on"));
    await useListings(page);
    const problems = await watch(page);
    await visitAll(page, "", (screen) => expectSafeLinks(page, screen));
    expect(await cspViolations(page), "CSP violations").toEqual([]);
    expect(problems).toEqual([]);
  });

  test("console-clean: hosted API blocked, the bundled snapshot answers", async ({ page }) => {
    await useListings(page);
    await page.route("**/api/**", (route) => route.abort("blockedbyclient"));
    const problems = await watch(page, [/\/api\//]);
    await visitAll(page, "", async (screen) => {
      if (screen !== "neighborhoods") return;
      // Same records as with the API up: the map lists recorded addresses, with no alert.
      await expectSnapshotAnswered(page);
    });
    expect(await cspViolations(page), "CSP violations").toEqual([]);
    expect(problems).toEqual([]);
  });

  test("console-clean: live feeds blocked, each item says Data unavailable", async ({ page }) => {
    await page.addInitScript(() => {
      localStorage.setItem("nestq-live", "on");
      localStorage.removeItem("nestq-live-weather");
    });
    await page.route(feedHosts, (route) => route.abort("blockedbyclient"));
    const problems = await watch(page, [feedHosts]);
    await visitAll(page, "?map=v2", async (screen) => {
      if (screen !== "neighborhoods") return;
      const map = page.getByRole("region", { name: "Real Boston neighborhood map" });
      // v4 keeps the map's live strip in the page but does not show it (the "right now" cards
      // replaced it), so its text is read without scrolling to it.
      for (const feed of ["weather", "arrivals", "bikes"])
        await expect(map.locator(`[data-feed="${feed}"]`)).toContainText("Data unavailable", { timeout: 30000 });
      // The layers are hidden, not drawn from stale or invented data; the sun line is computed.
      await expect(map.locator(".city-stage")).toHaveAttribute("data-vehicles", "0");
      await expect(map.locator(".city-stage")).toHaveAttribute("data-weather", "clear");
      await expect(map.locator('[data-feed="sun"]')).toContainText(/rise \d\d:\d\d · set \d\d:\d\d/);
      // The visible v4 cards say the same thing: no train, weather or bike number is made up.
      const now = page.getByRole("region", { name: "Fenway right now" });
      // (Siyu's cards word a failed feed "Not available right now."; listed for her in the PR,
      // since it is not one of the five shared status phrases.)
      for (const item of ["Trains", "Weather", "Bikes"])
        await expect(now.locator("li, .rn-row", { hasText: item }).first()).toContainText("Not available right now.", { timeout: 30000 });
      await expect(now).not.toContainText(/NaN|undefined/);
    });
    expect(await cspViolations(page), "CSP violations").toEqual([]);
    expect(problems).toEqual([]);
  });
});

test("the CSP meta tag is present, strict and enforced", async ({ page }) => {
  const problems = await watch(page);
  await page.goto("./#landing");
  await expect(page.locator("main h1").first()).toBeVisible();
  const csp = await page.locator('meta[http-equiv="Content-Security-Policy"]').getAttribute("content");
  expect(csp, "CSP meta tag").toBeTruthy();
  const directives = Object.fromEntries(
    csp!
      .split(";")
      .map((d) => d.trim().split(/\s+/))
      .filter((d) => d[0])
      .map(([name, ...values]) => [name, values]),
  );
  // Only our own scripts and styles: no inline, no eval, no wildcard, no CDN.
  expect(directives["script-src"]).toEqual(["'self'"]);
  expect(directives["style-src"]).toEqual(["'self'"]);
  expect(directives["default-src"]).toEqual(["'self'"]);
  expect(directives["object-src"]).toEqual(["'none'"]);
  expect(directives["base-uri"]).toEqual(["'self'"]);
  expect(directives["worker-src"]).toEqual(["'self'", "blob:"]);
  expect(directives["img-src"]).toEqual(expect.arrayContaining(["'self'", "data:", "blob:"]));
  expect(csp).not.toMatch(/unsafe-eval|unsafe-inline|\*/);
  // The hosts are the ones the code calls (src/live/*.ts, src/components/cityStyle.ts).
  for (const host of ["https://tiles.openfreemap.org", "https://api.weather.gov", "https://api-v3.mbta.com", "https://gbfs.lyft.com"])
    expect(directives["connect-src"]).toContain(host);
  expect(await page.locator('meta[name="referrer"]').getAttribute("content")).toBe("strict-origin");
  expect(await cspViolations(page)).toEqual([]);
  expect(problems).toEqual([]);

  // Enforcement: an injected inline script, eval and a fetch to an unlisted host are all refused.
  const outcome = await page.evaluate(async () => {
    const script = document.createElement("script");
    script.textContent = "window.nestqInjected = true";
    document.head.append(script);
    // Run from a timer, not directly: Playwright's own evaluate call is exempt from the eval
    // rule, a page task started by setTimeout is not.
    const evalRan = await new Promise<boolean>((resolve) =>
      setTimeout(() => {
        try {
          resolve(new Function("return true")() as boolean);
        } catch {
          resolve(false);
        }
      }, 0),
    );
    const fetched = await fetch("https://example.com/")
      .then(() => true)
      .catch(() => false);
    return { inline: Object.hasOwn(window, "nestqInjected"), evalRan, fetched };
  });
  expect(outcome).toEqual({ inline: false, evalRan: false, fetched: false });
  const violations = await cspViolations(page);
  expect(violations.some((v) => v.startsWith("script-src"))).toBe(true);
  expect(violations.some((v) => v.startsWith("connect-src"))).toBe(true);
});

const payloads = [
  "<script>window.nestqInjected=true</script>",
  '"><img src=x onerror="window.nestqInjected=true">',
  "javascript:window.nestqInjected=true",
  "A".repeat(5000),
  "😀🏠👨‍👩‍👧‍👦 ñ é 北京 مرحبا",
  "\u202E\u200B\uFFFF ' \" \\ ` ${7*7} {{7*7}} %00 %E0%A4%A ../../etc/passwd",
  "'; DROP TABLE homes;--",
];

test("hostile text in every free-text box stays text and the page stays up", async ({ page }) => {
  test.setTimeout(test.info().timeout * 4);
  const problems = await watch(page);
  // 1) Landlords → address search. The "no example" line and the suggestions are plain text.
  await page.goto("./#landlords");
  const search = page.getByLabel("Address or owner");
  for (const text of payloads) {
    await search.fill(text);
    await expect(search).toHaveValue(text);
    await expect(page.locator("main h1").first()).toBeVisible();
    await expect(page.locator("main img[src='x'], main script")).toHaveCount(0);
  }
  await search.fill(payloads[0]);
  await expect(page.locator(".suggestions")).toContainText("No saved example matches");
  await search.press("Enter"); // submitting with no match changes nothing
  await expect(page.locator("main h1").first()).toBeVisible();

  // 2) Home → "Find my neighborhood" → the typed monthly amount. Anything that is not a number
  //    between $500 and $20,000 gets the one validation sentence and the question stays open.
  await page.goto("./#landing");
  await page.getByRole("button", { name: /Find my neighborhood|Start/ }).first().click();
  const flow = page.getByRole("dialog", { name: "Find my neighborhood" });
  const amount = flow.getByLabel("Or type a monthly amount");
  // The amount box is on the budget question; step forward until it shows.
  for (let step = 0; step < 4 && !(await amount.isVisible()); step++) await flow.locator(".choice-card").first().click();
  await expect(amount).toBeVisible();
  for (const value of [...payloads, "-5", "1e308", "99999999999999999999", "0", "9".repeat(400)]) {
    await amount.fill(value);
    await flow.getByRole("button", { name: "Use this amount" }).click();
    await expect(flow).toContainText("Enter a monthly amount between $500 and $20,000");
    await expect(flow.locator("img[src='x'], script")).toHaveCount(0);
  }
  await flow.getByRole("button", { name: "Close" }).click();
  await expect(page.locator("main h1").first()).toBeVisible();

  // 3) Decision notes.
  await page.goto("./#decision");
  await page.getByRole("button", { name: "Save notes", exact: false }).click();
  for (const text of payloads) {
    await page.getByLabel("Your notes").fill(text);
    await expect(page.getByLabel("Your notes")).toHaveValue(text);
  }
  await expect(page.locator("main h1").first()).toBeVisible();
  await expect(page.locator("main img[src='x'], main script")).toHaveCount(0);

  expect(await injected(page), "injected script ran").toBe(false);
  expect(problems).toEqual([]);
});

test("hostile URL parameters and hashes never crash the page or run anything", async ({ page }) => {
  test.setTimeout(test.info().timeout * 3);
  const problems = await watch(page);
  const script = encodeURIComponent("<script>window.nestqInjected=true</script>");
  const img = encodeURIComponent('"><img src=x onerror="window.nestqInjected=true">');
  const targets = [
    `?map=${script}&live=${img}#explore`,
    `?map=v2&live=${"A".repeat(5000)}#neighborhoods`,
    `?map=${encodeURIComponent("😀")}&live=on%00off#property`,
    "?__proto__=1&constructor=2&map[]=v1&map=v1&map=v2&live=off&live=on#explore",
    "?map=%E0%A4%A&live=%#landlords",
    `?${script}=${script}&x=${"B".repeat(2000)}#compare`,
    `#${img}`,
    "#" + "C".repeat(5000),
    "#" + encodeURIComponent("😀🏠"),
    "#javascript:window.nestqInjected=true",
    "#explore?map=v1&x=<script>",
    "#%E0%A4%A",
    "#__proto__",
    "#constructor",
  ];
  for (const target of targets) {
    await page.goto("about:blank");
    await page.goto("./" + target);
    await expect(page.locator("main h1").first(), target.slice(0, 60)).toBeVisible();
    await expect(page.locator(".wordmark")).toBeVisible();
    await expect(page.locator(".app-error")).toHaveCount(0);
  }
  expect(await injected(page), "injected script ran").toBe(false);
  expect(problems).toEqual([]);
});

test("junk in browser storage falls back to defaults on every screen", async ({ page }) => {
  test.setTimeout(test.info().timeout * 4);
  await mockFeeds(page, "ok");
  const xss = '<img src=x onerror="window.nestqInjected=true">';
  const sets: Record<string, string>[] = [
    // Wrong kinds of text in every key the app reads.
    Object.fromEntries(
      ["civue-demo-saved", "riai-demo-saved", "nestq-home-source", "nestq-live", "nestq-map", "nestq-map-time", "nestq-map-destination", "nestq-visited-areas", "nestq-live-weather"].map((key) => [key, xss]),
    ),
    // Valid JSON of the wrong shape, including a cached weather reading that would crash a
    // renderer that trusted it (a date that is not a date, a number where text belongs).
    {
      "civue-demo-saved": JSON.stringify({ length: 3, 0: xss }),
      "nestq-live": "on",
      "nestq-map-time": "midnight",
      "nestq-map-destination": "__proto__",
      "nestq-visited-areas": "__proto__,constructor," + "x".repeat(5000),
      "nestq-live-weather": JSON.stringify({ at: Date.now(), weather: { preset: xss, windy: "yes", temperatureC: "hot", description: 42, observedAt: "not-a-date", source: xss, sourceUrl: "javascript:window.nestqInjected=true" } }),
    },
    // Huge values and odd characters.
    { "civue-demo-saved": "[" + '"024",'.repeat(20000) + '"024"]', "nestq-map-destination": "D".repeat(5000), "nestq-live-weather": "{".repeat(5000), "nestq-map": "\u0000\uFFFF😀" },
  ];
  for (const [index, values] of sets.entries()) {
    const context = await page.context().browser()!.newContext({ viewport: page.viewportSize()!, baseURL: test.info().project.use.baseURL });
    const fresh = await context.newPage();
    await mockFeeds(fresh, "ok");
    // Runs after mockFeeds' init script, so the junk values are what the app finds.
    await fresh.addInitScript((entries) => {
      for (const [key, value] of Object.entries(entries)) localStorage.setItem(key, value);
    }, values);
    const problems = await watch(fresh);
    await visitAll(fresh);
    expect(await injected(fresh), "injected script ran (set " + index + ")").toBe(false);
    expect(problems, "storage set " + index).toEqual([]);
    await context.close();
  }
});

test("junk from the live feeds hides those layers and shows Data unavailable", async ({ page }) => {
  await mockFeeds(page, "junk");
  const problems = await watch(page);
  await page.goto("./?map=v2#neighborhoods");
  const map = page.getByRole("region", { name: "Real Boston neighborhood map" });
  await expect(map.locator(".city-map canvas")).toBeVisible();
  for (const feed of ["weather", "arrivals", "bikes"])
    await expect(map.locator(`[data-feed="${feed}"]`)).toContainText("Data unavailable", { timeout: 30000 });
  await expect(map.locator(".city-stage")).toHaveAttribute("data-vehicles", "0");
  await expect(map.locator(".city-stage")).toHaveAttribute("data-weather", "clear");
  // The feed's javascript: licence link is replaced by the published licence page.
  await expect(map.locator(".live-credits a").last()).toHaveAttribute("href", "https://bluebikes.com/data-license-agreement");
  await expect(map.locator(".live-strip img")).toHaveCount(0);
  await expectSafeLinks(page, "neighborhoods with junk feeds");
  expect(await injected(page), "injected script ran").toBe(false);
  expect(problems).toEqual([]);
});

test("a wrong-shaped API answer is ignored in favour of the bundled snapshot", async ({ page }) => {
  // 200 + valid JSON + wrong shape: what an older API, a proxy or a captive portal can return.
  await page.route(/\/api\/(map|reports)(\?|$)/, (route) => route.fulfill(json({ hello: "world", neighborhoods: "none", items: "many" })));
  await page.route(/\/api\/neighborhoods\/[a-z-]+\/evaluation/, (route) => route.fulfill(json(["not", "an", "evaluation"])));
  const problems = await watch(page);
  await page.goto("./#neighborhoods");
  await expectSnapshotAnswered(page);
  await expect(page.locator(".app-error")).toHaveCount(0);
  expect(problems).toEqual([]);
});

test("links that come from data are http(s) only", async ({ page }) => {
  await useListings(page);
  // Rewrites the real listing answer so every source link uses a script or data scheme.
  await page.route(/\/api\/listings\?/, async (route) => {
    const response = await route.fetch();
    const body = await response.json();
    body.sourceUrl = "javascript:window.nestqInjected=true";
    body.homes.forEach((home: { listing: { url: string } }, index: number) => {
      home.listing.url = index % 2 ? "javascript:window.nestqInjected=true" : "data:text/html,<script>window.opener.nestqInjected=true</script>";
    });
    await route.fulfill({ response, json: body });
  });
  const problems = await watch(page);
  // v4: the listing's ad link is on the listing page. Open the first three listings in turn.
  for (let index = 0; index < 3; index++) {
    await page.goto("./#explore");
    await expect(page.locator(".home-card").first()).toBeVisible();
    // Syntax: `expect.poll` re-reads until it holds. Logic: cards first render from the packaged
    // snapshot and the API answer is merged in a moment later, so wait for the network to settle.
    await page.waitForLoadState("networkidle");
    await page.locator(".home-card").nth(index).getByRole("button", { name: /View details/ }).click();
    const main = page.locator("main.property-v41");
    await expect(main.getByRole("heading", { name: "Building records" })).toBeVisible();
    // No anchor anywhere on the page may carry a script or data scheme; the hostile ad link is
    // dropped (no link at all), never repaired into something clickable.
    await expectSafeLinks(page, "listing page " + index + " with hostile listing links");
    await expect(main.locator('a[href^="javascript:" i], a[href^="data:" i]')).toHaveCount(0);
    await expect(main.locator("a", { hasText: "September ad" })).not.toHaveAttribute("href");
    // Links the app builds itself from reviewed data still work.
    await expect(main.getByRole("link", { name: /Street View/ })).toHaveAttribute("href", /^https:\/\/www\.google\.com\/maps\/@\?api=1&map_action=pano&viewpoint=-?\d+\.\d+,-?\d+\.\d+$/, { timeout: 15000 });
  }
  expect(await injected(page), "injected script ran").toBe(false);
  expect(problems).toEqual([]);
});

test("a screen that fails to load shows the reload screen, not a white page", async ({ page }) => {
  // Syntax: the init script wraps Number.prototype.toLocaleString so it throws while a
  //   sessionStorage flag is set. Logic: v4 loads every screen in the main bundle, so a refused
  //   chunk can no longer make a screen throw; a formatting call that throws during render is the
  //   same kind of failure (an uncaught error while drawing a screen). The app-level boundary in
  //   src/main.tsx must replace the white page. Connection: src/components/ErrorBoundary.tsx.
  await page.addInitScript(() => {
    const original = Number.prototype.toLocaleString;
    Number.prototype.toLocaleString = function (...args: Parameters<typeof original>) {
      if (sessionStorage.getItem("nestq-test-fail-render")) throw new Error("render failed on purpose");
      return original.apply(this, args);
    };
  });
  await page.goto("./#shortlist");
  await expect(page.locator("main h1").first()).toBeVisible();
  await page.evaluate(() => sessionStorage.setItem("nestq-test-fail-render", "1"));
  // Neighborhoods formats its police-report counts with toLocaleString once they load.
  await page.goto("./#neighborhoods");
  const fallback = page.locator(".app-error");
  await expect(fallback).toBeVisible();
  await expect(fallback.getByRole("heading", { name: "Something went wrong" })).toBeVisible();
  await expect(fallback).toContainText("Reload to try again");
  await expect(fallback).not.toContainText(/TypeError|render failed on purpose|at \w+ \(|\.js:\d+/);
  // Reload really recovers once rendering works again.
  await page.evaluate(() => sessionStorage.removeItem("nestq-test-fail-render"));
  await fallback.getByRole("button", { name: "Reload" }).click();
  await expect(page.locator("main h1").first()).toBeVisible();
  await expect(page.locator(".app-error")).toHaveCount(0);
});

test("a map that fails to load is contained: the rest of the page keeps working", async ({ page }) => {
  await page.route(/\/assets\/CityMap-[^/]+\.js$/, (route) => route.abort("failed"));
  await page.goto("./?map=v2#explore");
  const map = page.getByRole("region", { name: "Real Boston neighborhood map" });
  await expect(map.getByRole("alert")).toContainText("The map could not be shown. Data unavailable.");
  // Not the full-page fallback: navigation, heading and filters are still there and usable.
  await expect(page.locator(".app-error")).toHaveCount(0);
  await expect(page.locator("main h1").first()).toBeVisible();
  // v4: the filters are an inline panel, not a dialog.
  await page.getByRole("button", { name: "More filters", exact: true }).click();
  await page.locator("label.form-field", { hasText: /^Area/ }).locator("select").selectOption("Fenway");
  await expect(page.locator(".home-card").first()).toBeVisible();
  // On a phone the nav items sit behind the menu button.
  const nav = page.getByRole("navigation", { name: "Main navigation" });
  const menu = nav.getByRole("button", { name: "Open menu" });
  if (await menu.isVisible()) await menu.click();
  await nav.getByRole("button", { name: /^Shortlist/ }).click();
  await expect(page.locator("main h1").first()).toBeVisible();
});
