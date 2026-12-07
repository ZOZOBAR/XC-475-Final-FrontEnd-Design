import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { parseAddress, normalizeStreet, zipsForStreet, findBuildings, buildingAsEvidence } from "./address.mjs";
import { reviewListing, emptyPersona, applySignal } from "./persona.mjs";

/**
 * @summary Address lookup tests against the real building index in public/buildings.
 * Syntax: node:test; the index and one or two ZIP files are read from disk like the browser
 *   fetches them.
 * Logic: typed addresses normalise to the assessor's street names; a number inside a "from-to"
 *   range matches on the same side of the street; an unknown street returns suggestions and no
 *   match; every returned value has a state; a looked-up building can be reviewed by the persona
 *   code without inventing rent or commute minutes.
 * Connection: backend/address.mjs; index from scripts/build-building-index.mjs.
 */
const index = JSON.parse(readFileSync("public/buildings/index.json", "utf8"));
const load = (zip) => JSON.parse(readFileSync(`public/buildings/${zip}.json`, "utf8"));
const STATES = new Set(["records_found", "no_records_found", "data_unavailable", "not_verified", "not_enough_data", "coming_later"]);

test("addresses are parsed and street names normalised", () => {
  assert.equal(normalizeStreet("Commonwealth Avenue"), "COMMONWEALTH AV");
  assert.equal(normalizeStreet("St. Botolph Street"), "ST BOTOLPH ST");
  assert.deepEqual(parseAddress("1079 Commonwealth Ave #3, Boston, MA 02215"), { number: 1079, street: "COMMONWEALTH AV", zip: "02215", unit: "3" });
  assert.deepEqual(parseAddress("19 cumberland st"), { number: 19, street: "CUMBERLAND ST", zip: null, unit: null });
  assert.equal(parseAddress("  "), null);
  assert.equal(parseAddress("02134"), null);
});

test("index covers Boston's residential parcels and names its sources", () => {
  assert.ok(index.counts.indexed > 70000);
  assert.ok(Object.keys(index.zips).length >= 25);
  assert.equal(Object.values(index.zips).reduce((s, z) => s + z.buildings, 0), index.counts.indexed);
  for (const s of ["assessment", "parcels", "rentsmart"]) assert.match(index.sources[s].license, /PDDL/);
});

test("a real address is found, with a state on every value and no overall score", () => {
  const parsed = parseAddress("19 Cumberland St");
  const { zips } = zipsForStreet(index, parsed);
  assert.ok(zips.length >= 1);
  const { matches } = findBuildings(index, zips.map(load), parsed);
  assert.equal(matches.length, 1);
  const b = matches[0];
  assert.equal(b.address, "19 Cumberland St");
  assert.equal(b.yearBuilt.value, 1899);
  assert.equal(b.unitsInBuilding.value, null, "7+ unit class has a range, not a number");
  assert.match(b.unitsInBuilding.note, /range/);
  for (const k of ["buildingType", "unitsInBuilding", "ownerOfRecord", "ownerOccupied", "yearBuilt", "heating", "assessedValue"]) assert.ok(STATES.has(b[k].state), k);
  assert.ok(STATES.has(b.records.rentsmart.state));
  assert.ok(!("score" in b.ratings) && !("overall" in b.ratings));
  assert.equal(b.ratings.quiet.state, "not_verified");
});

test("a number inside a range matches; an unknown street suggests and never guesses", () => {
  const parsed = parseAddress("147 Brighton Ave 02134");
  const { matches } = findBuildings(index, [load("02134")], parsed);
  assert.ok(matches.some((m) => m.address === "145-155 Brighton Av"));
  const odd = findBuildings(index, [load("02134")], parseAddress("146 Brighton Ave"));
  assert.ok(!odd.matches.some((m) => m.address === "145-155 Brighton Av"), "other side of the street");
  const none = zipsForStreet(index, parseAddress("12 Commonwelth Avenue"));
  assert.deepEqual(none.zips, []);
  assert.ok(none.suggestions.length <= 8);
  const whole = findBuildings(index, [load("02134")], parseAddress("Adamson St"));
  assert.equal(whole.matches.length, 0);
  assert.ok(whole.sameStreet.length > 0 && whole.sameStreet.length <= 50);
});

