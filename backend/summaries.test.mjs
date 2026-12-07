import test from "node:test";
import assert from "node:assert/strict";
import { checkSummary, numbersIn } from "./summaries.mjs";
import { loadShown, loadSaved, packetFor, isdOf, verifySaved, MODEL } from "../scripts/prewrite-summaries.mjs";

/**
 * @summary Tests for the pre-written listing summaries and the checker that guards them.
 * Syntax: node:test; data is read from public/evidence, src/data/listing-quality.json,
 *   public/buildings/violations.json and public/ai/listing-summaries.json, as the scripts read them.
 * Logic: (1) the checker accepts a good summary and rejects each kind of bad one: an invented
 *   number (digits or words, including a day-of-month that only appears inside a date), advice,
 *   a repair claim, a dropped availability caveat, a guessed missing fact, "landlord", a score,
 *   closeness "from the door", distance turned into time, missing "matched" or HUD wording, an
 *   unmentioned open building-code violation. (2) Every packet is a subset of its record.
 *   (3) The saved file has the agreed shape, covers every shown listing, and every summary still
 *   passes the checker with an unchanged facts hash.
 * Connection: backend/summaries.mjs and scripts/prewrite-summaries.mjs; runs in
 *   `npm run test:backend`, so `npm run verify` fails if a summary goes stale after a data refresh.
 */
const { ordered, violations } = loadShown();
const byId = new Map(ordered.map((e) => [e.listingId, e]));
const good =
  "This ad for a one-bedroom in Brighton asked $2,195 a month in September 2026, and it may no longer be available. That is 21% below HUD's fair-rent guide (a federal benchmark) of $2,770, and below the $2,350 middle rent for 177 one-bedrooms in Brighton that month. The ad was matched to a 69-unit apartment building from 1930 at 1687 Commonwealth Av, where City records list 7 reports since 2023, including 3 housing violations, but they don't say whether these were fixed. Sutherland Road T stop is about a 1-minute walk away.";
const ev = byId.get("mapc-00e0fb40a2394b72");
const { packet } = packetFor(ev, isdOf(violations, ev));

test("the checker accepts a good summary and rejects each kind of bad one", () => {
  assert.deepEqual(checkSummary(good, packet), []);
  const rules = (text, p = packet) => checkSummary(text, p).map((x) => x.rule);
  assert.ok(rules(good.replace("69-unit", "70-unit")).includes("number"));
  assert.ok(rules(good.replace("69-unit", "seventy-unit")).includes("number"));
  assert.ok(rules(good.replace("69-unit", "30-unit")).includes("number"), "a day inside a date is not a usable number");
  assert.ok(rules(good + " It is a great deal.").includes("advice"));
  assert.ok(rules(good.replace("but they don't say whether these were fixed", "and all were fixed")).includes("repair-status"));
  assert.ok(rules(good.replace(", and it may no longer be available", "")).includes("availability"));
  assert.ok(rules(good.replace("walk away.", "walk away, and it has gas heat.")).includes("missing-fact"));
  assert.ok(rules(good.replace("The ad was matched to a 69-unit", "The landlord's 69-unit")).includes("landlord"));
  assert.ok(rules(good.replace("from 1930", "from 1930 that scores 2/10")).includes("score"));
  assert.ok(rules(good.replace("walk away.", "walk from the door.")).includes("near-door"));
  assert.ok(rules(good.replace("walk away.", "walk away, less than a minute on foot.")).includes("distance-as-time"));
  assert.ok(rules(good.replace("The ad was matched to a", "It is in a")).includes("matched"));
  assert.ok(rules(good.replace(" (a federal benchmark)", "")).includes("hud"));
  const withOpen = { ...packet, buildingCodeViolations: { open: 2, latestOpen: "2025-03-04", note: "" } };
  assert.ok(rules(good, withOpen).includes("open-violations"));
  const told = good.replace(" Sutherland Road", " City building-code records also show 2 open violations, the latest from 2025, and don't say whether the work has since been done; Sutherland Road");
  assert.deepEqual(rules(told, withOpen), []);
});

test("every packet only holds numbers from its own record", () => {
  for (const e of ordered) {
    const isd = isdOf(violations, e);
    const record = new Set(numbersIn(JSON.stringify(e) + JSON.stringify(isd)));
    const { id: _id, ...rest } = packetFor(e, isd).packet;
    void _id;
    for (const n of numbersIn(JSON.stringify(rest))) assert.ok(record.has(n), `${e.listingId}: ${n}`);
  }
});

test("the saved summaries file has the agreed shape, covers every shown listing, and passes", () => {
  const saved = loadSaved();
  assert.deepEqual(Object.keys(saved), ["dataVersion", "model", "generatedAt", "summaries"]);
  assert.equal(saved.model, MODEL);
  for (const row of Object.values(saved.summaries)) assert.deepEqual(Object.keys(row), ["text", "factsHash"]);
  const { issues, saved: count, shown } = verifySaved();
  assert.deepEqual(issues, []);
  assert.equal(count, shown, "one summary per shown listing");
});
