import test from "node:test";
import assert from "node:assert/strict";
import { formatMoney } from "./ai-guard.mjs";
import { createHandler, PAGES_ORIGIN } from "./cf-handler.mjs";
import { AREA_SYSTEM, COMPARE_SYSTEM, TOUR_SYSTEM, tourRules } from "./ai-boxes.mjs";
import { emptyPersona } from "./persona.mjs";
import { openLocalD1, migrate } from "./d1-local.mjs";
import { buildLoad, toSql } from "../scripts/lib/d1-facts.mjs";
import { readSources } from "../scripts/load-d1.mjs";

/**
 * @summary The tour, Compare and Neighborhoods boxes (brief 13, PR 3), against a real local D1.
 * Syntax: node:test; `AI_MODEL_CLIENT` stands in for Anthropic, so no request leaves the machine.
 * Logic: each box is written from D1 facts, checked, stored and reused; the tour box is shared
 *   by everyone and must ask about open violations; Compare and the area box are personal when
 *   the visitor said something; numbers the records do not hold are refused; "Dig deeper"
 *   finds each box without a model call; and the browser can never send facts.
 * Connection: backend/ai-boxes.mjs, generateBox() in ai-review.mjs, digRoute() in ai-chat.mjs.
 */
const load = buildLoad(await readSources());
const worker = createHandler({ loadSnapshot: async () => ({}) });
const usage = { input_tokens: 1500, output_tokens: 300, cache_creation_input_tokens: 0, cache_read_input_tokens: 0 };
const visitorId = "0f8fad5b-d9cb-469f-a165-70867728950e";
const otherVisitor = "1a2b3c4d-0000-4000-8000-00000000abcd";
async function setup(reply) {
  const db = await migrate(openLocalD1());
  await db.exec(toSql(load, "2026-12-06T00:00:00.000Z"));
  const calls = [];
  const env = {
    DB: db,
    AI_ENABLED: "true",
    AI_MODEL: "claude-haiku-5-5",
    AI_DAILY_BUDGET_USD: "5",
    ANTHROPIC_API_KEY: "sk-ant-test-not-a-real-key",
    ALLOWED_ORIGINS: PAGES_ORIGIN,
    AI_MODEL_CLIENT: async (request) => {
      calls.push(request);
      return { ok: true, text: typeof reply === "function" ? reply(request) : reply, usage, model: "claude-haiku-5-5" };
    },
  };
  const call = (path, body) => worker.fetch(new Request("https://api.test" + path, { method: "POST", body: JSON.stringify(body), headers: { "Content-Type": "application/json", Origin: PAGES_ORIGIN, "CF-Connecting-IP": "203.0.113.9" } }), env);
  return { db, env, calls, box: (body) => call("/api/ai/box", body), dig: (body) => call("/api/ai/dig", body) };
}
const inScope = load.listings.filter((l) => l.in_scope);
const facts = (l) => JSON.parse(l.facts_json);
const withOpen = inScope.find((l) => facts(l).buildingCodeViolations?.open > 0);
const plain = inScope.find((l) => !(facts(l).buildingCodeViolations?.open > 0) && facts(l).parcel?.match === "verified");
const json = (points, answer) => JSON.stringify({ points, answer });
const tourGood = json(["Is the rent the full monthly cost?", "Is it still available?", "What are the move-in costs?"], "Ask whether the rent is the full monthly cost, since fees are unknown. Ask whether it is still available, since the ad is old. Ask what you pay before moving in.");

test("tour: written once per listing from its records and shared by every visitor, whatever they want", async () => {
  const t = await setup(tourGood);
  const a = await (await t.box({ visitorId, kind: "tour", listingId: plain.id, persona: { ...emptyPersona(), budget: 3000 } })).json();
  assert.equal(a.source, "summary", "a general box, not a personal one");
  assert.equal(a.points.length, 3);
  assert.equal(a.reason, null);
  const b = await (await t.box({ visitorId: otherVisitor, kind: "tour", listingId: plain.id })).json();
  assert.deepEqual(b.points, a.points);
  assert.equal(b.cached, true);
  assert.equal(t.calls.length, 1, "one call for both visitors");
  assert.equal(t.calls[0].system, TOUR_SYSTEM);
  assert.doesNotMatch(t.calls[0].user, /3,?000/, "nothing about the visitor is sent for the tour box");
  const row = await t.db.prepare("SELECT persona_hash, visitor_id FROM ai_boxes WHERE kind = 'tour'").first();
  assert.deepEqual({ ...row }, { persona_hash: "none", visitor_id: null });
});

