import { test, expect, type Page } from "@playwright/test";

/**
 * @summary The docked Ask NestQ sidebar makes room the way Ved asked (brief 13 part A, Dec 8).
 * Syntax: Playwright. `localStorage["nestq-assistant"]` opens the panel at a given width before
 *   the page loads (null width = the default, a quarter of the window). `measure()` runs in the
 *   page and returns plain numbers.
 * Logic: at 1280, 1440 and 1920 wide, with the panel at its narrowest, default and widest, on
 *   Home, Explore, a listing, Compare and Neighborhoods:
 *   1. no sideways scrollbar, and nothing in the page spills past its column;
 *   2. the page ends where the panel starts: nothing sits under it;
 *   3. the content column stays centred in the space that is left;
 *   4. while the empty margins can absorb the panel, the column keeps exactly its closed width;
 *   5. every map canvas fills its box (it redrew at the new size);
 *   6. the top bar sits inside the space left.
 *   With SIDEBAR_SHOTS=<folder>, it also saves each page at 1440 with the panel open.
 * Connection: src/AiHelper.tsx (--assistant-w, the panel), src/data/assistant.ts (sizes),
 *   the `.app-shell` padding rule in src/styles/redesign.css.
 */
const screens = ["landing", "explore", "property", "compare", "neighborhoods"] as const;
// "widest" asks for 560; at 1280 the panel stops at 480 so the page keeps 800 px.
const sizes = [{ name: "narrowest", width: 320 }, { name: "default", width: null }, { name: "widest", width: 560 }] as const;

/** Syntax: page.evaluate returns a plain object. Logic: the column is the widest element that
 *  is at most 1200 px wide and centred in #main-view (Siyu's `min(1200px, 100% - 48px)`). */
async function measure(page: Page) {
  return page.evaluate(() => {
    const mv = document.getElementById("main-view")!;
    const box = mv.getBoundingClientRect();
    const mid = box.left + box.width / 2;
    let column = 0;
    let columnMid = mid;
    for (const el of Array.from(mv.querySelectorAll<HTMLElement>("main *"))) {
      const r = el.getBoundingClientRect();
      if (r.width <= 1200 && r.width > column && r.height > 40 && Math.abs(r.left + r.width / 2 - mid) < 2) {
        column = r.width;
        columnMid = r.left + r.width / 2;
      }
    }
    const aside = document.querySelector(".assistant-sidebar");
    const nav = document.querySelector(".top-nav")?.getBoundingClientRect();
    const maps = Array.from(document.querySelectorAll<HTMLCanvasElement>("#main-view canvas.maplibregl-canvas")).map((c) => Math.abs(c.getBoundingClientRect().width - c.parentElement!.getBoundingClientRect().width));
    return {
      inner: window.innerWidth,
      pageScroll: document.documentElement.scrollWidth - window.innerWidth,
      spill: mv.scrollWidth - mv.clientWidth,
      mainRight: Math.round(box.right),
      mainWidth: Math.round(mv.clientWidth),
      asideLeft: aside ? Math.round(aside.getBoundingClientRect().left) : window.innerWidth,
      column: Math.round(column),
      columnMid: Math.round(columnMid),
      navRight: nav ? Math.round(nav.right) : 0,
      mapGap: maps.length ? Math.max(...maps) : 0,
    };
  });
}
async function open(page: Page, screen: string, state: { open: boolean; width: number | null }) {
  await page.addInitScript((s) => localStorage.setItem("nestq-assistant", JSON.stringify(s)), state);
  await page.goto("./#" + screen);
  await expect(page.locator("main h1").first()).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(500); // the 200 ms slide, then the map's resize
}

