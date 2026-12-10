import assert from "node:assert/strict";
import { test } from "node:test";
import { ACTIVITY_EVENTS } from "./activity.mjs";
import { SAVED } from "./saved-data.mjs";
import { FILES, hideParagraph, hideText, perListing, perSession, readme, toCsv } from "../scripts/lib/export-activity.mjs";

/**
 * @summary Tests for the export's CSV writing, text hiding, summaries and README.
 * Syntax: node:test on plain data; no database and no wrangler.
 * Logic: a CSV cell with commas, quotes or line breaks survives; a cell that looks like a
 *   formula is defused; typed text is left out unless asked for; the summaries add up; the
 *   README names every file, every column and every event, and every documented raw column
 *   really exists in the table it describes.
 * Connection: scripts/lib/export-activity.mjs; scripts/export-activity.mjs.
 */
test("CSV: quoting, empty cells and formula-looking text", () => {
  const rows = [
    { a: 'He said "hi", twice', b: null, c: "=SUM(A1)", d: -5 },
    { a: "two\nlines", b: 0, c: "ok", d: 1.5 },
  ];
  assert.equal(toCsv(rows, ["a", "b", "c", "d"]), 'a,b,c,d\n"He said ""hi"", twice",,\'=SUM(A1),-5\n"two\nlines",0,ok,1.5\n');
});

test("typed text is left out unless the flag is given", () => {
  const chat = [{ id: 1, role: "user", text: "my number is 555" }];
  assert.deepEqual(hideText(chat, "text", false), [{ id: 1, role: "user", text_length: 16 }]);
  assert.equal(hideText(chat, "text", true), chat);
  const searches = [
    { seq: 1, search_text: null },
    { seq: 2, search_text: "12 Main St" },
  ];
  assert.deepEqual(hideText(searches, "search_text", false), [
    { seq: 1, search_text_length: null },
    { seq: 2, search_text_length: 10 },
  ]);
  const [snap] = hideParagraph([{ id: 1, persona_json: JSON.stringify({ budget: 2800, paragraph: "quiet place near my office" }) }], false);
  assert.deepEqual(JSON.parse(snap.persona_json), { budget: 2800, paragraph_length: 26 });
  assert.ok(!JSON.stringify(hideParagraph([{ persona_json: "not json typed text" }], false)).includes("typed"));
});

test("summaries: one row per visit and per home", () => {
  const start = Date.parse("2026-12-08T15:00:00Z");
  const a = (session_id, seq, event, more = {}) => ({ session_id, seq, visitor_id: "v1", event, at: new Date(start + seq * 10000).toISOString(), page: "explore", ...more });
  const activity = [
    a("s1", 2, "page_leave", { page: "landing", num: 8 }),
    a("s1", 1, "page_view", { page: "landing" }),
    a("s1", 3, "page_view"),
    a("s1", 4, "hover", { listing_id: "h1" }),
    a("s1", 5, "outbound_click", { listing_id: "h1" }),
    a("s1", 6, "page_leave", { num: 30 }),
    a("s1", 7, "session_end"),
    a("s2", 1, "page_view", { page: "property", listing_id: "h1" }),
  ];
  const [s1, s2] = perSession([{ id: "s1", device: "desktop", browser: "Chrome 142", started_at: "2026-12-08T15:00:00.000Z" }], activity);
  assert.deepEqual(
    { order: s1.page_order, exit: s1.exit_page, views: s1.page_views, visible: s1.seconds_visible, span: s1.seconds_first_to_last, clean: s1.ended_cleanly, device: s1.device },
    { order: "landing > explore", exit: "explore", views: 2, visible: 38, span: 60, clean: 1, device: "desktop" },
  );
  assert.deepEqual({ exit: s2.exit_page, clean: s2.ended_cleanly, device: s2.device }, { exit: "property", clean: 0, device: null });
  const [h1] = perListing(activity, [
    { visitor_id: "v2", listing_id: "h1", type: "shortlist" },
    { visitor_id: "v2", listing_id: "h1", type: "dwell", seconds: 45 },
  ]);
  assert.deepEqual({ v: h1.visitors, s: h1.sessions, hovers: h1.hovers, out: h1.outbound_clicks, saves: h1.saves, dwell: h1.dwell_seconds, actions: h1.actions }, { v: 2, s: 2, hovers: 1, out: 1, saves: 1, dwell: 45, actions: 3 });
});

test("the README explains every file, column and event, and says whether typed text is inside", () => {
  const plain = readme({ when: "2026-12-08T15:00:00.000Z", database: "local", withText: false, counts: { "activity.csv": 12 } });
  for (const file of FILES) {
    assert.ok(plain.includes("## " + file.name), file.name);
    for (const column of Object.keys(file.columns)) assert.ok(plain.includes("`" + column + "`"), file.name + "." + column);
  }
  for (const e of ACTIVITY_EVENTS) assert.ok(plain.includes("`" + e.name + "`"), e.name);
  assert.match(plain, /activity\.csv \(12 rows\)/);
  assert.match(plain, /Typed text is left out/);
  assert.match(readme({ when: "x", database: "live (remote)", withText: true }), /contains what visitors typed/);
});

test("the documented columns of each raw file are exactly the table's columns", () => {
  const table = { "visitors.csv": "visitors", "sessions.csv": "sessions", "activity.csv": "activity", "persona_events.csv": "events", "persona_snapshots.csv": "persona_snapshots", "chat_messages.csv": "chat_messages", "reviews.csv": "reviews" };
  for (const [file, name] of Object.entries(table)) {
    const documented = Object.keys(FILES.find((f) => f.name === file).columns).sort();
    assert.deepEqual(documented, [...SAVED.find((s) => s.table === name).columns].sort(), file);
  }
});
