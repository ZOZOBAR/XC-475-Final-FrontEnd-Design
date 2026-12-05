import { readFile, writeFile } from "node:fs/promises";
import { pointInGeometry } from "../backend/geo.mjs";

/**
 * @summary Fetches cafes, supermarkets and convenience stores for ONE planning area from the
 *   OpenStreetMap API and writes backend/data/footprints/<area>-amenities.geojson.
 * Syntax: `node scripts/import-area-amenities.mjs back-bay`; `matchAll` walks the OSM XML reply;
 *   a way's point is the mean of its nodes (same "way centre" idea as download-footprints.mjs).
 * Logic: the Overpass servers that download-footprints.mjs uses can be unreachable from some
 *   networks. This script asks the main OSM API for small map tiles (0.008° squares) covering the
 *   area's bounding box, keeps shop=supermarket|convenience and amenity=cafe, clips them to the
 *   area polygon and writes the same file shape the four pilot areas already have. One request
 *   every 1.2 s keeps within the OSM API usage policy; it is meant for one area at a time.
 * Connection: output is read by scripts/refresh-listing-evidence.mjs (daily-life score) and by
 *   CityMap.tsx (any `*-amenities.geojson` in the footprints folder). Data © OpenStreetMap
 *   contributors, ODbL 1.0.
 */
const areaId = process.argv[2];
if (!areaId) {
  console.error("usage: node scripts/import-area-amenities.mjs <planning-area-id>");
  process.exit(2);
}
const geo = JSON.parse(await readFile("backend/data/neighborhoods.json", "utf8"));
const f = geo.neighborhoods.features.find((x) => x.properties.id === areaId);
if (!f) throw new Error("Unknown planning area: " + areaId);
const [w, s, e, n] = f.bbox;
const step = 0.008;
const feats = new Map();
const unescape = (v) => v.replace(/&amp;/g, "&").replace(/&#39;|&apos;/g, "'").replace(/&quot;/g, '"');
function add(id, body, pt) {
  const tag = (k) => body.match(new RegExp(`<tag k="${k}" v="([^"]*)"`))?.[1];
  const shop = tag("shop");
  const kind = shop === "supermarket" || shop === "convenience" ? shop : tag("amenity") === "cafe" ? "cafe" : null;
  if (!kind || !pointInGeometry(pt, f.geometry)) return;
  const name = tag("name") ? unescape(tag("name")) : null;
  feats.set(id, { type: "Feature", id, geometry: { type: "Point", coordinates: [Number(pt[0].toFixed(7)), Number(pt[1].toFixed(7))] }, properties: { id, kind, name, area: areaId } });
}
for (let x = w; x < e; x += step)
  for (let y = s; y < n; y += step) {
    const url = `https://api.openstreetmap.org/api/0.6/map?bbox=${x.toFixed(5)},${y.toFixed(5)},${Math.min(x + step, e).toFixed(5)},${Math.min(y + step, n).toFixed(5)}`;
    const res = await fetch(url, { headers: { "User-Agent": "NestQ student project data refresh (BU Spark XC475)" } });
    if (!res.ok) throw new Error(`${url} HTTP ${res.status}`);
    const xml = await res.text();
    const nodes = new Map();
    for (const m of xml.matchAll(/<node id="(\d+)"[^>]*? lat="([-\d.]+)" lon="([-\d.]+)"[^>]*?(\/>|>([\s\S]*?)<\/node>)/g)) {
      nodes.set(m[1], [Number(m[3]), Number(m[2])]);
      if (m[5]) add("node/" + m[1], m[5], [Number(m[3]), Number(m[2])]);
    }
    for (const m of xml.matchAll(/<way id="(\d+)"[^>]*>([\s\S]*?)<\/way>/g)) {
      const refs = [...m[2].matchAll(/<nd ref="(\d+)"/g)].map((r) => nodes.get(r[1])).filter(Boolean);
      if (refs.length) add("way/" + m[1], m[2], [refs.reduce((a, c) => a + c[0], 0) / refs.length, refs.reduce((a, c) => a + c[1], 0) / refs.length]);
    }
    await new Promise((r) => setTimeout(r, 1200));
  }
const features = [...feats.values()].sort((a, b) => a.id.localeCompare(b.id, "en", { numeric: true }));
await writeFile(`backend/data/footprints/${areaId}-amenities.geojson`, JSON.stringify({ type: "FeatureCollection", area: areaId, features }));
const kinds = {};
for (const x of features) kinds[x.properties.kind] = (kinds[x.properties.kind] || 0) + 1;
console.log(JSON.stringify({ area: areaId, features: features.length, kinds, retrievedAt: new Date().toISOString(), source: "OpenStreetMap API 0.6 /map" }));
