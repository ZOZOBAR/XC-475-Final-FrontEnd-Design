import { test, expect, type Page } from "@playwright/test";
/**
 * @summary Dec 7 changes (Dhruv): the Home page banner and facts, the bird that flies to
 *   Shortlist when a home is saved, the graphs on a listing page and on Compare, and the
 *   "a few more cost a little more" line on Explore.
 * Syntax: Playwright tests; `addInitScript` starts the app with real listings, as in
 *   tests/v4-demo-path.spec.ts. Both projects run them, so each check holds at 1440 and 390 px.
 * Logic: these pin what was asked for: one banner instead of four photos; the name "NestQ" on
 *   the first page; no links in the three steps; five areas; the buildings tile read from data;
 *   a footer with the name only; a bird on save and none on remove or under reduced motion; two
 *   graphs on every listing page and one per home on Compare, with numbers and no raw gaps.
 * Connection: src/HomeStory.tsx, src/App.tsx (footer), src/motion/BirdFlight.ts,
 *   src/components/HomeCharts.tsx, src/pages/ExplorePage.tsx; data rules in
 *   backend/home-charts.mjs and src/data/site-facts.json.
 */
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("nestq-home-source", "listings"));
});

const areaPicker = (page: Page) => page.locator("label.form-field", { hasText: /^Area/ }).locator("select");
const bedsPicker = (page: Page) => page.locator("label.form-field", { hasText: /^Bedrooms/ }).locator("select");
/** Opens Explore narrowed to one area at any rent. */
async function exploreArea(page: Page, area: string) {
  await page.goto("./#explore");
  await expect(page.locator(".home-card").first()).toBeVisible();
  await page.getByRole("button", { name: "More filters" }).click();
  await areaPicker(page).selectOption(area);
  await page.getByLabel("Up to").selectOption("20000");
}
const noSidewaysScroll = (page: Page) =>
  expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true);

test("Home: one NestQ banner, the name, five areas, the buildings tile and a name-only footer", async ({ page }) => {
  await page.goto("./");
  const hero = page.locator(".home-hero");
  // One drawn banner; the four rotating photos, their dots and caption are gone.
  await expect(hero.locator("img.hero-banner")).toHaveAttribute("src", /brand\/nestq-banner\.svg$/);
  await expect(hero.locator("img")).toHaveCount(1);
  await expect(page.locator(".hero-dots, .hero-caption, .hero-photo")).toHaveCount(0);
  // The banner file really loads (a broken image would have no natural size).
  await expect.poll(() => hero.locator("img.hero-banner").evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0)).toBe(true);
  // The name is on the first page, as text above the single h1.
  await expect(hero.locator(".hero-wordmark")).toHaveText("NestQ");
  await expect(page.locator("main h1")).toHaveCount(1);
  await expect(page.locator("main h1")).toHaveText("Know the neighborhood before you sign the lease.");

  // Dec 7 evening (Siyu + professor, Figma A2): the three features sit under the hero, each with
  // its way in; "Three steps" is gone.
  await expect(page.locator(".step-list-v41")).toHaveCount(0);
  const features = page.getByRole("region", { name: "What NestQ shows you" });
  await expect(features.getByRole("heading", { name: "Every home on one map" })).toBeVisible();
  await expect(features.locator(".hf-map")).toContainText("640 real listings");
  await expect(features.getByRole("heading", { name: /right now$/ })).toBeVisible();
  await expect(features.getByRole("heading", { name: "Check any Boston building" })).toBeVisible();
  await expect(features.locator(".hf-check")).toContainText("79,812 Boston buildings");

  // What's real here: four tiles, counted from data.
  const tiles = page.locator(".fact-tiles li");
  await expect(tiles).toHaveCount(4);
  await expect(tiles.nth(0)).toContainText("640");
  await expect(tiles.nth(1)).toContainText("79,812");
  await expect(tiles.nth(1)).toContainText("Boston buildings to look up");
  await expect(tiles.nth(1)).toContainText("records to Dec 3, 2026");
  await expect(tiles.nth(2)).toContainText("5");
  await expect(tiles.nth(2)).toContainText("Allston · Brighton · Fenway · Back Bay · Mission Hill");
  await expect(tiles.nth(3)).toContainText("Oct 14");

  // Footer: the name and tagline, and (Ved, Dec 8, brief 13) one "What NestQ saves" link, the
  // only way in to the data list. Photo credits stay reachable behind the ⓘ (CC BY photos).
  const footer = page.locator(".site-footer");
  await expect(footer).toHaveText(/^\s*NestQ · Where is your nest\?\s*What NestQ saves\s*$/);
  await expect(footer.locator("a, button")).toHaveCount(1);
  await expect(footer.getByRole("button", { name: "What NestQ saves" })).toBeVisible();
  await page.getByLabel("About this data").click();
  const credits = page.getByRole("link", { name: /Photo credits/ });
  await expect(credits).toHaveAttribute("href", /civue\/photos\/credits\.html$/);
  await noSidewaysScroll(page);
});

