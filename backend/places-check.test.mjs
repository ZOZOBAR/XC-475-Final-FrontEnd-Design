import test from "node:test";
import assert from "node:assert/strict";
import { timesIn, parseOsmHours, validWeek, hoursSupported, addressSupported, kindSupported, priceSupported, sentenceCount, longestSharedRun, checkDescription, checkPlace, showsWholePriceScale } from "./places-check.mjs";

/**
 * @summary Tests for the place-card honesty check (brief 18 §4c).
 * Syntax: `node --test` runs each `test(name, fn)`; `assert.equal` / `assert.deepEqual` compare.
 * Logic: each rule gets one passing and one failing example taken from real passages seen in the
 *   first Fenway run. Connection: `npm run test:backend` picks this file up (backend/*.test.mjs).
 */
const week = (h) => Object.fromEntries(["mon", "tue", "wed", "thu", "fri", "sat", "sun"].map((d) => [d, h]));

test("timesIn reads 12-hour, 24-hour and shared am/pm ranges", () => {
  assert.deepEqual([...timesIn("7 AM - 6 PM DAILY")].sort((a, b) => a - b), [420, 1080]);
  assert.deepEqual([...timesIn("Monday 10:00 - 19:00")].sort((a, b) => a - b), [600, 1140]);
  assert.ok(timesIn("Open 5-10pm").has(17 * 60) && timesIn("Open 5-10pm").has(22 * 60));
  assert.ok(timesIn("11:30 a.m. to midnight").has(690) && timesIn("11:30 a.m. to midnight").has(0));
});

test("parseOsmHours reads simple values and refuses the rest", () => {
  assert.deepEqual(parseOsmHours("Mo-Fr 07:00-21:00; Sa,Su 08:00-20:00"), { mon: "07:00-21:00", tue: "07:00-21:00", wed: "07:00-21:00", thu: "07:00-21:00", fri: "07:00-21:00", sat: "08:00-20:00", sun: "08:00-20:00" });
  assert.equal(parseOsmHours("Mo-Sa 11:00-22:00; Su off").sun, "closed");
  assert.equal(parseOsmHours("24/7").mon, "00:00-24:00");
  assert.equal(parseOsmHours("Mo-Fr 07:00-21:00; PH off"), null);
  assert.equal(parseOsmHours("Mo-Fr 07:00-21:00"), null, "days with no rule are unknown, so no week");
  assert.equal(parseOsmHours("sunrise-sunset"), null);
});

test("hours are kept only when every time is in the passage", () => {
  const pool = "## HOURS ### 7 AM - 6 PM every day";
  assert.equal(hoursSupported(week("07:00-18:00"), pool), true);
  assert.equal(hoursSupported(week("07:00-19:00"), pool), false);
  assert.equal(hoursSupported({ ...week("07:00-18:00"), sun: "closed" }, pool), false, "closed needs the word closed");
  assert.equal(validWeek({ mon: "7-6" }), false);
});

test("address, kind and price level need their words in the passage", () => {
  assert.equal(addressSupported("1096 Boylston Street, Boston, MA 02215", "LOCATION ### 1096 Boylston Street Boston, Ma 02215"), true);
  assert.equal(addressSupported("1096 Boylston Street, Boston", "LOCATION 1334 Boylston Street Boston"), false);
  assert.equal(kindSupported("Sushi restaurant", "Lively restaurant for sushi & cocktails"), true);
  assert.equal(kindSupported("Furniture store", "a modern furniture store near Fenway Park"), true);
  assert.equal(kindSupported("Vegan bakery", "a modern furniture store"), false);
  assert.equal(priceSupported("$$", "Basho $$ Sushi Bars"), true);
  assert.equal(priceSupported("$$", "Basho $$$ Sushi Bars"), false);
  assert.equal(priceSupported("$$", "no price here"), false);
});

test("sentence count and shared runs", () => {
  assert.equal(sentenceCount("It is on Boylston St. in Fenway. It sells books."), 2);
  assert.equal(longestSharedRun("the quick brown fox jumps", "a quick brown fox sleeps"), 3);
});

test("a description is dropped for praise, ratings, quotes, numbers, length and copying", () => {
  const pool = "Lively restaurant for sushi & cocktails offering both communal tables & intimate seating on Boylston Street.";
  const fine = "Basho is a sushi restaurant on Boylston Street. It has communal tables and smaller seating.";
  assert.deepEqual(checkDescription(fine, [pool]), { ok: true, problems: [] });
  assert.ok(checkDescription("Basho is the best sushi restaurant on Boylston Street. It has communal tables.", [pool]).problems.includes("praise:best"));
  assert.equal(checkDescription("Basho is a lively sushi restaurant on Boylston Street. It has communal tables.", [pool]).ok, true, "a praise word the source uses may stay");
  assert.ok(checkDescription("Basho is a sushi restaurant. It is rated 4.5 stars.", [pool]).problems.includes("rating-or-review"));
  assert.ok(checkDescription("Basho is a sushi restaurant. Visitors call it “a find”.", [pool]).problems.includes("quotation"));
  assert.ok(checkDescription("Basho is a sushi restaurant. It opened in 2011.", [pool]).problems.includes("number:2011"));
  assert.ok(checkDescription("Basho is a sushi restaurant.", [pool]).problems.includes("sentences:1"));
  assert.ok(checkDescription("It is a lively restaurant for sushi cocktails offering both communal tables intimate seating on Boylston Street. It is in Fenway.", [pool]).problems.includes("copied-run"));
});

