/**
 * @summary Live aircraft over Boston for the map: one read-only route, GET /api/live/planes (brief 17).
 * Syntax: plain ES module with no imports, so it runs the same in the Cloudflare Worker and in
 *   Node's test runner. `fetchImpl` and `now` are passed in so tests never touch the network.
 *   `AbortSignal.timeout(ms)` cancels a slow request. A module-level variable is the cache: it
 *   lives as long as one Worker instance does.
 * Logic: 1) The area is fixed here (a box around Boston and Logan); the caller cannot choose
 *   it, so the route cannot be used as an open proxy to the feed. 2) Ask the first feed; when it
 *   fails, is slow or answers nonsense, ask the second. 3) Keep only airborne aircraft inside
 *   the box and only six fields each: position, heading, altitude, speed, callsign. Nothing
 *   that identifies an owner (hex code, registration) is passed on. 4) Remember the answer for
 *   15 seconds so many visitors cost one upstream request. 5) Never fail loudly: when both
 *   feeds are down the answer is an empty list with status "unavailable", and the map hides
 *   its planes ("live or nothing").
 * Connection: backend/cf-handler.mjs calls livePlanes() for /api/live/planes before it loads
 *   the snapshot or touches D1, so this route cannot slow or break the AI routes. The map's
 *   planes layer (src/map/three/layers/planes.ts on the map branch) reads it. Tests:
 *   backend/live-planes.test.mjs.
 */
export const PLANES_PATH = "/api/live/planes";
/** The fixed area: Boston, Logan and the approaches (degrees). */
export const PLANES_BBOX = { west: -71.4, south: 42.18, east: -70.75, north: 42.54 };
/** Centre and radius (nautical miles) of the one upstream question that covers the box. */
const CENTRE = { lat: 42.36, lon: -71.06, radiusNm: 20 };
export const PLANES_CACHE_SECONDS = 15;
const TIMEOUT_MS = 3500;
const MAX_PLANES = 80;

/**
 * Both feeds are community networks of volunteer receivers that publish the same JSON shape.
 * adsb.lol publishes its data under the Open Database License; adsb.fi allows non-commercial
 * use, asks for a credit with a link and for no more than one request a second (the 15-second
 * cache keeps this far below that). Checked 2026-12-10.
 */
export const PLANE_FEEDS = [
  {
    name: "adsb.lol",
    url: "https://adsb.lol",
    license: "Open Database License (ODbL) 1.0",
    endpoint: `https://api.adsb.lol/v2/point/${CENTRE.lat}/${CENTRE.lon}/${CENTRE.radiusNm}`,
  },
  {
    name: "adsb.fi",
    url: "https://adsb.fi",
    license: "adsb.fi open data terms: non-commercial use, credit required",
    endpoint: `https://opendata.adsb.fi/api/v3/lat/${CENTRE.lat}/lon/${CENTRE.lon}/dist/${CENTRE.radiusNm}`,
  },
];

const num = (v) => (typeof v === "number" && Number.isFinite(v) ? v : null);

/**
 * @summary Turns one feed answer into the short list the map needs.
 * Syntax: pure function; `json.ac` is the feed's aircraft array. `alt_baro` is a number in
 *   feet, or the word "ground".
 * Logic: drop aircraft with no position, on the ground, with a position older than 30 seconds
 *   or outside the box; round to what a map needs; a missing value stays null, never a guess.
 * Connection: livePlanes() below; exported for the tests.
 */
export function planesFrom(json) {
  const list = Array.isArray(json?.ac) ? json.ac : [];
  const planes = [];
  for (const a of list) {
    const lat = num(a?.lat), lon = num(a?.lon), altitude = num(a?.alt_baro) ?? num(a?.alt_geom);
    if (lat === null || lon === null || altitude === null || altitude < 100) continue;
    if (num(a.seen_pos) !== null && a.seen_pos > 30) continue;
    if (lon < PLANES_BBOX.west || lon > PLANES_BBOX.east || lat < PLANES_BBOX.south || lat > PLANES_BBOX.north) continue;
    const callsign = typeof a.flight === "string" ? a.flight.trim().slice(0, 8) : "";
    const heading = num(a.track) ?? num(a.true_heading);
    const speed = num(a.gs);
    planes.push({
      lat: Math.round(lat * 1e5) / 1e5,
      lon: Math.round(lon * 1e5) / 1e5,
      headingDeg: heading === null ? null : Math.round(heading),
      altitudeFt: Math.round(altitude),
      speedKt: speed === null ? null : Math.round(speed),
      callsign: /^[A-Z0-9]{2,8}$/.test(callsign) ? callsign : null,
    });
    if (planes.length >= MAX_PLANES) break;
  }
  return planes;
}

let cache = null; // { at: ms, body }
let inflight = null;

/** For tests: forget the remembered answer. */
export function resetPlanesCache() {
  cache = null;
  inflight = null;
}

async function ask(feed, fetchImpl) {
  const r = await fetchImpl(feed.endpoint, { headers: { Accept: "application/json", "User-Agent": "nestq-map/1.0" }, signal: AbortSignal.timeout(TIMEOUT_MS) });
  if (!r.ok) throw new Error("feed " + r.status);
  const json = await r.json();
  if (!Array.isArray(json?.ac)) throw new Error("feed shape");
  return json;
}

/**
 * @summary The body of GET /api/live/planes. Never throws.
 * Syntax: `inflight` holds the promise of a question already on its way, so visitors who
 *   arrive in the same moment share it. `try/catch` around each feed moves on to the next.
 * Logic: fresh cache → answer from it; otherwise ask the feeds in order; all failed → an
 *   empty list with status "unavailable" (remembered for 5 seconds so a broken feed is not
 *   hammered).
 * Connection: backend/cf-handler.mjs.
 */
export async function livePlanes(fetchImpl = fetch, now = Date.now) {
  if (cache && now() - cache.at < cache.ttl) return cache.body;
  inflight ??= (async () => {
    let body = null;
    for (const feed of PLANE_FEEDS) {
      try {
        const json = await ask(feed, fetchImpl);
        const observed = num(json.now);
        body = {
          status: "live",
          // The feed's own clock: seconds on adsb.fi, milliseconds on adsb.lol.
          observedAt: new Date(observed === null ? now() : observed < 1e11 ? observed * 1000 : observed).toISOString(),
          source: { name: feed.name, url: feed.url, license: feed.license },
          bbox: PLANES_BBOX,
          cacheSeconds: PLANES_CACHE_SECONDS,
          planes: planesFrom(json),
        };
        break;
      } catch {
        // try the next feed
      }
    }
    body ??= { status: "unavailable", observedAt: null, source: null, bbox: PLANES_BBOX, cacheSeconds: PLANES_CACHE_SECONDS, planes: [] };
    cache = { at: now(), ttl: (body.status === "live" ? PLANES_CACHE_SECONDS : 5) * 1000, body };
    return body;
  })().finally(() => {
    inflight = null;
  });
  return inflight;
}
