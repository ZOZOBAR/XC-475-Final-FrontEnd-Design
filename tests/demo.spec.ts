import { test, expect } from "@playwright/test";

// Syntax: isolated browser contexts and user actions assert visible outcomes.
// Logic: guard renter flows, evidence boundaries and the actual new design.
// Connection: the same checks run locally and in the MVP1-Final CI branch.
test("complete CIVUE journey, save, compare, checklist and download", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("./");
  await page
    .getByRole("button", { name: "Explore homes →", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "Explore Boston rentals" }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Save Commonwealth Ave", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Save Beacon St", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Open Commonwealth Ave", exact: true })
    .click();
  await expect(page.getByText("A cold evening after class.")).toBeVisible();
  await expect(
    page.getByText(/record does not tell us whether it was fixed/),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Compare", exact: true })
    .last()
    .click();
  await expect(
    page.getByRole("heading", { name: "Compare homes, not just prices." }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Review decision →", exact: true })
    .click();
  await page.getByLabel("Total move-in costs", { exact: true }).check();
  await expect(page.getByText(/1 of 4 review steps marked/)).toBeVisible();
  await page.getByRole("button", { name: "Save notes", exact: false }).click();
  await page
    .getByLabel("Decision notes")
    .fill("Ask about utilities and heating repairs.");
  await page
    .getByRole("button", { name: "Prepare questions", exact: false })
    .click();
  await expect(
    page.getByText("Which utilities are included in the monthly rent?"),
  ).toBeVisible();
  const pending = page.waitForEvent("download");
  await page
    .getByRole("button", { name: "Save decision summary →", exact: true })
    .click();
  expect((await pending).suggestedFilename()).toBe("CIVUE-demo-024.txt");
  await page
    .getByRole("button", { name: "Continue to verification →", exact: true })
    .click();
  await expect(
    page.getByText("Bring these questions to your tour."),
  ).toBeVisible();
  await page.getByRole("button", { name: /^Shortlist/ }).click();
  await expect(page.getByText("Your shortlist / 2 sample homes")).toBeVisible();
  await page.reload();
  await expect(page.getByText("Your shortlist / 2 sample homes")).toBeVisible();
  expect(errors).toEqual([]);
});

test("preferences parse, refine and recover from an empty map", async ({
  page,
}) => {
  await page.goto("./#explore");
  await page.getByRole("button", { name: "More filters", exact: true }).click();
  await page
    .getByLabel("Your preferences", { exact: true })
    .fill("Brookline, under $2,700, within 25 minutes. Quiet evenings.");
  await page.getByRole("button", { name: "EXTRACT DEMO LABELS →" }).click();
  await expect(page.getByLabel("Maximum monthly rent ($)")).toHaveValue("2700");
  await page.getByRole("button", { name: "APPLY & EXPLORE →" }).click();
  await expect(
    page.getByRole("heading", { name: "1 homes match" }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Open Beacon St", exact: true })
    .click();
  await expect(
    page.getByText("Beacon St · Brookline", { exact: true }),
  ).toBeVisible();
  await expect(page.getByRole("main")).toContainText(
    "Brookline · public context",
  );
  await page
    .getByRole("button", { name: "Back to explore / Brookline, Boston area" })
    .click();
  await page.getByRole("button", { name: "More filters", exact: true }).click();
  await page.getByLabel("Maximum monthly rent ($)").fill("1000");
  await page.getByRole("button", { name: "APPLY & EXPLORE →" }).click();
  await expect(
    page.getByRole("heading", { name: "Let's widen the map." }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Reset demo filters", exact: true })
    .click();
  await expect(
    page.getByRole("region", { name: "Schematic Boston housing map" }),
  ).toBeVisible();
});

test("bedroom, area and date controls preserve honest availability", async ({
  page,
}) => {
  await page.goto("./");
  await page.getByLabel("Location", { exact: true }).selectOption("Allston");
  await page.getByLabel("Monthly budget", { exact: true }).fill("3000");
  await page.getByLabel("Move-in date", { exact: true }).fill("2027-01-01");
  await page
    .getByRole("button", { name: "Explore homes →", exact: true })
    .click();
  await page.getByLabel("Bedrooms", { exact: true }).selectOption("2");
  await expect(
    page.getByRole("heading", { name: "1 homes match" }),
  ).toBeVisible();
  await expect(
    page.getByText(/target date 2027-01-01 \(planning only\)/),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Open Brighton Ave", exact: true }),
  ).toHaveCount(0);
  await page
    .getByLabel("Neighborhood", { exact: true })
    .selectOption("Brighton");
  await expect(
    page.getByRole("heading", { name: "Let's widen the map." }),
  ).toBeVisible();
});

test("roommates require opt-in and introduction never sends", async ({
  page,
}) => {
  await page.goto("./#shortlist");
  await expect(
    page.getByRole("button", { name: "Preview introduction →" }),
  ).toHaveCount(0);
  await page.getByLabel("Show demo roommate matches").check();
  await page
    .getByRole("button", { name: "Preview introduction →" })
    .first()
    .click();
  await expect(page.getByText(/No message was sent/)).toBeVisible();
  await page.getByLabel("Show demo roommate matches").uncheck();
  await expect(page.getByText(/No message was sent/)).toHaveCount(0);
});

test("comparison uses distinct homes and arithmetic, not a forced winner", async ({
  page,
}) => {
  await page.goto("./#compare");
  await page.getByLabel("Home B", { exact: true }).selectOption("031");
  await expect(
    page.getByText("$100/month · 3 minutes difference. No forced winner."),
  ).toBeVisible();
  await expect(
    page.getByLabel("Home B", { exact: true }).locator('option[value="024"]'),
  ).toHaveCount(0);
  await page.getByLabel("Home B", { exact: true }).selectOption("018");
  const context = page.locator(".comparison-context");
  await context
    .locator("summary")
    .filter({ hasText: "Brookline · public context" })
    .click();
  await expect(context).toContainText("Brookline is outside Boston");
  await expect(context).not.toContainText("0 source rows");
});

test("browser Back, modal Escape and skip navigation work", async ({
  page,
}) => {
  await page.goto("./");
  await page
    .getByRole("button", { name: "Explore homes →", exact: true })
    .click();
  await page.getByRole("button", { name: "More filters", exact: true }).click();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page.goBack();
  await expect(
    page.getByRole("heading", { name: "Know Before You Rent." }),
  ).toBeVisible();
  await page.getByRole("link", { name: "Skip to content" }).focus();
  await page.keyboard.press("Enter");
  await expect(page.locator("#main-view")).toBeFocused();
});

test("all eight screens, exact fonts, assets and responsive width", async ({
  page,
}, info) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("response", (r) => {
    if (r.status() >= 400) errors.push(r.url());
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
    await page.goto("./#" + screen);
    await expect(page.locator("main h1").first()).toBeVisible();
    await page.evaluate(async () => {
      await Promise.all([
        document.fonts.load('400 16px "DM Sans"'),
        document.fonts.load('600 12px "IBM Plex Mono"'),
      ]);
      await document.fonts.ready;
    });
    await page
      .locator("main img")
      .evaluateAll((images) =>
        Promise.all(images.map((img) => (img as HTMLImageElement).decode())),
      );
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
      expect(img.src).toMatch(/\/civue\//);
      expect(img.width).toBeGreaterThan(0);
    }
    expect(
      await page
        .locator("main h1")
        .first()
        .evaluate((el) => getComputedStyle(el).fontFamily),
    ).toContain("DM Sans");
    expect(
      await page.evaluate(
        () =>
          document.fonts.check('400 16px "DM Sans"') &&
          document.fonts.check('600 12px "IBM Plex Mono"'),
      ),
    ).toBe(true);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    await page.screenshot({
      path: info.outputPath(screen + ".png"),
      fullPage: true,
    });
  }
  expect(errors).toEqual([]);
});

test("map selects, resizes, zooms and recenters without losing result data", async ({
  page,
}, info) => {
  await page.goto("./#explore");
  const map = page.getByRole("region", {
    name: "Schematic Boston housing map",
  });
  const before = await map.boundingBox();
  await page
    .getByRole("button", { name: "Focus on results", exact: true })
    .click();
  const after = await map.boundingBox();
  if (info.project.name === "desktop")
    expect(after!.width).toBeLessThan(before!.width);
  await page.getByRole("button", { name: /Select Beacon St/ }).click();
  await expect(
    page.getByRole("button", { name: /Select Beacon St/ }),
  ).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "Zoom in", exact: true }).click();
  await expect(map.locator(".map-scene")).toHaveAttribute(
    "style",
    /scale\(1.15\)/,
  );
  await page
    .getByRole("button", { name: "Reset map zoom", exact: true })
    .click();
  await expect(map.locator(".map-scene")).toHaveAttribute(
    "style",
    /scale\(1\)/,
  );
  if (info.project.name === "desktop") {
    const divider = page.getByRole("separator", {
      name: "Resize map and evidence panels",
    });
    await divider.focus();
    await page.keyboard.press("ArrowRight");
    await expect(divider).toHaveAttribute("aria-valuenow", "40");
  }
});

test("public context reuses Pitchfest graphs and clears stale reviews", async ({
  page,
}) => {
  await page.goto("./#property");
  const disclosure = page.locator(".neighborhood-evidence").first();
  await disclosure.locator(":scope > summary").click();
  await expect(disclosure).toContainText("not matched to this sample home");
  await disclosure
    .getByRole("button", { name: "Explain this context →", exact: true })
    .click();
  await expect(disclosure.locator(".context-answer")).toContainText("Allston");
  await disclosure.getByLabel("Allston context year").selectOption("2025");
  await expect(disclosure.locator(".context-answer")).toHaveCount(0);
  await disclosure
    .locator(".lab-plot")
    .first()
    .locator(".recharts-line-dot")
    .nth(2)
    .click();
  await disclosure
    .getByRole("button", { name: "Explain this context →", exact: true })
    .click();
  await expect(disclosure.locator(".context-answer")).toContainText("2025-03");
  await disclosure.locator(".lab-section > summary").click();
  await expect(disclosure).toContainText("Up to six recent examples");
});

test("landlord filters, graph clicks, scripted reviews and three lenses remain", async ({
  page,
}) => {
  await page.goto("./#landlords");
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
    .getByRole("button", { name: "City code records", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Generate demo review →", exact: true })
    .click();
  await expect(page.locator(".lab-answer")).toContainText(
    "citywide building/property",
  );
  await page
    .getByRole("button", { name: "Student context", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Generate demo review →", exact: true })
    .click();
  await expect(page.locator(".lab-answer")).toContainText("41,123");
});

test("neighborhood coverage and profile filter remain accessible", async ({
  page,
}) => {
  await page.goto("./#neighborhoods");
  await page.getByRole("button", { name: "Brookline", exact: true }).click();
  await expect(
    page.getByText("BOSTON RECORDS STOP AT THE CITY BOUNDARY."),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "EXPLORE SAMPLE HOMES HERE →" })
    .click();
  await expect(page.getByLabel("Neighborhood", { exact: true })).toHaveValue(
    "Brookline",
  );
  await expect(
    page.getByRole("button", { name: /Select Beacon St/ }),
  ).toBeVisible();
});
