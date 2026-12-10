import test from "node:test";
import assert from "node:assert/strict";
import { livePlanes, planesFrom, resetPlanesCache, PLANE_FEEDS, PLANES_BBOX } from "./live-planes.mjs";
import { createHandler, PAGES_ORIGIN } from "./cf-handler.mjs";

/**
 * @summary Tests for GET /api/live/planes: short safe fields, cache, second feed, soft failure.
 * Syntax: node:test. `feed(...)` builds a fake fetch that records the addresses asked, so no
 *   test touches the network. The handler is called directly, as in cf-worker.test.mjs.
 * Logic: 1) only airborne aircraft inside the fixed box, only six fields, nothing identifying;
 *   2) one upstream request serves many callers for 15 seconds; 3) the second feed is used when
 *   the first fails; 4) both down → 200 with an empty list, never an error; 5) the route never
 *   loads the snapshot, takes no parameters and refuses writes like every non-AI route.
 * Connection: backend/live-planes.mjs, backend/cf-handler.mjs.
 */
const sample = {
  now: 1796940000,
  ac: [
    { hex: "a57534", r: "N4505S", flight: "JBU123  ", lat: 42.3641234, lon: -71.0212345, alt_baro: 2150, gs: 146.2, track: 327.29, seen_pos: 0.4 },
    { hex: "a00001", flight: "TAXI1", lat: 42.36, lon: -71.01, alt_baro: "ground", gs: 8 },
    { hex: "a00002", flight: "FAR99", lat: 43.9, lon: -71.0, alt_baro: 30000, gs: 400, track: 10 },
    { hex: "a00003", lat: 42.4, lon: -71.1, alt_baro: 9000, seen_pos: 2 },
    { hex: "a00004", flight: "OLD1", lat: 42.4, lon: -71.1, alt_baro: 9000, seen_pos: 95 },
    { hex: "a00005", flight: "<script>", lat: 42.41, lon: -71.12, alt_geom: 5000, gs: 200, track: 90 },
  ],
};
const feed = (answers) => {
  const asked = [];
  const f = async (url) => {
    asked.push(String(url));
    const a = answers[Math.min(asked.length - 1, answers.length - 1)];
    if (a instanceof Error) throw a;
    return new Response(typeof a === "string" ? a : JSON.stringify(a), { status: a?.httpStatus ?? 200 });
  };
  return { f, asked };
};

test("planesFrom keeps airborne aircraft inside the box, six fields each, nothing identifying", () => {
  const planes = planesFrom(sample);
  assert.equal(planes.length, 3);
  assert.deepEqual(planes[0], { lat: 42.36412, lon: -71.02123, headingDeg: 327, altitudeFt: 2150, speedKt: 146, callsign: "JBU123" });
  assert.deepEqual(planes[1], { lat: 42.4, lon: -71.1, headingDeg: null, altitudeFt: 9000, speedKt: null, callsign: null });
  assert.equal(planes[2].callsign, null, "a callsign that is not letters and digits is dropped");
  assert.ok(!JSON.stringify(planes).includes("a57534") && !JSON.stringify(planes).includes("N4505S"));
  for (const p of planes) assert.ok(p.lon >= PLANES_BBOX.west && p.lon <= PLANES_BBOX.east && p.lat >= PLANES_BBOX.south && p.lat <= PLANES_BBOX.north);
  assert.deepEqual(planesFrom(null), []);
  assert.deepEqual(planesFrom({ ac: "no" }), []);
});

test("one upstream request serves every caller for 15 seconds", async () => {
  resetPlanesCache();
  const { f, asked } = feed([sample]);
  let t = 1_000_000;
  const [a, b] = await Promise.all([livePlanes(f, () => t), livePlanes(f, () => t)]);
  assert.equal(a.status, "live");
  assert.equal(a.source.name, "adsb.lol");
  assert.equal(a.observedAt, new Date(1796940000 * 1000).toISOString());
  assert.equal(b, a);
  t += 14_000;
  await livePlanes(f, () => t);
  assert.equal(asked.length, 1);
  assert.equal(asked[0], PLANE_FEEDS[0].endpoint);
  t += 2_000;
  await livePlanes(f, () => t);
  assert.equal(asked.length, 2);
});

test("the second feed answers when the first fails; both down is an empty list, not an error", async () => {
  resetPlanesCache();
  const second = feed([new Error("down"), sample]);
  const viaSecond = await livePlanes(second.f, () => 0);
  assert.equal(viaSecond.status, "live");
  assert.equal(viaSecond.source.name, "adsb.fi");
  assert.deepEqual(second.asked, PLANE_FEEDS.map((x) => x.endpoint));

  for (const broken of [[new Error("down")], ["<html>busy</html>"], [{ httpStatus: 429 }], [{ msg: "no ac" }]]) {
    resetPlanesCache();
    const out = await livePlanes(feed(broken).f, () => 0);
    assert.deepEqual({ status: out.status, planes: out.planes, source: out.source, observedAt: out.observedAt }, { status: "unavailable", planes: [], source: null, observedAt: null });
  }
});

test("the route: 200 with a short cache, no snapshot load, no parameters, no writes", async () => {
  resetPlanesCache();
  let loads = 0;
  const worker = createHandler({ loadSnapshot: async () => (loads++, {}) });
  const { f, asked } = feed([sample]);
  const env = { PLANES_FETCH: f };
  const r = await worker.fetch(new Request("https://api.test/api/live/planes?lat=0&lon=0&dist=9999", { headers: { Origin: "https://nestq.org" } }), env);
  assert.equal(r.status, 200);
  assert.equal(r.headers.get("cache-control"), "public, max-age=15");
  assert.equal(r.headers.get("access-control-allow-origin"), "https://nestq.org");
  assert.equal(r.headers.get("access-control-allow-methods"), "GET, OPTIONS");
  const body = await r.json();
  assert.equal(body.planes.length, 3);
  assert.equal(asked[0], PLANE_FEEDS[0].endpoint, "caller parameters never reach the feed");
  assert.equal(loads, 0);
  const other = await worker.fetch(new Request("https://api.test/api/live/planes"), env);
  assert.equal(other.headers.get("access-control-allow-origin"), PAGES_ORIGIN);
  assert.equal((await worker.fetch(new Request("https://api.test/api/live/planes", { method: "POST" }), env)).status, 405);

  resetPlanesCache();
  const down = await worker.fetch(new Request("https://api.test/api/live/planes"), { PLANES_FETCH: feed([new Error("down")]).f });
  assert.equal(down.status, 200);
  assert.deepEqual((await down.json()).planes, []);
});
