import { test, expect } from "@playwright/test";

// Syntax: test receives an isolated browser page; expect waits for visible state.
// Logic: exercise renter outcomes, not copies of implementation details.
// Connection: these checks guard the demo as real data replaces the samples.
test("complete mentor journey, save and download", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/");
  await page
    .getByRole("button", { name: "EXPLORE BOSTON →", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "COMMONWEALTH AVE", exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "SAVE HOME", exact: true }).click();
  await page.getByRole("button", { name: /Select Beacon St/ }).click();
  await page.getByRole("button", { name: "SAVE HOME", exact: true }).click();
  await page.getByRole("button", { name: /Select Commonwealth Ave/ }).click();
  await page
    .getByRole("button", { name: "VIEW EVIDENCE →", exact: true })
    .click();
  await expect(page.getByText("A cold evening after class.")).toBeVisible();
  await expect(
    page.getByText(/The record does not tell us whether it was fixed/),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "ADD TO COMPARE →", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "THE TRADE-OFF" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "REVIEW DECISION →" }).click();
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "SAVE DECISION SUMMARY →" }).click();
  expect((await download).suggestedFilename()).toBe("RIAI-demo-024.txt");
  await expect(
    page.getByRole("link", { name: /OPEN BOSTON RENTAL SEARCH/ }),
  ).toHaveAttribute("href", "https://www.zillow.com/boston-ma/rentals/");
  await page.getByRole("button", { name: /^SHORTLIST/ }).click();
  await expect(
    page.getByRole("heading", { name: "KEEP WHAT MATTERS." }),
  ).toBeVisible();
  await page.reload();
  await expect(page.getByText("SHORTLIST / 2 HOMES")).toBeVisible();
  expect(errors).toEqual([]);
});

test("preferences extract, no results recover, filtered detail stays selected", async ({
  page,
}) => {
  await page.goto("/#explore");
  await page
    .getByRole("button", { name: "EDIT PREFERENCES", exact: true })
    .click();
  await page
    .getByLabel("Your preferences", { exact: true })
    .fill("Brookline, under $2,700, within 25 minutes. Quiet evenings.");
  await page.getByRole("button", { name: "EXTRACT DEMO LABELS →" }).click();
  await expect(page.getByLabel("Maximum monthly rent ($)")).toHaveValue("2700");
  await page.getByRole("button", { name: "APPLY & EXPLORE →" }).click();
  await expect(
    page.getByRole("heading", { name: "BEACON ST", exact: true }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "VIEW EVIDENCE →", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "BEACON ST", exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "← BACK TO MAP" }).click();
  await page
    .getByRole("button", { name: "EDIT PREFERENCES", exact: true })
    .click();
  await page.getByLabel("Maximum monthly rent ($)").fill("1000");
  await page.getByRole("button", { name: "APPLY & EXPLORE →" }).click();
  await expect(
    page.getByRole("heading", { name: "LET’S WIDEN THE MAP." }),
  ).toBeVisible();
  await page.getByRole("button", { name: "RESET DEMO FILTERS" }).click();
  await expect(
    page.getByRole("region", { name: "Schematic Boston housing map" }),
  ).toBeVisible();
});

test("roommates require opt-in and never send an actual introduction", async ({
  page,
}) => {
  await page.goto("/#shortlist");
  await expect(
    page.getByRole("button", { name: "PREVIEW INTRODUCTION →" }),
  ).toHaveCount(0);
  await page.getByLabel("Show demo roommate matches").check();
  await page
    .getByRole("button", { name: "PREVIEW INTRODUCTION →" })
    .first()
    .click();
  await expect(page.getByText(/No message was sent/)).toBeVisible();
  await page.getByLabel("Show demo roommate matches").uncheck();
  await expect(
    page.getByRole("button", { name: "PREVIEW INTRODUCTION →" }),
  ).toHaveCount(0);
  await expect(page.getByText(/No message was sent/)).toHaveCount(0);
});

