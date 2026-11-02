import { chromium } from "@playwright/test";
import { resolve } from "node:path";
const target = resolve(
  process.argv[2] || "/tmp/mapc-boston-september-2026.csv",
);
const browser = await chromium.launch();
try {
  const page = await browser.newPage();
  await page.goto(
    "https://mapc-org.sharefile.com/public/share/web-s38a116d15d4249b4a8b3a104bcb4f443",
    { waitUntil: "domcontentloaded" },
  );
  await page.getByText("2018 Q4 Rental Listings", { exact: true }).waitFor();
  const bottom = async () => {
    await page.evaluate(() => {
      for (const e of document.querySelectorAll("*"))
        if (e.scrollHeight > e.clientHeight + 200 && e.clientHeight > 100)
          e.scrollTop = e.scrollHeight;
    });
    await page.evaluate(() => new Promise(requestAnimationFrame));
  };
  await bottom();
  await page
    .getByText("2026-09 September Rental Listings", { exact: true })
    .dblclick();
  await page.getByText("Boston", { exact: true }).dblclick();
  await page.waitForFunction(
    () =>
      document.body.innerText.includes("Boston") &&
      !document.body.innerText.includes("Arlington"),
  );
  await bottom();
  await page
    .getByRole("button", {
      name: "listings_BOSTON_unique_clean_full_units_2026-9.csv",
      exact: true,
    })
    .click();
  const pending = page.waitForEvent("download", { timeout: 30000 });
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Download", exact: true })
    .first()
    .click();
  const download = await pending;
  await download.saveAs(target);
  console.log("Saved public September 2026 MAPC Boston CSV to " + target);
} finally {
  await browser.close();
}
