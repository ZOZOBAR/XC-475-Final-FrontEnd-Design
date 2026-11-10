import { defineConfig } from "@playwright/test";

// Syntax: defineConfig describes the test runner settings.
// Logic: two viewport sizes exercise the same real user journey.
// Connection: CI and local runs use Vite; a cached browser is an optional override.
export default defineConfig({
  testDir: "./tests",
  fullyParallel: false,
  workers: 1,
  reporter: [["list"], ["html", { open: "never" }]],
  /**
   * @summary CI-only time limits and one retry for the map specs on slow GitHub runners.
   * Syntax: `process.env.CI` is "true" on GitHub Actions and unset locally; `90_000` is 90,000 ms
   *   (numeric separators). `timeout` is per test, `expect.timeout` is per assertion/poll.
   * Logic: CI renders WebGL in software and runs the suite ~2.5× slower (≈18 min vs ≈7 min), so
   *   map tests that chain several zoom transitions ran past the 30 s / 5 s defaults. CI gets 3×
   *   the time and one retry; a test that passes only on retry is still reported as "flaky".
   *   Local runs keep the defaults, so a genuinely slow test still shows up on a laptop.
   * Connection: .github/workflows/ci.yml runs `npm run test:demo`; the affected specs were
   *   city-map.spec.ts:60, map-personalization.spec.ts:2, demo.spec.ts:295, map-game.spec.ts:41.
   */
  timeout: process.env.CI ? 90_000 : 30_000,
  expect: { timeout: process.env.CI ? 15_000 : 5_000 },
  retries: process.env.CI ? 1 : 0,
  use: {
    baseURL: process.env.DEMO_BASE_URL || "http://127.0.0.1:4186/",
    browserName: "chromium",
    storageState: {
      cookies: [],
      origins: [
        {
          origin: new URL(process.env.DEMO_BASE_URL || "http://127.0.0.1:4186/")
            .origin,
          // Live feeds are off and the palette is pinned to day so ordinary specs never call
          // third-party APIs or change with the weather or the hour; tests/live-city.spec.ts
          // switches them on with every host mocked.
          localStorage: [
            { name: "nestq-home-source", value: "sample" },
            { name: "nestq-live", value: "off" },
            { name: "nestq-map-time", value: "day" },
          ],
        },
      ],
    },
    launchOptions: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH
      ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH }
      : {},
    screenshot: "only-on-failure",
    trace: "retain-on-failure",
  },
  projects: [
    { name: "desktop", use: { viewport: { width: 1440, height: 960 } } },
    { name: "mobile", use: { viewport: { width: 390, height: 844 } } },
  ],
  webServer: process.env.DEMO_BASE_URL
    ? undefined
    : [
        {
          command: "npm run api",
          url: "http://127.0.0.1:8787/api/health",
          reuseExistingServer: !process.env.CI,
        },
        {
          command:
            "npm run preview -- --host 127.0.0.1 --port 4186 --strictPort",
          url: "http://127.0.0.1:4186",
          reuseExistingServer: !process.env.CI,
        },
      ],
});
