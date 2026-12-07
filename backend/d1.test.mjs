import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { openLocalD1, migrate } from "./d1-local.mjs";
import { buildLoad, toSql, hash16, IN_SCOPE_AREAS, buildingCodeViolations } from "../scripts/lib/d1-facts.mjs";
import { readSources } from "../scripts/load-d1.mjs";

/**
 * @summary D1 load tests over the real data files, run in Node's SQLite (no Cloudflare needed).
 * Syntax: node:test; top-level `await` reads the files once; `db.prepare(sql).first("n")` returns
 *   one column of one row, as on D1.
 * Logic: the database must hold exactly the shown listings, each with facts identical to
 *   Dhruv's file plus the building-code violations the listing page and the pre-written
 *   summaries use; a second load must change nothing; rows from an older version must go; a
 *   summary whose facts changed must be left out.
 * Connection: scripts/lib/d1-facts.mjs, scripts/load-d1.mjs, backend/d1/migrations/.
 */
const sources = await readSources();
const load = buildLoad(sources);
const count = (db, table) => db.prepare(`SELECT COUNT(*) AS n FROM ${table}`).first("n");

test("the load holds exactly the shown listings, the 26 areas and the five in-scope areas", () => {
  assert.equal(load.listings.length, sources.quality.counts.shown);
  assert.equal(load.areas.length, 26);
  assert.deepEqual(load.areas.filter((a) => a.in_scope).map((a) => a.id).sort(), [...IN_SCOPE_AREAS].sort());
  // The five ids must be the ones the interface offers (src/data/pilotAreas.ts).
  const offered = [...readFileSync("src/data/pilotAreas.ts", "utf8").split("export const interfaceAreas")[1].split("];")[0].matchAll(/id: "([a-z-]+)"/g)].map((m) => m[1]);
  assert.deepEqual(offered.sort(), [...IN_SCOPE_AREAS].sort());
  assert.equal(load.listings.filter((l) => l.in_scope).length, 640);
  assert.ok(!load.listings.some((l) => sources.quality.hidden[l.id]));
  // D1 rejects a statement over 100 kB; keep a wide margin.
  assert.ok(Math.max(...load.listings.map((l) => l.facts_json.length)) < 50_000);
});

test("facts are the evidence object unchanged, plus the building's code violations", () => {
  const byId = new Map(sources.areaFiles.flatMap((f) => f.listings).map((e) => [e.listingId, e]));
  let withOpen = 0;
  for (const row of load.listings) {
    const { buildingCodeViolations: bcv, ...rest } = JSON.parse(row.facts_json);
    const ev = byId.get(row.id);
    assert.deepEqual(rest, ev);
    assert.equal(row.rent, ev.rent);
    assert.equal(row.facts_hash, hash16(row.facts_json));
    // Every shown listing has a matched building, so the block is never null here.
    const file = sources.violations.byBuilding[ev.parcel.parcelId];
    assert.equal(bcv.open, file ? file[0] : 0);
    assert.equal(bcv.closed, file ? file[1] : 0);
    assert.equal(bcv.state, file ? "records_found" : "no_records_found");
    assert.match(bcv.note, /not a unit/);
    assert.equal(row.open_code_violations, bcv.open);
    if (bcv.open > 0) {
      withOpen++;
      assert.deepEqual(bcv.openItems, sources.violations.openItems[ev.parcel.parcelId] ?? []);
    }
  }
  assert.ok(withOpen > 0, "some shown listing has an open building-code violation");
  // No matched parcel means unknown (null), never zero.
  assert.equal(buildingCodeViolations({ parcel: { parcelId: null } }, sources.violations), null);
});

test("area rows carry the safety caveats with the numbers", () => {
  const fenway = JSON.parse(load.areas.find((a) => a.id === "fenway").facts_json);
  assert.equal(fenway.safety.score.provisional, true);
  assert.equal(fenway.safetyContext.caveats.length, 5);
  assert.equal(fenway.shownListings, load.listings.filter((l) => l.area_id === "fenway").length);
});

