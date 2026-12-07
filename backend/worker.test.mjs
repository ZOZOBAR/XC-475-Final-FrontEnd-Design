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
    // Logic: the site's own domain gets its origin back; another site gets the Pages origin.
    for (const [sent, expected] of [
      ["https://nestq.org", "https://nestq.org"],
      ["https://www.nestq.org", "https://www.nestq.org"],
      ["https://evil.example", "https://vedantkejariwal.github.io"],
      ["http://nestq.org", "https://vedantkejariwal.github.io"],
    ]) {
      const r = await worker.fetch(new Request("https://api.test/api/health", { headers: { Origin: sent } }));
      assert.equal(r.headers.get("access-control-allow-origin"), expected);
    }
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
    // Record explorer on the Worker: report rows are stored by propertyId and must resolve back
    // to the same address/parcel/coordinates the local server returns.
    const reports = await (
      await request("/api/reports?neighborhood=fenway&limit=3")
    ).json();
    assert.equal(reports.status, "records_found");
    assert.equal(reports.items.length, 3);
    for (const r of reports.items) {
      assert.ok(typeof r.address === "string" && r.address.length > 3);
      assert.ok(Number.isFinite(r.longitude) && Number.isFinite(r.latitude));
      assert.equal(r.ownerStatus, "not_verified");
    }
    const evaluation = await (
      await request("/api/neighborhoods/fenway/evaluation")
    ).json();
    assert.equal(evaluation.evidence.status, "records_found");
    assert.equal(evaluation.commute.data.destinations.length, 7);
    // Keep the bundle under the 3 MB Worker script limit.
    assert.ok(code.length < 3 * 1024 * 1024, "bundle bytes " + code.length);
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
