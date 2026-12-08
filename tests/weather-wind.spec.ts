import { expect, test } from "@playwright/test";

/**
 * @summary The Wind tile reads the newest KBOS report that measured wind (Dec 7 evening bug).
 * Syntax: page.route() answers the NWS list request with three reports, newest first; the other
 *   live feeds are refused so the test does not depend on the network.
 * Logic: Logan's 5-minute reports often carry gusts but no wind speed. The newest two here have
 *   none; the third (25 minutes older) has 40.68 km/h, so the tile must say "41 km/h", not "—".
 *   A fourth report two hours older with 99 km/h must never be used (too stale).
 * Connection: fromNws()/newest() in src/live/weather.ts; Wind tile in src/components/AreaRightNow.tsx.
 */
const json = (body: unknown) => ({ status: 200, contentType: "application/json", body: JSON.stringify(body) });
const report = (minutesAgo: number, wind: number | null, gust: number | null) => ({
  properties: {
    timestamp: new Date(Date.now() - minutesAgo * 60000).toISOString(),
    textDescription: "Mostly Clear",
    temperature: { value: 9 },
    windSpeed: { value: wind },
    windGust: { value: gust },
    visibility: { value: 16000 },
  },
});

test("Wind tile uses the newest report that has a wind speed", async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem("nestq-live", "on");
    localStorage.removeItem("nestq-live-weather");
  });
  await page.route("https://api.weather.gov/**", (route) =>
    route.fulfill(json({ features: [report(2, null, 52), report(7, null, 57), report(27, 40.68, null), report(140, 99, null)] })),
  );
  await page.route("https://api.open-meteo.com/**", (route) => route.fulfill({ status: 503, body: "down" }));
  await page.route("https://api-v3.mbta.com/**", (route) => route.fulfill(json({ data: [] })));
  await page.route("https://gbfs.lyft.com/**", (route) => route.fulfill({ status: 503, body: "down" }));
  await page.goto("./#neighborhoods");
  const card = page.locator(".rn-card", { has: page.getByRole("heading", { name: "Current weather" }) });
  await expect(card).toContainText("41 km/h", { timeout: 15000 });
  await expect(card).not.toContainText("99 km/h");
});