for (const vw of [1280, 1440, 1920]) {
  test(`sidebar makes room at ${vw} px on five pages, three panel widths`, async ({ browser }, info) => {
    test.skip(info.project.name !== "desktop", "widths are set explicitly");
    test.setTimeout(180_000);
    const rows: string[] = [];
    for (const screen of screens) {
      const closedPage = await browser.newPage({ viewport: { width: vw, height: 900 }, reducedMotion: "reduce" });
      await open(closedPage, screen, { open: false, width: null });
      const closed = await measure(closedPage);
      await closedPage.close();
      for (const size of sizes) {
        const page = await browser.newPage({ viewport: { width: vw, height: 900 }, reducedMotion: "reduce" });
        await open(page, screen, { open: true, width: size.width });
        await expect(page.locator(".assistant-sidebar.is-docked")).toBeVisible();
        const m = await measure(page);
        const panel = vw - m.asideLeft;
        rows.push(`${screen.padEnd(13)} ${size.name.padEnd(9)} panel ${panel}px  page ${m.mainWidth}px  column ${closed.column} -> ${m.column}  centre ${m.columnMid} (space ${Math.round(m.asideLeft / 2)})  spill ${closed.spill} -> ${m.spill}  map gap ${m.mapGap}`);
        const where = `${screen} at ${vw}px, panel ${size.name}`;
        expect(m.pageScroll, `sideways scroll: ${where}`).toBeLessThanOrEqual(0);
        // Home's sky (clouds, bird) already reaches past the page edge when closed, clipped by
        // design; the rule is that opening the panel adds no spill of its own.
        expect(m.spill, `content spills past its column: ${where}`).toBeLessThanOrEqual(Math.max(1, closed.spill));
        expect(m.mainRight, `page runs under the panel: ${where}`).toBeLessThanOrEqual(m.asideLeft);
        expect(Math.abs(m.columnMid - m.asideLeft / 2), `column not centred in the space left: ${where}`).toBeLessThanOrEqual(2);
        // Margins first: with room for the closed column plus its 24 px gutters, nothing changes.
        // Measured against the page's own width: at 1920 the shell's max-width (1800 px, App.css)
        // caps it below the space left of the panel; reported to Ved, not changed.
        if (m.mainWidth >= closed.column + 48) expect(m.column, `column narrowed while margins were left: ${where}`).toBe(closed.column);
        expect(m.mapGap, `map did not redraw at its new size: ${where}`).toBeLessThanOrEqual(2);
        expect(m.navRight, `top bar under the panel: ${where}`).toBeLessThanOrEqual(m.asideLeft);
        if (process.env.SIDEBAR_SHOTS && vw === 1440 && size.width === null) await page.screenshot({ path: `${process.env.SIDEBAR_SHOTS}/${screen}-1440-sidebar.png` });
        await page.close();
      }
    }
    console.log(`\n${vw} px\n` + rows.join("\n"));
  });
}

test("drag and keys resize the panel within its limits; the width is remembered; Esc inside closes it", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop", "docking is a desktop layout");
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("./#explore");
  await page.getByRole("button", { name: "Open NestQ helper" }).click();
  const aside = page.locator(".assistant-sidebar");
  await expect(aside).toBeVisible();
  expect(Math.round((await aside.boundingBox())!.width)).toBe(360); // a quarter of 1440
  await page.waitForTimeout(400); // let the slide finish before grabbing the edge
  const edge = page.getByRole("separator", { name: "Resize Ask NestQ" });
  const box = (await edge.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + 200);
  await page.mouse.down();
  await page.mouse.move(1440 - 480, box.y + 200, { steps: 8 });
  await page.mouse.up();
  await expect(edge).toHaveAttribute("aria-valuenow", "480");
  await expect.poll(() => page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue("--assistant-w").trim())).toBe("480px");
  await edge.focus();
  await page.keyboard.press("End");
  await expect(edge).toHaveAttribute("aria-valuenow", "560");
  await page.keyboard.press("Home");
  await expect(edge).toHaveAttribute("aria-valuenow", "320");
  await page.keyboard.press("ArrowLeft");
  await expect(edge).toHaveAttribute("aria-valuenow", "344");
  // Remembered across a reload, still open.
  await page.reload();
  await expect(page.getByRole("separator", { name: "Resize Ask NestQ" })).toHaveAttribute("aria-valuenow", "344");
  // Esc on the page leaves it open; Esc inside closes it and the page takes the room back.
  await page.locator("main h1").first().click();
  await page.keyboard.press("Escape");
  await expect(aside).toBeVisible();
  await aside.getByRole("button", { name: "Close NestQ helper" }).focus();
  await page.keyboard.press("Escape");
  await expect(aside).toHaveCount(0);
  await expect.poll(() => page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue("--assistant-w").trim())).toBe("0px");
});

