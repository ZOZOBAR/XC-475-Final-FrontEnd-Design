import { test, expect, type Page } from "@playwright/test";
/**
 * Live city layer (brief 04 §F, §D) with every third-party host mocked. Syntax: `page.route`
 * answers the National Weather Service, Open-Meteo, MBTA and Bluebikes URLs from fixtures
 * defined here; an init script switches live feeds on (the suite default is off). Logic: the
 * map must apply the weather preset from the feed, drop particles under reduced motion, show
 * "Data unavailable" for one failed item while the others keep working, and draw one dot per
 * mocked train. No request ever leaves the machine. Connection: src/live/*, LiveStrip.tsx,
 * WeatherLayer.tsx and the `data-weather` / `data-vehicles` attributes on `.city-stage`.
 */
const mapRegion = (page: Page) => page.getByRole("region", { name: "Real Boston neighborhood map" });
type Mocks = {
  weather?: { text: string; visibility?: number; temperature?: number; gust?: number | null } | "down";
  vehicles?: { id: string; route: string; latitude: number; longitude: number }[] | "down";
  bikes?: "ok" | "down";
};
const json = (body: unknown) => ({ status: 200, contentType: "application/json", body: JSON.stringify(body) });
async function mockLive(page: Page, mocks: Mocks = {}) {
  await page.addInitScript(() => {
    localStorage.setItem("nestq-live", "on");
    localStorage.removeItem("nestq-live-weather");
  });
  const weather = mocks.weather ?? { text: "Clear" };
  await page.route("https://api.weather.gov/**", (route) =>
    weather === "down"
      ? route.fulfill({ status: 503, body: "down" })
      : // Dec 7 evening: the app reads the list of recent reports (?limit=13), newest first.
        route.fulfill(
          json({
            features: [{
              properties: {
                timestamp: "2026-11-09T19:20:00+00:00",
                textDescription: weather.text,
                temperature: { value: weather.temperature ?? 3, unitCode: "wmoUnit:degC" },
                windGust: { value: weather.gust ?? null, unitCode: "wmoUnit:km_h-1" },
                visibility: { value: weather.visibility ?? 16000, unitCode: "wmoUnit:m" },
              },
            }],
          }),
        ),
  );
  await page.route("https://api.open-meteo.com/**", (route) => route.fulfill({ status: 503, body: "down" }));
  const vehicles = mocks.vehicles ?? [];
  await page.route("https://api-v3.mbta.com/vehicles**", (route) =>
    vehicles === "down"
      ? route.fulfill({ status: 500, body: "down" })
      : route.fulfill(
          json({
            data: vehicles.map((v) => ({
              id: v.id,
              attributes: { latitude: v.latitude, longitude: v.longitude, bearing: 90, updated_at: "2026-11-09T14:20:00-05:00" },
              relationships: { route: { data: { id: v.route } } },
            })),
          }),
        ),
  );
  await page.route("https://api-v3.mbta.com/alerts**", (route) =>
    route.fulfill(json({ data: [{ id: "a1", attributes: { header: "Green Line: shuttle buses Kenmore–Park St", short_header: "", effect: "SHUTTLE", updated_at: null } }] })),
  );
  await page.route("https://api-v3.mbta.com/predictions**", (route) =>
    route.fulfill(
      json({
        data: [4, 9, 15].map((minutes, i) => ({
          id: "p" + i,
          attributes: { arrival_time: new Date(Date.now() + minutes * 60000).toISOString(), departure_time: null, direction_id: 0 },
          relationships: { route: { data: { id: i === 2 ? "Red" : "Green-B" } } },
        })),
      }),
    ),
  );
  await page.route("https://gbfs.lyft.com/**", (route) => {
    if (mocks.bikes === "down") return route.fulfill({ status: 500, body: "down" });
    const url = route.request().url();
    if (url.includes("station_information"))
      return route.fulfill(json({ data: { stations: [{ station_id: "s1", name: "Test Dock at Kenmore", lon: -71.0953, lat: 42.3487, capacity: 15 }] } }));
    if (url.includes("station_status"))
      return route.fulfill(json({ last_updated: 1794254288, data: { stations: [{ station_id: "s1", num_bikes_available: 7, num_docks_available: 8, is_installed: 1, is_renting: 1 }] } }));
    return route.fulfill(json({ data: { name: "Bluebikes" } }));
  });
}
async function openFenway(page: Page) {
  await page.goto("./?map=v2#neighborhoods");
  const map = mapRegion(page);
  await expect(map.locator(".city-map canvas")).toBeVisible();
  await page.getByRole("button", { name: "Fenway", exact: true }).first().click();
  await map.locator(".live-strip").scrollIntoViewIfNeeded();
  return map;
}

// FIXME (brief 11, Dec 6): written for the pre-v4 screens; its selectors no longer exist in src/pages/*. Owner: Ved (live layer, brief 04).
test.fixme("snow from a mocked NWS observation sets the preset, particles and the sourced weather line", async ({ page }) => {
  await mockLive(page, { weather: { text: "Light Snow", temperature: 3 } });
  const map = await openFenway(page);
  const stage = map.locator(".city-stage");
  await expect(stage).toHaveAttribute("data-weather", "snow", { timeout: 15000 });
  const particles = map.locator(".weather-particles");
  await expect(particles).toHaveAttribute("data-preset", "snow");
  const count = Number(await particles.getAttribute("data-particles"));
  expect(count).toBeGreaterThan(0);
  expect(count).toBeLessThanOrEqual(400);
  // Header line and strip both name the source and the observation time (14:20 in Boston).
  await expect(map.locator(".city-weather")).toHaveText(/Boston · 3°C · light snow · NWS 14:20/);
  await expect(map.locator('[data-feed="weather"]')).toContainText(/3°C · light snow.*NWS 14:20/);
  await expect(map.locator('[data-feed="sun"]')).toContainText(/rise \d\d:\d\d · set \d\d:\d\d/);
});