test("checkPlace keeps only supported facts and names each fact's source", () => {
  const osm = { name: "Pavement Coffeehouse", kind: "coffee", osmKind: "cafe", cuisine: "coffee_shop", address: "1096 Boylston Street, Boston, MA 02215", openingHours: null };
  const sources = [
    { url: "https://example.org/fenway", title: "Pavement Coffeehouse", snippets: ["## FENWAY ### 1334 Boylston Street Boston MA 02215 ## HOURS ### 7 AM - 6 PM DAILY"] },
    { url: "https://example.org/berklee", title: "Pavement Coffeehouse", snippets: ["## BERKLEE ### 1096 Boylston Street Boston, Ma 02215 ## HOURS ### 7 AM - 6 PM every day. Coffee shop with bagels."] },
  ];
  const answer = { found: true, appears_closed: "open", kind: "Coffee shop", address: "1096 Boylston Street, Boston, MA 02215", hours: Object.entries(week("07:00-18:00")).map(([day, hours]) => ({ day, hours })), price_level: "$", description: "Pavement Coffeehouse is a coffee shop on Boylston Street. It also sells bagels." };
  const record = checkPlace(osm, answer, sources);
  assert.equal(record.status, "full");
  assert.equal(record.facts.hours.source, "https://example.org/berklee", "the page that shows this branch's address wins");
  assert.equal(record.facts.price, undefined);
  assert.deepEqual(record.dropped, ["price"]);

  const nothing = checkPlace({ ...osm, openingHours: "Mo-Su 07:00-18:00" }, null, []);
  assert.equal(nothing.status, "osm-only");
  assert.equal(nothing.facts.hours.source, "osm");
  assert.equal(nothing.description, null);

  const closed = checkPlace(osm, { ...answer, appears_closed: "closed" }, sources);
  assert.equal(closed.status, "unconfirmed", "closed without a passage that says so is not called closed");
  const reallyClosed = checkPlace(osm, { ...answer, appears_closed: "closed" }, [{ url: "https://example.org/news", title: "News", snippets: ["Pavement Coffeehouse at 1096 Boylston Street has permanently closed."] }]);
  assert.equal(reallyClosed.status, "closed");
  assert.equal(checkPlace(osm, { ...answer, found: false, description: null, hours: [], kind: null, address: null, price_level: null }, [{ url: "https://example.org/x", title: "Other", snippets: ["Another shop"] }]).status, "unconfirmed");
});

/**
 * Syntax: two calls of checkPlace() with one page each; `record.facts.price` is the kept level.
 * Logic (Dec 11, found by reading 30 cards against their passages): Apple Maps, Foursquare and
 *   Wanderlog print all four dollar signs for every place ("Dive Bar, and Pub$$$$",
 *   "$$$$cheap Egyptian restaurant"), so a level read from them is dropped; the same text on
 *   another site is kept, and the other facts of such a page still count.
 * Connection: showsWholePriceScale() and the price step of checkPlace() in places-check.mjs.
 */
test("a price level is not taken from a page that prints the whole scale", () => {
  assert.equal(showsWholePriceScale("https://foursquare.com/v/x/1/menu"), true);
  assert.equal(showsWholePriceScale("https://lv.foursquare.com/v/x"), true);
  assert.equal(showsWholePriceScale("https://maps.apple.com/place?place-id=I1"), true);
  assert.equal(showsWholePriceScale("https://app.wanderlog.com/place/1"), true);
  assert.equal(showsWholePriceScale("https://www.aaa.com/tripcanvas/restaurant/x"), false);
  assert.equal(showsWholePriceScale("not an address"), false);
  const osm = { name: "The Pub", kind: "bar", osmKind: "pub", cuisine: null, address: "134 Smith Street, Boston, MA 02120", openingHours: null };
  const answer = { found: true, appears_closed: "open", kind: "Pub", address: "134 Smith Street, Boston, MA 02120", hours: [], price_level: "$$$$", description: null };
  const page = (url) => [{ url, title: "The Pub", snippets: ["# The Pub Gastropub$$$$ Mission Hill, Boston 134 Smith St"] }];
  const scale = checkPlace(osm, answer, page("https://foursquare.com/v/the-pub/1/menu"));
  assert.equal(scale.facts.price, undefined);
  assert.ok(scale.dropped.includes("price"));
  assert.equal(scale.facts.address.source, "https://foursquare.com/v/the-pub/1/menu", "the page still counts for the address");
  assert.equal(checkPlace(osm, answer, page("https://example.org/the-pub")).facts.price.text, "$$$$");
});
