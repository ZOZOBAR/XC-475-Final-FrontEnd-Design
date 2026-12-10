import test from "node:test";
import assert from "node:assert/strict";
import { createHandler, PAGES_ORIGIN } from "./cf-handler.mjs";
import { POST_ROUTES, MAX_BODY_BYTES } from "./ai-routes.mjs";
import { route } from "./api.mjs";
import { openLocalD1, migrate } from "./d1-local.mjs";
import { buildLoad, toSql } from "../scripts/lib/d1-facts.mjs";
import { readSources } from "../scripts/load-d1.mjs";
import { compactSnapshot } from "../scripts/lib/snapshot.mjs";

/**
 * @summary Tests for the Cloudflare handler: old routes unchanged, /api/ai/* gated, key never shown.
 * Syntax: node:test; the handler is called directly with `new Request(...)` and a fake `env`
 *   whose `DB` is Node's SQLite behind the D1 method names (backend/d1-local.mjs).
 * Logic: 1) every existing route answers exactly what route() answers, and writes are still
 *   405; 2) /api/ai/status reports the loaded data and never loads the snapshot; 3) a POST must
 *   come from an allowed origin, be small JSON and name a known route; 4) no response ever
 *   contains the API key.
 * Connection: backend/cf-handler.mjs, backend/ai-routes.mjs. The first Worker keeps its own
 *   tests in backend/worker.test.mjs and backend/security.test.mjs, which are not changed.
 */
const data = await compactSnapshot();
let snapshotLoads = 0;
const worker = createHandler({
  loadSnapshot: async () => {
    snapshotLoads++;
    return data;
  },
});
const db = await migrate(openLocalD1());
const load = buildLoad(await readSources());
await db.exec(toSql(load, "2026-12-06T00:00:00.000Z"));
const KEY = "sk-ant-test-not-a-real-key";
const env = { DB: db, AI_ENABLED: "true", AI_MODEL: "claude-haiku-5-5", ANTHROPIC_API_KEY: KEY, ALLOWED_ORIGINS: PAGES_ORIGIN + ",http://localhost:5173" };
const call = (path, init = {}, e = env) => worker.fetch(new Request("https://api.test" + path, init), e);
const post = (path, body, headers = {}, e = env) => call(path, { method: "POST", body: typeof body === "string" ? body : JSON.stringify(body), headers: { "Content-Type": "application/json", Origin: PAGES_ORIGIN, ...headers } }, e);

test("AI status reads D1, hides the key and never loads the snapshot", async () => {
  const r = await call("/api/ai/status");
  assert.equal(r.status, 200);
  assert.equal(r.headers.get("cache-control"), "no-store");
  const body = await r.json();
  assert.deepEqual(body.d1, { dataVersion: load.dataVersion, listings: 1220, listingsInScope: 640, areas: 26, summaries: load.summaries.length, loadedAt: "2026-12-06T00:00:00.000Z" });
  assert.deepEqual({ enabled: body.ai.enabled, model: body.ai.model }, { enabled: true, model: "claude-haiku-5-5" });
  // Today's counts (brief 12, PR 3): nothing has been asked of the model yet.
  assert.deepEqual({ ...body.ai.today, day: null }, { day: null, modelCalls: 0, answersKept: 0, checkFailed: 0, otherFailures: 0, checkFailRate: null, fallbackRate: null, checkFailReasons: {}, budgetLeft: true });
  assert.ok(!JSON.stringify(body).includes(KEY) && !JSON.stringify(body).includes("sk-ant"));
  assert.equal(snapshotLoads, 0, "an AI route must not parse the snapshot");
  // Switch off, or no key, or no database: each is reported, none is an error.
  assert.equal((await (await call("/api/ai/status", {}, { ...env, AI_ENABLED: "false" })).json()).ai.enabled, false);
  assert.equal((await (await call("/api/ai/status", {}, { ...env, ANTHROPIC_API_KEY: undefined })).json()).ai.enabled, false);
  assert.equal((await (await call("/api/ai/status", {}, {})).json()).d1, null);
  assert.equal((await (await call("/api/ai/status", {}, { DB: openLocalD1() })).json()).d1, null, "database without tables");
  assert.equal((await call("/api/ai/status?x=1")).status, 400);
  assert.equal((await call("/api/ai/nothing")).status, 404);
});

