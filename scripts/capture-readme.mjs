import { chromium } from "@playwright/test";
import { mkdir } from "node:fs/promises";

// Syntax: argv supplies a locally running production-preview URL.
// Logic: capture real screens after fonts/images finish loading.
// Connection: reproducible README images, separate from Figma design exports.
const base = process.argv[2] || "http://127.0.0.1:4186/";
await mkdir("docs/images", { recursive: true });
const browser = await chromium.launch({
  executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH || undefined,
});
try {
  const page = await browser.newPage({
    viewport: { width: 1600, height: 1200 },
  });
  await page.emulateMedia({ reducedMotion: "reduce" });
  for (const route of ["explore", "landlords"]) {
    await page.goto(new URL("#" + route, base).href);
    await page.locator("main h1").first().waitFor();
    await page.evaluate(async () => {
      await document.fonts.ready;
      await Promise.all(
        [...document.querySelectorAll("main img")].map((img) => img.decode()),
      );
    });
    await page.screenshot({
      path: `docs/images/app-${route}.png`,
      animations: "disabled",
    });
  }
} finally {
  await browser.close();
}
