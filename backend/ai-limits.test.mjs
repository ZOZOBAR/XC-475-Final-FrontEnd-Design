import test from "node:test";
import assert from "node:assert/strict";
import { createHandler, PAGES_ORIGIN } from "./cf-handler.mjs";
import { CAPS, reserveCall, reserveWebSearches, settleWebSearches, todayCounts } from "./ai-review.mjs";
import { BURST_PER_ADDRESS_PER_MINUTE, WEB_BURST_PER_ADDRESS_PER_MINUTE, WRITE_CAPS, addressScope, budgetMicroUsd, isOwnerVisitor, readCappedText, reserveWrites, webSiteLimit } from "./ai-limits.mjs";
import { MAX_BODY_BYTES } from "./ai-routes.mjs";
import { emptyPersona } from "./persona.mjs";
import { openLocalD1, migrate } from "./d1-local.mjs";
import { buildLoad, toSql } from "../scripts/lib/d1-facts.mjs";
import { readSources } from "../scripts/load-d1.mjs";

/**
 * @summary Tests for the Demo Day abuse limits (brief 20, part 3): what a script at the next table can and cannot do.
 * Syntax: node:test. The handler is called directly with `new Request(...)`; `env.DB` is Node's
 *   SQLite behind D1's method names; `AI_MODEL_CLIENT` and `AI_MODEL_STREAM` stand in for the
 *   model and count how often they are called, so no key and no money are used. Counters near a
 *   ceiling are written straight into the `usage` table instead of sending thousands of requests.
 * Logic: one test per promise: a script that changes its visitor id on every request is held
 *   by the per-minute limit and still gets rule-written text, never an error; the owner's
 *   visitor id keeps working when the room's share is used up, and is never shown; the routes
 *   that write without the model have per-address and site-wide row ceilings; an oversized body
 *   is dropped while it is still arriving; the off switch and the budget cannot be bypassed by
 *   any route or field; a failing database says nothing useful.
 * Connection: backend/ai-limits.mjs, reserveCall() in backend/ai-review.mjs, backend/ai-routes.mjs.
 */
const load = buildLoad(await readSources());
const KEY = "sk-ant-test-not-a-real-key";
const OWNER = "0wner000-d9cb-469f-a165-70867728950e";
const IP = "203.0.113.7";
const worker = createHandler({ loadSnapshot: async () => ({}) });
const listing = load.listings.find((l) => l.in_scope);
const facts = JSON.parse(listing.facts_json);
const area = load.areas.find((a) => a.in_scope).name;
const persona = { ...emptyPersona(), budget: facts.rent + 100, beds: facts.beds };
const randomId = (i) => "script00-0000-4000-8000-" + String(i).padStart(12, "0");

async function setup(extraEnv = {}) {
  const db = await migrate(openLocalD1());
  await db.exec(toSql(load, "2026-12-06T00:00:00.000Z"));
  const calls = { model: 0, stream: 0 };
  const env = {
    DB: db,
    AI_ENABLED: "true",
    AI_MODEL: "claude-haiku-5-5",
    AI_DAILY_BUDGET_USD: "10",
    ANTHROPIC_API_KEY: KEY,
    ALLOWED_ORIGINS: PAGES_ORIGIN,
    AI_MODEL_CLIENT: async () => {
      calls.model++;
      return { ok: false, outcome: "error", usage: null, model: "claude-haiku-5-5" };
    },
    AI_MODEL_STREAM: async () => {
      calls.stream++;
      return { ok: false, outcome: "error", stopReason: null, content: [], usage: null, model: "claude-haiku-5-5", thinkingBlocks: 0 };
    },
    ...extraEnv,
  };
  const post = (path, body, ip = IP) => worker.fetch(new Request("https://api.test" + path, { method: "POST", body: JSON.stringify(body), headers: { "Content-Type": "application/json", Origin: PAGES_ORIGIN, "CF-Connecting-IP": ip } }), env);
  const setUsage = (day, scope, kind, n, cost = 0) => db.prepare("INSERT INTO usage (day, scope, kind, calls, cost_micro_usd) VALUES (?, ?, ?, ?, ?) ON CONFLICT(day, scope, kind) DO UPDATE SET calls = excluded.calls, cost_micro_usd = excluded.cost_micro_usd").bind(day, scope, kind, n, cost).run();
  return { db, env, calls, post, setUsage };
}
const today = () => new Date().toISOString().slice(0, 10);
/** The four request bodies that can reach the model, each with a fresh visitor id. */
const modelRequests = (i) => [
  ["/api/ai/review", { visitorId: randomId(i), listingId: listing.id, persona }],
  ["/api/ai/box", { visitorId: randomId(i + 1), kind: "area", area, persona }],
  ["/api/ai/paragraph", { visitorId: randomId(i + 2), text: "A quiet one bedroom under $2,000 please." }],
  ["/api/ai/chat", { visitorId: randomId(i + 3), conversationId: randomId(i + 4), message: "Is this home quiet?", web: true }],
];

