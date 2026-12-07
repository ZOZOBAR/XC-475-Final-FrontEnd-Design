import { chromium } from "@playwright/test";
import { mkdir } from "node:fs/promises";

/**
 * @summary Captures the README screenshots of the v4 (demo-day) interface into docs/images/readme/.
 * Syntax: top-level `await` (ES module); `process.argv[2]` is an optional base URL; Playwright's
 *   `page.screenshot()` crops to the viewport and `locator.screenshot()` to one element.
 * Logic: one pass, real listings, day palette. Desktop (1440×900): Home, the survey's own-words
 *   step, Explore with the map, the persona panel, a listing page (two bands), Compare, a
 *   Neighborhoods guide (top band) and the 3D map. Phone (390×844): Explore and the listing page. Each shot
 *   is its own step: a step that fails is reported at the end and the others still run, so a
 *   broken screen is named instead of hidden.
 * Connection: run `npm run build`, then `npm run api` and
 *   `npm run preview -- --host 127.0.0.1 --port 4186`, then
 *   `node scripts/capture-readme.mjs [http://127.0.0.1:4186/]`. README.md embeds the `v4-*.png`
 *   files; selectors match tests/v4-demo-path.spec.ts, tests/survey-five-steps.spec.ts and
 *   tests/persona-panel.spec.ts, so a renamed control breaks both. The November `alice-*` and
 *   `*-1440` images in the same folder are the pre-v4 interface, kept for history.
 */
const base = process.argv[2] || "http://127.0.0.1:4186/";
const out = "docs/images/readme";
await mkdir(out, { recursive: true });
const browser = await chromium.launch({
  executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH || undefined,
});
const problems = [];

/**
 * @summary Opens a fresh page at one width with the README's storage defaults.
 * Syntax: `addInitScript` runs before the app's own scripts on every navigation.
 * Logic: real listings (not the five samples) and the palette pinned to day, so shots do not
 *   depend on the hour; reduced motion keeps the frame still. Live feeds stay on, as on the site.
 * Connection: the keys are read by src/App.tsx and CityMap.tsx.
 */
async function openPage(width, height) {
  const page = await browser.newPage({ viewport: { width, height } });
  page.setDefaultTimeout(20000); // a missing control fails the step instead of hanging the run
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.addInitScript(() => {
    localStorage.setItem("nestq-home-source", "listings");
    localStorage.setItem("nestq-map-time", "day");
  });
  page.on("pageerror", (e) => problems.push(`${width}: page error: ${e.message}`));
  return page;
}
/**
 * @summary Runs one capture step and records a failure instead of stopping the pass.
 * Syntax: `try/catch` around an async callback. Logic: name + first line of the error.
 * Connection: the list is printed at the end; a listed shot is missing or stale in the README.
 */
async function step(name, fn) {
  try {
    await fn();
  } catch (e) {
    problems.push(`${name}: ${String(e.message).split("\n")[0]}`);
  }
}
const settle = (page, ms = 2500) => page.waitForTimeout(ms);
const shoot = (target, name) => target.screenshot({ path: `${out}/${name}.png`, animations: "disabled" });
/**
 * @summary Saves one band of a long page: `y` px from the top, `height` px tall, full width.
 * Syntax: `fullPage` with `clip` makes Playwright cut the band out of the whole scrolled page.
 * Logic: the README needs readable crops, not 4,000 px strips. The listing's records band stops
 *   above the "Owner of record" row, because that row prints a person's name from the tax record.
 * Connection: used for the listing page and the Neighborhoods guide below.
 */
const shootBand = (page, name, y, height) =>
  page.screenshot({ path: `${out}/${name}.png`, animations: "disabled", fullPage: true, clip: { x: 0, y, width: 1440, height } });

/**
 * @summary Answers the survey's first four questions and types the own-words paragraph.
 * Syntax: role and label locators, as in tests/survey-five-steps.spec.ts.
 * Logic: Fenway, up to $3,000, 1 bedroom +, skip priorities, then fill step 5 without finishing.
 * Connection: ServiceFlow in src/HomeStory.tsx.
 */
