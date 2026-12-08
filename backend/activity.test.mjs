import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { migrate, openLocalD1 } from "./d1-local.mjs";
import { ACTIVITY_EVENTS, ACTIVITY_MAX_PER_REQUEST, ACTIVITY_PER_VISITOR_PER_DAY, SEARCH_TEXT_MAX, cleanActivity, cleanSearchText, cleanSession, recordActivity } from "./activity.mjs";
import { saveActivity } from "./ai-routes.mjs";
import { emptyPersona, personaFacts, applyEvent } from "./persona.mjs";

/**
 * @summary Tests for activity recording: the route, its limits, and the promises made about it.
 * Syntax: node:test with an in-memory database built from the real migrations (openLocalD1).
 *   `rows(sql)` returns a query's rows. The last tests read source files as text.
 * Logic: each promise in the plan has a test: only catalogued events are stored; typed text is
 *   accepted in one field of one event and cleaned; the daily ceiling and the visitor cap stop
 *   storage; a repeated batch is stored once; nothing is stored with the server switch off;
 *   recording never changes persona points; the browser module listens only to page and tab
 *   events and has exactly one way to send typed text.
 * Connection: backend/activity.mjs, src/data/track.ts, backend/d1/migrations/0005_activity.sql.
 */
const V = "visitor-0000-0000-0001", S = "session-0000-0000-0001", NOW = "2026-12-08T15:00:00.000Z";
const ON = (db, more = {}) => ({ DB: db, AI_ENABLED: "true", ...more });
const fresh = () => migrate(openLocalD1());
const rows = async (db, sql) => (await db.prepare(sql).all()).results;
const ev = (seq, event = "page_view", more = {}) => ({ seq, event, at: NOW, page: "explore", pageSeq: 1, ...more });
const session = { id: S, startedAt: NOW, device: "desktop", screenW: 1512, screenH: 982, viewportW: 1283, viewportH: 811, browser: "Chrome 142", referrerHost: "www.google.com", landingPage: "landing" };

test("a batch is stored with its session; sizes are rounded; unknown events are dropped", async () => {
  const db = await fresh();
  const r = await recordActivity({ visitorId: V, sessionId: S, session, events: [ev(1), ev(2, "click", { target: "nav.explore", value: "Up to $3,000", num: 1.23456, extra: { from: "landing", zoom: 14, note: { nested: true } } }), ev(3, "keystroke"), ev(4, "page_leave", { num: 12 })] }, ON(db), NOW);
  assert.deepEqual(r, { status: 200, body: { saved: 3, dropped: 1 } });
  const [s] = await rows(db, "SELECT * FROM sessions");
  assert.deepEqual({ w: s.screen_w, h: s.screen_h, vw: s.viewport_w, vh: s.viewport_h, browser: s.browser, ref: s.referrer_host }, { w: 1510, h: 980, vw: 1300, vh: 800, browser: "Chrome 142", ref: "www.google.com" });
  const saved = await rows(db, "SELECT * FROM activity ORDER BY seq");
  assert.deepEqual(saved.map((a) => a.event), ["page_view", "click", "page_leave"]);
  assert.equal(saved[1].num, 1.23);
  assert.equal(saved[1].extra, '{"from":"landing","zoom":14}', "a nested value is left out");
  assert.deepEqual((await rows(db, "SELECT scope, n FROM activity_counts ORDER BY scope")).map((r) => ({ ...r })), [{ scope: "all", n: 6 }, { scope: "v:" + V, n: 3 }], "site: 3 actions + 1 session + 2 counter rows");
});

test("a repeated batch is stored once and counted once", async () => {
  const db = await fresh();
  const body = { visitorId: V, sessionId: S, session, events: [ev(1), ev(2)] };
  assert.equal((await recordActivity(body, ON(db), NOW)).body.saved, 2);
  assert.equal((await recordActivity(body, ON(db), NOW)).body.saved, 0);
  assert.equal((await recordActivity({ ...body, events: [ev(2), ev(3)] }, ON(db), NOW)).body.saved, 1);
  assert.equal((await rows(db, "SELECT COUNT(*) AS n FROM activity"))[0].n, 3);
  assert.equal((await rows(db, "SELECT n FROM activity_counts WHERE scope = 'all'"))[0].n, 8, "5 for the first batch, 0 for the repeat, 3 for the one new action");
  assert.equal((await rows(db, "SELECT n FROM activity_counts WHERE scope LIKE 'v:%'"))[0].n, 3);
  assert.equal((await rows(db, "SELECT COUNT(*) AS n FROM sessions"))[0].n, 1);
});