test("comparison swaps homes without duplicates", async ({ page }) => {
  await page.goto("/#compare");
  await page.getByLabel("Home B", { exact: true }).selectOption("031");
  await expect(page.getByRole("heading", { name: "PARK DR" })).toBeVisible();
  await expect(
    page.getByText(/Difference: \$100\/month · 3 minutes/),
  ).toBeVisible();
  await expect(
    page.getByLabel("Home B").locator('option[value="024"]'),
  ).toHaveCount(0);
});

test("browser back, escape and keyboard skip work", async ({ page }) => {
  await page.goto("/");
  await page
    .getByRole("button", { name: "EXPLORE BOSTON →", exact: true })
    .click();
  await page
    .getByRole("button", { name: "EDIT PREFERENCES", exact: true })
    .click();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page.goBack();
  await expect(
    page.getByRole("heading", { name: /RENTAL UNCERTAINTY/ }),
  ).toBeVisible();
  await page.getByRole("link", { name: "Skip to content" }).focus();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/$/);
});

test("all source screens, assets and responsive widths", async ({
  page,
}, info) => {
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
    await page.goto(`/#${screen}`);
    await page.evaluate(() => document.fonts.ready);
    await expect(page.locator("main h1").first()).toBeVisible();
    const assets = await page.locator("main img").evaluateAll((images) =>
      images.map((node) => {
        const img = node as HTMLImageElement;
        return {
          src: img.getAttribute("src"),
          complete: img.complete && img.naturalWidth > 0,
          width: img.getBoundingClientRect().width,
        };
      }),
    );
    for (const img of assets) {
      expect(img.complete).toBe(true);
      expect(img.src).toMatch(/^\/design\//);
      const expected = img.src?.includes("selected-marker")
        ? 46
        : img.src?.includes("bu-marker")
          ? 34
          : img.src?.includes("brand-marker")
            ? 44
            : 30;
      expect(img.width).toBeCloseTo(expected, 0);
    }
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      ),
    ).toBe(true);
    await page.screenshot({
      path: info.outputPath(`${screen}.png`),
      fullPage: true,
    });
  }
});

test("map resizes while evidence and selection remain usable", async ({
  page,
}, info) => {
  await page.goto("/#explore");
  const map = page.getByRole("region", {
    name: "Schematic Boston housing map",
  });
  const before = await map.boundingBox();
  await page.getByRole("button", { name: "EXPAND MAP", exact: true }).click();
  await expect(page.getByLabel("Map space percentage")).toHaveValue("65");
  const after = await map.boundingBox();
  expect(
    info.project.name === "mobile" ? after!.height : after!.width,
  ).toBeGreaterThan(
    info.project.name === "mobile" ? before!.height : before!.width,
  );
  await page.getByRole("button", { name: /Select Beacon St/ }).click();
  await expect(
    page.getByRole("heading", { name: "BEACON ST", exact: true }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "FOCUS ON EVIDENCE", exact: true })
    .click();
  await expect(page.getByLabel("Map space percentage")).toHaveValue("30");
  if (info.project.name !== "mobile") {
    await page
      .getByRole("separator", { name: "Resize map and evidence panels" })
      .focus();
    await page.keyboard.press("ArrowRight");
    await expect(page.getByLabel("Map space percentage")).toHaveValue("35");
  }
});

test("public evidence keeps source dates, unknowns and bounded filters", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/#landlords");
  await expect(
    page.getByRole("heading", { name: "LANDLORD & PROPERTY EVIDENCE" }),
  ).toBeVisible();
  await page
    .locator("summary")
    .filter({ hasText: "Inspect public examples" })
    .click();
  await expect(page.getByText("6 OF 6 EXAMPLES SHOWN")).toBeVisible();
  await expect(page.locator(".public-report")).toHaveCount(6);
  await expect(
    page.getByText("Not provided in this feed", { exact: true }),
  ).toHaveCount(6);
  await page
    .getByLabel("Search address or recorded owner")
    .fill("no-such-address-test");
  await expect(page.locator(".public-report")).toHaveCount(0);
  await expect(
    page.getByText(/this is not proof there are no records/),
  ).toBeVisible();
  await page.getByLabel("Search address or recorded owner").fill("");
  await page
    .getByRole("combobox", { name: "Area of public records" })
    .selectOption("Brighton");
  await expect(page.locator(".public-report")).toHaveCount(6);
  await page
    .locator(".public-report details")
    .first()
    .getByText("What should I check?")
    .click();
  await expect(
    page.getByRole("link", { name: "READ SOURCE RECORD ↗" }).first(),
  ).toHaveAttribute("href", /data\.boston\.gov\/api/);
  await page
    .locator(".lab-plot details")
    .first()
    .locator(":scope > summary")
    .click();
  await expect(page.locator(".lab-plot table").first()).toBeVisible();
  expect(errors).toEqual([]);
});

