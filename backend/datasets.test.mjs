import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, mkdtempSync, rmSync, existsSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { loadDatasets } from "./datasets.mjs";
import { route, STATUS } from "./api.mjs";
import { aggregate } from "../scripts/import-acs.mjs";
const d = loadDatasets();
const manifest = JSON.parse(readFileSync("backend/data/manifest.json", "utf8"));
test("every committed dataset has a manifest row with source, license, retrieval time and sha256", () => {
  for (const key of ["destinations", "safmr", "zip-areas", "buildings"]) {
    const m = manifest[key];
    assert.ok(m, key + " in manifest");
    assert.ok(m.sourceUrl.startsWith("https://"));
    assert.ok(typeof m.license === "string" && m.license.length > 3);
    assert.ok(Number.isFinite(Date.parse(m.retrievedAt)));
    assert.match(m.sha256, /^[a-f0-9]{64}$/);
    assert.ok(existsSync(m.file), m.file);
  }
});
test("destinations carry OSM citations and sit around Boston", () => {
  assert.equal(d.destinations.items.length, 7);
  for (const x of d.destinations.items) {
    assert.ok(x.osmUrl.startsWith("https://www.openstreetmap.org/"));
    assert.ok(x.longitude > -71.2 && x.longitude < -71.0);
    assert.ok(x.latitude > 42.3 && x.latitude < 42.4);
  }
});
test("HUD SAFMR values rise with bedroom count and the ZIP crosswalk weights sum to about one", () => {
  assert.equal(d.safmr.kind, "HUD SAFMR FY2027");
  assert.equal(d.safmr.effectiveDate, "2026-10-01");
  assert.ok(d.safmr.zipCount > 100);
  for (const [zip, v] of Object.entries(d.safmr.zips)) {
    assert.match(zip, /^\d{5}$/);
    assert.ok(v[0] <= v[1] && v[1] <= v[2] && v[2] <= v[3] && v[3] <= v[4], zip);
  }
  for (const [area, weights] of Object.entries(d.zipAreas.areas)) {
    const total = weights.reduce((s, w) => s + w.weight, 0);
    assert.ok(total > 0.95 && total <= 1.001, area + " weights " + total);
    for (const w of weights) assert.ok(w.inSafmr, area + " ZIP " + w.zip + " missing SAFMR");
  }
  assert.ok(d.zipAreas.areas.fenway.some((w) => w.zip === "02215"));
});
test("building flags decode from tuples, match pilot addresses, and never invent fields", () => {
  const b = d.buildings;
  assert.equal(b.license, "Open Data Commons Public Domain Dedication and License (PDDL)");
  assert.ok(b.attribution.startsWith("Source: City of Boston"));
  assert.equal(b.rows.length, b.keptRows);
  assert.equal(b.columns.length, b.rows[0].length);
  const data = { ...JSON.parse(readFileSync("backend/data/neighborhoods.json", "utf8")), ...d };
  const first = b.rows[0][b.columns.indexOf("address")];
  const hit = route(new URL("https://t/api/buildings?address=" + encodeURIComponent(first)), data);
  assert.equal(hit.status, STATUS.found);
  assert.ok(hit.data.items.length >= 1 && hit.data.items.length <= 10);
  assert.ok(data.properties.some((p) => p.id === hit.data.items[0].propertyId));
  assert.ok(!("landUse" in hit.data.items[0]));
  assert.equal(
    route(new URL("https://t/api/buildings?address=1%20Nowhere%20Lane%20Zzz"), data).status,
    STATUS.none,
  );
});
test("ACS import aggregates fixture tracts with area weights and runs end-to-end from fixtures", () => {
  const rows = JSON.parse(readFileSync("backend/fixtures/acs/acs.json", "utf8"));
  const tracts = JSON.parse(readFileSync("backend/fixtures/acs/tracts.geojson", "utf8"));
  const geo = JSON.parse(readFileSync("backend/fixtures/acs/neighborhoods.json", "utf8"));
  const out = aggregate(rows, tracts, geo.neighborhoods.features, 30)["fixture-area"];
  const byId = Object.fromEntries(out.tracts.map((t) => [t.geoid, t]));
  assert.ok(byId["25025999901"].fraction > 0.97, "tract A fully inside");
  assert.ok(Math.abs(byId["25025999902"].fraction - 0.5) < 0.05, "tract B half inside");
  assert.ok(!byId["25025999903"], "tract C outside is not used");
  // Tenure: A contributes 1200 units fully, B 1000 × 0.5 → 1700 occupied, 1300 renter.
  assert.ok(Math.abs(out.measures.tenure.occupiedUnits - 1700) < 40);
  assert.ok(Math.abs(out.measures.tenure.renterShare - 1300 / 1700) < 0.02);
  // Overlap: (1200×1 + 1000×0.5) / 2200 ≈ 0.77.
  assert.ok(Math.abs(out.overlap - 0.77) < 0.03);
  assert.equal(out.measures.medianGrossRent.min, 2000);
  assert.equal(out.measures.medianGrossRent.max, 3000);
  assert.equal(out.measures.commuteMode.workers, Math.round(1000 + 800 * byId["25025999902"].fraction));
  const dir = mkdtempSync(join(tmpdir(), "nestq-acs-"));
  try {
    const file = join(dir, "acs-context.json");
    execFileSync(process.execPath, ["scripts/import-acs.mjs", "--fixture", "backend/fixtures/acs", "--out", file]);
    const written = JSON.parse(readFileSync(file, "utf8"));
    assert.equal(written.asOf, "2020-2024 ACS 5-year");
    assert.ok(written.fixture.startsWith("FIXTURE"));
    // The API turns the file into blocks; the fixture area's overlap is above 60%, so found.
    const data = {
      ...JSON.parse(readFileSync("backend/data/neighborhoods.json", "utf8")),
      acs: { ...written, areas: { allston: written.areas["fixture-area"] } },
    };
    const ctx = route(new URL("https://t/api/neighborhoods/allston/context"), data);
    assert.equal(ctx.status, STATUS.found);
    assert.equal(ctx.measures.tenure.status, STATUS.found);
    data.acs.areas.allston = { ...data.acs.areas.allston, overlap: 0.4 };
    assert.equal(route(new URL("https://t/api/neighborhoods/allston/context"), data).measures.tenure.status, STATUS.unverified);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
  // Without a key the real import must refuse politely (exit 2) rather than write a file.
  assert.throws(
    () => execFileSync(process.execPath, ["scripts/import-acs.mjs", "--out", join(tmpdir(), "never.json")], { env: { ...process.env, CENSUS_API_KEY: "" }, stdio: "pipe" }),
    (e) => e.status === 2,
  );
  // Live data is not committed yet, so the API says coming_later honestly.
  if (!d.acs) {
    const data = { ...JSON.parse(readFileSync("backend/data/neighborhoods.json", "utf8")), ...d };
    assert.equal(route(new URL("https://t/api/neighborhoods/fenway/context"), data).status, STATUS.later);
  }
});
