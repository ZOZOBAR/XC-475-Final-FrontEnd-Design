import { test, expect, type Page } from "@playwright/test";
/**
 * @summary The Demo Day path on the v4 interface with real listings (brief 11):
 *   Explore → a listing → its evidence → Compare, plus the five-area scope and the safety card.
 * Syntax: Playwright tests; `addInitScript` runs before the page's own scripts, so the app starts
 *   in real-listing mode ("nestq-home-source" = "listings") instead of the suite's sample homes.
 *   Both projects run it, so every check holds at 1440 px and at 390 px.
 * Logic: these tests describe what must stay true after Siyu's v4 pages were joined to Dhruv's
 *   data: only quality-rule listings in the five areas are offered; a card names its matched
 *   building; the listing page shows evidence with statuses and no overall score; Compare shows
 *   the same facts side by side; every Neighborhoods tab uses one template and shows the
 *   provisional police-report rank with its limits; nothing on screen reads NaN or undefined.
 * Connection: src/pages/*.tsx, src/data/pilotAreas.ts (interfaceAreas), src/data/evidenceText.ts,
 *   public/evidence/*.json, public/buildings/violations.json. Old-screen specs that no longer
 *   apply are marked fixme in their own files and listed in the PR.
 */
const FIVE = ["Allston", "Brighton", "Fenway", "Back Bay", "Mission Hill"];
const NOT_OFFERED = ["Brookline", "Dorchester", "Roxbury", "Jamaica Plain", "South End"];

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("nestq-home-source", "listings"));
});

/** The Area select. Its <label> wraps the select, so the label text includes the option names;
 *  it is found by the label's first word instead of an exact label match. */
const areaPicker = (page: Page) => page.locator("label.form-field", { hasText: /^Area/ }).locator("select");
/** Opens Explore and narrows it to one area through the folded filter panel. */
async function exploreArea(page: Page, area: string) {
  await page.goto("./#explore");
  await expect(page.locator(".home-card").first()).toBeVisible();
  await page.getByRole("button", { name: "More filters" }).click();
  await areaPicker(page).selectOption(area);
  await page.getByLabel("Up to").selectOption("20000");
}
/** No raw missing-value text may reach the screen (contract section 5.2). */
async function expectNoRawGaps(page: Page) {
  const text = await page.locator("#main-view").innerText();
  expect(text).not.toMatch(/\bNaN\b|\bundefined\b|\[object Object\]|\bnull\b/);
}

test("Explore offers exactly the five areas and shows quality-rule listings with their building", async ({ page }) => {
  await page.goto("./#explore");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(/Explore Boston rentals|Homes for you/);
  await page.getByRole("button", { name: "More filters" }).click();
  // Logic: the picker is "All areas" plus the five, in the order of interfaceAreas. Nothing else.
  await expect(areaPicker(page).locator("option")).toHaveText(["All areas", ...FIVE]);
  // Logic: Explore opens with a $3,000 budget, which hides homes, so the card says how many of
  // the 640 are shown and names the filter. With no filter hiding anything it is the plain total.
  await expect(page.locator(".nq-status h2")).toHaveText("387 of 640 homes · up to $3,000");
  await page.getByLabel("Up to").selectOption("20000");
  // Logic: 640 shown listings in the five areas (Dhruv's quality rule, then the five-area scope).
  await expect(page.locator(".nq-status h2")).toHaveText("640 homes in five areas");

  // Logic: per-area counts from src/data/listing-quality.json; thin areas still list their homes.
  for (const [area, count] of [["Back Bay", 31], ["Mission Hill", 31], ["Fenway", 116]] as const) {
    await areaPicker(page).selectOption(area);
    // Logic: choosing an area hides the other areas' homes, so it is named the same way.
    await expect(page.locator(".nq-status h2")).toHaveText(`${count} of 640 homes · ${area}`);
  }
  // Logic: two filters hiding homes are both named, in a fixed order (area, budget, bedrooms).
  await page.getByLabel("Up to").selectOption("3000");
  await expect(page.locator(".nq-status h2")).toHaveText(/^\d+ of 640 homes · Fenway · up to \$3,000$/);
  await page.getByLabel("Up to").selectOption("20000");
  const card = page.locator(".home-card").first();
  // Logic: every shown listing has a verified building, so the card names its City-record address
  // and the rent against HUD fair rent. Cards carry no status pill and no score.
  // Dec 7: size · address on the meta line, the HUD fact in its own chip (full wording in its title).
  await expect(card.locator(".home-card-meta")).toHaveText(/^(Studio|\d+ beds?) · .+/);
  await expect(card.locator(".rent-chip")).toHaveText(/^(↓ \d+% under|↑ \d+% over) fair rent$|^At fair rent$/);
  await expect(card.locator(".rent-chip")).toHaveAttribute("title", /HUD fair rent/);
  await expect(card).not.toContainText("/10");
  await expect(page.locator(".home-card")).toHaveCount(6);
  await page.getByRole("button", { name: /Show \d+ more homes/ }).click();
  await expect(page.locator(".home-card")).toHaveCount(12);
  await expectNoRawGaps(page);
});