test("a script that changes its visitor id every time is held by the per-minute limit; the next minute and other addresses are not", async () => {
  const t = await setup();
  const now = "2026-12-11T21:05:10.000Z";
  for (let i = 0; i < BURST_PER_ADDRESS_PER_MINUTE; i++) assert.equal(await reserveCall(t.env, { kind: i % 2 ? "chat" : "review", visitorId: randomId(i), ip: IP, now }), null);
  // Every kind shares the one per-minute counter, and a brand-new id does not help.
  for (const kind of ["review", "chat", "tour", "compare", "area", "parse"]) assert.equal(await reserveCall(t.env, { kind, visitorId: randomId(9000), ip: IP, now }), "wait");
  assert.equal(await reserveCall(t.env, { kind: "chat", visitorId: randomId(9001), ip: "198.51.100.20", now }), null, "another address is not affected");
  assert.equal(await reserveCall(t.env, { kind: "chat", visitorId: randomId(9002), ip: IP, now: "2026-12-11T21:06:00.000Z" }), null, "the next minute starts fresh");
  // A refused call is not counted and writes nothing, so refusals cannot fill the table.
  const before = (await t.db.prepare("SELECT COUNT(*) AS n FROM usage").first("n"));
  for (let i = 0; i < 50; i++) await reserveCall(t.env, { kind: "chat", visitorId: randomId(20000 + i), ip: IP, now });
  assert.equal(await t.db.prepare("SELECT COUNT(*) AS n FROM usage").first("n"), before);
  // The per-minute and row counters never show up as model calls on the status route.
  const counts = await todayCounts(t.env, now);
  assert.equal(counts.modelCalls, BURST_PER_ADDRESS_PER_MINUTE + 2);
  const scopes = (await t.db.prepare("SELECT scope FROM usage").all()).results.map((r) => r.scope).join(" ");
  assert.ok(!scopes.includes("203.0.113") && !scopes.includes("198.51"), "addresses are stored only as hashes");
});

test("over the per-minute limit every route still answers 200 with rule-written text, and the model is not called", async () => {
  const t = await setup({ AI_BURST_PER_MINUTE: "3" });
  const now = new Date().toISOString();
  await t.setUsage(now.slice(0, 10), await addressScope(now.slice(0, 10), IP), "minute:" + now.slice(11, 16), 3);
  // In case the clock ticks into the next minute during the test, that minute is full too.
  const next = new Date(Date.parse(now) + 60000).toISOString();
  await t.setUsage(next.slice(0, 10), await addressScope(next.slice(0, 10), IP), "minute:" + next.slice(11, 16), 3);
  const [review, box, paragraph, chat] = await Promise.all(modelRequests(100).map(async ([path, body]) => {
    const response = await t.post(path, body);
    return { status: response.status, body: await response.json() };
  }));
  assert.equal(review.status, 200);
  assert.equal(review.body.source, "rules");
  assert.equal(review.body.reason, "wait");
  assert.ok(review.body.review.headline, "the rule-written review is still there");
  assert.deepEqual([box.status, box.body.source, box.body.reason], [200, "rules", "wait"]);
  assert.deepEqual([paragraph.status, paragraph.body.source, paragraph.body.reason], [200, "rules", "wait"]);
  assert.ok(paragraph.body.answers, "the rules read the note instead");
  assert.deepEqual([chat.status, chat.body.source, chat.body.reason], [200, "unavailable", "wait"]);
  assert.deepEqual(t.calls, { model: 0, stream: 0 });
});

