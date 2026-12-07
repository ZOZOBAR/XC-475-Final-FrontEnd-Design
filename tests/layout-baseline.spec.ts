import { test, expect, type Page } from "@playwright/test";
import fs from "fs";
/**
 * @summary Guards the visual hierarchy of every v4 screen (Siyu's "主次" rule, Dec 6).
 * Syntax: page.evaluate() reads headings and large text in DOM order; the result is compared with
 *   tests/layout-baseline.json. `UPDATE_LAYOUT=1 npx playwright test tests/layout-baseline.spec.ts`
 *   rewrites that file instead of comparing.
 * Logic: per screen and width it records (1) the outline: every visible h1/h2/h3 inside <main>, in
 *   order; (2) the first screen: headings and buttons whose top is inside the first viewport;
 *   (3) loud text: any other visible text 32px or larger. Numbers become "#" and time-of-day words
 *   become "<time>", so data and the clock never fail the test. A new card, a new section, a
 *   reordered section or a new big line fails the test and prints what was added or removed and
 *   where. Fonts, colours and pixels are not compared, so Mac and Linux give the same result.
 * Connection: docs/frontend-ui-contract.md section 5.5; runs in `npm run test:demo` (CI). Updating
 *   the baseline is a design decision: attach before/after screenshots and get Siyu's OK.
 *   Dec 6 (brief 11): the baseline was regenerated after the five-area scope, the two new guides
 *   and the two new cards; every changed line is explained in the pull request for Siyu.
 */
type Shape = { outline: string[]; firstScreen: string[]; loud: string[] };
const FILE = "tests/layout-baseline.json";
const UPDATE = process.env.UPDATE_LAYOUT === "1";
const screens: { name: string; hash: string; tab?: string }[] = [
  { name: "home", hash: "" },
  { name: "explore", hash: "#explore" },
  { name: "property", hash: "#property" },
  { name: "compare", hash: "#compare" },
  { name: "decision", hash: "#decision" },
  { name: "shortlist", hash: "#shortlist" },
  { name: "neighborhoods-Fenway", hash: "#neighborhoods" },
  { name: "neighborhoods-Allston", hash: "#neighborhoods", tab: "Allston" },
  { name: "neighborhoods-MissionHill", hash: "#neighborhoods", tab: "Mission Hill" },
  // Brief 11 (Dec 6): Back Bay joined the interface; it is guarded like the other areas.
  { name: "neighborhoods-BackBay", hash: "#neighborhoods", tab: "Back Bay" },
  { name: "landlords", hash: "#landlords" },
];
const widths = [1440, 390];
const baseline: Record<string, Shape> = fs.existsSync(FILE) ? JSON.parse(fs.readFileSync(FILE, "utf8")) : {};
const fresh: Record<string, Shape> = {};

/**
 * @summary Reads the hierarchy of the current screen.
 * Syntax: getComputedStyle for font size; getBoundingClientRect for position; innerText for text.
 * Logic: hidden elements (no size, display none, closed <details>) are skipped; labels are trimmed
 *   to 60 characters so long sentences stay readable in the failure message.
 * Connection: called once per screen × width by the test below.
 */
async function readShape(page: Page): Promise<Shape> {
  return page.evaluate(() => {
    const norm = (s: string) =>
      s.replace(/\s+/g, " ").trim()
        .replace(/\b(morning|afternoon|evening|night|day)\b/gi, "<time>")
        .replace(/[$€£]?\d[\d,.:]*\s?(%|km|m|min|°C|°F|k)?/g, "#")
        .slice(0, 60);
    const main = document.querySelector("main") ?? document.body;
    const visible = (e: Element) => {
      const r = e.getBoundingClientRect();
      return r.width > 0 && r.height > 0 && getComputedStyle(e).visibility !== "hidden" && !e.closest("details:not([open]) > :not(summary)");
    };
    const heads = [...main.querySelectorAll("h1, h2, h3")].filter(visible);
    const outline = heads.map((h) => h.tagName.toLowerCase() + " " + norm((h as HTMLElement).innerText));
    const fold = innerHeight;
    const firstScreen = [...main.querySelectorAll("h1, h2, h3, .btn, button.button")]
      .filter((e) => visible(e) && e.getBoundingClientRect().top < fold && !e.closest(".maplibregl-map, .city-map"))
      .map((e) => (/^H\d$/.test(e.tagName) ? e.tagName.toLowerCase() : "button") + " " + norm((e as HTMLElement).innerText));
    const loud = [...main.querySelectorAll("p, span, strong, div, a, li")]
      .filter((e) => visible(e) && !e.closest("h1, h2, h3, .maplibregl-map") && [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent!.trim()))
      .filter((e) => parseFloat(getComputedStyle(e).fontSize) >= 32)
      .map((e) => Math.round(parseFloat(getComputedStyle(e).fontSize)) + "px " + norm((e as HTMLElement).innerText));
    return { outline, firstScreen, loud };
  });
}

/** Lists lines only in a (prefixed "-") or only in b ("+"), with the line before each for location. */
function diff(label: string, a: string[], b: string[]): string[] {
  const out: string[] = [];
  b.forEach((line, i) => { if (!a.includes(line)) out.push(`  + ${label}: "${line}" (after "${b[i - 1] ?? "top"}")`); });
  a.forEach((line) => { if (!b.includes(line)) out.push(`  - ${label}: "${line}" (missing now)`); });
  const common = b.filter((l) => a.includes(l));
  const commonBase = a.filter((l) => b.includes(l));
  if (!out.length && common.join("|") !== commonBase.join("|")) out.push(`  ~ ${label}: same items, new order`);
  return out;
}

for (const s of screens) {
  test(`layout hierarchy: ${s.name}`, async ({ page }, info) => {
    test.skip(info.project.name !== "desktop", "widths are set explicitly; one project is enough");
    await page.emulateMedia({ reducedMotion: "reduce" });
    for (const width of widths) {
      await page.setViewportSize({ width, height: width === 1440 ? 900 : 844 });
      await page.goto("./" + s.hash);
      await expect(page.locator("main h1").first()).toBeVisible();
      if (s.tab) {
        await page.locator(".guide-tabs").getByRole("tab", { name: s.tab, exact: true }).click();
        await expect(page.locator("main h1").first()).toContainText(s.tab);
      }
      await page.evaluate(() => document.fonts.ready);
      await page.waitForTimeout(800);
      const key = `${s.name}@${width}`;
      const now = await readShape(page);
      fresh[key] = now;
      if (UPDATE) continue;
      const was = baseline[key];
      expect(was, `${key} has no baseline yet; run UPDATE_LAYOUT=1 once and get the change reviewed`).toBeTruthy();
      const changes = [
        ...diff("outline", was.outline, now.outline),
        ...diff("first screen", was.firstScreen, now.firstScreen),
        ...diff("big text", was.loud, now.loud),
      ];
      expect(changes, `\nHierarchy changed on ${key}. If this is intended, show Siyu before/after screenshots, then run\nUPDATE_LAYOUT=1 npx playwright test tests/layout-baseline.spec.ts --project=desktop\n`).toEqual([]);
    }
  });
}

test.afterAll(() => {
  // Write once at the end, merging so a partial run (one screen) never drops the others.
  // The skipped mobile project measures nothing, so it must not write; re-read the file so
  // another worker's update is kept.
  if (!UPDATE || !Object.keys(fresh).length) return;
  const onDisk = fs.existsSync(FILE) ? JSON.parse(fs.readFileSync(FILE, "utf8")) : {};
  fs.writeFileSync(FILE, JSON.stringify({ ...onDisk, ...fresh }, null, 1) + "\n");
});