test("landlord graphs share filters and demo reviews refresh with context", async ({
  page,
}, info) => {
  await page.goto("/#landlords");
  await page
    .locator(".lab-plot")
    .nth(1)
    .locator(".recharts-bar-rectangle path")
    .first()
    .click();
  await expect(
    page.getByRole("combobox", { name: "Report type" }),
  ).not.toHaveValue("All types");
  await page
    .getByRole("button", { name: "RESET FOCUS ↺", exact: true })
    .click();
  await page
    .locator(".lab-plot")
    .first()
    .locator(".recharts-line-dot")
    .nth(2)
    .click();
  await expect(
    page.getByRole("button", { name: "Clear month ×" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Clear month ×" }).click();
  await page
    .getByRole("button", { name: "Generate demo review →", exact: true })
    .first()
    .click();
  await expect(page.locator(".lab-answer").first()).toContainText("Allston");
  await page
    .getByRole("button", { name: "Show another example →", exact: true })
    .first()
    .click();
  await expect(page.locator(".lab-answer").first()).toContainText(
    "just arrived",
  );
  await page
    .getByRole("combobox", { name: "Area of public records" })
    .selectOption("Mission Hill");
  await expect(page.locator(".lab-answer")).toHaveCount(0);
  await page
    .getByRole("combobox", { name: "Recorded year" })
    .selectOption("2025");
  await page
    .getByRole("combobox", { name: "Report type" })
    .selectOption("Housing Complaints");
  await page
    .getByRole("button", { name: "Generate demo review →", exact: true })
    .first()
    .click();
  await expect(page.locator(".lab-answer").first()).toContainText(
    "Mission Hill, 2025",
  );
  await page
    .locator(".lab-plot summary")
    .filter({ hasText: "Numbers & source" })
    .first()
    .click();
  await page
    .locator(".lab-plot table")
    .first()
    .getByRole("button", { name: "2025-03", exact: true })
    .click();
  await expect(
    page.getByRole("button", { name: "Clear month ×" }),
  ).toBeVisible();
  await expect(page.locator(".lab-answer")).toHaveCount(0);
  await page.getByRole("button", { name: "Clear month ×" }).click();
  await page
    .getByRole("button", { name: "City code records", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Generate demo review →", exact: true })
    .click();
  await expect(page.locator(".lab-answer")).toContainText("citywide building/property");
  await page
    .getByRole("button", { name: "Student context", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Generate demo review →", exact: true })
    .click();
  await expect(page.locator(".lab-answer")).toContainText("41,123");
  await page.screenshot({
    path: info.outputPath("landlord-student.png"),
    fullPage: true,
  });
  await page
    .getByRole("button", { name: "Neighborhood reports", exact: true })
    .click();
  await page.screenshot({
    path: info.outputPath("landlord-lab.png"),
    fullPage: true,
  });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
});

test("neighborhood choice shows coverage and refines the demo homes", async ({
  page,
}) => {
  await page.goto("/#neighborhoods");
  await page.getByRole("button", { name: "Brookline", exact: true }).click();
  await expect(page.locator(".neighborhood-page")).toHaveClass(
    /theme-brookline/,
  );
  await expect(page.getByText(/unknown, not problem-free/)).toBeVisible();
  await page
    .getByRole("button", { name: "EXPLORE SAMPLE HOMES HERE →" })
    .click();
  await expect(
    page.getByRole("heading", { name: "BEACON ST", exact: true }),
  ).toBeVisible();
});