test("tour: a listing with open violations must get a question about them, or nothing is shown", async () => {
  const n = facts(withOpen).buildingCodeViolations.open;
  const t = await setup(tourGood);
  const refused = await (await t.box({ visitorId, kind: "tour", listingId: withOpen.id })).json();
  assert.equal(refused.reason, "check_failed");
  assert.equal(refused.points, null);
  assert.equal(await t.db.prepare("SELECT COUNT(*) AS n FROM ai_boxes").first("n"), 0);
  assert.equal(await t.db.prepare("SELECT n FROM ai_checks WHERE outcome = 'check:tour_violations'").first("n"), 1);
  const asks = json([`What is the status of the ${n} open violations?`, "Is it still available?", "What are the move-in costs?"], `The City lists ${n} open building-code violations for the matched building; ask what their status is. Ask whether it is still available and what you pay before moving in.`);
  const t2 = await setup(asks);
  const ok = await (await t2.box({ visitorId, kind: "tour", listingId: withOpen.id })).json();
  assert.match(ok.points[0], /violations/);
  // The rule-written questions lead with the same question when AI is unavailable.
  assert.match(tourRules(facts(withOpen))[0], new RegExp(`${n} open building-code violation`));
});

test("compare: personal when the visitor said something, numbers checked, missing homes refused", async () => {
  const [a, b] = inScope.filter((l) => facts(l).parcel?.match === "verified").slice(0, 2);
  const fa = facts(a);
  const fb = facts(b);
  const good = json([`${fa.title} is $${fa.rent.toLocaleString("en-US")} a month`, `${fb.title} is $${fb.rent.toLocaleString("en-US")} a month`, "Heating is unknown for both"], `${fa.title} asks $${fa.rent.toLocaleString("en-US")} a month and ${fb.title} asks $${fb.rent.toLocaleString("en-US")}. Heating is unknown for both. Ask each landlord whether the home is still available.`);
  const t = await setup(good);
  const persona = { ...emptyPersona(), budget: 2900 };
  const r = await (await t.box({ visitorId, kind: "compare", listingIds: [a.id, b.id], persona })).json();
  assert.equal(r.source, "ai");
  assert.equal(r.points.length, 3);
  const sent = JSON.parse(t.calls[0].user);
  assert.equal(sent.homes.length, 2);
  assert.deepEqual(sent.homes.map((h) => h.listing.id), [a.id, b.id], "in the order chosen");
  assert.ok(sent.renterSaid.length > 0);
  assert.equal(t.calls[0].system, COMPARE_SYSTEM);
  // An invented number is refused and nothing is stored.
  const t2 = await setup(json(["Home one is $1,234 cheaper", "Both are verified", "Heat unknown"], "Home one is $1,234 cheaper."));
  assert.equal((await (await t2.box({ visitorId, kind: "compare", listingIds: [a.id, b.id], persona })).json()).reason, "check_failed");
  assert.equal((await t.box({ visitorId, kind: "compare", listingIds: [a.id] })).status, 400);
  assert.equal((await t.box({ visitorId, kind: "compare", listingIds: [a.id, a.id] })).status, 400);
  assert.equal((await t.box({ visitorId, kind: "compare", listingIds: [a.id, "mapc-not-a-listing"] })).status, 404);
  assert.equal((await t.box({ visitorId, kind: "compare", listingIds: [a.id, b.id], facts: {} })).status, 400, "facts are never taken from the browser");
});

test("area: home counts and rents come from code, filtered by budget and bedrooms; no police figures", async () => {
  const t = await setup(json(["Allston has many students", "Close to BU", "Homes to look at"], "Allston has many students."));
  const first = await (await t.box({ visitorId, kind: "area", area: "allston" })).json();
  assert.equal(first.reason, null, JSON.stringify(first));
  const general = JSON.parse(t.calls[0].user);
  const rents = inScope.filter((l) => l.area_id === "allston").map((l) => l.rent).sort((x, y) => x - y);
  assert.equal(general.homes.count, rents.length);
  assert.equal(general.homes.lowestRent, rents[0]);
  assert.equal(general.homes.highestRent, rents.at(-1));
  // Dec 8: the general note carries no renter fields at all, so it has nothing to call "unknown".
  assert.equal("homesForYou" in general, false);
  assert.equal("renterSaid" in general, false);
  assert.equal(general.area.safety, undefined, "police figures are left out of this box");
  assert.equal(t.calls[0].system, AREA_SYSTEM);
  // Another visitor: a personal box waits 10 seconds after the same visitor's last one of a kind.
  await t.box({ visitorId: otherVisitor, kind: "area", area: "Allston", persona: { ...emptyPersona(), budget: 2500, beds: 1 } });
  const mine = JSON.parse(t.calls[1].user);
  const fit = inScope.filter((l) => l.area_id === "allston" && l.beds === 1 && l.rent <= 2500);
  assert.equal(mine.homesForYou.count, fit.length);
  assert.equal(mine.homesForYou.budgetUpTo, 2500);
  assert.equal((await t.box({ visitorId, kind: "area", area: "Roxbury" })).status, 404, "only the offered areas");
  assert.equal((await t.box({ visitorId, kind: "nope", area: "Allston" })).status, 400);
});