test("saving a home sends the NestQ bird to Shortlist; removing it does not", async ({ page }) => {
  await page.goto("./#explore");
  const heart = page.locator(".home-card .save-heart").first();
  await expect(heart).toBeVisible();
  // Count birds as they are added, because a flight lasts about a second.
  await page.evaluate(() => {
    const w = window as unknown as { birds: number };
    w.birds = 0;
    new MutationObserver((changes) => {
      for (const c of changes) for (const n of c.addedNodes) if ((n as Element).classList?.contains("bird-flight")) w.birds++;
    }).observe(document.body, { childList: true });
  });
  const birds = () => page.evaluate(() => (window as unknown as { birds: number }).birds);

  await heart.click();
  await expect(heart).toHaveAttribute("aria-pressed", "true");
  await expect.poll(birds).toBe(1);
  // It is the logo's own bird file, hidden from screen readers, and it never blocks a click.
  // (The element may already be gone if the flight has ended, so this is read at creation time
  // through the observer above; here we only check it leaves the page.)
  await expect(page.locator(".bird-flight")).toHaveCount(0, { timeout: 5000 });
  // The Shortlist count went up (desktop shows it in the bar; phones keep it in the menu).
  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem("civue-demo-saved") ?? "[]").length)).toBe(1);

  // Removing the home starts no flight.
  await heart.click();
  await expect(heart).toHaveAttribute("aria-pressed", "false");
  await page.waitForTimeout(300);
  expect(await birds()).toBe(1);
  // No red spark on the heart any more.
  await expect(page.locator(".click-spark")).toHaveCount(0);
});

test("reduced motion: saving still works and no bird flies", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("./#explore");
  const heart = page.locator(".home-card .save-heart").first();
  await heart.click();
  await expect(heart).toHaveAttribute("aria-pressed", "true");
  await page.waitForTimeout(300);
  await expect(page.locator(".bird-flight")).toHaveCount(0);
});