test("the owner's visitor id keeps working when the room's address cap and minute are used up, within its own daily cap", async () => {
  const t = await setup({ AI_OWNER_VISITORS: OWNER + ", " + randomId(77) });
  const now = "2026-12-11T21:30:00.000Z";
  const day = now.slice(0, 10);
  const scope = await addressScope(day, IP);
  await t.setUsage(day, scope, "chat", CAPS.chat.ip);
  await t.setUsage(day, scope, "minute:21:30", BURST_PER_ADDRESS_PER_MINUTE);
  assert.equal(await reserveCall(t.env, { kind: "chat", visitorId: randomId(1), ip: IP, now }), "address_cap");
  assert.equal(await reserveCall(t.env, { kind: "review", visitorId: randomId(1), ip: IP, now }), "wait");
  assert.equal(await reserveCall(t.env, { kind: "chat", visitorId: OWNER, ip: IP, now }), null);
  assert.equal(await reserveCall(t.env, { kind: "review", visitorId: OWNER, ip: IP, now }), null);
  // The owner's calls do not use up the room's minute.
  assert.equal(await t.db.prepare("SELECT calls FROM usage WHERE scope = ? AND kind = 'minute:21:30'").bind(scope).first("calls"), BURST_PER_ADDRESS_PER_MINUTE);
  // The pass is not unlimited: the per-visitor cap still holds, so a leaked id is worth little.
  await t.setUsage(day, "v:" + OWNER, "chat", CAPS.chat.visitor);
  assert.equal(await reserveCall(t.env, { kind: "chat", visitorId: OWNER, ip: IP, now }), "visitor_cap");
  assert.equal(isOwnerVisitor(t.env, OWNER.toUpperCase()), false);
  assert.equal(isOwnerVisitor({ AI_OWNER_VISITORS: "" }, OWNER), false);
  assert.equal(isOwnerVisitor({}, OWNER), false);
});

test("budget: with an owner list the public stops at the budget less the reserve; without one nothing changes", async () => {
  const now = "2026-12-11T21:40:00.000Z";
  const day = now.slice(0, 10);
  const withOwner = await setup({ AI_OWNER_VISITORS: OWNER });
  await withOwner.setUsage(day, "all", "chat", 500, 8_000_000); // 8 of 10 dollars spent; the reserve is 2
  assert.equal(await reserveCall(withOwner.env, { kind: "chat", visitorId: randomId(1), ip: IP, now }), "budget");
  assert.equal(await reserveCall(withOwner.env, { kind: "chat", visitorId: OWNER, ip: IP, now }), null);
  await withOwner.setUsage(day, "all", "chat", 600, 10_000_000);
  assert.equal(await reserveCall(withOwner.env, { kind: "chat", visitorId: OWNER, ip: IP, now }), "budget", "the owner cannot pass the whole budget either");
  const plain = await setup();
  await plain.setUsage(day, "all", "chat", 500, 9_999_999);
  assert.equal(await reserveCall(plain.env, { kind: "chat", visitorId: randomId(1), ip: IP, now }), null, "no owner list: the whole budget is for everyone, as before");
  await plain.setUsage(day, "all", "chat", 500, 10_000_000);
  assert.equal(await reserveCall(plain.env, { kind: "chat", visitorId: randomId(1), ip: IP, now }), "budget");
  assert.equal(budgetMicroUsd({ AI_DAILY_BUDGET_USD: "10", AI_OWNER_VISITORS: OWNER, AI_OWNER_RESERVE_USD: "50" }, false), 5_000_000, "the reserve is never more than half");
  assert.equal(budgetMicroUsd({ AI_DAILY_BUDGET_USD: "10", AI_OWNER_VISITORS: "not an id" }, false), 10_000_000);
});