test("the server switch off stores nothing; the ceiling and the visitor cap stop storage and say why", async () => {
  const db = await fresh();
  const body = { visitorId: V, sessionId: S, session, events: [ev(1), ev(2)] };
  for (const env of [{ DB: db }, { DB: db, AI_ENABLED: "false" }]) assert.deepEqual((await recordActivity(body, env, NOW)).body, { saved: 0, dropped: 0, stop: "off" });
  assert.deepEqual((await recordActivity(body, ON(db, { ACTIVITY_DAILY_ROWS: "1" }), NOW)).body, { saved: 0, dropped: 0, stop: "daily_ceiling" });
  assert.equal((await rows(db, "SELECT COUNT(*) AS n FROM activity"))[0].n + (await rows(db, "SELECT COUNT(*) AS n FROM sessions"))[0].n, 0);
  // The ceiling is a setting and counts every row written: 6 lets the first batch in (2 actions
  // + 1 session + 2 counters = 5), then refuses the next; the next day starts again.
  const env = ON(db, { ACTIVITY_DAILY_ROWS: "6" });
  assert.equal((await recordActivity(body, env, NOW)).body.saved, 2);
  assert.equal((await recordActivity({ ...body, events: [ev(3), ev(4)] }, env, NOW)).body.stop, "daily_ceiling");
  assert.equal((await recordActivity({ ...body, events: [ev(3), ev(4)] }, env, "2026-12-09T00:00:01.000Z")).body.saved, 2);
  // Per visitor.
  await db.prepare("UPDATE activity_counts SET n = ? WHERE day = '2026-12-09' AND scope = ?").bind(ACTIVITY_PER_VISITOR_PER_DAY, "v:" + V).run();
  assert.equal((await recordActivity({ ...body, events: [ev(5)] }, ON(db), "2026-12-09T01:00:00.000Z")).body.stop, "visitor_cap");
});

test("bad requests are refused and the reply never repeats what was sent", async () => {
  const db = await fresh();
  const bad = async (body) => {
    const r = await recordActivity(body, ON(db), NOW);
    assert.equal(r.status, 400);
    assert.ok(!JSON.stringify(r.body).includes("SECRET"));
  };
  await bad({ visitorId: V, sessionId: S, events: [], ip: "SECRET" });
  await bad({ visitorId: "short", sessionId: S, events: [] });
  await bad({ visitorId: V, sessionId: "SECRET", events: [] });
  await bad({ visitorId: V, sessionId: S, events: Array.from({ length: ACTIVITY_MAX_PER_REQUEST + 1 }, (_, i) => ev(i + 1)) });
  await bad({ visitorId: V, sessionId: S, session: { ...session, id: "another-session-000001" }, events: [] });
  await bad({ visitorId: V, sessionId: S, session: { ...session, userAgent: "SECRET" }, events: [] });
  assert.equal((await recordActivity({ visitorId: V, sessionId: S, events: [] }, { AI_ENABLED: "true" }, NOW)).status, 503);
});

