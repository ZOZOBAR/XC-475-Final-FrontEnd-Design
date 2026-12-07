import { test, expect } from "@playwright/test";

// FIXME (brief 11, Dec 6): written for the pre-v4 screens; its selectors no longer exist in src/pages/*. Owner: Siyu (v4 flows) with Ved.
test.fixme("Brighton preferences stay editable and show honest empty-result recovery", async ({
  page,
}) => {
  await page.goto("./#explore");
  await page.getByRole("button", { name: "More filters", exact: true }).click();
  const dialog = page.getByRole("dialog");
  await dialog
    .getByLabel("Your preferences", { exact: true })
    .fill("Brighton, under $2,500");
  await dialog.getByRole("button", { name: "Extract demo labels" }).click();
  await expect(dialog.getByLabel("Area", { exact: true })).toHaveValue(
    "Brighton",
  );
  await dialog.getByRole("button", { name: "Apply & explore" }).click();
  await expect(page.getByLabel("Neighborhood", { exact: true })).toHaveValue(
    "Brighton",
  );
  await expect(
    page.getByRole("heading", { name: "Let's widen the map." }),
  ).toBeVisible();
});

// Syntax: isolated browser contexts and user actions assert visible outcomes.
// Logic: guard renter flows, evidence boundaries and the actual new design.
// Connection: the same checks run locally and in the MVP1-Final CI branch.
// FIXME (brief 11, Dec 6): written for the pre-v4 screens; its selectors no longer exist in src/pages/*. Owner: Siyu (v4 flows) with Ved.
test.fixme("complete NestQ journey, save, compare, checklist and download", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("./");
  await page
    .getByRole("button", { name: "Explore homes", exact: true })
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
    .getByRole("button", { name: "Review decision", exact: true })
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
    .getByRole("button", { name: "Save decision summary", exact: true })
    .click();
  expect((await pending).suggestedFilename()).toBe("NestQ-demo-024.txt");
  await page
    .getByRole("button", { name: "Continue to verification", exact: true })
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

// FIXME (brief 11, Dec 6): written for the pre-v4 screens; its selectors no longer exist in src/pages/*. Owner: Siyu (v4 flows) with Ved.
test.fixme("preferences parse, refine and recover from an empty map", async ({
  page,
}) => {
  await page.goto("./#explore");
  await page.getByRole("button", { name: "More filters", exact: true }).click();
  await page
    .getByLabel("Your preferences", { exact: true })
    .fill("Brookline, under $2,700, within 25 minutes. Quiet evenings.");
  await page.getByRole("button", { name: "Extract demo labels" }).click();
  await expect(page.getByLabel("Maximum monthly rent ($)")).toHaveValue("2700");
  await page.getByRole("button", { name: "Apply & explore" }).click();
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
  await page.getByRole("button", { name: "Apply & explore" }).click();
  await expect(
    page.getByRole("heading", { name: "Let's widen the map." }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Reset demo filters", exact: true })
    .click();
  await expect(
    page.getByRole("region", { name: "Real Boston neighborhood map" }),
  ).toBeVisible();
});

// FIXME (brief 11, Dec 6): written for the pre-v4 screens; its selectors no longer exist in src/pages/*. Owner: Siyu (v4 flows) with Ved.
test.fixme("bedroom, area and date controls preserve honest availability", async ({
  page,
}) => {
  await page.goto("./");
  await page.getByLabel("Location", { exact: true }).selectOption("Allston");
  await page.getByLabel("Monthly budget", { exact: true }).fill("3000");
  await page.getByLabel("Move-in date", { exact: true }).fill("2027-01-01");
  await page
    .getByRole("button", { name: "Explore homes", exact: true })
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

// FIXME (brief 11, Dec 6): written for the pre-v4 screens; its selectors no longer exist in src/pages/*. Owner: Siyu (v4 flows) with Ved.
test.fixme("roommates require opt-in and introduction never sends", async ({
  page,
}) => {
  await page.goto("./#shortlist");
  await expect(
    page.getByRole("button", { name: "Preview introduction" }),
  ).toHaveCount(0);
  await page.getByLabel("Show demo roommate matches").check();
  await page
    .getByRole("button", { name: "Preview introduction" })
    .first()
    .click();
  await expect(page.getByText(/No message was sent/)).toBeVisible();
  await page.getByLabel("Show demo roommate matches").uncheck();
  await expect(page.getByText(/No message was sent/)).toHaveCount(0);
});

// FIXME (brief 11, Dec 6): written for the pre-v4 screens; its selectors no longer exist in src/pages/*. Owner: Siyu (v4 flows) with Ved.
test.fixme("comparison uses distinct homes and arithmetic, not a forced winner", async ({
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
  await expect(context).toContainText("Brookline is outside Boston");
  await expect(
    context.getByRole("link", { name: "Check source coverage" }),
  ).toHaveAttribute("href", "https://www.brooklinema.gov/building");
  await expect(context).not.toContainText("0 source rows");
});

// FIXME (brief 11, Dec 6): written for the pre-v4 screens; its selectors no longer exist in src/pages/*. Owner: Siyu (v4 flows) with Ved.
test.fixme("browser Back, modal Escape and skip navigation work", async ({
  page,
}) => {
  await page.goto("./");
  await page
    .getByRole("button", { name: "Explore homes", exact: true })
    .click();
  await page.getByRole("button", { name: "More filters", exact: true }).click();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page.goBack();
  await expect(
    page.getByRole("heading", { name: "Where is your nest?" }),
  ).toBeVisible();
  await page.getByRole("link", { name: "Skip to content" }).focus();
  await page.keyboard.press("Enter");
  await expect(page.locator("#main-view")).toBeFocused();
});

// FIXME (brief 11, Dec 6): written for the pre-v4 screens; its selectors no longer exist in src/pages/*. Owner: Siyu (v4 flows) with Ved.
test.fixme("all eight screens, exact fonts, assets and responsive width", async ({
  page,
}, info) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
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
    await expect(page).toHaveTitle(/^NestQ/);
    await expect(page.locator("main h1").first()).toBeVisible();
    await page.evaluate(async () => {
      await Promise.all([
        document.fonts.load('400 16px "DM Sans"'),
        document.fonts.load('600 12px "IBM Plex Mono"'),
      ]);
      await document.fonts.ready;
    });
    await page
      .locator("main img:not(.leaflet-tile)")
      .evaluateAll((images) =>
        Promise.all(images.map((img) => (img as HTMLImageElement).decode())),
      );
    const assets = await page
      .locator("main img:not(.leaflet-tile)")
      .evaluateAll((images) =>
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

// FIXME (brief 11, Dec 6): written for the pre-v4 screens; its selectors no longer exist in src/pages/*. Owner: Siyu (v4 flows) with Ved.
test.fixme("map selects, resizes, zooms and recenters without losing result data", async ({
  page,
}, info) => {
  await page.goto("./#explore");
  const map = page.getByRole("region", {
    name: "Real Boston neighborhood map",
  });
  await expect(map.locator("canvas").first()).toBeVisible();
  await map
    .getByRole("button", { name: "Records", exact: true })
    .click();
  const addresses = map.getByLabel(/Recorded addresses in this map view/);
  await expect(addresses.locator("option")).not.toHaveCount(1);
  await addresses.selectOption({ index: 1 });
  await expect(map.locator(".record-detail")).toContainText(
    "Current rent: unknown",
  );
  const canvas = map.locator("[data-zoom]");
  // The opening framing starts only once the map is ready (CityMap sets data-ready).
  await expect(map.locator(".city-stage")).toHaveAttribute("data-ready", "true", { timeout: 25000 });
  // Brief 04 §A1: the wheel only zooms a focused map, so focus it the way a keyboard user would.
  // Syntax: `expect(async () => {...}).toPass({ timeout })` re-runs the whole block until it
  //   succeeds; the inner `expect.poll` keeps the suite's normal timeout (5 s locally, 15 s on
  //   CI); `info.timeout` is this test's own time limit.
  // Logic: the map opens at zoom 14.5 and, once loaded, eases for about 1.7 s to fit the homes;
  //   selecting an address can cancel that animation at any point, so there is no fixed zoom to
  //   wait for. Reading `before` during the animation and then wheeling left the final zoom
  //   below `before`, so this step failed 4 runs in 6 on an untouched mvp2 build (2026-11-16).
  //   Each attempt reads the zoom, wheels once and expects a higher zoom; an attempt that raced
  //   the opening animation is retried after the camera has settled. The inner poll is not
  //   shortened: on a CI runner one wheel step can take several seconds to show.
  // Connection: CityMap.tsx framing effect (`frameBounds`) and the focus-gated wheel handler.
  await expect(async () => {
    const before = Number(await canvas.getAttribute("data-zoom"));
    await map.locator("canvas").first().focus();
    await canvas.hover();
    await page.mouse.wheel(0, -180);
    await expect
      .poll(async () => Number(await canvas.getAttribute("data-zoom")))
      .toBeGreaterThan(before);
  }).toPass({ timeout: info.timeout * 0.6 });
  await expect(map.locator("canvas").first()).toBeVisible();
  if (info.project.name === "desktop") {
    const divider = page.getByRole("separator", {
      name: "Resize map and evidence panels",
    });
    const width = Number(await divider.getAttribute("aria-valuenow"));
    await divider.focus();
    await page.keyboard.press("ArrowRight");
    await expect(divider).toHaveAttribute("aria-valuenow", String(width + 5));
  }
});

// FIXME (brief 11, Dec 6): written for the pre-v4 screens; its selectors no longer exist in src/pages/*. Owner: Siyu (v4 flows) with Ved.
test.fixme("flat public context reuses graphs, scopes fresh reviews and inspects records", async ({
  page,
}) => {
  await page.goto("./#property");
  const context = page.locator(".neighborhood-evidence").first();
  await expect(context).toContainText("not matched to this sample home");
  await expect(context.locator(".inline-human-review")).toContainText(
    "Imagine touring",
  );
  await context.getByRole("button", { name: "Charts", exact: true }).click();
  await expect(context.locator(".context-answer")).toContainText("Allston");
  await context.getByLabel("Allston context year").selectOption("2025");
  await expect(context.locator(".context-answer")).toContainText("2025");
  await context
    .locator(".lab-plot")
    .first()
    .locator(".recharts-line-dot")
    .nth(2)
    .click();
  await expect(context.locator(".context-answer")).toContainText("2025-03");
  await context
    .getByRole("button", { name: "Reset context filters", exact: true })
    .click();
  await context.getByRole("button", { name: "Records", exact: true }).click();
  await expect(context).toContainText("Up to six recent examples");
  await expect(context.locator(".lab-record")).toHaveCount(1);
  await expect(page.locator("details, summary")).toHaveCount(0);
});

// FIXME (brief 11, Dec 6): written for the pre-v4 screens; its selectors no longer exist in src/pages/*. Owner: Siyu (v4 flows) with Ved.
test.fixme("landlord filters, graph selection, visible reviews and all evidence lenses", async ({
  page,
}) => {
  await page.goto("./#landlords");
  await expect(page.locator(".lab-answer").first()).toContainText("Allston");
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
    .getByRole("button", { name: "Reset focus ↺", exact: true })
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
    .getByRole("button", { name: "Show another example", exact: true })
    .first()
    .click();
  await expect(page.locator(".lab-answer").first()).toContainText(
    "just arrived",
  );
  await page
    .getByRole("combobox", { name: "Area of public records" })
    .selectOption("Mission Hill");
  await expect(page.locator(".lab-answer").first()).toContainText(
    "Mission Hill",
  );
  await expect(page.locator(".lab-answer").first()).toContainText(
    "two tours tomorrow",
  );
  await page
    .getByRole("button", { name: "City code records", exact: true })
    .click();
  await expect(page.locator(".lab-answer")).toContainText(
    "citywide building/property",
  );
  await page
    .getByRole("button", { name: "Student context", exact: true })
    .click();
  await expect(page.locator(".lab-answer")).toContainText("41,123");
  await expect(page.locator("details, summary")).toHaveCount(0);
});

// FIXME (brief 11, Dec 6): written for the pre-v4 screens; its selectors no longer exist in src/pages/*. Owner: Siyu (v4 flows) with Ved.
test.fixme("public records use a single inspector and expose source/parcel limits", async ({
  page,
}) => {
  await page.goto("./#landlords");
  await page
    .getByRole("button", { name: "Public examples", exact: true })
    .click();
  await expect(page.locator(".record-list button")).toHaveCount(6);
  await page.locator(".record-list button").nth(2).click();
  await expect(page.locator(".lab-record")).toHaveCount(1);
  await expect(page.locator(".lab-record")).toContainText("Repair status");
  await page
    .getByRole("button", { name: "Parcel connection", exact: true })
    .click();
  await expect(page.locator(".lab-record")).toContainText(
    "not automatically the managing landlord",
  );
  await expect(
    page.getByRole("link", { name: "Read original record" }),
  ).toHaveAttribute("href", /datastore_search/);
  await page.getByRole("button", { name: "The record", exact: true }).click();
  const before = await page.locator(".lab-record-review p").textContent();
  await page.getByRole("button", { name: "Another record scenario" }).click();
  expect(await page.locator(".lab-record-review p").textContent()).not.toBe(
    before,
  );
  await page
    .getByRole("textbox", { name: "Search address or recorded owner" })
    .fill("no-such-address-xyz");
  await expect(page.locator(".empty-records")).toBeVisible();
  await expect(page.locator(".lab-record")).toHaveCount(0);
  await page
    .getByRole("button", { name: "Sources & method", exact: true })
    .click();
  await expect(page.locator("main")).toContainText(
    "verified repairs remain gaps",
  );
  await expect(page.locator("main table tbody tr")).toHaveCount(14);
  await expect(page.locator("details, summary")).toHaveCount(0);
});

// FIXME (brief 11, Dec 6): written for the pre-v4 screens; its selectors no longer exist in src/pages/*. Owner: Siyu (v4 flows) with Ved.
test.fixme("neighborhood palettes, dated Boston photos and review cards follow the journey", async ({
  page,
}) => {
  await page.goto("./#neighborhoods");
  const shell = page.locator(".app-shell");
  const colors = new Set<string>();
  // Design System V1 approves no neighborhood-specific palettes: the data-area-theme hook still
  // follows the selection, but the canvas colour stays the same warm token for every area.
  for (const area of ["Allston", "Brookline", "Fenway", "Brighton"]) {
    await page.getByRole("button", { name: area, exact: true }).click();
    await expect(shell).toHaveAttribute("data-area-theme", area.toLowerCase());
    await expect(shell).toHaveCSS("background-color", "rgb(248, 244, 240)");
    colors.add(
      await shell.evaluate((el) => getComputedStyle(el).backgroundColor),
    );
    await expect(page.locator(".area-personality img")).toHaveAttribute(
      "alt",
      new RegExp(area),
    );
    await expect(page.locator(".area-personality figcaption")).toContainText(
      "Demo image",
    );
    await expect(page.locator(".neighborhood-evidence")).toContainText(
      "AI review preview",
    );
  }
  expect(colors.size).toBe(1);
  await page.getByRole("button", { name: "Brookline", exact: true }).click();
  await page
    .getByRole("button", { name: "Explore sample homes here" })
    .click();
  await expect(shell).toHaveAttribute("data-area-theme", "brookline");
  await page
    .getByRole("button", { name: "Open Beacon St", exact: true })
    .click();
  await expect(shell).toHaveAttribute("data-area-theme", "brookline");
  await expect(page.locator(".property-top figcaption")).toContainText(
    "not this sample listing",
  );
  for (const route of [
    "landing",
    "explore",
    "property",
    "compare",
    "decision",
    "shortlist",
    "landlords",
    "neighborhoods",
  ]) {
    await page.goto("./#" + route);
    await expect(page.locator("main h1").first()).toBeVisible();
    await expect(page.locator("main")).toContainText(/AI review preview/i);
    await expect(page.locator("details, summary")).toHaveCount(0);
  }
  const creditHref = await page
    .getByRole("link", { name: "Photo credits" })
    .getAttribute("href");
  const credits = await page.evaluate(async (href) => {
    const response = await fetch(href);
    return { ok: response.ok, text: await response.text() };
  }, creditHref!);
  expect(credits.ok).toBe(true);
  expect(credits.text).toContain("CC BY-SA 4.0");
  expect(credits.text).toContain("Sergey WereWolf");
});

// FIXME (brief 11, Dec 6): written for the pre-v4 screens; its selectors no longer exist in src/pages/*. Owner: Siyu (v4 flows) with Ved.
test.fixme("neighborhood coverage and profile filter remain accessible", async ({
  page,
}) => {
  await page.goto("./#neighborhoods");
  await page.getByRole("button", { name: "Brookline", exact: true }).click();
  await expect(
    page.getByText("BOSTON RECORDS STOP AT THE CITY BOUNDARY."),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Explore sample homes here" })
    .click();
  await expect(page.getByLabel("Neighborhood", { exact: true })).toHaveValue(
    "Brookline",
  );
  await expect(
    page.getByRole("region", { name: "Real Boston neighborhood map" }),
  ).toBeVisible();
});