test("a listing page has two graphs: Price check and Getting there", async ({ page }) => {
  await exploreArea(page, "Fenway");
  await page.locator(".home-card").first().getByRole("button", { name: /View details/ }).click();
  const main = page.locator("main.property-v41");
  await expect(main.locator(".home-charts .chart-card")).toHaveCount(2);

  // Price check: a sentence, bars with exactly one band marked as this home, and the key.
  const price = main.locator('[data-chart="price"]');
  await expect(price.getByRole("heading", { name: "Price check" })).toBeVisible();
  await expect(price.locator(".chart-lead")).toHaveText(/(\$[\d,]+ (below|above) the middle rent|About the middle rent) for \d+ (studio|\d-bedroom) ads in Fenway\./);
  await expect(price.locator(".rent-hist-col span.is-home")).toHaveCount(1);
  expect(await price.locator(".rent-hist-col").count()).toBeGreaterThanOrEqual(2);
  await expect(price.locator(".rent-hist")).toHaveAttribute("aria-label", /This home \$[\d,]+, middle rent \$[\d,]+/);
  await expect(price.locator(".chart-key")).toContainText(/This home\s*\$[\d,]+/);
  await expect(price.locator(".chart-key")).toContainText(/Middle rent\s*\$[\d,]+/);
  // HUD's figure arrives with the area's full evidence file.
  await expect(price.locator(".chart-key")).toContainText(/HUD fair rent\s*\$[\d,]+/, { timeout: 15000 });
  await expect(price).toContainText("not a market price");
  // Numbers view: the same bands as a table, with this home's band named.
  await price.getByRole("button", { name: "Numbers" }).click();
  await expect(price.locator(".num-table tr.is-selected")).toContainText("(this home)");
  await expect(price.locator(".rent-hist")).toHaveCount(0);
  await price.getByRole("button", { name: "Chart" }).click();
  await expect(price.locator(".rent-hist")).toBeVisible();

  // Getting there: seven places, minutes on foot, then by bike (never longer than on foot).
  const travel = main.locator('[data-chart="travel"]');
  await expect(travel.getByRole("heading", { name: "Getting there" })).toBeVisible({ timeout: 15000 });
  const rows = travel.locator(".travel-bars li");
  await expect(rows).toHaveCount(7);
  await expect(travel.locator(".chart-lead")).toHaveText(/ is closest: \d+ min on foot/);
  const minutes = async () => (await rows.locator(".type-row > strong").allInnerTexts()).map((t) => Number(t.replace(/\D/g, "")));
  const walk = await minutes();
  expect([...walk].sort((a, b) => a - b)).toEqual(walk); // nearest first
  await travel.getByRole("button", { name: "Bike" }).click();
  const bike = await minutes();
  bike.forEach((m, i) => expect(m).toBeLessThanOrEqual(walk[i]));
  await expect(travel).toContainText("Bus and subway times are not in the data yet.");

  const text = await main.locator(".home-charts").innerText();
  expect(text).not.toMatch(/\bNaN\b|\bundefined\b|\bnull\b|\[object Object\]/);
  await noSidewaysScroll(page);
});

test("a size with too few ads says so instead of drawing a thin graph", async ({ page }) => {
  await exploreArea(page, "Back Bay");
  await bedsPicker(page).selectOption("3");
  await page.locator(".home-card").first().getByRole("button", { name: /View details/ }).click();
  const price = page.locator('main.property-v41 [data-chart="price"]');
  await expect(price.locator(".chart-lead")).toContainText(/Too few ads to compare\. Only \d other 3-bedroom ads? in Back Bay/);
  await expect(price.locator(".rent-hist")).toHaveCount(0);
  await expect(price).toContainText("A fair picture needs at least 8 ads");
});

test("Compare has one score graph per home, with no total and no winner", async ({ page }) => {
  await exploreArea(page, "Mission Hill");
  await page.locator(".home-card").first().getByRole("button", { name: /View details/ }).click();
  await page.locator("main.property-v41").getByRole("button", { name: "Compare", exact: true }).click();
  const section = page.getByRole("region", { name: "How each home scores" });
  const cards = section.locator('[data-chart="scores"]');
  await expect(cards).toHaveCount(2);
  for (const card of await cards.all()) {
    // Five home-level scores each; the neighborhood safety rank is not one of them.
    await expect(card.locator(".score-bars li")).toHaveCount(5);
    await expect(card).not.toContainText("Safety");
    await expect(card.locator(".score-bars")).toContainText(/\d{1,2}\/10|Data unavailable|Not verified|Coming later|No records found/);
    await expect(card.locator(".chart-lead")).toHaveText(/Ahead on \d of \d scores against /);
    await expect(card).toContainText("There is no overall score.");
  }
  // "Ahead" is a strict win: the two cards can never both be ahead on the same row.
  const aheadRows = async (i: number) => cards.nth(i).locator(".score-bars li", { hasText: "Ahead" }).locator("span > strong").allInnerTexts();
  const [a, b] = [await aheadRows(0), await aheadRows(1)];
  expect(a.filter((label) => b.includes(label))).toEqual([]);
  expect((await section.innerText())).not.toMatch(/\bNaN\b|\bundefined\b|\bnull\b|winner|overall score:/i);
  await noSidewaysScroll(page);
});

