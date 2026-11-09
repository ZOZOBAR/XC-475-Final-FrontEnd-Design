import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { route, InputError } from "./api.mjs";
import { openStore } from "./store.mjs";
import { pointInGeometry } from "./geo.mjs";
const data = JSON.parse(
  readFileSync(new URL("./data/neighborhoods.json", import.meta.url), "utf8"),
);
const query = (path) => route(new URL("http://test" + path), data);
test("real import retains complete record IDs, source provenance and spatial joins", () => {
  assert.equal(data.neighborhoods.features.length, 26);
  assert.equal(
    data.reports.length,
    new Set(data.reports.map((r) => r.id)).size,
  );
  // Fenway fix: rows fetched under RentSmart's "Boston" label that fall outside every pilot
  // polygon are dropped and counted, so the identity now includes outsideCoverage.
  assert.equal(
    data.importStats.rawRows,
    data.reports.length +
      data.importStats.duplicatesRemoved +
      data.importStats.outsideCoverage,
  );
  assert.ok(data.reports.every((r) => "sourceNeighborhood" in r));
  assert.ok(
    data.sources.every((s) => s.url.startsWith("https://") && s.capturedAt),
  );
  for (const p of data.properties) {
    const boundary = data.neighborhoods.features.find(
      (n) => n.properties.id === p.neighborhoodId,
    );
    assert.ok(pointInGeometry([p.longitude, p.latitude], boundary.geometry));
    assert.equal(p.listingAvailability, null);
    assert.equal(p.rent, null);
  }
});
test("map neighborhood and bbox filters agree with property details", () => {
  const map = query(
    "/api/map?neighborhood=allston&bbox=-71.15,42.34,-71.1,42.37",
  );
  assert.ok(map.properties.length > 0);
  for (const p of map.properties) {
    assert.equal(p.neighborhoodId, "allston");
    assert.ok(p.longitude >= -71.15 && p.longitude <= -71.1);
    assert.equal(query("/api/properties/" + p.id).id, p.id);
  }
  assert.equal(query("/api/properties/nonexistent"), null);
});
test("chart totals, comparisons, source dates and unknown coverage agree", () => {
  const c = query(
    "/api/charts?neighborhood=allston&from=2025-01-01&to=2025-12-31",
  );
  const rows = data.reports.filter(
    (r) =>
      r.neighborhoodId === "allston" &&
      r.date >= "2025-01-01" &&
      r.date <= "2025-12-31",
  );
  assert.equal(c.count, rows.length);
  assert.equal(
    c.monthly.reduce((s, r) => s + r.value, 0),
    c.count,
  );
  assert.equal(
    c.types.reduce((s, r) => s + r.value, 0),
    c.count,
  );
  const compare = query(
    "/api/compare?areas=allston,brighton&from=2025-01-01&to=2025-12-31",
  );
  assert.equal(compare.items[0].count, c.count);
  assert.equal(query("/api/charts?neighborhood=roslindale").count, null);
  // Fenway has no RentSmart label of its own; point-in-polygon assignment must now give it rows,
  // while an area without a polygon match in coverage still reports unknown (null), never zero.
  assert.ok(query("/api/charts?neighborhood=fenway").count > 0);
  assert.equal(query("/api/charts?neighborhood=fenway").coverage, "Source records available");
  assert.equal(query("/api/charts?neighborhood=brookline").count, null);
  assert.equal(query("/api/neighborhoods/brookline").evidence.count, null);
  assert.equal(
    query("/api/neighborhoods/allston").evidence.count,
    query("/api/charts?neighborhood=allston").count,
  );
});
test("untrusted filters are rejected and distances never claim travel time", () => {
  for (const filter of [
    "from=bad",
    "from=2025-02-30",
    "from=2025-13-01",
    "from=2025-02-01&to=2025-01-01",
    "neighborhood=bogus",
    "bbox=0,0,1",
    "bbox=1,1,0,0",
    "type=bogus",
    "sql=DROP",
    "bbox=,,,",
  ])
    assert.throws(() => query("/api/charts?" + filter), InputError, filter);
  assert.throws(() => query("/api/compare?areas=allston,allston"), InputError);
  assert.equal(
    query("/api/distance?point=-71.1,42.35&destination=-71.11,42.35")
      .travelMinutes,
    null,
  );
});
test("persistent store survives close/reopen and rejected imports keep last good snapshot", () => {
  const dir = mkdtempSync(join(tmpdir(), "nestq-")),
    path = join(dir, "db.sqlite");
  try {
    let store = openStore(path);
    store.save(data);
    store.close();
    store = openStore(path);
    assert.equal(store.load().capturedAt, data.capturedAt);
    assert.throws(() => store.save({ schemaVersion: 2 }));
    assert.equal(store.load().reports.length, data.reports.length);
    store.close();
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