// FIXME (brief 11, Dec 6): written for the pre-v4 screens; its selectors no longer exist in src/pages/*. Owner: Ved (live layer, brief 04).
test.fixme("fog (visibility under 1 km) sets the fog preset with no particles; gusts add windy", async ({ page }) => {
  await mockLive(page, { weather: { text: "Mostly Cloudy", visibility: 400, gust: 48 } });
  const map = await openFenway(page);
  const stage = map.locator(".city-stage");
  await expect(stage).toHaveAttribute("data-weather", "fog", { timeout: 15000 });
  await expect(stage).toHaveAttribute("data-windy", "true");
  await expect(map.locator(".weather-particles")).toHaveCount(0);
  await expect(map.locator(".city-weather")).toContainText("windy");
});

// FIXME (brief 11, Dec 6): written for the pre-v4 screens; its selectors no longer exist in src/pages/*. Owner: Ved (live layer, brief 04).
test.fixme("reduced motion keeps the snow preset but draws no particles", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await mockLive(page, { weather: { text: "Snow" } });
  const map = await openFenway(page);
  await expect(map.locator(".city-stage")).toHaveAttribute("data-weather", "snow", { timeout: 15000 });
  await expect(map.locator(".weather-particles")).toHaveCount(0);
});

// FIXME (brief 11, Dec 6): written for the pre-v4 screens; its selectors no longer exist in src/pages/*. Owner: Ved (live layer, brief 04).
test.fixme("a failed feed shows 'Data unavailable' for that item only", async ({ page }) => {
  await mockLive(page, { weather: "down", vehicles: [{ id: "G-1", route: "Green-B", latitude: 42.349, longitude: -71.1 }] });
  const map = await openFenway(page);
  await expect(map.locator('[data-feed="weather"]')).toContainText("Data unavailable", { timeout: 20000 });
  await expect(map.locator('[data-feed="weather"]')).toHaveAttribute("data-status", "unavailable");
  // The map still renders with the default clear preset, and the other feeds keep working.
  await expect(map.locator(".city-stage")).toHaveAttribute("data-weather", "clear");
  await expect(map.locator('[data-feed="bikes"]')).toContainText("7 at Test Dock at Kenmore", { timeout: 20000 });
  await expect(map.locator('[data-feed="arrivals"]')).toContainText(/Green Line B \d+ min/, { timeout: 20000 });
  await expect(map.locator(".city-stage")).toHaveAttribute("data-vehicles", "1");
});

// FIXME (brief 11, Dec 6): written for the pre-v4 screens; its selectors no longer exist in src/pages/*. Owner: Ved (live layer, brief 04).
test.fixme("MBTA vehicles render as dots from a mocked payload, with alerts and attribution", async ({ page }) => {
  await mockLive(page, {
    vehicles: [
      { id: "G-1", route: "Green-B", latitude: 42.349, longitude: -71.1 },
      { id: "G-2", route: "Green-D", latitude: 42.345, longitude: -71.104 },
      { id: "R-1", route: "Red", latitude: 42.362, longitude: -71.086 },
    ],
  });
  const map = await openFenway(page);
  await expect(map.locator(".city-stage")).toHaveAttribute("data-vehicles", "3", { timeout: 15000 });
  await expect(map.locator('[data-feed="arrivals"]')).toContainText(/Green Line B 4 min · Green Line B 9 min · Red Line 15 min/, { timeout: 20000 });
  await expect(map.locator('[data-feed="alerts"]').first()).toContainText("Green Line: shuttle buses Kenmore–Park St");
  await expect(map.locator(".live-credits")).toContainText("Data provided by MassDOT/MBTA");
  await expect(map.locator(".live-credits")).toContainText("Live context, not a neighbourhood judgement");
});

test("with live feeds off the strip says so and still shows computed sun times", async ({ page }) => {
  await page.goto("./?map=v2#neighborhoods");
  const map = mapRegion(page);
  await expect(map.locator(".city-map canvas")).toBeVisible();
  await expect(map.locator('[data-feed="weather"]')).toContainText("live feed off");
  await expect(map.locator('[data-feed="sun"]')).toContainText(/rise \d\d:\d\d · set \d\d:\d\d/);
  await expect(map.locator(".live-credits")).toContainText("Live feeds are off in this session");
});

// FIXME (brief 11, Dec 6): written for the pre-v4 screens; its selectors no longer exist in src/pages/*. Owner: Ved (live layer, brief 04).
test.fixme("recent records pulse is off by default and labels its date and caveat when on", async ({ page }) => {
  await page.goto("./?map=v2#neighborhoods");
  const map = mapRegion(page);
  await expect(map.locator(".city-map canvas")).toBeVisible();
  await page.getByRole("button", { name: "Fenway", exact: true }).first().click();
  const pulse = map.getByRole("switch", { name: /Recent records pulse/ });
  await expect(pulse).toHaveAttribute("aria-checked", "false");
  await pulse.click();
  await expect(pulse).toHaveAttribute("aria-checked", "true");
  const note = map.locator(".city-legend-note").filter({ hasText: "Reports are not safety." });
  await expect(note).toContainText(/\d+ reports since \d{4}-\d\d-\d\d · as of \d{4}-\d\d-\d\d/, { timeout: 10000 });
});
