import { defineConfig } from "@playwright/test";

// Syntax: defineConfig describes the test runner settings.
// Logic: two viewport sizes exercise the same real user journey.
// Connection: CI and local runs use Vite; a cached browser is an optional override.
export default defineConfig({
  testDir: "./tests",
  fullyParallel: false,
  workers: 1,
  reporter: [["list"], ["html", { open: "never" }]],
  use: {
    baseURL: process.env.DEMO_BASE_URL || "http://127.0.0.1:4186/",
    browserName: "chromium",
    storageState: {
      cookies: [],
      origins: [
        {
          origin: new URL(process.env.DEMO_BASE_URL || "http://127.0.0.1:4186/")
            .origin,
          localStorage: [{ name: "nestq-home-source", value: "sample" }],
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
