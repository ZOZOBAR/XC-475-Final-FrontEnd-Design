import assert from "node:assert/strict";
import { test } from "node:test";
import { migrate, openLocalD1 } from "./d1-local.mjs";
import { clearPlan, parseBound } from "../scripts/lib/clear-test-rows.mjs";

/**
 * @summary Checks the SQL that clears test rows, against the real table shapes.
 * Syntax: node:test. `openLocalD1()` is an in-memory SQLite with the migrations applied, so
 *   nothing here touches a real database or wrangler.
 * Logic: three visitors. `tester` lived only on Dec 6; `both` was first seen Dec 6 and came
 *   back Dec 9; `real` arrived Dec 9. Clearing Dec 6 must remove tester entirely, remove only
 *   the Dec 6 rows of `both` (its visitor row stays), and leave `real`, `usage` and `ai_checks`
 *   alone. Clearing by id removes that id's rows at any date. The counts printed by a dry run
 *   must equal what the deletes then remove. Bad input is refused before any SQL is built.
 * Connection: scripts/lib/clear-test-rows.mjs; scripts/clear-test-rows.mjs runs the same SQL.
 */
const T = "tester-0000-0000-0000", B = "both-0000-0000-00000", R = "real-0000-0000-00000";
const D6 = "2026-12-06T15:00:00.000Z", D9 = "2026-12-09T15:00:00.000Z";
const TABLES = ["events", "persona_snapshots", "chat_messages", "reviews", "ai_boxes", "activity", "sessions", "visitors"];

async function seeded() {
  const db = await migrate(openLocalD1());
  const run = (sql, ...args) => db.prepare(sql).bind(...args).run();
  for (const [id, first, last] of [[T, D6, D6], [B, D6, D9], [R, D9, D9]]) await run("INSERT INTO visitors (id, created_at, last_seen_at) VALUES (?, ?, ?)", id, first, last);
  let n = 0;
  for (const [id, at] of [[T, D6], [B, D6], [B, D9], [R, D9]]) {
    await run("INSERT INTO events (visitor_id, type, at, received_at) VALUES (?, 'open', ?, ?)", id, at, at);
    await run("INSERT INTO persona_snapshots (visitor_id, persona_hash, persona_json, created_at) VALUES (?, 'h', '{}', ?)", id, at);
    await run("INSERT INTO chat_messages (visitor_id, conversation_id, role, text, created_at) VALUES (?, 'c', 'user', 'q', ?)", id, at);
    // One recorded action per visitor and day: an address search with its typed text.
    await run("INSERT INTO activity (session_id, seq, visitor_id, event, at, received_at, search_text) VALUES (?, 1, ?, 'address_search', ?, ?, '12 Main St')", id + at, id, at, at);
    await run("INSERT INTO sessions (id, visitor_id, started_at, received_at) VALUES (?, ?, ?, ?)", id + at, id, at, at);
    await run("INSERT INTO reviews (listing_id, persona_hash, facts_hash, model, text, visitor_id, created_at) VALUES (?, 'p', 'f', 'm', 't', ?, ?)", "l" + n++, id, at);
    await run("INSERT INTO ai_boxes (kind, subject, persona_hash, facts_hash, model, points_json, answer, visitor_id, created_at) VALUES ('review', ?, 'p', 'f', 'm', '[]', 'a', ?, ?)", "b" + n, id, at);
  }
  // A general box (shared, no visitor id) on the test day: never cleared.
  await run("INSERT INTO ai_boxes (kind, subject, persona_hash, facts_hash, model, points_json, answer, visitor_id, created_at) VALUES ('review', 'shared', 'none', 'f', 'm', '[]', 'a', NULL, ?)", D6);
  await run("INSERT INTO usage (day, scope, kind, calls) VALUES ('2026-12-06', ?, 'chat', 3)", "v:" + T);
  await run("INSERT INTO activity_counts (day, scope, n) VALUES ('2026-12-06', 'all', 2)");
  await run("INSERT INTO ai_checks (day, kind, outcome, n) VALUES ('2026-12-06', 'chat', 'ok', 3)");
  return db;
}
const left = async (db, table, who) => db.prepare("SELECT COUNT(*) AS n FROM " + table + " WHERE " + (table === "visitors" ? "id" : "visitor_id") + " = ?").bind(who).first("n");
async function apply(db, plan) {
  const counted = {};
  for (const t of plan.tables) counted[t.table] = await db.prepare(t.count).first("n");
  const removed = {};
  for (const t of plan.tables) removed[t.table] = (await db.prepare(t.remove).run()).meta.changes;
  return { counted, removed };
}

