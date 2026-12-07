import assert from "node:assert/strict";
import { chromium } from "@playwright/test";
import brand from "../src/data/brand.json" with { type: "json" };

// Syntax: argv supplies a URL; await waits for the real rendered page.
// Logic: check built assets, lazy pages and phone width at the published path.
// Connection: run locally before publishing, then repeat against the public URL.
const url = process.argv[2];
assert(url, "Pass the local preview or published GitHub Pages URL.");
const browser = await chromium.launch({
  executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH || undefined,
});
try {
  for (const width of [1440, 390]) {
    const page = await browser.newPage({ viewport: { width, height: 960 } });
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    page.on("requestfailed", (request) => {
      if (!request.failure()?.errorText.includes("ERR_ABORTED"))
        errors.push(request.url());
    });
    page.on("response", (response) => {
      if (response.status() >= 400) errors.push(response.url());
    });
    for (const screen of [
      "landing",
      "explore",
      "property",
      "compare",
      "decision",
      "shortlist",
      "landlords",
      "neighborhoods",
    ]) {
      await page.goto(url.replace(/#.*$/, "") + "#" + screen);
      await page.locator("main h1").first().waitFor();
      await page.evaluate(async () => {
        await Promise.all([
          document.fonts.load('400 16px "DM Sans"'),
          document.fonts.load('600 12px "IBM Plex Mono"'),
        ]);
        await document.fonts.ready;
      });
      assert(
        (await page.title()).startsWith(brand.name),
        "Old branding still served",
      );
      // Syntax: getAttribute reads the button's accessible name; naturalWidth > 0 means the
      //   image really loaded.
      // Logic: since Dec 6 the nav shows the NestQ mark only, with no "NestQ" text, so the old
      //   innerText check always failed. Check what is there now: the button is named
      //   "NestQ home" and its mark has loaded.
      // Connection: the .wordmark button and .wordmark-mark image in src/TopNav.tsx.
      assert.equal(
        await page.locator(".wordmark").getAttribute("aria-label"),
        brand.name + " home",
      );
      assert(
        await page
          .locator(".wordmark .wordmark-mark")
          .evaluate((img) => img.decode().then(() => img.naturalWidth > 0)),
        "Nav mark did not load on " + screen,
      );
      // Logic: the home page's headline is no longer the tagline (the v4 home story has its
      //   own headline); the tagline is now in the home page's tab title, so check it there.
      // Connection: document.title is set in src/App.tsx; the headline is in src/HomeStory.tsx.
      if (screen === "landing")
        assert.equal(await page.title(), brand.name + " — " + brand.tagline);
      assert(
        (
          await page
            .locator("main h1")
            .first()
            .evaluate((el) => getComputedStyle(el).fontFamily)
        ).includes("SF Pro Text"),
        // The v4 interface sets headings in the system stack (--font-system in
        // src/styles/redesign.css), not DM Sans; "SF Pro Text" is that stack's marker.
        "Wrong heading font",
      );
      if (["explore", "neighborhoods"].includes(screen))
        await page
          .locator(".map-source-links a")
          .first()
          .waitFor({ state: "attached" });
      // Syntax: evaluateAll runs in the page with every matching image; img.decode() resolves
      //   when the image is ready to draw and rejects when the file is broken.
      // Logic: an image marked loading="lazy" that is off screen (or hidden at this width) has
      //   not been asked for by the browser, so its decode() never settles: the check used to
      //   wait on it for ever on the home page at phone width. Those are skipped; every image
      //   the browser did ask for must load.
      // Connection: photos and markers under public/; lazy images are set in the page components.
      assert(
        await page
          .locator("main img:not(.leaflet-tile)")
          .evaluateAll((images) =>
            Promise.all(
              images
                .filter((img) => img.loading !== "lazy" || img.complete)
                .map((img) =>
                  img.decode().then(
                    () => img.naturalWidth > 0,
                    () => false,
                  ),
                ),
            ).then((loaded) => loaded.every(Boolean)),
          ),
        "Broken marker asset on " + screen,
      );
      // Syntax: waitForFunction polls in the page until the callback returns true.
      // Logic: the map is ready when a Leaflet tile has decoded (v1) or the
      //   MapLibre canvas has a size (v2 default since the city-map release).
      // Connection: NeighborhoodMap.tsx picks v2 or the Leaflet fallback.
      if (["explore", "property", "neighborhoods"].includes(screen))
        await page.waitForFunction(
          () =>
            [...document.querySelectorAll(".leaflet-tile")].some(
              (img) => img.complete && img.naturalWidth > 0,
            ) ||
            [...document.querySelectorAll("canvas.maplibregl-canvas")].some(
              (canvas) => canvas.width > 0,
            ),
        );
      assert(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
        "Horizontal overflow on " + screen,
      );
    }
    assert.deepEqual(errors, [], "Page or network errors");
    await page.close();
    console.log(`Passed: eight published-path screens at ${width}px.`);
  }
} finally {
  await browser.close();
}