test("the off switch and a spent budget cannot be bypassed by any route or field; every answer is a fallback, not an error", async () => {
  for (const [name, extra, spend] of [["switch off", { AI_ENABLED: "false" }, 0], ["key missing", { ANTHROPIC_API_KEY: "" }, 0], ["budget spent", {}, 10_000_000], ["budget of zero", { AI_DAILY_BUDGET_USD: "0" }, 0]]) {
    const t = await setup(extra);
    if (spend) await t.setUsage(today(), "all", "chat", 1, spend);
    const tries = modelRequests(300).map(([path, body]) => [path, { ...body }]);
    // Fields a script might add to talk its way past the switch are refused outright.
    const sneaky = [["/api/ai/review", { visitorId: randomId(1), listingId: listing.id, persona, AI_ENABLED: "true", force: true }], ["/api/ai/chat", { visitorId: randomId(2), conversationId: randomId(3), message: "hi", budget: 999, model: "claude-opus-5-5" }]];
    for (const [path, body] of tries) {
      const response = await t.post(path, body);
      const json = await response.json();
      assert.equal(response.status, 200, name + " " + path);
      assert.ok(["rules", "unavailable", "summary"].includes(json.source), name + " " + path + " → " + json.source);
      assert.ok(!JSON.stringify(json).includes(KEY));
    }
    for (const [path, body] of sneaky) assert.equal((await t.post(path, body)).status, 400, name + " " + path);
    assert.deepEqual(t.calls, { model: 0, stream: 0 }, name);
    const status = await (await worker.fetch(new Request("https://api.test/api/ai/status"), t.env)).json();
    assert.ok(!JSON.stringify(status).includes(KEY));
  }
});

test("the owner list and the key never appear in any response", async () => {
  const t = await setup({ AI_OWNER_VISITORS: OWNER });
  const bodies = [];
  for (const path of ["/api/ai/status", "/api/health", "/api/ai/nope"]) bodies.push(await (await worker.fetch(new Request("https://api.test" + path), t.env)).text());
  for (const [path, body] of modelRequests(500)) bodies.push(await (await t.post(path, body)).text());
  bodies.push(await (await t.post("/api/ai/review", { visitorId: OWNER, listingId: "nope" })).text());
  for (const text of bodies) assert.ok(!text.includes(OWNER) && !text.includes(KEY) && !text.includes("AI_OWNER"));
});

test("events and dig: row ceilings per address and for the whole site stop a script that changes its visitor id", async () => {
  const t = await setup();
  const day = today();
  const scope = "rows:" + (await addressScope(day, IP));
  const events = [{ type: "view", listingId: listing.id, area: "Allston", beds: 1, rent: 2000, seconds: 5, at: new Date().toISOString() }];
  // Normal use is counted: one visitor row and one event.
  assert.equal((await t.post("/api/ai/events", { visitorId: randomId(1), events })).status, 200);
  const counted = await t.db.prepare("SELECT calls FROM usage WHERE scope = ? AND kind = 'events'").bind(scope).first("calls");
  assert.ok(counted >= 1 && counted <= 2);
  // The address is at its ceiling: a new visitor id does not help; another address still works.
  await t.setUsage(day, scope, "events", WRITE_CAPS.events.ip);
  const refused = await t.post("/api/ai/events", { visitorId: randomId(2), events });
  assert.equal(refused.status, 429);
  assert.deepEqual(await refused.json(), { error: "Daily limit reached" });
  assert.equal(await t.db.prepare("SELECT COUNT(*) AS n FROM visitors WHERE id = ?").bind(randomId(2)).first("n"), 0, "nothing was written");
  assert.equal((await t.post("/api/ai/events", { visitorId: randomId(3), events }, "198.51.100.30")).status, 200);
  // The whole site is at its ceiling: every address is refused.
  await t.setUsage(day, "rows:all", "events", WRITE_CAPS.events.all);
  assert.equal((await t.post("/api/ai/events", { visitorId: randomId(4), events }, "198.51.100.31")).status, 429);
  // Dig deeper writes three rows without the model: same two ceilings.
  const dig = (i, ip) => t.post("/api/ai/dig", { visitorId: randomId(i), conversationId: randomId(i + 1), kind: "review", listingId: listing.id }, ip);
  assert.equal((await dig(10, IP)).status, 200);
  assert.equal(await t.db.prepare("SELECT calls FROM usage WHERE scope = ? AND kind = 'dig'").bind(scope).first("calls"), 3);
  await t.setUsage(day, scope, "dig", WRITE_CAPS.dig.ip);
  assert.equal((await dig(12, IP)).status, 429);
  assert.equal((await dig(14, "198.51.100.32")).status, 200);
  // reserveWrites() itself: counts add up, and a missing address shares one bucket.
  const now = new Date().toISOString();
  assert.equal(await reserveWrites(t.env, { kind: "dig", ip: null, now, rows: WRITE_CAPS.dig.ip }), null);
  assert.equal(await reserveWrites(t.env, { kind: "dig", ip: undefined, now, rows: 1 }), "address_cap");
  // None of these counters is a model call or spend.
  const counts = await todayCounts(t.env);
  assert.equal(counts.modelCalls, 0);
  assert.equal(counts.budgetLeft, true);
});