async function surveyToStepFive(page) {
  const flow = page.getByRole("dialog", { name: "Find my neighborhood" });
  await page.getByRole("button", { name: "Find my neighborhood" }).first().click();
  await flow.getByRole("button", { name: /^Fenway/ }).click();
  await flow.getByRole("button", { name: "Up to $3,000" }).click();
  await flow.getByRole("button", { name: "1 bedroom +" }).click();
  await flow.getByRole("button", { name: "Skip this question" }).click();
  await flow.getByLabel("What you're looking for").fill("quiet 1 bed near BU under $2,800");
  return flow;
}

try {
  // ---- Desktop, 1440 wide ----
  const page = await openPage(1440, 900);
  await step("v4-home-1440", async () => {
    await page.goto(base);
    await page.locator("h1").first().waitFor();
    await settle(page);
    await shoot(page, "v4-home-1440");
  });
  await step("v4-survey-words-1440", async () => {
    const flow = await surveyToStepFive(page);
    await settle(page, 800);
    await shoot(page, "v4-survey-words-1440");
    await flow.getByRole("button", { name: "Finish" }).click();
    await flow.getByRole("button", { name: /Use these and show homes|Show my homes/ }).click();
    await page.locator(".home-card").first().waitFor();
  });
  await step("v4-explore-1440", async () => {
    if (!page.url().includes("#explore")) await page.goto(new URL("#explore", base).href);
    await page.locator(".home-card").first().waitFor();
    await settle(page, 6000); // map tiles and pins
    await shoot(page, "v4-explore-1440");
  });
  await step("v4-persona-1440", async () => {
    // Logic: two saves give the panel a labelled guess next to what the visitor said.
    const cards = page.locator(".home-card");
    await cards.nth(0).getByRole("button", { name: /^Save / }).click();
    await cards.nth(1).getByRole("button", { name: /^Save / }).click();
    await page.getByRole("button", { name: "See what NestQ thinks you want" }).click();
    await page.getByRole("dialog", { name: "What NestQ thinks you want" }).waitFor();
    await settle(page, 800);
    await shoot(page, "v4-persona-1440");
    await page.keyboard.press("Escape");
  });
  await step("v4-listing-1440", async () => {
    await page.locator(".home-card").first().getByRole("button", { name: /View details/ }).click();
    const main = page.locator("main.property-v41");
    await main.getByRole("heading", { level: 1 }).waitFor();
    await main.locator(".walk-card.is-pending").first().waitFor({ state: "detached" }).catch(() => {});
    await settle(page, 5000); // area evidence file, violations file, walk places
    await shootBand(page, "v4-listing-1440", 0, 1650);
    await shootBand(page, "v4-listing-records-1440", 2380, 905);
    console.log("listing shown: " + (await main.getByRole("heading", { level: 1 }).innerText()));
  });
  await step("v4-compare-1440", async () => {
    await page.locator("main.property-v41").getByRole("button", { name: "Compare", exact: true }).click();
    await page.getByRole("region", { name: "Comparison" }).waitFor();
    await settle(page);
    await shoot(page, "v4-compare-1440");
  });
  await step("v4-neighborhood-1440", async () => {
    await page.goto(new URL("#neighborhoods", base).href);
    await page.getByRole("tab", { name: "Fenway" }).click();
    await page.getByRole("heading", { level: 1 }).first().waitFor();
    await settle(page, 6000); // live cards and the map
    await shootBand(page, "v4-neighborhood-1440", 0, 1800);
  });
  await step("v4-map-1440", async () => {
    // Logic: the same page's 3D map on its own; `.city-stage` is the map's frame in CityMap.tsx.
    const stage = page.locator(".city-stage").first();
    await stage.scrollIntoViewIfNeeded();
    await settle(page, 4000);
    await shoot(stage, "v4-map-1440");
  });
  await page.close();

  // ---- Phone, 390 wide ----
  const phone = await openPage(390, 844);
  await step("v4-explore-390", async () => {
    await phone.goto(new URL("#explore", base).href);
    await phone.locator(".home-card").first().waitFor();
    await settle(phone, 4000);
    await shoot(phone, "v4-explore-390");
  });
  await step("v4-listing-390", async () => {
    await phone.locator(".home-card").first().getByRole("button", { name: /View details/ }).click();
    await phone.locator("main.property-v41").getByRole("heading", { level: 1 }).waitFor();
    await settle(phone, 5000);
    await shoot(phone, "v4-listing-390");
  });
  await phone.close();
} finally {
  await browser.close();
}
console.log(problems.length ? "problems:\n" + problems.join("\n") : "no problems");
console.log("README screenshots written to " + out);