test("by date range: only rows inside the range go; a visitor also seen outside it keeps their id", async () => {
  const db = await seeded();
  const plan = clearPlan({ from: "2026-12-06", to: "2026-12-06" });
  assert.deepEqual(plan.tables.map((t) => t.table), TABLES, "children before visitors");
  const { counted, removed } = await apply(db, plan);
  assert.deepEqual(counted, removed, "the dry-run counts are what the deletes remove");
  assert.deepEqual(removed, { events: 2, persona_snapshots: 2, chat_messages: 2, reviews: 2, ai_boxes: 2, activity: 2, sessions: 2, visitors: 1 });
  for (const table of TABLES) {
    assert.equal(await left(db, table, T), 0, table + ": tester gone");
    assert.equal(await left(db, table, B), 1, table + ": the returning visitor keeps the later row");
    assert.equal(await left(db, table, R), 1, table + ": the real visitor untouched");
  }
  assert.equal(await db.prepare("SELECT COUNT(*) AS n FROM usage").first("n"), 1, "usage untouched");
  assert.equal(await db.prepare("SELECT COUNT(*) AS n FROM ai_checks").first("n"), 1, "ai_checks untouched");
  assert.equal(await db.prepare("SELECT COUNT(*) AS n FROM activity_counts").first("n"), 1, "activity_counts untouched");
  assert.equal(await db.prepare("SELECT COUNT(*) AS n FROM ai_boxes WHERE visitor_id IS NULL").first("n"), 1, "the shared general box is kept");
  // The searched addresses typed on the cleared day are gone; the later ones remain.
  assert.equal(await db.prepare("SELECT COUNT(*) AS n FROM activity WHERE search_text IS NOT NULL AND received_at < '2026-12-07'").first("n"), 0);
  assert.equal(await db.prepare("SELECT COUNT(*) AS n FROM activity WHERE search_text IS NOT NULL").first("n"), 2);
});

test("by visitor id: every row of that id at any date, nobody else's", async () => {
  const db = await seeded();
  const { removed } = await apply(db, clearPlan({ visitors: [B] }));
  assert.deepEqual(removed, { events: 2, persona_snapshots: 2, chat_messages: 2, reviews: 2, ai_boxes: 2, activity: 2, sessions: 2, visitors: 1 });
  for (const table of TABLES) {
    assert.equal(await left(db, table, T), 1);
    assert.equal(await left(db, table, R), 1);
  }
});

test("id and range together: that id's rows inside the range only", async () => {
  const db = await seeded();
  const { removed } = await apply(db, clearPlan({ visitors: [B], from: "2026-12-09", to: "2026-12-09" }));
  assert.deepEqual(removed, { events: 1, persona_snapshots: 1, chat_messages: 1, reviews: 1, ai_boxes: 1, activity: 1, sessions: 1, visitors: 0 });
  assert.equal(await left(db, "events", B), 1);
});

test("dates: a bare day is UTC, --to includes its day, a full time is exact", () => {
  assert.equal(parseBound("2026-12-06"), "2026-12-06T00:00:00.000Z");
  assert.equal(parseBound("2026-12-06", true), "2026-12-07T00:00:00.000Z");
  assert.equal(parseBound("2026-12-07T05:00:00Z", true), "2026-12-07T05:00:00.000Z");
});

test("bad input is refused before any SQL exists", () => {
  assert.throws(() => clearPlan({}), /Give a date range/);
  assert.throws(() => clearPlan({ from: "2026-12-06" }), /both --from and --to/);
  assert.throws(() => clearPlan({ from: "2026-12-07", to: "2026-12-06T00:00:00Z" }), /before/);
  assert.throws(() => clearPlan({ from: "yesterday", to: "2026-12-06" }), /Not a date/);
  assert.throws(() => clearPlan({ from: "2026-12-06' OR 1=1 --", to: "2026-12-06" }), /Not a date/);
  assert.throws(() => clearPlan({ visitors: ["x' OR '1'='1"] }), /Not a visitor id/);
  assert.throws(() => clearPlan({ visitors: ["short"] }), /Not a visitor id/);
});