test("a looked-up building can be reviewed without invented rent or commute minutes", () => {
  const parsed = parseAddress("19 Cumberland St");
  const b = findBuildings(index, zipsForStreet(index, parsed).zips.map(load), parsed).matches[0];
  const areas = JSON.parse(readFileSync("public/evidence/neighborhoods.json", "utf8"));
  const dest = JSON.parse(readFileSync("backend/data/destinations.json", "utf8")).items;
  const ev = buildingAsEvidence(b, areas.areas[b.neighborhoodId], dest);
  assert.equal(ev.rent, null);
  assert.equal(ev.commute.destinations.northeastern.walk, null);
  assert.ok(ev.commute.destinations.northeastern.straightKm < 3);
  const p = applySignal(emptyPersona(), { type: "survey", answers: { destination: "northeastern", priorities: { quiet: 1, maintenance: 1 } } });
  const r = reviewListing(p, ev);
  assert.equal(r.fits.find((f) => f.topic === "commute").verdict, "unknown");
  assert.ok(r.fits.some((f) => f.topic === "maintenance"));
});

/**
 * Syntax: reads public/buildings/other.json and calls the pure finder.
 * Logic: an address that is not a residential building (a university building) is found among
 *   the non-residential parcels with its land use and owner; an address that is in the
 *   residential index is not duplicated there; a number that is not on record finds nothing.
 * Connection: scripts/build-other-parcels.mjs; findOtherParcels() in backend/address.mjs.
 */
test("non-residential addresses are found with land use and owner, and never duplicate the index", async () => {
  const { readFileSync, readdirSync } = await import("node:fs");
  const { findOtherParcels, parseAddress: parse } = await import("./address.mjs");
  const other = JSON.parse(readFileSync("public/buildings/other.json", "utf8"));
  const hit = findOtherParcels(other, parse("10 Buick Street, Boston"));
  assert.equal(hit.length, 1);
  assert.match(hit[0].landUse, /College/);
  assert.match(hit[0].ownerOfRecord, /BOSTON UNIVERSITY/);
  assert.deepEqual(findOtherParcels(other, parse("99999 Buick St")), []);
  assert.deepEqual(findOtherParcels(other, parse("Buick St")), []);
  const indexed = new Set();
  for (const f of readdirSync("public/buildings"))
    if (/^\d{5}\.json$/.test(f)) for (const row of JSON.parse(readFileSync("public/buildings/" + f, "utf8")).rows) indexed.add(row[0]);
  assert.ok(other.rows.every((r) => !indexed.has(r[0])));
  assert.equal(other.rows.length, other.counts.addresses);
});

/**
 * Syntax: parseAddress() and zipsForStreet() against the committed index.
 * Logic: regressions found on 2026-12-06 by looking up 2,000 random indexed buildings by their own
 *   address: street names that begin like a unit marker ("St Stephen", "Stellman"), a street
 *   named for the state ("Massachusetts Av"), and suffixes the index spells in full ("Row",
 *   "Blvd") must all resolve; a trailing "Boston MA" and a unit are still dropped.
 * Connection: parseAddress(), zipsForStreet() in backend/address.mjs.
 */
test("street names that look like units, states or long suffixes still resolve", () => {
  const index = JSON.parse(readFileSync("public/buildings/index.json", "utf8"));
  assert.equal(parseAddress("86 St Stephen St, Boston MA 02115").street, "ST STEPHEN ST");
  assert.equal(parseAddress("7 Stellman Rd").street, "STELLMAN RD");
  assert.equal(parseAddress("631 Massachusetts Ave Boston MA").street, "MASSACHUSETTS AV");
  assert.deepEqual(parseAddress("19 Cumberland St Apt 4 Boston MA 02115"), { number: 19, street: "CUMBERLAND ST", zip: "02115", unit: "4" });
  for (const typed of ["85 East India Row", "150 Seaport Boulevard", "631 Massachusetts Avenue"]) {
    const found = zipsForStreet(index, parseAddress(typed));
    assert.ok(found.zips.length > 0, typed);
    assert.ok(index.streets[found.street], typed);
  }
});
