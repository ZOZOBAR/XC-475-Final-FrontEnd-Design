import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { route, InputError } from "./api.mjs";
import { pointInGeometry } from "./geo.mjs";
const listings = JSON.parse(
  readFileSync("src/data/listings-snapshot.json", "utf8"),
);
const data = {
  ...JSON.parse(readFileSync("backend/data/neighborhoods.json", "utf8")),
  listings,
};
const get = (p) => route(new URL("https://test" + p), data);
test("MAPC pilot preserves dates, unknowns, unique IDs and source coordinates", () => {
  assert.equal(listings.rawRows, 2542);
  assert.equal(listings.homes.length, 70);
  assert.equal(new Set(listings.homes.map((h) => h.id)).size, 70);
  assert.ok(listings.sha256.match(/^[a-f0-9]{64}$/));
  for (const h of listings.homes) {
    assert.equal(h.commute, null);
    assert.equal(h.baths, null);
    assert.equal(h.heating, null);
    assert.equal(h.listing.availability, "unknown");
    assert.ok(h.listing.observedAt.startsWith("2026-09-"));
    assert.ok(h.listing.url.startsWith("https://"));
    assert.ok(
      pointInGeometry(
        [h.listing.longitude, h.listing.latitude],
        data.neighborhoods.features.find((n) => n.properties.name === h.area)
          .geometry,
      ),
    );
  }
});
test("listing API filters source records and never manufactures commute or availability", () => {
  const result = get(
    "/api/listings?neighborhood=allston&budget=3000&beds=2&limit=2",
  );
  assert.ok(result.total > 0);
  assert.ok(result.homes.length <= 2);
  for (const h of result.homes) {
    assert.equal(h.area, "Allston");
    assert.ok(h.rent <= 3000 && h.beds >= 2);
    assert.equal(get("/api/listings/" + h.id).home.id, h.id);
  }
  assert.equal(get("/api/listings?neighborhood=brookline").total, 0);
  for (const q of ["budget=-1", "beds=2.5", "limit=0", "offset=nope"])
    assert.throws(() => get("/api/listings?" + q), InputError);
});

/**
 * @summary Per-listing evidence on /api/listings/:id (priceAssessment + nearbyParcel).
 * Syntax: node:test cases over route(); `withEvidence` adds the optional dataset the way
 *   backend/datasets.mjs loads it in every runtime.
 * Logic: every listing has both new blocks; `building` keeps its old shape; a nearby parcel is
 *   never "verified"; unknown values stay null with a state, never 0; no single overall score;
 *   without the evidence file the blocks say coming_later instead of inventing numbers.
 * Connection: backend/api.mjs priceAssessment()/nearbyParcel(); src/data/listings-evidence.json
 *   from scripts/refresh-listing-evidence.mjs.
 */
const evidence = JSON.parse(readFileSync("src/data/listings-evidence.json", "utf8"));
const withEvidence = { ...data, listingEvidence: evidence };
const getEv = (p) => route(new URL("https://test" + p), withEvidence);
const STATES = new Set([
  "records_found",
  "no_records_found",
  "data_unavailable",
  "not_verified",
  "coming_later",
  "not_enough_data",
]);
test("evidence file covers every listing once, approximate only, with a state on every field", () => {
  const all = Object.values(evidence.byNeighborhood).flat();
  assert.equal(all.length, listings.homes.length);
  assert.deepEqual(
    new Set(all.map((o) => o.listingId)),
    new Set(listings.homes.map((h) => h.id)),
  );
  for (const o of all) {
    assert.notEqual(o.parcel.match, "verified");
    assert.equal(o.nearestParcel.verified, false);
    assert.equal(o.location.precision, "approximate");
    assert.equal(o.records.rentsmart.openCount ?? null, null, "open status is not in RentSmart");
    assert.ok(!("overall" in o.ratings) && !("score" in o.ratings), "no single overall score");
    for (const r of Object.values(o.ratings).filter((v) => typeof v === "object")) {
      assert.ok(STATES.has(r.state), o.listingId + " rating state " + r.state);
      if (r.score === null) assert.notEqual(r.state, "records_found");
      else assert.ok(Number.isInteger(r.score) && r.score >= 1 && r.score <= 10);
    }
    for (const n of Object.values(o.nearby).filter((v) => typeof v === "object"))
      assert.ok(STATES.has(n.state));
    assert.equal(o.nearby.tStop.walkMin ?? null, null, "walk minutes are not routed yet");
    for (const f of o.flags) assert.ok(f.note.includes("approximate"));
  }
});
test("listing detail adds priceAssessment and nearbyParcel beside an unchanged building block", () => {
  for (const h of listings.homes) {
    const before = get("/api/listings/" + h.id);
    const after = getEv("/api/listings/" + h.id);
    assert.deepEqual(after.building, before.building, "building block unchanged");
    assert.equal(after.building.status, "not_verified");
    assert.equal(after.home.id, h.id);
    const p = after.priceAssessment;
    assert.ok(STATES.has(p.status));
    assert.equal(p.data.rent, h.rent);
    if (p.data.fairRent.deltaPct !== null)
      assert.equal(p.data.fairRent.state, "records_found");
    const n = after.nearbyParcel;
    assert.ok(["not_verified", "no_records_found"].includes(n.status));
    if (n.data) {
      assert.equal(n.data.matchConfidence, "approximate");
      assert.equal(n.data.verified, false);
      assert.match(n.note, /approximate match, \d+ m/);
    }
  }
});
test("without the evidence file the new blocks say coming_later, never a number", () => {
  const r = get("/api/listings/" + listings.homes[0].id);
  assert.equal(r.priceAssessment.status, "coming_later");
  assert.equal(r.priceAssessment.data, null);
  assert.equal(r.nearbyParcel.status, "coming_later");
  assert.equal(r.nearbyParcel.data, null);
});