test("an oversized body is refused while it is still arriving, with or without a Content-Length header", async () => {
  const t = await setup();
  let pulled = 0;
  const endless = new ReadableStream({
    pull(controller) {
      pulled++;
      if (pulled > 5000) controller.close();
      else controller.enqueue(new TextEncoder().encode("x".repeat(4096)));
    },
  });
  // Node needs `duplex: "half"` to send a stream; no Content-Length header is set.
  const response = await worker.fetch(new Request("https://api.test/api/ai/events", { method: "POST", body: endless, duplex: "half", headers: { "Content-Type": "application/json", Origin: PAGES_ORIGIN } }), t.env);
  assert.equal(response.status, 413);
  assert.deepEqual(await response.json(), { error: "Request too large" });
  assert.ok(pulled < 20, "reading stopped after about " + MAX_BODY_BYTES + " bytes, not after 20 MB (pieces read: " + pulled + ")");
  assert.equal(await readCappedText(new Request("https://api.test/", { method: "POST", body: "é".repeat(10) }), 20), "é".repeat(10));
  assert.equal(await readCappedText(new Request("https://api.test/", { method: "POST", body: "é".repeat(11) }), 20), null, "the limit counts bytes, not characters");
  assert.equal(await readCappedText(new Request("https://api.test/"), 20), "");
  // Deeply nested JSON inside the size limit is parsed and then refused by the field checks, not a crash.
  const deep = await t.post("/api/ai/events", { visitorId: randomId(1), events: JSON.parse("[".repeat(3000) + "]".repeat(3000)) });
  assert.equal(deep.status, 200);
  assert.deepEqual(await deep.json(), { saved: 0, dropped: 1, personaSaved: false });
});

test("a failing database answers with a plain 503 and nothing an attacker can use", async () => {
  const t = await setup();
  const broken = { ...t.env, DB: { prepare() { throw new Error("D1_ERROR: no such table: usage at /secret/path/worker.js:123 " + KEY); }, batch() { throw new Error("boom"); } } };
  for (const [path, body] of modelRequests(700)) {
    const response = await worker.fetch(new Request("https://api.test" + path, { method: "POST", body: JSON.stringify(body), headers: { "Content-Type": "application/json", Origin: PAGES_ORIGIN } }), broken);
    const text = await response.text();
    assert.equal(response.status, 503, path);
    assert.equal(text, JSON.stringify({ error: "Service unavailable" }), path);
    assert.equal(response.headers.get("cache-control"), "no-store");
  }
});

