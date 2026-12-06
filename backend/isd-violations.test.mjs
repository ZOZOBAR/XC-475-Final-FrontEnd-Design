import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
/**
 * Syntax: reads the generated violations file and the building index, then checks plain facts.
 * Logic: every building id in the file exists in the residential building index (so the join
 *   through SAM landed on real buildings), per-building counts add up to the file's totals,
 *   only buildings with open records carry open items (at most five, each with code and text),
 *   and the counts of dropped rows account for every source row.
 * Connection: public/buildings/violations.json from scripts/import-isd-violations.mjs;
 *   public/buildings/<zip>.json from scripts/build-building-index.mjs.
 */
test("ISD violations join to indexed buildings and every source row is accounted for", () => {
  const v = JSON.parse(readFileSync("public/buildings/violations.json", "utf8"));
  const indexed = new Set();
  for (const f of readdirSync("public/buildings"))
    if (/^\d{5}\.json$/.test(f))
      for (const row of JSON.parse(readFileSync("public/buildings/" + f, "utf8")).rows) indexed.add(row[0]);
  const ids = Object.keys(v.byBuilding);
  assert.equal(ids.length, v.counts.buildings);
  assert.ok(ids.every((id) => indexed.has(id)));
  let open = 0,
    closed = 0;
  for (const [o, c, first, latest] of Object.values(v.byBuilding)) {
    open += o;
    closed += c;
    assert.ok(o + c > 0);
    if (first && latest) assert.ok(first <= latest);
  }
  assert.equal(open, v.counts.open);
  assert.equal(closed, v.counts.closed);
  assert.equal(open + closed, v.counts.joined);
  const c = v.counts;
  assert.equal(c.duplicateRows + c.noSamId + c.samIdNotFound + c.notResidential + c.joined, c.rows);
  const withOpen = ids.filter((id) => v.byBuilding[id][0] > 0);
  assert.deepEqual(Object.keys(v.openItems).sort(), withOpen.sort());
  for (const items of Object.values(v.openItems)) {
    assert.ok(items.length >= 1 && items.length <= 5);
    for (const [, code, text] of items) assert.ok(typeof code === "string" && typeof text === "string");
  }
  assert.match(v.license, /PDDL/);
});
