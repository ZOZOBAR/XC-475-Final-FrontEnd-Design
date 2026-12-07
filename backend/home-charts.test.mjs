import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { MIN_RENT_PEERS, axisPercent, median, priceSentence, rentHistogram, rentPeers, scoreRows, travelRows } from "./home-charts.mjs";

/**
 * Syntax: node:test; real files are read with readFileSync so the checks run on shipped data.
 * Logic: the graphs on a listing page and on Compare must be counted, never estimated. These
 *   tests pin the rules: who counts as a comparable ad, that every ad lands in exactly one band,
 *   that this home's band is marked, that too few ads means no graph, that travel rows keep
 *   missing values missing, and that "ahead" is only ever a strict win between two real scores.
 * Connection: backend/home-charts.mjs; src/components/HomeCharts.tsx draws the results.
 */
const json = (path) => JSON.parse(readFileSync(new URL(path, import.meta.url), "utf8"));
const homes = json("../src/data/listings-snapshot.json").homes;
const hidden = json("../src/data/listing-quality.json").hidden;
const FIVE = ["Allston", "Brighton", "Fenway", "Back Bay", "Mission Hill"];
const shown = homes.filter((h) => !hidden[h.id] && FIVE.includes(h.area));

test("median matches the rule used for the scores", () => {
  assert.equal(median([3, 1, 2]), 2);
  assert.equal(median([1, 2, 3, 4]), 3); // (2 + 3) / 2 = 2.5, rounded
  assert.equal(median([]), null);
});

test("comparable ads: same area and size, without repeats or implausible rents, with the home itself", () => {
  const home = shown.find((h) => h.area === "Fenway" && h.beds === 0);
  const peers = rentPeers(homes, hidden, home);
  const expected = homes.filter((h) => h.area === "Fenway" && h.beds === 0 && !["duplicate", "rent_implausible"].includes(hidden[h.id]));
  assert.equal(peers.length, expected.length);
  assert.ok(peers.includes(home.rent));
  assert.deepEqual(peers, [...peers].sort((a, b) => a - b));
  // An ad hidden only because its building is unconfirmed still counts: its asking rent is real.
  assert.ok(expected.some((h) => hidden[h.id] === "building_not_confirmed"));
});

test("every shown listing gets a rent graph or an honest 'too few'", () => {
  let drawn = 0, tooFew = 0;
  for (const home of shown) {
    const peers = rentPeers(homes, hidden, home);
    const hist = rentHistogram(peers, home.rent, 3000);
    if (peers.length < MIN_RENT_PEERS) {
      assert.equal(hist, null);
      tooFew++;
      continue;
    }
    drawn++;
    assert.equal(hist.bins.reduce((sum, b) => sum + b.count, 0), hist.n, "no ad is dropped or counted twice");
    assert.equal(hist.bins.filter((b) => b.home).length, 1, "exactly one band is this home's");
    const mine = hist.bins.find((b) => b.home);
    assert.ok(home.rent >= mine.from && home.rent < mine.to, "the marked band holds the asking rent");
    assert.ok(hist.bins.length >= 2 && hist.bins.length <= 12);
    assert.ok(hist.median >= hist.lo && hist.median <= hist.hi);
    assert.equal(hist.below + hist.above <= hist.n - 1, true);
    assert.ok(axisPercent(hist, hist.rent) >= 0 && axisPercent(hist, hist.rent) <= 100);
    for (const b of hist.bins) assert.ok(b.label && !/NaN|undefined/.test(b.label));
  }
  assert.equal(drawn + tooFew, 640);
  assert.ok(drawn > 600, "nearly every listing has enough comparable ads");
});

test("HUD's figure is drawn only when it is near the ads; a missing one stays missing", () => {
  const peers = [2000, 2050, 2100, 2150, 2200, 2250, 2300, 2350, 2400];
  assert.equal(rentHistogram(peers, 2200, 2500).hudOnAxis, true);
  const far = rentHistogram(peers, 2200, 9000);
  assert.equal(far.hudOnAxis, false);
  assert.equal(far.hud, 9000);
  assert.ok(far.hi < 9000, "a far-away benchmark does not stretch the axis");
  const none = rentHistogram(peers, 2200, null);
  assert.equal(none.hud, null);
  assert.equal(none.hudOnAxis, false);
});

test("the sentence reports the gap to the middle rent in dollars", () => {
  const peers = [2000, 2050, 2100, 2150, 2200, 2250, 2300, 2350, 2400];
  assert.deepEqual(priceSentence(rentHistogram(peers, 2000), "studio", "Fenway"), { lead: "$200 below", rest: " the middle rent for 9 studio ads in Fenway." });
  assert.equal(priceSentence(rentHistogram(peers, 2400), "studio", "Fenway").lead, "$200 above");
  assert.equal(priceSentence(rentHistogram(peers, 2210), "studio", "Fenway").lead, "About the middle rent");
});

test("travel rows: nearest first, shared scale, missing bike time stays null", () => {
  const { rows, maxMin } = travelRows({
    mit: { name: "MIT", walk: { distM: 3218.688, min: 40 }, bike: null },
    "bu-charles-river": { name: "BU Charles River Campus", walk: { distM: 1609.344, min: 20 }, bike: { distM: 1800, min: 8 } },
    nowhere: { name: "No route", walk: null, bike: null },
  });
  assert.deepEqual(rows.map((r) => r.id), ["bu-charles-river", "mit"]);
  assert.equal(rows[0].label, "BU Charles River");
  assert.equal(rows[0].walkMiles, 1);
  assert.equal(rows[1].bikeMin, null);
  assert.equal(maxMin, 40);
  assert.deepEqual(travelRows(undefined), { rows: [], maxMin: 1 });
  // Real data: every shown listing in the five areas has all seven destinations routed.
  const fenway = json("../public/evidence/fenway.json").listings;
  assert.equal(travelRows(fenway[0].commute.destinations).rows.length, 7);
});

test("score rows: stored ranks only, 'ahead' is a strict win, safety is not included", () => {
  const a = { priceAreaBenchmark: { score: 7, state: "records_found" }, maintenance: { score: null, state: "not_enough_data" }, commute: { score: 9 }, quiet: { score: 4 }, dailyLife: { score: 5 }, safety: { score: 8 } };
  const b = { priceAreaBenchmark: { score: 7 }, maintenance: { score: 3 }, commute: { score: 2 }, quiet: { score: 6 }, dailyLife: { score: 5 } };
  const rows = scoreRows(a, b);
  assert.deepEqual(rows.map((r) => r.key), ["priceAreaBenchmark", "maintenance", "dailyLife", "commute", "quiet"]);
  assert.deepEqual(rows.map((r) => r.score), [7, null, 5, 9, 4]);
  assert.deepEqual(rows.map((r) => r.ahead), [false, false, false, true, false]);
  assert.equal(rows[1].state, "not_enough_data");
  assert.ok(scoreRows(undefined).every((r) => r.score === null && !r.ahead));
});