test("existing routes answer exactly as route() does, and stay read-only", async () => {
  for (const path of ["/api/neighborhoods/allston", "/api/listings?budget=3000&limit=2", "/api/reports?neighborhood=fenway&limit=3", "/api/neighborhoods/fenway/evaluation"]) {
    const r = await call(path);
    assert.equal(r.status, 200, path);
    assert.deepEqual(await r.json(), JSON.parse(JSON.stringify(route(new URL("https://api.test" + path), data))), path);
    assert.equal(r.headers.get("cache-control"), "public, max-age=300");
    assert.equal(r.headers.get("x-content-type-options"), "nosniff");
    assert.equal(r.headers.get("strict-transport-security"), "max-age=31536000");
  }
  assert.equal(snapshotLoads, 1, "the snapshot is loaded once and reused");
  const health = await (await call("/api/health")).json();
  assert.deepEqual({ ...health, ai: undefined }, { ...route(new URL("https://api.test/api/health"), data), ai: undefined });
  assert.deepEqual(health.ai, { d1: true, enabled: true });
  assert.deepEqual((await (await call("/api/health", {}, {})).json()).ai, { d1: false, enabled: false });
  for (const method of ["POST", "PUT", "PATCH", "DELETE", "HEAD"]) {
    const r = await call("/api/map", { method });
    assert.equal(r.status, 405, method);
    assert.equal(r.headers.get("allow"), "GET, OPTIONS");
  }
  assert.equal((await call("/api/charts?from=oops")).status, 400);
  assert.equal((await call("/api/nope")).status, 404);
  assert.equal((await call("/api/health?" + "a".repeat(2100))).status, 400);
});

test("a failed snapshot load answers 503 and is retried on the next request", async () => {
  let attempts = 0;
  const flaky = createHandler({
    loadSnapshot: async () => {
      if (++attempts === 1) throw new Error("boom at /secret/path");
      return data;
    },
  });
  const first = await flaky.fetch(new Request("https://api.test/api/health"), {});
  assert.equal(first.status, 503);
  assert.deepEqual(await first.json(), { error: "Service unavailable" });
  assert.equal((await flaky.fetch(new Request("https://api.test/api/health"), {})).status, 200);
});

test("CORS: an allowed origin is echoed, any other gets the Pages origin", async () => {
  assert.equal((await call("/api/health", { headers: { Origin: "http://localhost:5173" } })).headers.get("access-control-allow-origin"), "http://localhost:5173");
  assert.equal((await call("/api/health", { headers: { Origin: "https://evil.example" } })).headers.get("access-control-allow-origin"), PAGES_ORIGIN);
  assert.equal((await call("/api/health")).headers.get("access-control-allow-origin"), PAGES_ORIGIN);
  // With no ALLOWED_ORIGINS setting the default list allows the site's own domain (2026-12-07).
  assert.equal((await call("/api/health", { headers: { Origin: "https://nestq.org" } }, {})).headers.get("access-control-allow-origin"), "https://nestq.org");
  assert.equal((await call("/api/health", { headers: { Origin: "https://evil.example" } }, {})).headers.get("access-control-allow-origin"), PAGES_ORIGIN);
  // Without the setting only the Pages origin is allowed.
  assert.equal((await call("/api/health", { headers: { Origin: "http://localhost:5173" } }, {})).headers.get("access-control-allow-origin"), PAGES_ORIGIN);
  const pre = await call("/api/ai/status", { method: "OPTIONS", headers: { Origin: PAGES_ORIGIN } });
  assert.equal(pre.status, 204);
  assert.equal(pre.headers.get("access-control-allow-methods"), "GET, POST, OPTIONS");
  assert.equal(pre.headers.get("access-control-allow-headers"), "Content-Type");
  assert.equal((await call("/api/map", { method: "OPTIONS" })).headers.get("access-control-allow-methods"), "GET, OPTIONS");
});

test("POST gate: allowed origin, JSON, small body, known route", async () => {
  const seen = [];
  POST_ROUTES["/api/ai/test-echo"] = async (body) => {
    seen.push(body);
    return { status: 200, body: { ok: true } };
  };
  try {
    assert.equal((await post("/api/ai/test-echo", { a: 1 })).status, 200);
    assert.deepEqual(seen, [{ a: 1 }]);
    assert.equal((await post("/api/ai/test-echo", { a: 1 }, { Origin: "https://evil.example" })).status, 403);
    assert.equal((await call("/api/ai/test-echo", { method: "POST", body: "{}", headers: { "Content-Type": "application/json" } })).status, 403, "no Origin header");
    assert.equal((await post("/api/ai/test-echo", "a=1", { "Content-Type": "application/x-www-form-urlencoded" })).status, 415);
    assert.equal((await post("/api/ai/test-echo", "{not json")).status, 400);
    assert.equal((await post("/api/ai/test-echo", "[1,2]")).status, 400);
    assert.equal((await post("/api/ai/test-echo", "null")).status, 400);
    const big = await post("/api/ai/test-echo", { text: "x".repeat(MAX_BODY_BYTES) });
    assert.equal(big.status, 413);
    assert.ok(!(await big.text()).includes("xxxx"), "the error does not repeat the input");
    assert.equal(seen.length, 1, "refused requests never reach a handler");
    assert.equal((await post("/api/ai/unknown", {})).status, 404);
    assert.equal((await post("/api/ai/constructor", {})).status, 404, "inherited names are not routes");
    for (const method of ["PUT", "PATCH", "DELETE"]) assert.equal((await call("/api/ai/test-echo", { method, headers: { Origin: PAGES_ORIGIN } })).status, 405, method);
  } finally {
    delete POST_ROUTES["/api/ai/test-echo"];
  }
  assert.deepEqual(Object.keys(POST_ROUTES), ["/api/ai/events", "/api/ai/review", "/api/ai/paragraph", "/api/ai/chat", "/api/ai/dig", "/api/ai/box", "/api/ai/activity"]);
});