test("a thin area with a tight budget shows the empty state, not a broken list", async ({ page }) => {
  await exploreArea(page, "Back Bay");
  await page.getByLabel("Up to").selectOption("1500");
  await expect(page.getByRole("heading", { name: "Let's widen the map." })).toBeVisible();
  await page.getByRole("button", { name: "Reset demo filters" }).click();
  await expect(page.locator(".home-card").first()).toBeVisible();
});

test("a listing page shows its evidence with statuses, building records and no overall score", async ({ page }) => {
  await exploreArea(page, "Back Bay");
  await page.locator(".home-card").first().getByRole("button", { name: /View details/ }).click();
  const main = page.locator("main.property-v41");
  await expect(main.getByRole("heading", { level: 1 })).toHaveText(/in Back Bay$/);

  // Status card: nearest T stop with a routed walk, and the matched building's address.
  const summary = main.getByRole("region", { name: "Summary" });
  await expect(summary).toContainText(/\d+ min walk/);
  await expect(summary).toContainText("Building matched to City records. The unit is not known.");
  // The routed walk to BU arrives with the area's full evidence file.
  await expect(summary).toContainText(/\d+ min walk to BU Charles River Campus · no transit times yet/, { timeout: 15000 });

  // Costs: rent against HUD fair rent, named as such.
  await expect(main.locator(".bento-card", { has: page.getByRole("heading", { name: "Costs" }) })).toContainText(/HUD fair rent for a (studio|\dBR) in ZIP \d{5}/);

  // How it compares: category scores, each alone; missing ones show a status phrase.
  const compares = main.locator(".bento-card", { has: page.getByRole("heading", { name: "How it compares" }) });
  // Dec 7: the score sits in its own column (meter + "n/10"), no longer after a " · ".
  await expect(compares.locator("li", { hasText: "Price vs Back Bay" })).toContainText(/\d+\/10/);
  await expect(compares).toContainText("There is no overall score.");
  await expect(compares).not.toContainText(/overall score:|total score|\bOverall\b \d/i);
  // The safety row is about the neighborhood and is labelled as an area-level figure.
  const safety = compares.locator("li", { hasText: "Safety · Back Bay as a whole" });
  await expect(safety).toContainText("the same for every home in Back Bay, not about this building");
  await expect(safety.locator(".status-label")).toHaveText("Area-level");

  // Reserved walk section: the two routed times exist, the other six stay unknown.
  const walk = main.getByRole("region", { name: "Within a 15-minute walk" });
  await expect(walk.locator(".walk-card", { hasText: "T stop" })).toContainText(/\d+ min/);
  await expect(walk.locator(".walk-card", { hasText: "BU" })).toContainText(/\d+ min/, { timeout: 15000 });
  // Logic: the six place cards are filled from public/walk/<area>.json: each shows routed minutes
  // or "None" within 15 minutes, never a dash, and a card with places opens a named list.
  await expect(walk.locator(".walk-card.is-pending")).toHaveCount(0, { timeout: 15000 });
  for (const label of ["Groceries", "Pharmacy", "Cafés", "Laundry", "Gym", "Park"])
    await expect(walk.locator(".walk-card", { hasText: label })).toContainText(/\d+ min|None/);
  const cafes = walk.locator(".walk-card", { hasText: "Cafés" });
  // Dec 7 evening (Figma H′): "Show all" opens Cafés as the main card; the other seven become pills;
  // ✕ ("Close Cafés") or Esc closes it again.
  await cafes.getByRole("button", { name: /Show|All/ }).click();
  const open = walk.locator(".walk-card.is-open");
  await expect(open.locator(".walk-list li").first()).toContainText(/\d+ min/);
  await expect(walk.locator(".walk-card.is-pill")).toHaveCount(7);
  await open.getByRole("button", { name: "Close Cafés" }).click();
  await expect(walk.locator(".walk-list")).toHaveCount(0);
  await cafes.getByRole("button", { name: /Show|All/ }).click();
  await expect(walk.locator(".walk-card.is-open")).toHaveCount(1);
  await page.keyboard.press("Escape");
  await expect(walk.locator(".walk-card.is-open")).toHaveCount(0);

  // Building records: RentSmart counts with the "not resolved" caveat, open/closed building-code
  // violations (or the shared "No records found"), and the owner-of-record caveat.
  const records = main.locator(".bento-card", { has: page.getByRole("heading", { name: "Building records" }) });
  await expect(records).toContainText("A record does not say whether something was repaired.");
  await expect(records.locator("li", { hasText: "Building-code violations" })).toContainText(/\d+ open, \d+ closed|No records found/, { timeout: 15000 });
  await expect(records.locator("li", { hasText: "Owner of record" })).toContainText(/may not manage the building|Data unavailable|Not verified|No records found/);
  const zillow = records.getByRole("link", { name: /This building on Zillow/ });
  await expect(zillow).toHaveAttribute("href", /^https:\/\/www\.zillow\.com\/homes\/for_rent\//);
  await expect(zillow).toHaveAttribute("rel", "noopener noreferrer");
  await expectNoRawGaps(page);
  // The page never scrolls sideways (checked at both project widths).
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
});

test("Compare puts two listings side by side with evidence rows and no winner beyond rent and beds", async ({ page }) => {
  await exploreArea(page, "Mission Hill");
  await page.locator(".home-card").first().getByRole("button", { name: /View details/ }).click();
  await page.locator("main.property-v41").getByRole("button", { name: "Compare", exact: true }).click();
  const table = page.getByRole("region", { name: "Comparison" });
  await expect(table.getByRole("columnheader")).toHaveCount(3);
  await expect(table.getByRole("row", { name: /Getting around/ })).toContainText(/min walk|Route not verified/);
  await expect(table.getByRole("row", { name: /Against fair rent/ })).toContainText(/HUD fair rent|Data unavailable/);
  // Logic: a building cell is a City-record address for a verified match, else "Not verified".
  const building = table.locator("tr", { has: page.locator("th", { hasText: /^Building$/ }) }).locator("td");
  await expect(building).toHaveCount(2);
  for (const cell of await building.all()) await expect(cell).toHaveText(/\S+/);
  // Only rent and bedrooms can be marked "better"; evidence rows never crown a home.
  for (const label of ["Getting around", "Against fair rent", "Building"])
    await expect(table.locator("tr", { has: page.locator("th", { hasText: new RegExp("^" + label + "$") }) }).locator("td.is-better")).toHaveCount(0);
  await expect(table).not.toContainText("/10");
  await expectNoRawGaps(page);
});

test("Neighborhoods has five tabs on one template, each with the provisional police-report rate", async ({ page }) => {
  await page.goto("./#neighborhoods");
  await expect(page.getByRole("tab")).toHaveText(FIVE);
  let template: string[] | null = null;
  for (const area of FIVE) {
    await page.getByRole("tab", { name: area }).click();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(area);
    // Same section order on every area (Allston/Fenway template): compare the h2 outline with the
    // area name replaced, so Back Bay and Mission Hill cannot fall back to another layout.
    const outline = (await page.locator("main.neighborhoods-page-v3 h2").allInnerTexts()).map((t) => t.replaceAll(area, "<area>"));
    expect(outline).toEqual(["<area> right now", "What's in <area>", "A weekday in <area>", "Is <area> for you?"]);
    template ??= outline;
    expect(outline).toEqual(template);

    // Dec 7: the card shows the rate per 1,000 residents, no 1–10 rank.
    const card = page.locator(".bento-card", { has: page.getByRole("heading", { name: "Police reports in " + area }) });
    await expect(card.locator(".big-number")).toHaveText(/^\d+(\.\d+)?$/, { timeout: 15000 });
    await expect(card.locator(".status-label")).toHaveText("Provisional");
    await expect(card).toContainText("Under team review.");
    await expect(card).toContainText("It says nothing about a building or a street");
    await expect(card.locator(".source-line")).toContainText(/Boston Police Department/i);
  }
  // Back Bay: the visitor caveat is on the card itself, not only behind the info button.
  await page.getByRole("tab", { name: "Back Bay" }).click();
  const backBay = page.locator(".bento-card", { has: page.getByRole("heading", { name: "Police reports in Back Bay" }) });
  await expect(backBay).toContainText("Why Back Bay can look high");
  await expect(backBay).toContainText("areas with many visitors");
  // All five caveats from the data build open behind the info button.
  await backBay.getByLabel("About this rank").click();
  await expect(backBay.locator(".info-tip-card li")).toHaveCount(5);
  // Back Bay's live cards use its own station, never Fenway's Kenmore (contract trap 2).
  await expect(page.getByRole("heading", { name: "Next trains · Copley" })).toBeVisible();
  // Its area records are not imported: the map says so instead of showing an empty picker.
  // Dec 7: one quiet line (.record-note) with the status pill.
  await expect(page.locator(".record-note")).toContainText("Data unavailable");
  // The rent card counts the listings Explore shows.
  await expect(page.locator(".rn-card", { hasText: "Rent in Back Bay" })).toContainText("median of 31 listings");
  await expectNoRawGaps(page);
});

test("no screen offers an area outside the five or contradicts the safety rank", async ({ page }) => {
  // An answer saved by an older version of the site names an area that is no longer offered.
  await page.addInitScript(() =>
    localStorage.setItem("nestq-service-answers", JSON.stringify({ area: "Brookline", budget: 3000, beds: 0, moveIn: "", priorities: [] })),
  );
  for (const screen of ["explore", "neighborhoods", "landlords", "compare", "shortlist"]) {
    await page.goto("./#" + screen);
    await expect(page.locator("main h1").first()).toBeVisible();
    const view = page.locator("#main-view");
    for (const name of NOT_OFFERED)
      await expect(view.getByRole("button", { name, exact: true }).or(view.getByRole("tab", { name, exact: true })).or(view.getByRole("option", { name, exact: true }))).toHaveCount(0);
    await expect(view).not.toContainText("Not a score or a safety rating");
    await expect(view).not.toContainText("All Boston neighborhoods");
  }
  // Logic: the stale Brookline answer became "All areas", so Explore still lists homes.
  await page.goto("./#explore");
  await expect(page.locator(".home-card").first()).toBeVisible();
});

/**
 * Syntax: fills the Landlords search box, submits, and reads the result region.
 * Logic (Dhruv, 2026-12-06): "Check this address" searches every residential building in Boston,
 *   not a sample. A residential address shows its three cards with records; a university address
 *   is named as non-residential with its owner and no invented history; a number that is not on
 *   record offers other addresses on the street; a street with no number asks for one.
 * Connection: src/components/BuildingCheck.tsx, src/data/buildingLookup.ts, public/buildings/*.
 */
test("Landlords: check this address answers for any Boston building", async ({ page }) => {
  await page.goto("./#landlords");
  const field = page.locator("#address-field");
  const check = page.getByRole("button", { name: "Check this address" });
  const result = page.locator(".building-check");

  await field.fill("1152 Commonwealth Ave");
  await check.click();
  await expect(result.getByRole("heading", { level: 2 })).toHaveText("1152 Commonwealth Av", { timeout: 20000 });
  await expect(result).toContainText("Apartment building, 7+ units");
  await expect(result).toContainText(/\d+\s*city reports? since December 2021/);
  await expect(result).toContainText(/Building upkeep · \d{1,2}\/10/);
  await expect(result).toContainText("A report is not proof of a problem today.");
  await expect(result).not.toContainText(/NaN|undefined|Not verified/);

  await field.fill("10 Buick Street");
  await check.click();
  await expect(result).toContainText("not a rental building in City records", { timeout: 20000 });
  await expect(result).toContainText("TRUSTEES OF BOSTON UNIVERSITY");
  await expect(result).not.toContainText(/\/10/);

  await field.fill("37 Wadsworth St");
  await check.click();
  await expect(result).toContainText("No building is on record at that number", { timeout: 20000 });
  await result.locator(".suggestions button").first().click();
  await expect(result.getByRole("heading", { level: 2 })).toBeVisible({ timeout: 20000 });

  await field.fill("Commonwealth Ave");
  await check.click();
  await expect(result).toContainText("Add the house number");
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true);
});