test("web searches are set aside before an answer and given back after; a minute limit and a budget share stop a script", async () => {
  const t = await setup({ AI_OWNER_VISITORS: OWNER });
  const now = "2026-12-11T21:50:20.000Z";
  const day = now.slice(0, 10);
  const scope = await addressScope(day, IP);
  const count = async (s, kind = "web") => (await t.db.prepare("SELECT calls FROM usage WHERE day = ? AND scope = ? AND kind = ?").bind(day, s, kind).first("calls")) ?? 0;
  // Two are set aside; the answer used one; one is given back on every counter.
  assert.equal(await reserveWebSearches(t.env, { visitorId: randomId(1), ip: IP, now }), CAPS.web.perAnswer);
  assert.deepEqual([await count("all"), await count("v:" + randomId(1)), await count(scope), await count(scope, "webminute:21:50")], [2, 2, 2, 2]);
  await settleWebSearches(t.env, { visitorId: randomId(1), ip: IP, now, reserved: 2, used: 1 });
  assert.deepEqual([await count("all"), await count("v:" + randomId(1)), await count(scope), await count(scope, "webminute:21:50")], [1, 1, 1, 1]);
  // Answers that are still being written hold their searches, so a burst cannot pass the minute limit by much.
  let granted = 0;
  for (let i = 0; i < 100; i++) granted += await reserveWebSearches(t.env, { visitorId: randomId(100 + i), ip: IP, now });
  assert.equal(granted, WEB_BURST_PER_ADDRESS_PER_MINUTE - 1, "new visitor ids do not get past the per-minute limit");
  assert.equal(await reserveWebSearches(t.env, { visitorId: randomId(999), ip: "198.51.100.40", now }), 2, "another address still searches");
  assert.equal(await reserveWebSearches(t.env, { visitorId: randomId(998), ip: IP, now: "2026-12-11T21:51:00.000Z" }), 2, "and so does this one a minute later");
  // The owner's laptop still searches when the room's minute is full, without using the room's share.
  assert.equal(await reserveWebSearches(t.env, { visitorId: OWNER, ip: IP, now }), 2);
  assert.equal(await count(scope, "webminute:21:50"), WEB_BURST_PER_ADDRESS_PER_MINUTE);
  // The site-wide share: half of a 10 dollar budget at one cent a search is 500 searches a day.
  assert.equal(webSiteLimit(t.env), 500);
  assert.equal(webSiteLimit({ AI_DAILY_BUDGET_USD: "10", AI_WEB_BUDGET_SHARE: "0" }), 0);
  assert.equal(webSiteLimit({ AI_DAILY_BUDGET_USD: "10", AI_WEB_BUDGET_SHARE: "nonsense" }), 500);
  await t.setUsage(day, "all", "web", 499);
  assert.equal(await reserveWebSearches(t.env, { visitorId: randomId(2000), ip: "198.51.100.41", now }), 1, "only what is left of the share");
  assert.equal(await reserveWebSearches(t.env, { visitorId: randomId(2001), ip: "198.51.100.42", now }), 0);
  assert.equal(await reserveWebSearches(t.env, { visitorId: OWNER, ip: "198.51.100.42", now }), 2, "the owner is not held by the share");
  // The PR #57 caps are as they were.
  assert.deepEqual(CAPS.web, { visitor: 20, ip: 500, perAnswer: 2 });
  assert.deepEqual([CAPS.chat, CAPS.review], [{ visitor: 80, ip: 2000 }, { visitor: 150, ip: 3750 }]);
});

test("with the web share used up the chat still answers from the records, without the search tool, and counts nothing", async () => {
  const requests = [];
  const t = await setup({
    AI_WEB_SEARCH: "true",
    AI_MODEL_STREAM: async (request) => {
      requests.push(request.tools.map((tool) => tool.name));
      request.onText("I can only help with renting in the areas NestQ covers.");
      return { ok: true, outcome: null, stopReason: "end_turn", content: [{ type: "text", text: "I can only help with renting in the areas NestQ covers." }], usage: { input_tokens: 10, output_tokens: 10 }, model: "claude-haiku-5-5", thinkingBlocks: 0 };
    },
  });
  const chat = async (i) => (await (await t.post("/api/ai/chat", { visitorId: randomId(i), conversationId: randomId(i + 1), message: "What is a broker fee?", web: true })).text()).trim().split("\n").map((line) => JSON.parse(line));
  // Room left: the tool is offered, and an answer that did not search gives both searches back.
  assert.equal((await chat(1)).at(-1).type, "done");
  assert.ok(requests[0].includes("web_search"));
  assert.equal(await t.db.prepare("SELECT COALESCE(SUM(calls), 0) AS n FROM usage WHERE kind = 'web' OR kind LIKE 'webminute:%'").first("n"), 0);
  // The share is used up: the same question is still answered, without the tool.
  await t.setUsage(today(), "all", "web", webSiteLimit(t.env));
  const events = await chat(3);
  assert.deepEqual(events.map((e) => e.type), ["sentence", "done"]);
  assert.ok(!requests[1].includes("web_search"));
});