test("at phone width the panel is a full-width sheet and the page does not move", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("./#explore");
  await page.getByRole("button", { name: "Open NestQ helper" }).click();
  const aside = page.locator(".assistant-sidebar.is-sheet");
  await expect(aside).toBeVisible();
  expect(Math.round((await aside.boundingBox())!.width)).toBe(390);
  await expect(page.getByRole("separator", { name: "Resize Ask NestQ" })).toHaveCount(0);
  expect(await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue("--assistant-w").trim())).toBe("0px");
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});

/**
 * @summary Opening and closing are one motion (Ved, Dec 8: "like the Gemini panel in Chrome").
 * Syntax: requestAnimationFrame samples the page's right edge and the panel's left edge on every
 *   frame for 600 ms after a click. Logic: on every frame there is no sideways scroll, the page
 *   never runs under the panel, and the two edges stay together (they share 280 ms and the same
 *   ease-out); closing ends with the page back to its full width. The contents fade in after
 *   the slide. Connection: SLIDE in src/AiHelper.tsx and the :root transition in redesign.css.
 */
test("open and close move the page and the panel together, frame by frame", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop", "docking is a desktop layout");
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("./#explore");
  await expect(page.locator("main h1").first()).toBeVisible();
  const sample = () =>
    page.evaluate(
      () =>
        new Promise<{ scroll: number; under: number; apart: number; frames: number; firstOpacity: number }>((resolve) => {
          const out = { scroll: 0, under: 0, apart: 0, frames: 0, firstOpacity: -1 };
          const t0 = performance.now();
          const tick = () => {
            const mv = document.getElementById("main-view")!.getBoundingClientRect();
            const aside = document.querySelector(".assistant-sidebar");
            const left = aside ? aside.getBoundingClientRect().left : window.innerWidth;
            const body = document.querySelector(".assistant-body");
            if (body && out.firstOpacity < 0) out.firstOpacity = Number(getComputedStyle(body).opacity);
            out.scroll = Math.max(out.scroll, document.documentElement.scrollWidth - window.innerWidth);
            out.under = Math.max(out.under, mv.right - left);
            out.apart = Math.max(out.apart, Math.abs(left - mv.right));
            out.frames++;
            if (performance.now() - t0 < 600) requestAnimationFrame(tick);
            else resolve(out);
          };
          requestAnimationFrame(tick);
        }),
    );
  const opening = sample();
  await page.getByRole("button", { name: "Open NestQ helper" }).click();
  const o = await opening;
  console.log("open", JSON.stringify(o));
  expect(o.scroll).toBeLessThanOrEqual(0);
  expect(o.under).toBeLessThanOrEqual(1);
  expect(o.apart).toBeLessThanOrEqual(24); // the edges move together, within a frame's travel
  expect(o.firstOpacity).toBeLessThan(0.5); // contents start faded, then fade in
  const closing = sample();
  await page.getByRole("button", { name: "Close NestQ helper" }).click();
  const c = await closing;
  console.log("close", JSON.stringify(c));
  expect(c.scroll).toBeLessThanOrEqual(0);
  expect(c.under).toBeLessThanOrEqual(1);
  await expect.poll(() => page.evaluate(() => Math.round(document.getElementById("main-view")!.getBoundingClientRect().right))).toBe(1440);
});