test("Explore says when more homes sit just above the budget", async ({ page }) => {
  await page.goto("./#explore");
  await expect(page.locator(".home-card").first()).toBeVisible();
  await page.getByRole("button", { name: "More filters" }).click();
  await areaPicker(page).selectOption("Fenway");
  await bedsPicker(page).selectOption("2");
  // Default budget is $3,000: two Fenway homes with 2+ bedrooms, and 33 more above it.
  // The count card names the filters that hide homes (Ved, Dec 7): "2 of 640 homes · Fenway · …".
  await expect(page.locator(".nq-status h2")).toHaveText(/^2 of 640 homes · Fenway · up to \$3,000 · 2\+ bedrooms$/);
  const tip = page.locator(".widen-tip");
  await expect(tip).toContainText("33 more 2+ bedroom homes in Fenway ask more than $3,000, from $3,200.");
  await tip.getByRole("button", { name: "Show homes up to $3,500" }).click();
  await expect(page.locator(".nq-status h2")).toHaveText(/^9 of 640 homes · Fenway · up to \$3,500 · 2\+ bedrooms$/);
  await expect(page.locator(".widen-tip")).toHaveCount(0);
  // A long list never shows the line.
  await areaPicker(page).selectOption("Allston");
  await bedsPicker(page).selectOption("0");
  await expect(page.locator(".widen-tip")).toHaveCount(0);
});

test("Home: the building card's address opens Landlords with that address checked", async ({ page }) => {
  // Logic: the box works right on Home; Landlords reads the hand-off once (sessionStorage).
  await page.goto("./");
  const box = page.getByRole("searchbox", { name: "Boston address" });
  await box.fill("1152 Commonwealth Ave");
  await box.press("Enter");
  await expect(page).toHaveURL(/#landlords$/);
  await expect(page.locator("#address-field")).toHaveValue("1152 Commonwealth Ave");
  await noSidewaysScroll(page);
});


test("Home: tapping the bird plays its hop (the banner URL switches between the two hop targets)", async ({ page }) => {
  // Logic (Dec 7 night): the banner is one <img>; the tap swaps #hop-a / #hop-b so the SVG's :target jump plays.
  await page.goto("./");
  const banner = page.locator("img.hero-banner");
  const bird = page.getByRole("button", { name: "Tap the NestQ bird" });
  await bird.click();
  await expect(banner).toHaveAttribute("src", /nestq-banner\.svg#hop-a$/);
  await bird.click();
  await expect(banner).toHaveAttribute("src", /nestq-banner\.svg#hop-b$/);
});

test("every map opens full screen (only the map) and the exit button puts it back", async ({ page }) => {
  // Logic (Dec 7 night): the map card becomes a fixed layer over the window; the page layout is untouched.
  await page.goto("./#neighborhoods");
  const toggle = page.getByRole("button", { name: "Full screen" });
  await toggle.click();
  const panel = page.locator(".city-panel.is-fullscreen");
  await expect(panel).toHaveCount(1);
  // It fills the window: in real browser full screen the window itself grows to the screen, so compare
  // with the current window width, not the test's starting viewport.
  await expect(panel).toHaveCSS("position", "fixed");
  await expect.poll(async () => {
    const box = await panel.boundingBox();
    const win = await page.evaluate(() => window.innerWidth);
    return !!box && Math.round(box.x) === 0 && Math.round(box.y) === 0 && box.width >= win * 0.95;
  }, { timeout: 10000 }).toBe(true);
  // Only the map is left: the toolbar is hidden and one exit button floats on the map.
  await expect(panel.locator(".city-toolbar")).toBeHidden();
  await page.getByRole("button", { name: "Exit full screen" }).click();
  await expect(page.locator(".city-panel.is-fullscreen")).toHaveCount(0);
});
