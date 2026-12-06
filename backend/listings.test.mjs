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
test("MAPC snapshot preserves dates, unknowns, unique IDs and source coordinates", () => {
  assert.equal(listings.rawRows, 2542);
  // Logic: every eligible Boston listing for the month is kept (not a 70-row sample any more).
  assert.equal(listings.homes.length, 2492);
  assert.equal(new Set(listings.homes.map((h) => h.id)).size, 2492);
  assert.ok(listings.sha256.match(/^[a-f0-9]{64}$/));
  for (const h of listings.homes) {
    assert.equal(h.commute, null);
    assert.equal(h.baths, null);
    assert.equal(h.heating, null);
    assert.equal(h.listing.availability, "unknown");
    assert.ok(h.listing.observedAt.startsWith("2026-09-"));
    // A listing with no public ad URL (broker/MLS record) keeps url null and says so.
    if (h.listing.hasPublicLink) assert.ok(h.listing.url.startsWith("https://"));
    else assert.equal(h.listing.url, null);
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
test("evidence file covers every listing once, with an honest match and a state on every field", () => {
  const all = Object.values(evidence.byNeighborhood).flat();
  assert.equal(all.length, listings.homes.length);
  assert.deepEqual(
    new Set(all.map((o) => o.listingId)),
    new Set(listings.homes.map((h) => h.id)),
  );
  const byMatch = { verified: 0, approximate: 0, none: 0 };
  for (const o of all) {
    byMatch[o.parcel.match]++;
    // Verified only when MAPC's parcel id and the map point agree (team rule, Dec 2026).
    assert.equal(o.nearestParcel.verified, o.parcel.match === "verified");
    if (o.parcel.match === "verified") assert.equal(o.parcel.basis, "mapc_parcel_and_point");
    if (o.parcel.match === "none") {
      // No MAPC parcel → no building, no records, no maintenance score, no flags: never a neighbour's.
      assert.equal(o.parcel.parcelId, null);
      assert.equal(o.nearestParcel.state, "not_verified");
      assert.equal(o.records.rentsmart.total, null);
      assert.equal(o.ratings.maintenance.score, null);
      assert.equal(o.ratings.price.score, null);
      assert.equal(o.flags.length, 0);
      assert.equal(o.nearby.tStop.state, "not_verified");
    }
    assert.equal(o.location.precision, "approximate");
    assert.equal(o.records.rentsmart.openCount ?? null, null, "open status is not in RentSmart");
    assert.ok(!("overall" in o.ratings) && !("score" in o.ratings), "no single overall score");
    for (const r of Object.values(o.ratings).filter((v) => typeof v === "object")) {
      assert.ok(STATES.has(r.state), o.listingId + " rating state " + r.state);
      if (r.score === null) assert.notEqual(r.state, "records_found");
      else assert.ok(Number.isInteger(r.score) && r.score >= 1 && r.score <= 10);
    }
    // Quiet is a proxy and safety is a neighbourhood rank: neither may ever read as verified.
    assert.equal(o.ratings.quiet.state === "records_found", false);
    assert.equal(o.ratings.safety.state === "records_found", false);
    if (o.ratings.safety.score !== null) assert.equal(o.ratings.safety.provisional, true);
    for (const n of Object.values(o.nearby).filter((v) => v && typeof v === "object"))
      assert.ok(STATES.has(n.state));
    for (const f of o.flags)
      assert.match(f.note, o.parcel.match === "verified" ? /not a repair status/ : /approximate/);
  }
  assert.deepEqual(byMatch, { verified: evidence.counts.verifiedMatches, approximate: evidence.counts.approximateMatches, none: evidence.counts.noParcelMatch });
  assert.ok(byMatch.verified > 1000);
});
test("full per-neighbourhood evidence files match the slim file and carry the new fields", () => {
  const index = JSON.parse(readFileSync("public/evidence/index.json", "utf8"));
  let total = 0;
  for (const [name, f] of Object.entries(index.files)) {
    const doc = JSON.parse(readFileSync("public/" + f.file, "utf8"));
    assert.equal(doc.listings.length, evidence.byNeighborhood[name].length);
    assert.ok(f.bytes < 5_000_000, name + " file stays small enough to fetch on demand");
    total += doc.listings.length;
    for (const o of doc.listings) {
      assert.equal(Object.keys(o.commute.destinations).length, 7);
      for (const d of Object.values(o.commute.destinations)) {
        assert.ok(d.walk.min >= 0 && d.bike.min >= 0);
        assert.equal(d.transit, null, "no transit minutes are invented");
      }
      assert.ok(STATES.has(o.nearby.park.state) && o.nearby.park.distM >= 0);
      assert.ok(o.streetViewUrl.startsWith("https://www.google.com/maps/"));
      assert.ok(o.outboundUrl.startsWith("https://www.zillow.com/homes/for_rent/"));
      assert.equal(o.availability.value, null);
      assert.ok("safetyContext" in o);
    }
  }
  assert.equal(total, listings.homes.length);
  const areas = JSON.parse(readFileSync("public/evidence/neighborhoods.json", "utf8"));
  assert.equal(areas.safety.caveats.length, 5);
  assert.ok(areas.areas["back-bay"].census.measures.population.total > 10000);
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
    assert.ok(["records_found", "not_verified", "no_records_found"].includes(n.status));
    if (n.data) {
      assert.equal(n.data.verified, n.status === "records_found");
      assert.equal(n.data.matchConfidence, n.data.verified ? "verified" : "approximate");
      if (!n.data.verified) assert.match(n.note, /approximate match, \d+ m/);
    } else assert.match(n.note, /no building record is attached/);
  }
});
test("without the evidence file the new blocks say coming_later, never a number", () => {
  const r = get("/api/listings/" + listings.homes[0].id);
  assert.equal(r.priceAssessment.status, "coming_later");
  assert.equal(r.priceAssessment.data, null);
  assert.equal(r.nearbyParcel.status, "coming_later");
  assert.equal(r.nearbyParcel.data, null);
});
test("sample=N returns a small balanced starter set and leaves paging untouched", () => {
  const all = get("/api/listings?limit=100");
  assert.equal(all.total, listings.homes.length);
  assert.equal(all.totalMatching, listings.homes.length);
  assert.equal(all.nextOffset, 100);
  const s = get("/api/listings?sample=4&limit=100");
  assert.ok(s.homes.length > 40 && s.homes.length <= 100);
  assert.equal(s.total, s.homes.length);
  assert.equal(s.totalMatching, listings.homes.length);
  const buckets = {};
  for (const h of s.homes) {
    assert.ok(data.coverage.includes(h.area.toLowerCase().replaceAll(" ", "-")), h.area);
    buckets[h.area + h.beds] = (buckets[h.area + h.beds] ?? 0) + 1;
  }
  assert.ok(Object.values(buckets).every((n) => n <= 4));
  for (const q of ["sample=0", "sample=2.5", "sample=x"])
    assert.throws(() => get("/api/listings?" + q), InputError);
});

/**
 * Syntax: builds a second data object that also holds src/data/listing-quality.json, then calls
 *   the pure route() with and without `quality=all`.
 * Logic: with the quality file loaded, the default list holds only shown listings (each one's
 *   reason is absent from `hidden`), counts add up to the snapshot, `quality=all` returns every
 *   row as before, a bad value is rejected, and a held-back id is still served on its own URL.
 * Connection: scripts/mark-listing-quality.mjs, backend/datasets.mjs, /api/listings in api.mjs.
 */
test("quality rules hold back unconfirmed, implausible, older and duplicate listings by default", () => {
  const quality = JSON.parse(readFileSync("src/data/listing-quality.json", "utf8"));
  const withQuality = { ...data, listingQuality: quality };
  const ask = (p) => route(new URL("https://test" + p), withQuality);
  const hiddenIds = Object.keys(quality.hidden);
  const c = quality.counts;
  assert.equal(c.total, listings.homes.length);
  assert.equal(c.shown + hiddenIds.length, c.total);
  assert.equal(c.building_not_confirmed + c.rent_implausible + c.older_post + c.duplicate, hiddenIds.length);
  const shown = ask("/api/listings?limit=100");
  assert.equal(shown.totalMatching, c.shown);
  assert.equal(shown.quality.applied, true);
  assert.ok(shown.homes.every((h) => !quality.hidden[h.id]));
  const all = ask("/api/listings?limit=100&quality=all");
  assert.equal(all.totalMatching, c.total);
  assert.equal(all.quality.applied, false);
  assert.throws(() => ask("/api/listings?quality=some"), InputError);
  assert.ok(ask("/api/listings/" + hiddenIds[0]).home);
  // Every shown listing is from the file's month and has no twin at the same point, rent and beds.
  const kept = listings.homes.filter((h) => !quality.hidden[h.id]);
  assert.ok(kept.every((h) => h.listing.postedAt >= "2026-09-01"));
  assert.equal(new Set(kept.map((h) => [h.listing.latitude, h.listing.longitude, h.rent, h.beds].join())).size, kept.length);
  assert.equal(get("/api/listings").quality, null);
});
