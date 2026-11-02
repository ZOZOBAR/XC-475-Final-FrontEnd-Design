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
