import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join } from "node:path";
test("production Worker serves real snapshot, rejects writes, and preserves source/CORS/unknowns", async () => {
  const dir = mkdtempSync(join(tmpdir(), "nestq-worker-"));
  try {
    execFileSync(process.execPath, ["scripts/build-api-worker.mjs", dir]);
    const code = readFileSync(dir + "/server/index.js", "utf8");
    const { default: worker } = await import(
      "data:text/javascript;base64," + Buffer.from(code).toString("base64")
    );
    const request = (path) =>
      worker.fetch(new Request("https://api.test" + path));
    const h = await request("/api/health");
    assert.equal(h.status, 200);
    assert.equal(
      h.headers.get("access-control-allow-origin"),
      "https://vedantkejariwal.github.io",
    );
    const data = await (await request("/api/neighborhoods/allston")).json();
    assert.ok(data.evidence.count > 0);
    assert.equal(data.housing.currentRent, null);
    const listingPage = await (
      await request("/api/listings?budget=3000&limit=2")
    ).json();
    assert.equal(listingPage.period, "2026-09");
    assert.equal(listingPage.homes.length, 2);
    assert.equal(listingPage.homes[0].commute, null);
    assert.equal((await request("/api/charts?from=oops")).status, 400);
    assert.equal(
      (
        await worker.fetch(
          new Request("https://api.test/api/map", { method: "POST" }),
        )
      ).status,
      405,
    );
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
