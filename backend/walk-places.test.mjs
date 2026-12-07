import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
/**
 * Syntax: reads the generated walk files and the listing files, then checks plain facts.
 * Logic: every listing the site shows in the five interface areas has an entry; each of the six
 *   categories is either a list of [placeIndex, minutes] pairs at 15 minutes or less, sorted
 *   nearest first, or {nearest: [placeIndex, minutes]} further than 15 minutes; every index
 *   points at a named place of that category; no hidden listing is included.
 * Connection: public/walk/*.json from scripts/import-walk-places.mjs; src/data/walkPlaces.ts.
 */
test("walk places cover every shown listing in the five areas with routed minutes", () => {
  const index = JSON.parse(readFileSync("public/walk/index.json", "utf8"));
  const quality = JSON.parse(readFileSync("src/data/listing-quality.json", "utf8"));
  const homes = JSON.parse(readFileSync("src/data/listings-snapshot.json", "utf8")).homes;
  const names = { allston: "Allston", brighton: "Brighton", fenway: "Fenway", "back-bay": "Back Bay", "mission-hill": "Mission Hill" };
  const categories = ["groceries", "pharmacy", "cafes", "laundry", "gym", "park"];
  assert.deepEqual(Object.keys(index.areas).sort(), Object.keys(names).sort());
  let total = 0;
  for (const [id, name] of Object.entries(names)) {
    const doc = JSON.parse(readFileSync(`public/walk/${id}.json`, "utf8"));
    const shown = homes.filter((h) => h.area === name && !quality.hidden[h.id]);
    assert.deepEqual(Object.keys(doc.homes).sort(), shown.map((h) => h.id).sort());
    total += shown.length;
    for (const entry of Object.values(doc.homes))
      for (const category of categories) {
        const value = entry[category];
        if (value === undefined) continue;
        const pairs = Array.isArray(value) ? value : [value.nearest];
        for (const [place, minutes] of pairs) {
          assert.equal(doc.places[place][1], category);
          assert.ok(doc.places[place][0].length > 0);
          assert.ok(Number.isInteger(minutes) && minutes >= 1);
        }
        if (Array.isArray(value)) {
          assert.ok(value.length > 0 && value.every(([, m]) => m <= 15));
          assert.deepEqual(value.map(([, m]) => m), [...value.map(([, m]) => m)].sort((a, b) => a - b));
        } else assert.ok(value.nearest[1] >= 15);
      }
  }
  assert.equal(total, index.counts.homes);
  assert.equal(index.counts.pointsNotRouted, 0);
});
