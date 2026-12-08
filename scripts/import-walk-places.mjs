/**
 * @summary Everyday places within a 15-minute walk of each shown listing in the five interface
 *   areas: groceries, pharmacies, cafés, laundries, gyms and parks, with routed walking minutes.
 * Syntax: `npm run refresh:walk-places` (optional `-- --raw <file>` re-uses a saved places file
 *   instead of asking OpenStreetMap again). Top-level await; `matchAll` walks the OSM XML;
 *   Maps and Sets de-duplicate points; OSRM "table" requests for groups of listing points.
 * Logic: 1) take the listings the site shows (src/data/listing-quality.json) in the five areas
 *   of the interface; 2) download OpenStreetMap map tiles that cover every point within
 *   CANDIDATE_M of a listing (the Overpass servers are often unreachable, so the main OSM API is
 *   used in small tiles, split in four when a tile is too dense) and keep named places by tag;
 *   3) parks come from the City's Open Space file already in backend/data/parks.json, using the
 *   park edge point nearest the listing; 4) for the distinct listing points, in groups, ask the OSRM
 *   foot router for the walking time to every candidate place; 5) keep places at most WALK_SECONDS
 *   away, sorted by minutes, and, when a category has none in range, the single nearest one so
 *   the page can say how far it is. Nothing is estimated from straight-line distance: a place
 *   with no routed time is left out. Listing pins are approximate, so times are to the pin.
 * Connection: writes public/walk/<area>.json and public/walk/index.json, fetched by
 *   src/data/walkPlaces.ts for the "Within a 15-minute walk" section (src/components/
 *   WalkCircle.tsx). Records a row in backend/data/manifest.json. T stop and BU walking times
 *   stay in the listing evidence (scripts/import-commute.mjs).
 */
import { readFileSync, writeFileSync, mkdirSync, existsSync } from "node:fs";
import { createHash } from "node:crypto";
import { recordManifest } from "./lib/manifest.mjs";

const AREAS = { Allston: "allston", Brighton: "brighton", Fenway: "fenway", "Back Bay": "back-bay", "Mission Hill": "mission-hill" };
const WALK_SECONDS = 15 * 60;
const CANDIDATE_M = 1300; // 15 minutes at OSRM's 5 km/h is 1,250 m; a routed walk is never shorter than the straight line.
const FALLBACK_M = 3000; // how far to look for the single nearest place when none is in range
const TILE = 0.008;
const OSM = "https://api.openstreetmap.org/api/0.6/map?bbox=";
const OSRM = "https://routing.openstreetmap.de/routed-foot/table/v1/foot/";
const UA = { "User-Agent": "NestQ student project data refresh (BU Spark XC475)" };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const args = process.argv.slice(2);
const rawFile = args.includes("--raw") ? args[args.indexOf("--raw") + 1] : null;

/** Syntax: tag object in, category id or null out. Logic: the OSM tags each card counts.
 * Convenience stores are not groceries. Connection: `categoryOf` is applied to every element. */
const categoryOf = (t) =>
  t.shop === "supermarket" || t.shop === "grocery" || t.shop === "greengrocer"
    ? "groceries"
    : t.amenity === "pharmacy" || t.shop === "chemist"
      ? "pharmacy"
      : t.amenity === "cafe"
        ? "cafes"
        : t.shop === "laundry" || t.amenity === "laundry"
          ? "laundry"
          : t.leisure === "fitness_centre"
            ? "gym"
            : null;

/** Syntax: haversine distance in metres between two [lon, lat] pairs. Logic/Connection: used to
 * pick candidate places near a listing before routing. */
function metres(a, b) {
  const R = 6371000,
    rad = Math.PI / 180,
    dLat = (b[1] - a[1]) * rad,
    dLon = (b[0] - a[0]) * rad;
  const s = Math.sin(dLat / 2) ** 2 + Math.cos(a[1] * rad) * Math.cos(b[1] * rad) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(s));
}

