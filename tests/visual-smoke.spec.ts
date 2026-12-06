import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
/**
 * Visual smoke + accessibility scan for the V2.1 restyle (brief 03, Step 4).
 * Syntax: one test per screen; `page.setViewportSize` switches between 1440 and 390 inside the
 *   test so both widths land in one run; AxeBuilder runs axe-core against the live DOM.
 * Logic: each screen is screenshotted full-page at both widths into tests/__screenshots__/ for the
 *   PR, and any serious or critical axe violation fails the test (minor/moderate are logged so the
 *   list stays visible without blocking on pre-existing content issues).
 * Connection: the Playwright config's desktop/mobile projects both run this; the PNGs are committed
 *   for review and copied into docs/images for the PR body. Dec 6: both widths are screenshotted
 *   before any axe assertion, so a contrast failure at 1440 no longer leaves the 390 baseline stale;
 *   a changed PNG shows up as a before/after image diff in the pull request.
 */
const screens = ["landing", "explore", "property", "compare", "decision", "shortlist", "landlords", "neighborhoods"] as const;
for (const screen of screens) {
  test(`visual smoke and axe scan: ${screen}`, async ({ page }, info) => {
    test.skip(info.project.name !== "desktop", "one project is enough; widths are set explicitly");
    await page.emulateMedia({ reducedMotion: "reduce" });
    const failures: string[] = [];
    for (const width of [1440, 390]) {
      await page.setViewportSize({ width, height: width === 1440 ? 900 : 844 });
      await page.goto("./#" + screen);
      await expect(page.locator("main h1").first()).toBeVisible();
      await page.evaluate(() => document.fonts.ready);
      await page.waitForTimeout(600);
      await page.screenshot({ path: `tests/__screenshots__/${screen}-${width}.png`, fullPage: true });
      const results = await new AxeBuilder({ page })
        .withTags(["wcag2a", "wcag2aa"])
        .disableRules(["region"]) // the map canvas and markers are landmarks-free by design
        .analyze();
      const serious = results.violations.filter((v) => ["serious", "critical"].includes(v.impact ?? ""));
      const others = results.violations.filter((v) => !["serious", "critical"].includes(v.impact ?? ""));
      // Serious findings are also logged so the list is readable in CI output, not only in the assertion.
      for (const v of serious)
        console.log(`[axe ${screen}@${width}] ${v.impact} ${v.id}: ${v.nodes.slice(0, 3).map((n) => n.target.join(" ") + " :: " + (n.failureSummary ?? "").split("\n")[1]).join(" || ")}`.slice(0, 420));
      if (others.length) console.log(`[axe ${screen}@${width}] minor/moderate: ` + others.map((v) => `${v.id}(${v.nodes.length})`).join(", "));
      failures.push(...serious.map((v) => `${width}px ${v.id}: ${v.help} — ${v.nodes.slice(0, 3).map((n) => n.target.join(" ")).join(" | ")}`));
    }
    expect(failures, `serious/critical axe violations on ${screen}`).toEqual([]);
  });
}