test("loading twice changes nothing, and rows from an older version are removed", async () => {
  const db = await migrate(openLocalD1());
  await db.exec("INSERT INTO listings (id, area_id, area, in_scope, rent, beds, match, facts_hash, facts_json, data_version) VALUES ('old-row', 'allston', 'Allston', 1, 1, 1, 'none', 'x', '{}', 'older');");
  await db.exec(toSql(load, "2026-12-06T00:00:00.000Z"));
  assert.equal(await count(db, "listings"), load.listings.length);
  assert.equal(await db.prepare("SELECT COUNT(*) AS n FROM listings WHERE id = 'old-row'").first("n"), 0);
  const before = await db.prepare("SELECT id, facts_hash FROM listings ORDER BY id").all();
  await db.exec(toSql(buildLoad(sources), "2026-12-06T00:00:00.000Z"));
  const after = await db.prepare("SELECT id, facts_hash FROM listings ORDER BY id").all();
  assert.deepEqual(after.results, before.results);
  assert.equal(await count(db, "areas"), 26);
  assert.equal(await db.prepare("SELECT value FROM data_meta WHERE key = 'data_version'").first("value"), load.dataVersion);
  // Text with quotes survives the SQL: every stored JSON parses back to the row it came from.
  const stored = await db.prepare("SELECT id, facts_json FROM listings WHERE id = ?").bind(load.listings[0].id).first();
  assert.equal(stored.facts_json, load.listings[0].facts_json);
  // The search index is usable: a filtered query returns only matching rows.
  const found = await db.prepare("SELECT id, rent, beds FROM listings WHERE in_scope = 1 AND area_id = ? AND beds = ? AND rent <= ? ORDER BY rent LIMIT 5").bind("fenway", 1, 3000).all();
  assert.ok(found.results.length > 0 && found.results.every((r) => r.beds === 1 && r.rent <= 3000));
  db.close();
});

test("a summary is loaded only when its factsHash matches today's facts", async () => {
  const [a, b, c] = load.listings.map((l) => l.id);
  const packet = (ev) => ({ packet: {}, factsHash: "hash-of-" + ev.listingId });
  const summaries = { model: "test-model", generatedAt: "2026-12-06T00:00:00.000Z", summaries: { [a]: { text: "It's a summary.", factsHash: "hash-of-" + a }, [b]: { text: "Stale.", factsHash: "something-else" }, "not-a-listing": { text: "x", factsHash: "y" } } };
  const withSummaries = buildLoad({ ...sources, summaries, summaryPacket: packet });
  assert.deepEqual(withSummaries.summaryStats, { inFile: 3, loaded: 1, staleFacts: 1, unknownListing: 1, notChecked: 0 });
  assert.equal(withSummaries.dataVersion, load.dataVersion, "summaries do not change the facts version");
  const db = await migrate(openLocalD1());
  await db.exec(toSql(withSummaries, "t"));
  assert.equal((await db.prepare("SELECT text FROM summaries WHERE listing_id = ?").bind(a).first()).text, "It's a summary.");
  assert.equal(await db.prepare("SELECT COUNT(*) AS n FROM summaries WHERE listing_id IN (?, ?)").bind(b, c).first("n"), 0);
  // Without the packet builder nothing can be checked, so nothing is trusted.
  assert.equal(buildLoad({ ...sources, summaries, summaryPacket: null }).summaryStats.notChecked, 2);
  // No summaries file at all is a normal state.
  assert.equal(buildLoad({ ...sources, summaries: null, summaryPacket: null }).summaries.length, 0);
  // A reload without the file empties the table: it always mirrors the file.
  await db.exec(toSql(buildLoad({ ...sources, summaries: null }), "t"));
  assert.equal(await count(db, "summaries"), 0);
  db.close();
});