test("POST /api/ai/events stores cleaned events and the persona, and nothing else", async () => {
  const visitorId = "0f8fad5b-d9cb-469f-a165-70867728950e";
  const at = "2026-12-06T20:00:00.000Z";
  const events = [
    { type: "open", listingId: load.listings[0].id, area: "Allston", beds: 2, rent: 2600, at },
    { type: "shortlist", listingId: load.listings[0].id, area: "Allston", beds: 2, rent: 2600, at, note: "<script>" },
    { type: "purchase", listingId: "x", at },
    { type: "open", listingId: "'; DROP TABLE events; --", at },
  ];
  const persona = { budget: 2800, beds: 2, areas: ["Allston"], priorities: { quiet: 2, hacked: 9 }, paragraph: "Quiet 2 bed near BU. My name is Sam.", isAdmin: true, events: [{ type: "open" }] };
  const r = await post("/api/ai/events", { visitorId, events, persona });
  assert.equal(r.status, 200);
  assert.deepEqual(await r.json(), { saved: 2, dropped: 2, personaSaved: true });
  const rows = (await db.prepare("SELECT type, listing_id, rent, at FROM events WHERE visitor_id = ? ORDER BY id").bind(visitorId).all()).results;
  assert.deepEqual(rows.map((x) => x.type), ["open", "shortlist"]);
  assert.equal(rows[1].rent, 2600);
  const stored = JSON.parse((await db.prepare("SELECT persona_json FROM persona_snapshots WHERE visitor_id = ?").bind(visitorId).first()).persona_json);
  assert.equal(stored.budget, 2800);
  assert.equal(stored.priorities.quiet, 2);
  assert.equal(stored.paragraph, "Quiet 2 bed near BU. My name is Sam.");
  assert.ok(!("isAdmin" in stored) && !("events" in stored) && !("hacked" in stored.priorities));
  assert.equal((await db.prepare("SELECT account_id FROM visitors WHERE id = ?").bind(visitorId).first()).account_id, null);
  // The same persona again is not saved twice; a changed one is.
  assert.equal((await (await post("/api/ai/events", { visitorId, persona })).json()).personaSaved, false);
  assert.equal((await (await post("/api/ai/events", { visitorId, persona: { ...persona, budget: 3000 } })).json()).personaSaved, true);
  assert.equal(await db.prepare("SELECT COUNT(*) AS n FROM persona_snapshots WHERE visitor_id = ?").bind(visitorId).first("n"), 2);
  assert.equal(await db.prepare("SELECT COUNT(*) AS n FROM visitors").first("n"), 1);
  // Refusals: bad id, unknown field, too many events, wrong shapes, no database, daily cap.
  assert.equal((await post("/api/ai/events", { visitorId: "short", events: [] })).status, 400);
  assert.equal((await post("/api/ai/events", { visitorId, events: [], facts: { rent: 1 } })).status, 400, "the browser cannot send facts");
  assert.equal((await post("/api/ai/events", { visitorId, events: Array.from({ length: 41 }, () => events[0]) })).status, 400);
  assert.equal((await post("/api/ai/events", { visitorId, events: "x" })).status, 400);
  assert.equal((await post("/api/ai/events", { visitorId, persona: [1] })).status, 400);
  assert.equal((await post("/api/ai/events", { visitorId, events }, {}, { ALLOWED_ORIGINS: env.ALLOWED_ORIGINS })).status, 503);
  assert.equal((await post("/api/ai/events", { visitorId, events }, { Origin: "https://evil.example" })).status, 403);
  await db.exec("INSERT INTO events (visitor_id, type, at, received_at) SELECT 'cap-visitor-0000000000', 'open', 't', strftime('%Y-%m-%dT%H:%M:%fZ','now') FROM listings LIMIT 1000;");
  await db.exec("INSERT INTO events (visitor_id, type, at, received_at) SELECT 'cap-visitor-0000000000', 'open', 't', strftime('%Y-%m-%dT%H:%M:%fZ','now') FROM listings LIMIT 1000;");
  assert.equal((await post("/api/ai/events", { visitorId: "cap-visitor-0000000000", events: [events[0]] })).status, 429);
});