test("AI off: no call, no box, and the page keeps its own points", async () => {
  const t = await setup(tourGood);
  t.env.AI_ENABLED = "false";
  const r = await (await t.box({ visitorId, kind: "tour", listingId: plain.id })).json();
  assert.equal(r.reason, "ai_off");
  assert.equal(r.points, null);
  assert.equal(t.calls.length, 0);
});

test("dig deeper finds the tour, Compare and area boxes without a model call, or uses the rules text", async () => {
  const t = await setup(tourGood);
  await t.box({ visitorId, kind: "tour", listingId: plain.id });
  const conversationId = "c0nversation-0000-0002";
  const r = await (await t.dig({ visitorId, conversationId, kind: "tour", listingId: plain.id })).json();
  assert.equal(r.source, "summary");
  assert.match(r.text, /full monthly cost/);
  assert.equal(t.calls.length, 1);
  const rows = (await t.db.prepare("SELECT role, text FROM chat_messages WHERE conversation_id = ? ORDER BY id").bind(conversationId).all()).results;
  assert.deepEqual(rows.map((m) => m.text.slice(0, 20)), ["What should I ask be", "Ask whether the rent"]);
  const area = await (await t.dig({ visitorId, conversationId, kind: "area", area: "Fenway" })).json();
  assert.equal(area.source, "rules");
  assert.match(area.text, /^NestQ shows \d+ homes? in Fenway/);
  const [a, b] = inScope.slice(0, 2);
  const cmp = await (await t.dig({ visitorId, conversationId, kind: "compare", listingIds: [a.id, b.id] })).json();
  assert.equal(cmp.source, "rules");
  assert.match(cmp.text, /Not known for any of them/);
});

test("area, general note: a point about the reader's budget or bedrooms is refused; money is written $1,650", async () => {
  const t = await setup(json(["Your budget and bedrooms are unknown, so every home is listed", "Rents run 1650 to 7601 dollars", "Close to BU"], "Allston has many students."));
  const r = await (await t.box({ visitorId, kind: "area", area: "allston" })).json();
  assert.equal(r.reason, "check_failed");
  assert.equal(r.points, null);
  const listed = inScope.filter((l) => l.area_id === "allston").map((l) => l.rent).sort((x, y) => x - y);
  const general = await setup(json(["Allston has " + listed.length + " homes listed", "Rents run " + listed[0] + " to " + listed.at(-1) + " dollars", "Many students live here"], "Allston has many students."));
  const box = await (await general.box({ visitorId, kind: "area", area: "allston" })).json();
  assert.equal(box.reason, null, JSON.stringify(box));
  assert.equal(box.points[1], "Rents run $" + listed[0].toLocaleString("en-US") + " to $" + listed.at(-1).toLocaleString("en-US"));
});

test("formatMoney writes amounts one way and leaves years and counts alone", () => {
  assert.equal(formatMoney("1650 to 7601 dollars"), "$1,650 to $7,601");
  assert.equal(formatMoney("from $1650 to $7601 in 2026, 41 homes"), "from $1,650 to $7,601 in 2026, 41 homes");
  assert.equal(formatMoney("$2,300 a month"), "$2,300 a month");
  assert.equal(formatMoney("about 900 dollars"), "about $900");
});

test("area, general note: facts about bedrooms are fine; guesses about the reader are not", async () => {
  const listed = inScope.filter((l) => l.area_id === "allston").map((l) => l.rent).sort((x, y) => x - y);
  for (const [point, kept] of [["Two-bedroom homes are common here", true], ["You seem to be looking for a one-bedroom", false], ["Your budget is not known yet", false]]) {
    const t = await setup(json(["Allston has " + listed.length + " homes listed", point, "Many students live here"], "Allston has many students."));
    const r = await (await t.box({ visitorId, kind: "area", area: "allston" })).json();
    assert.equal(r.reason === null, kept, point);
  }
});
