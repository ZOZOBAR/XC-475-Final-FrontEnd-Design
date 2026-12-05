import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { route, InputError, STATUS, normalizeAddress } from "./api.mjs";
import { loadDatasets } from "./datasets.mjs";
const data = {
  ...JSON.parse(readFileSync("backend/data/neighborhoods.json", "utf8")),
  ...loadDatasets(),
};
const get = (p) => route(new URL("https://test" + p), data);
const statuses = Object.values(STATUS);
const isBlock = (b) => {
  assert.ok(statuses.includes(b.status), "status " + b.status);
  assert.ok("asOf" in b && "source" in b && "note" in b && "data" in b);
};
test("status contract is present on every existing route without removing fields", () => {
  const charts = get("/api/charts?neighborhood=allston");
  assert.equal(charts.status, STATUS.found);
  assert.equal(charts.asOf, data.capturedAt);
  assert.equal(charts.source.id, "rentsmart");
  assert.ok(charts.count > 0 && charts.monthly.length && charts.coverage);
  assert.equal(get("/api/charts?neighborhood=roslindale").status, STATUS.unavailable);
  const n = get("/api/neighborhoods/fenway");
  assert.equal(n.evidence.status, STATUS.found);
  assert.equal(n.housing.status, STATUS.unavailable);
  assert.equal(n.housing.currentRent, null);
  assert.equal(n.transit.status, STATUS.found);
  assert.equal(n.transit.count, n.amenities.length);
  assert.equal(get("/api/neighborhoods/brookline").transit.status, STATUS.unavailable);
  const compare = get("/api/compare?areas=fenway,brookline");
  assert.equal(compare.items[0].status, STATUS.found);
  assert.equal(compare.items[1].status, STATUS.unavailable);
  const listings = get("/api/listings?neighborhood=fenway&limit=5");
  assert.equal(listings.status, STATUS.found);
  assert.equal(listings.asOf, listings.period);
  assert.equal(listings.source.id, "mapc");
  assert.equal(get("/api/listings?neighborhood=brookline").status, STATUS.unavailable);
  assert.equal(get("/api/listings?neighborhood=fenway&budget=1").status, STATUS.none);
  const one = get("/api/listings/" + listings.homes[0].id);
  assert.equal(one.building.status, STATUS.unverified);
  assert.equal(one.home.id, listings.homes[0].id);
});
test("evaluation shape for a pilot area, with Fenway evidence and sample-size caveats", () => {
  const e = get("/api/neighborhoods/fenway/evaluation");
  assert.equal(e.id, "fenway");
  assert.equal(e.pilot, true);
  assert.deepEqual(e.comparisonCandidates, data.coverage);
  for (const key of ["rentalMarket", "commute", "transit", "evidence", "records"])
    isBlock(e[key]);
  // Rental market: every eligible MAPC listing for the month; a thin bedroom bucket keeps it a sample.
  assert.ok([STATUS.unverified, STATUS.found].includes(e.rentalMarket.status));
  assert.equal(e.rentalMarket.data.byBeds.length, 5);
  for (const b of e.rentalMarket.data.byBeds) {
    assert.ok(Number.isInteger(b.n) && b.n >= 0);
    if (b.n) assert.ok(b.min <= b.median && b.median <= b.max);
    else assert.equal(b.median, null);
  }
  assert.ok(["records_found", "coming_later", "data_unavailable"].includes(e.rentalMarket.data.benchmarkStatus));
  if (e.rentalMarket.data.benchmark) {
    assert.equal(e.rentalMarket.data.benchmark.kind, "HUD SAFMR FY2027");
    assert.ok(e.rentalMarket.data.benchmark.values[2] > 0);
    assert.ok(e.rentalMarket.data.benchmark.zips.length > 0);
  }
  // Commute: straight-line only, never routed minutes.
  assert.equal(e.commute.status, STATUS.unverified);
  assert.equal(e.commute.data.destinations.length, 7);
  for (const d of e.commute.data.destinations) {
    assert.equal(d.travelMinutes, null);
    assert.ok(d.km > 0 && d.km < 20);
    assert.ok(d.osmUrl.startsWith("https://www.openstreetmap.org/"));
  }
  // Transit: count inside the polygon plus three nearest stations.
  assert.equal(e.transit.data.stations.length, 3);
  assert.equal(e.transit.data.count, get("/api/neighborhoods/fenway").amenities.length);
  // Evidence: densified months, types sorted desc, Fenway has rows now.
  assert.equal(e.evidence.status, STATUS.found);
  assert.ok(e.evidence.data.count > 0);
  const months = e.evidence.data.monthly.map((m) => m.label);
  assert.equal(months[0], e.evidence.data.period.earliest.slice(0, 7));
  assert.equal(months.at(-1), e.evidence.data.period.latest.slice(0, 7));
  for (let i = 1; i < months.length; i++) assert.ok(months[i] > months[i - 1]);
  assert.equal(
    e.evidence.data.monthly.reduce((s, m) => s + m.value, 0),
    e.evidence.data.count,
  );
  const values = e.evidence.data.types.map((t) => t.value);
  assert.deepEqual(values, [...values].sort((a, b) => b - a));
  assert.equal(typeof e.evidence.data.partialLatestMonth, "boolean");
  assert.equal(e.evidence.data.propertiesCount, get("/api/neighborhoods/fenway").properties.length);
  assert.ok(e.evidence.data.importStats.byArea.fenway > 0);
  // Records: first ten, newest first, with CKAN links and explicit non-claims.
  assert.equal(e.records.data.items.length, 10);
  assert.ok(e.records.data.total > 10);
  for (const r of e.records.data.items) {
    assert.equal(r.ownerStatus, STATUS.unverified);
    assert.equal(r.repairStatus, "not_provided");
    assert.ok(!("owner" in r));
    assert.ok(r.sourceUrl.includes("datastore_search?resource_id="));
    assert.equal(r.neighborhoodId, "fenway");
  }
  assert.ok("context" in e && statuses.includes(e.context.status));
});
test("evaluation for Brookline is unavailable everywhere and Roslindale is a non-pilot polygon", () => {
  const b = get("/api/neighborhoods/brookline/evaluation");
  assert.equal(b.pilot, false);
  assert.equal(b.centroid, null);
  for (const key of ["rentalMarket", "commute", "transit", "evidence", "records"])
    assert.equal(b[key].status, STATUS.unavailable, key);
  assert.equal(b.evidence.data.count, null);
  assert.equal(b.records.data.total, null);
  const r = get("/api/neighborhoods/roslindale/evaluation");
  assert.equal(r.pilot, false);
  assert.ok(r.centroid.longitude < -71 && r.centroid.latitude > 42);
  assert.equal(r.evidence.status, STATUS.unavailable);
  // Roslindale now has MAPC listings (citywide snapshot) but still no imported RentSmart evidence.
  assert.ok([STATUS.unverified, STATUS.found].includes(r.rentalMarket.status));
  assert.equal(get("/api/neighborhoods/harbor-islands/evaluation").rentalMarket.status, STATUS.unavailable);
  assert.equal(r.commute.status, STATUS.unverified);
  assert.ok([STATUS.found, STATUS.none].includes(r.transit.status));
  assert.equal(get("/api/neighborhoods/nowhere/evaluation"), null);
});
test("record explorer pages, searches, links and rejects bad input", () => {
  const page = get("/api/reports?neighborhood=allston&limit=5");
  assert.equal(page.status, STATUS.found);
  assert.equal(page.items.length, 5);
  assert.equal(page.nextOffset, 5);
  assert.equal(page.total, get("/api/charts?neighborhood=allston").count);
  for (let i = 1; i < page.items.length; i++)
    assert.ok(page.items[i - 1].date >= page.items[i].date);
  const next = get("/api/reports?neighborhood=allston&limit=5&offset=5");
  assert.notEqual(next.items[0].id, page.items[0].id);
  const street = page.items[0].address.split(",")[0].split(" ").slice(1).join(" ");
  const search = get("/api/reports?neighborhood=allston&q=" + encodeURIComponent(street));
  assert.ok(search.total >= 1);
  assert.ok(search.items.every((r) => r.address.toLowerCase().includes(street.toLowerCase())));
  const typed = get("/api/reports?neighborhood=fenway&type=Housing%20Complaints&from=2025-01-01&to=2025-12-31");
  assert.ok(typed.items.every((r) => r.type === "Housing Complaints" && r.date.startsWith("2025")));
  assert.equal(get("/api/reports?neighborhood=brookline").total, null);
  assert.equal(get("/api/reports?neighborhood=brookline").status, STATUS.unavailable);
  for (const bad of ["limit=0", "limit=51", "offset=10001", "q=ab", "offset=-1", "sort=date"])
    assert.throws(() => get("/api/reports?" + bad), InputError, bad);
});
test("buildings and context routes answer with blocks whether or not their imports exist", () => {
  const b = get("/api/buildings?address=59%20Hopedale%20St");
  isBlock(b);
  if (data.buildings) {
    assert.ok([STATUS.found, STATUS.none].includes(b.status));
    if (b.status === STATUS.found) {
      assert.ok(b.data.items.length <= 10);
      assert.ok(b.data.items.every((r) => r.normalized.startsWith(normalizeAddress("59 Hopedale St"))));
      assert.ok(b.data.license);
    }
  } else assert.equal(b.status, STATUS.later);
  assert.throws(() => get("/api/buildings?address=ab"), InputError);
  const c = get("/api/neighborhoods/allston/context");
  assert.ok(statuses.includes(c.status));
  assert.ok(c.asOf.includes("ACS"));
  assert.equal(get("/api/neighborhoods/nowhere/context"), null);
  assert.equal(normalizeAddress("  59 Hopedale St., 02134 "), "59 hopedale st 02134");
});