const quality = JSON.parse(readFileSync("src/data/listing-quality.json", "utf8"));
const homes = JSON.parse(readFileSync("src/data/listings-snapshot.json", "utf8")).homes.filter(
  (h) => !quality.hidden[h.id] && AREAS[h.area],
);
const pointKey = (h) => h.listing.longitude + "," + h.listing.latitude;
const points = [...new Map(homes.map((h) => [pointKey(h), [h.listing.longitude, h.listing.latitude]])).values()];

/**
 * @summary Downloads one OSM tile and returns its named places; splits a too-dense tile in four.
 * Syntax: recursion on HTTP 400 (the API's "too many nodes" answer); three tries otherwise.
 * Logic: nodes carry their own point; a way (a building outline) uses the mean of its nodes.
 * Connection: called for every tile near a listing; results are merged and de-duplicated below.
 */
async function tile(w, s, e, n, depth = 0) {
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const res = await fetch(OSM + [w, s, e, n].map((v) => v.toFixed(5)).join(","), { headers: UA });
      if (res.status === 400 && depth < 3) {
        const mx = (w + e) / 2,
          my = (s + n) / 2;
        const parts = [];
        for (const [a, b, c, d] of [[w, s, mx, my], [mx, s, e, my], [w, my, mx, n], [mx, my, e, n]]) {
          await sleep(1200);
          parts.push(...(await tile(a, b, c, d, depth + 1)));
        }
        return parts;
      }
      if (res.ok) {
        const xml = await res.text();
        const out = [];
        const nodes = new Map();
        const add = (id, body, point) => {
          const tags = Object.fromEntries([...body.matchAll(/<tag k="([^"]+)" v="([^"]*)"/g)].map((m) => [m[1], m[2]]));
          const category = categoryOf(tags);
          if (category && tags.name)
            out.push({ id, category, name: tags.name.replace(/&amp;/g, "&").replace(/&apos;|&#39;/g, "'").replace(/&quot;/g, '"'), lon: point[0], lat: point[1] });
        };
        for (const m of xml.matchAll(/<node id="(\d+)"[^>]*? lat="([-\d.]+)" lon="([-\d.]+)"[^>]*?(\/>|>([\s\S]*?)<\/node>)/g)) {
          nodes.set(m[1], [Number(m[3]), Number(m[2])]);
          if (m[5]) add("node/" + m[1], m[5], [Number(m[3]), Number(m[2])]);
        }
        for (const m of xml.matchAll(/<way id="(\d+)"[^>]*>([\s\S]*?)<\/way>/g)) {
          const refs = [...m[2].matchAll(/<nd ref="(\d+)"/g)].map((r) => nodes.get(r[1])).filter(Boolean);
          if (refs.length) add("way/" + m[1], m[2], [refs.reduce((a, c) => a + c[0], 0) / refs.length, refs.reduce((a, c) => a + c[1], 0) / refs.length]);
        }
        return out;
      }
    } catch {
      /* retry below */
    }
    await sleep(3000);
  }
  throw new Error(`OSM tile ${w},${s} failed three times`);
}

let osmPlaces;
if (rawFile && existsSync(rawFile)) {
  osmPlaces = JSON.parse(readFileSync(rawFile, "utf8"));
} else {
  const lons = points.map((p) => p[0]),
    lats = points.map((p) => p[1]);
  const padLon = 0.017,
    padLat = 0.0125;
  const found = new Map();
  let tiles = 0;
  for (let w = Math.min(...lons) - padLon; w < Math.max(...lons) + padLon; w += TILE)
    for (let s = Math.min(...lats) - padLat; s < Math.max(...lats) + padLat; s += TILE) {
      const centre = [w + TILE / 2, s + TILE / 2];
      if (!points.some((p) => metres(p, centre) < CANDIDATE_M + 650)) continue;
      for (const place of await tile(w, s, w + TILE, s + TILE)) found.set(place.id, place);
      tiles++;
      if (tiles % 10 === 0) console.error(`tiles ${tiles}, places ${found.size}`);
      await sleep(1200);
    }
  osmPlaces = [...found.values()];
  if (rawFile) writeFileSync(rawFile, JSON.stringify(osmPlaces));
}
// The same shop is often mapped twice (a point and its building): keep one per name within 40 m.
const places = [];
for (const p of osmPlaces.sort((a, b) => a.id.localeCompare(b.id)))
  if (!places.some((q) => q.category === p.category && q.name === p.name && metres([q.lon, q.lat], [p.lon, p.lat]) < 40)) places.push(p);
const parks = JSON.parse(readFileSync("backend/data/parks.json", "utf8")).parks;

/**
 * @summary Walking seconds from several listing points to several places in one OSRM table call.
 * Syntax: returns a matrix `seconds[sourceIndex][destinationIndex]`, or null after three tries.
 * Logic: the public router answers about one request every ten seconds, so points are sent in
 *   groups instead of one by one. A failed group is split in half and tried again; a single
 *   point that still fails gets no places (never a guess).
 * Connection: same public router as scripts/import-commute.mjs.
 */
async function walkTable(from, to) {
  const coords = [...from, ...to].map((p) => `${p[0].toFixed(5)},${p[1].toFixed(5)}`).join(";");
  const url = `${OSRM}${coords}?sources=${from.map((_, i) => i).join(";")}&destinations=${to.map((_, i) => i + from.length).join(";")}&annotations=duration`;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const res = await fetch(url, { headers: UA });
      if (res.ok) {
        const j = await res.json();
        if (j.code === "Ok") return j.durations;
      }
    } catch {
      /* retry below */
    }
    await sleep(4000);
  }
  return null;
}

