import { test, expect, type Page } from "@playwright/test";
/**
 * @summary The "Find my neighborhood" survey with its fifth step (brief 12; Ved, Dec 7).
 * Syntax: Playwright, both widths. Each test starts from Home and opens the survey dialog.
 * Logic: questions 1 to 4 still move on by themselves and the count reads "of 5"; step 5 waits,
 *   with a labelled box, a hint, a character count, Finish and Skip; Finish shows what NestQ
 *   understood as removable items before anything is applied; the words are the same paragraph
 *   the persona panel shows, and come back pre-filled; Skip is one tap and stores nothing.
 * Connection: ServiceFlow in src/HomeStory.tsx; src/data/persona.ts; PersonaPanel.tsx.
 */
const flow = (page: Page) => page.getByRole("dialog", { name: "Find my neighborhood" });
const box = (page: Page) => flow(page).getByLabel("What you're looking for");
async function answerFour(page: Page) {
  await page.addInitScript(() => localStorage.setItem("nestq-home-source", "listings"));
  await page.goto("./");
  await page.getByRole("button", { name: "Find my neighborhood" }).first().click();
  await expect(flow(page).getByText("Question 1 of 5")).toBeVisible();
  await flow(page).getByRole("button", { name: /^Allston/ }).click();
  await expect(flow(page).getByText("Question 2 of 5")).toBeVisible();
  await flow(page).getByRole("button", { name: "Up to $3,000" }).click();
  await expect(flow(page).getByText("Question 3 of 5")).toBeVisible();
  await flow(page).getByRole("button", { name: "1 bedroom +" }).click();
  await expect(flow(page).getByText("Question 4 of 5")).toBeVisible();
  await flow(page).getByRole("button", { name: "Skip this question" }).click();
  await expect(flow(page).getByText("Question 5 of 5")).toBeVisible();
}
/** Reopened survey: tap the already-selected answer on questions 1 to 3, waiting for each step. */
async function repeatThree(page: Page) {
  for (const n of [1, 2, 3]) {
    await expect(flow(page).getByText("Question " + n + " of 5")).toBeVisible();
    // A typed or paragraph budget matches no preset card, so nothing is selected: pick the first.
    const pressed = flow(page).locator('.choice-card[aria-pressed="true"]');
    await ((await pressed.count()) ? pressed.first() : flow(page).locator(".choice-card").first()).click();
  }
  await expect(flow(page).getByText("Question 4 of 5")).toBeVisible();
}
const persona = (page: Page) => page.evaluate(() => JSON.parse(localStorage.getItem("nestq.persona.v1") ?? "{}"));

test("step 5 waits, shows what was understood, and applies only what the visitor keeps", async ({ page }) => {
  await answerFour(page);
  await expect(box(page)).toBeVisible();
  await expect(flow(page).getByText("For example: quiet 2 bed near BU under $2,800.")).toBeVisible();
  await expect(flow(page).getByText("0 / 500")).toBeVisible();
  // It does not move on by itself.
  await page.waitForTimeout(800);
  await expect(flow(page).getByText("Question 5 of 5")).toBeVisible();
  await box(page).fill("x".repeat(600));
  await expect(flow(page).getByText("500 / 500")).toBeVisible();
  await box(page).fill("quiet 2 bed near BU under $2,800");
  await expect(flow(page).getByText("32 / 500")).toBeVisible();
  // Finish and Skip are the same height and both at least 44px.
  // Layout height (offsetHeight), not the painted box: the primary button scales a little on hover.
  const heights = await flow(page).locator(".flow-finish button").evaluateAll((els) => els.map((el) => (el as HTMLElement).offsetHeight));
  expect(heights).toHaveLength(2);
  expect(heights[0]).toBeGreaterThanOrEqual(44);
  expect(heights[1]).toBe(heights[0]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await flow(page).getByRole("button", { name: "Finish" }).click();
  // Understood items are shown first; nothing is saved yet.
  await expect(flow(page).getByRole("heading", { name: "Here's what NestQ understood" })).toBeVisible();
  const items = flow(page).locator(".persona-items li");
  await expect(items.filter({ hasText: "Budget: up to $2,800 a month" })).toBeVisible();
  await expect(items.filter({ hasText: "Size: 2 bedrooms" })).toBeVisible();
  // Nothing on this screen reaches past the right edge (at 375px the Remove buttons used to).
  const past = await flow(page).locator(".flow-words, .flow-words button, .flow-words h2").evaluateAll((els) => els.filter((el) => el.getBoundingClientRect().right > window.innerWidth + 1).map((el) => el.textContent));
  expect(past).toEqual([]);
  expect((await persona(page)).paragraph ?? null).toBeNull();
  // "Edit my words" returns to the box with the text intact.
  await flow(page).getByRole("button", { name: "Edit my words" }).click();
  await expect(box(page)).toHaveValue("quiet 2 bed near BU under $2,800");
  await flow(page).getByRole("button", { name: "Finish" }).click();
  await flow(page).getByRole("button", { name: "Remove Size: 2 bedrooms" }).click();
  await expect(items.filter({ hasText: "Size: 2 bedrooms" })).toHaveCount(0);
  await flow(page).getByRole("button", { name: "Use these and show homes" }).click();
  await expect(page.locator(".home-card").first()).toBeVisible();
  // Saved: the words, the budget from the words (it replaces the $3,000 answer), not the removed size.
  const saved = await persona(page);
  expect(saved.paragraph).toBe("quiet 2 bed near BU under $2,800");
  expect(saved.budget).toBe(2800);
  expect(saved.beds).toBe(1);
  // One paragraph: the panel shows the same words, and the survey shows them pre-filled.
  await page.getByRole("button", { name: "See what NestQ thinks you want" }).click();
  await expect(page.getByRole("dialog", { name: "What NestQ thinks you want" }).getByText("Your words: “quiet 2 bed near BU under $2,800”")).toBeVisible();
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Edit answers" }).click();
  await expect(flow(page)).toBeVisible();
  await repeatThree(page);
  await flow(page).getByRole("button", { name: /Skip this question|Continue/ }).click();
  await expect(box(page)).toHaveValue("quiet 2 bed near BU under $2,800");
});

test("Skip is one tap, stores no words, and opens Explore with the four answers", async ({ page }) => {
  await answerFour(page);
  await flow(page).getByRole("button", { name: "Skip", exact: true }).click();
  await expect(page.locator(".home-card").first()).toBeVisible();
  const saved = await persona(page);
  expect(saved.paragraph ?? null).toBeNull();
  expect(saved.areas).toEqual(["Allston"]);
  // Finish with an empty box behaves like Skip.
  await page.getByRole("button", { name: "Edit answers" }).click();
  await repeatThree(page);
  await flow(page).getByRole("button", { name: "Skip this question" }).click();
  await flow(page).getByRole("button", { name: "Finish" }).click();
  await expect(page.locator(".home-card").first()).toBeVisible();
});

test("words with nothing recognisable are kept and said so", async ({ page }) => {
  await answerFour(page);
  await box(page).fill("somewhere with nice light");
  await flow(page).getByRole("button", { name: "Finish" }).click();
  await expect(flow(page).getByText("We couldn't pick out a budget, size, place or priority.")).toBeVisible();
  await flow(page).getByRole("button", { name: "Show my homes" }).click();
  await expect(page.locator(".home-card").first()).toBeVisible();
  expect((await persona(page)).paragraph).toBe("somewhere with nice light");
});