test("typed text: only searchText on address_search, cleaned and cut; labels cannot carry a sentence", async () => {
  assert.equal(cleanSearchText("  12\tMain\u0000 St,\nAllston​  "), "12 Main St, Allston");
  assert.equal(cleanSearchText("x".repeat(500)).length, SEARCH_TEXT_MAX);
  assert.equal(cleanSearchText("\u0007 \n"), null);
  assert.equal(cleanSearchText(42), null);
  assert.equal(cleanActivity(ev(1, "address_search", { searchText: "12 Main St", value: "matched", area: "Allston" })).searchText, "12 Main St");
  assert.equal(cleanActivity(ev(1, "click", { searchText: "12 Main St" })), null, "typed text on any other event is refused");
  assert.equal(cleanActivity(ev(1, "click", { typed: "hello" })), null, "an unknown field is refused");
  const long = cleanActivity(ev(1, "click", { target: "a sentence somebody typed into a box that is far too long to be a label written in the code", value: "line\nbreak", area: "<b>x</b>" }));
  assert.deepEqual([long.target, long.value, long.area], [null, null, null]);
  assert.equal(cleanActivity({ event: "page_view", at: NOW }), null, "no order number");
  assert.equal(cleanActivity(ev(1, "page_view", { at: "yesterday" })), null);
  assert.equal(cleanSession({ ...session, browser: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)" }).browser, null, "a full user-agent string is not kept");
  assert.equal(cleanSession({ ...session, referrerHost: "example.com/path?q=1" }).referrerHost, null, "a referrer with a path is not kept");
  const db = await fresh();
  await recordActivity({ visitorId: V, sessionId: S, events: [ev(1, "address_search", { searchText: "12 Main\u0000 St " + "y".repeat(300), value: "no_match" })] }, ON(db), NOW);
  const [row] = await rows(db, "SELECT search_text FROM activity");
  assert.equal(row.search_text.length, SEARCH_TEXT_MAX);
  assert.ok(!/\p{C}/u.test(row.search_text));
});

test("recording and scoring are separate: a flood of activity changes no persona table and no points", async () => {
  const db = await fresh();
  const env = ON(db);
  // What persona points are worked out from, saved the usual way.
  const at = "2026-12-08T14:00:00.000Z";
  let persona = { ...emptyPersona(), budget: 2800 };
  const personaEvents = [{ type: "open", listingId: "mapc-1", area: "Allston", beds: 1, rent: 2000, at }, { type: "shortlist", listingId: "mapc-1", area: "Allston", beds: 1, rent: 2000, at }];
  for (const e of personaEvents) persona = applyEvent(persona, e);
  await saveActivity({ visitorId: V, events: personaEvents, persona }, env, NOW);
  const before = { facts: JSON.stringify(personaFacts(persona, NOW)), events: await rows(db, "SELECT * FROM events ORDER BY id"), snapshots: await rows(db, "SELECT * FROM persona_snapshots ORDER BY id"), visitors: await rows(db, "SELECT * FROM visitors") };
  for (let batch = 0; batch < 10; batch++)
    await recordActivity({ visitorId: V, sessionId: S, session, events: Array.from({ length: 40 }, (_, i) => ev(batch * 40 + i + 1, ACTIVITY_EVENTS[i % ACTIVITY_EVENTS.length].name, { listingId: "mapc-2", area: "Brighton", num: 99 })) }, env, NOW);
  assert.equal((await rows(db, "SELECT COUNT(*) AS n FROM activity"))[0].n, 400);
  assert.deepEqual(await rows(db, "SELECT * FROM events ORDER BY id"), before.events);
  assert.deepEqual(await rows(db, "SELECT * FROM persona_snapshots ORDER BY id"), before.snapshots);
  assert.deepEqual(await rows(db, "SELECT * FROM visitors"), before.visitors, "the activity route does not touch the visitors table either");
  assert.equal(JSON.stringify(personaFacts(persona, NOW)), before.facts);
});

/* The rest read source files: promises about what the code does not do. */
const read = (path) => readFileSync(new URL("../" + path, import.meta.url), "utf8");
function files(dir, out = []) {
  for (const name of readdirSync(new URL("../" + dir, import.meta.url))) {
    const path = dir + "/" + name;
    if (statSync(new URL("../" + path, import.meta.url)).isDirectory()) files(path, out);
    else if (/\.(ts|tsx|mjs)$/.test(name)) out.push(path);
  }
  return out;
}

test("the two halves do not know each other: no persona import in recording, no activity in scoring", () => {
  assert.ok(!/persona/i.test(read("backend/activity.mjs").replace(/\/\*[\s\S]*?\*\//g, "")), "activity.mjs does not use the persona code");
  assert.ok(!/from "\.\/persona|from "\.\.\/\.\.\/backend\/persona/.test(read("src/data/track.ts")), "track.ts does not import the persona code");
  for (const file of ["backend/persona.mjs", "backend/ai-review.mjs", "backend/ai-chat.mjs", "src/data/persona.ts"]) assert.ok(!/activity\.mjs|data\/track|FROM activity|FROM sessions/.test(read(file)), file + " does not read recorded activity");
});

test("the browser module listens only to page and tab events, and never reads an input", () => {
  const track = read("src/data/track.ts");
  const listened = [...track.matchAll(/addEventListener\(\s*"([a-z]+)"/g)].map((m) => m[1]).sort();
  assert.deepEqual([...new Set(listened)], ["hashchange", "pagehide", "pageshow", "visibilitychange"]);
  assert.ok(!/\.value\b|keydown|keyup|keypress|oninput|"input"|"change"|innerText|textContent|geolocation/.test(track.replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, "")), "no input values, keystrokes, page text or location are read");
});

test("typed text reaches the recorder from exactly three inputs: the survey, the chat and the address search", () => {
  // The survey's words and the chat's questions go to their own routes (persona, chat), not
  // through the recorder. The recorder itself has ONE function that accepts typed text,
  // trackAddressSearch(); track() has no field for it. So the only typed text the recorder
  // can send is an address search, and only the files listed here may call that function.
  const ADDRESS_SEARCH_CALLERS = []; // add the one address-search component here when it is hooked up
  const track = read("src/data/track.ts");
  assert.equal((track.match(/searchText/g) ?? []).length > 0, true);
  const body = track.slice(track.indexOf("export function track("), track.indexOf("export function trackAddressSearch("));
  assert.ok(body.length > 0 && !/searchText/.test(body), "track() cannot send typed text");
  const callers = files("src").filter((f) => f !== "src/data/track.ts" && /trackAddressSearch\(/.test(read(f)));
  assert.deepEqual(callers.sort(), ADDRESS_SEARCH_CALLERS.sort());
  // The two other typed inputs keep their own routes and never pass through the recorder.
  for (const f of files("src").filter((f) => f !== "src/data/track.ts")) {
    const src = read(f);
    for (const call of src.matchAll(/\btrack\(([^;]*?)\);/gs)) assert.ok(!/\.value\b|draft|words|paragraph|question|message/.test(call[1]), f + ": track() is given typed text: " + call[1].slice(0, 80));
  }
});

test("every event has a plain description, and the names are short and stable", () => {
  assert.equal(new Set(ACTIVITY_EVENTS.map((e) => e.name)).size, ACTIVITY_EVENTS.length);
  for (const e of ACTIVITY_EVENTS) assert.ok(/^[a-z]+(_[a-z]+)*$/.test(e.name) && e.name.length <= 24 && e.text.length > 15 && e.group, e.name);
  assert.match(ACTIVITY_EVENTS.find((e) => e.name === "address_search").text, /as typed/);
});