const CATEGORIES = ["groceries", "pharmacy", "cafes", "laundry", "gym", "park"];
/** Syntax: returns the candidate places for one listing point. Logic: every place within
 * CANDIDATE_M (parks: the ten nearest), or, when a category has none, its two nearest out to
 * FALLBACK_M so the page can say how far the nearest one is. Connection: routed below. */
function candidatesFor(from) {
  const candidates = [];
  for (const category of CATEGORIES) {
    const pool =
      category === "park"
        ? parks.map((park) => {
            let best = null,
              bestD = Infinity;
            for (const v of park.edge) {
              const d = metres(from, v);
              if (d < bestD) (bestD = d), (best = v);
            }
            return { key: "park/" + park.name, category, name: park.name, point: best, d: bestD };
          })
        : places.filter((p) => p.category === category).map((p) => ({ key: p.id, category, name: p.name, point: [p.lon, p.lat], d: metres(from, [p.lon, p.lat]) }));
    pool.sort((a, b) => a.d - b.d);
    const near = pool.filter((p) => p.d <= CANDIDATE_M).slice(0, category === "park" ? 10 : 60);
    candidates.push(...(near.length ? near : pool.filter((p) => p.d <= FALLBACK_M).slice(0, 2)));
  }
  return candidates;
}

const byPoint = new Map();
let routed = 0,
  failed = 0;
/** Syntax: recursive; `group` is a list of listing points. Logic: one table call for the group
 * against the union of its candidates; on failure, halve the group. Connection: fills byPoint. */
async function routeGroup(group) {
  const wanted = group.map((from) => candidatesFor(from));
  const union = new Map();
  for (const list of wanted) for (const c of list) union.set(c.point.join(","), c.point);
  const keys = [...union.keys()];
  const seconds = keys.length ? await walkTable(group, [...union.values()]) : [];
  if (seconds === null && group.length > 1) {
    const half = Math.ceil(group.length / 2);
    await routeGroup(group.slice(0, half));
    await routeGroup(group.slice(half));
    return;
  }
  group.forEach((from, row) => {
    if (seconds === null) failed++;
    const result = {};
    for (const category of CATEGORIES) {
      const timed = wanted[row]
        .filter((c) => c.category === category)
        .map((c) => ({ ...c, s: seconds?.[row]?.[keys.indexOf(c.point.join(","))] ?? null }))
        .filter((c) => c.s !== null)
        .sort((a, b) => a.s - b.s);
      const inRange = timed.filter((c) => c.s <= WALK_SECONDS);
      result[category] = { inRange, nearest: inRange.length ? null : (timed[0] ?? null) };
    }
    byPoint.set(from.join(","), result);
    routed++;
  });
  console.error(`routed ${routed}/${points.length}`);
  await sleep(1000);
}
// Neighbouring points share candidates, so sort west to east in bands before grouping.
const ordered = [...points].sort((a, b) => Math.round(a[1] * 150) - Math.round(b[1] * 150) || a[0] - b[0]);
for (let i = 0; i < ordered.length; i += 12) await routeGroup(ordered.slice(i, i + 12));

mkdirSync("public/walk", { recursive: true });
const capturedAt = new Date().toISOString();
const minutes = (s) => Math.max(1, Math.round(s / 60));
const index = { schemaVersion: 1, capturedAt, areas: {}, counts: { homes: homes.length, points: points.length, osmPlaces: places.length, pointsNotRouted: failed } };
let allBytes = "";
for (const [areaName, areaId] of Object.entries(AREAS)) {
  const table = [];
  const slot = new Map();
  const ref = (c) => {
    if (!slot.has(c.key)) {
      slot.set(c.key, table.length);
      // Dec 7 evening: the routed point is kept too ([lon, lat], 5 decimals ≈ 1 m), so the card can
      // open walking directions to this exact place, never to a same-name chain elsewhere.
      table.push([c.name, c.category, Math.round(c.point[0] * 1e5) / 1e5, Math.round(c.point[1] * 1e5) / 1e5]);
    }
    return slot.get(c.key);
  };
  const out = {};
  for (const h of homes.filter((x) => x.area === areaName)) {
    const r = byPoint.get(pointKey(h));
    const entry = {};
    for (const category of CATEGORIES) {
      const c = r[category];
      if (c.inRange.length) entry[category] = c.inRange.map((p) => [ref(p), minutes(p.s)]);
      else if (c.nearest) entry[category] = { nearest: [ref(c.nearest), minutes(c.nearest.s)] };
    }
    out[h.id] = entry;
  }
  const doc = {
    schemaVersion: 1,
    capturedAt,
    area: areaName,
    walkMinutes: 15,
    source: "Places: OpenStreetMap contributors (ODbL). Parks: City of Boston Open Space. Walking routes: OSRM foot over OpenStreetMap.",
    note: "Times are from the listing's approximate map pin. places[i] is [name, category, lon, lat]; for a park the point is the park edge nearest the listing. A category holds [placeIndex, minutes] pairs within 15 minutes, or {nearest:[placeIndex, minutes]} when none is in range, or is absent when no routed time exists.",
    places: table,
    homes: out,
  };
  const text = JSON.stringify(doc) + "\n";
  writeFileSync(`public/walk/${areaId}.json`, text);
  allBytes += text;
  index.areas[areaId] = { file: `${areaId}.json`, homes: Object.keys(out).length, places: table.length, bytes: Buffer.byteLength(text) };
}
writeFileSync("public/walk/index.json", JSON.stringify(index) + "\n");
await recordManifest("walk-places", {
  label: "Everyday places within a 15-minute walk of each shown listing (five interface areas)",
  sourceUrl: "https://api.openstreetmap.org/api/0.6/map",
  license: "Places © OpenStreetMap contributors, ODbL 1.0. Parks: City of Boston Open Space (PDDL). Routing: OSRM over OpenStreetMap.",
  retrievedAt: capturedAt,
  observedAt: capturedAt.slice(0, 10),
  inputs: ["src/data/listings-snapshot.json", "src/data/listing-quality.json", "backend/data/parks.json"],
  method: "OSM API map tiles near listings, named places by tag; OSRM foot table per distinct listing point; kept at 15 minutes or less.",
  file: "public/walk/index.json",
  sha256: createHash("sha256").update(allBytes).digest("hex"),
  bytes: Buffer.byteLength(allBytes),
  rows: homes.length,
});
console.log(JSON.stringify(index));
