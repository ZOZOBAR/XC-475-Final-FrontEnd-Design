/**
 * @summary Chooses which places of one map area get an AI-written card when the money does not
 *   cover all of them, and re-uses cards already written for the same place in another area
 *   (brief 19, places for Allston, Brighton, Mission Hill and Back Bay).
 * Syntax: `node scripts/select-places.mjs <area> [--count 160] [--share-only]` (run again later,
 *   `--count` adds that many more to the saved choice). Plain Node, no
 *   network and no model call. Ray casting tests a point against the area's polygon ring.
 * Logic: 1) sharing: the areas' boxes overlap, so one OpenStreetMap place can be in two areas'
 *   lists; a record another area already holds for the same OSM id (answer, passages, second
 *   look) is copied into this area's written file, marked `copiedFrom`, at no cost. 2) choosing:
 *   every place not yet written gets a weight by how useful its kind is to someone choosing
 *   where to live (supermarkets, pharmacies, laundries and hardware first, then cafés, bakeries
 *   and restaurants, then bars and everyday shops, niche shops and hotels last). Places inside
 *   the area's own boundary come before places that are only inside its box. A greedy pick then
 *   takes the heaviest place, and each pick makes its neighbours of the same 250 m square a
 *   little lighter, so the choice spreads over the area instead of filling one street.
 *   3) the ordered ids are saved; places not chosen keep their OpenStreetMap-only card.
 * Connection: reads backend/data/places/<area>.osm.json (scripts/import-places.mjs), the other
 *   areas' *.written.json and the boundaries in backend/data/neighborhoods.json; writes
 *   backend/data/places/<area>.selection.json, which scripts/prewrite-places.mjs follows with
 *   `--selection`, and (when sharing) backend/data/places/<area>.written.json.
 */
import { readFileSync, writeFileSync, existsSync, readdirSync } from "node:fs";

const args = process.argv.slice(2);
const areaId = args[0];
if (!areaId || areaId.startsWith("--")) throw new Error("Usage: node scripts/select-places.mjs <area> [--count N] [--share-only]");
const COUNT = args.includes("--count") ? Number(args[args.indexOf("--count") + 1]) : 160;
const DIR = "backend/data/places";
const osm = JSON.parse(readFileSync(`${DIR}/${areaId}.osm.json`, "utf8"));
const writtenFile = `${DIR}/${areaId}.written.json`;

/* Section: sharing. Syntax: every other area's written file is read; `structuredClone` copies a
   record so the two files never share an object. Logic: only whole records are copied (the
   model's answer, its passages and any second look), never a part; the stored `record` is
   recomputed by the build from this area's own OSM row. Money stays counted where it was spent. */
const written = existsSync(writtenFile) ? JSON.parse(readFileSync(writtenFile, "utf8")) : null;
const wanted = new Set(osm.places.map((p) => p.id));
const copies = {};
for (const name of readdirSync(DIR).filter((f) => f.endsWith(".written.json") && f !== `${areaId}.written.json`).sort()) {
  const other = JSON.parse(readFileSync(`${DIR}/${name}`, "utf8"));
  for (const [id, w] of Object.entries(other.places)) {
    if (!wanted.has(id) || written?.places[id] || copies[id] || w.copiedFrom) continue;
    copies[id] = { ...structuredClone(w), copiedFrom: other.area };
  }
}
if (Object.keys(copies).length) {
  const target = written ?? { area: areaId, model: Object.values(copies)[0].model, spentMicroUsd: 0, updatedAt: null, failures: {}, places: {} };
  Object.assign(target.places, copies);
  writeFileSync(writtenFile, JSON.stringify(target, null, 1) + "\n");
}
console.log(`${areaId}: ${Object.keys(copies).length} cards copied from other areas' files (same OpenStreetMap id)`);
if (args.includes("--share-only")) process.exit(0);

/** Syntax: ray casting over one polygon ring of [lng, lat] points. Connection: the boundary test below. */
function inRing(point, ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i], [xj, yj] = ring[j];
    if (yi > point[1] !== yj > point[1] && point[0] < ((xj - xi) * (point[1] - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}
const boundary = JSON.parse(readFileSync("backend/data/neighborhoods.json", "utf8")).neighborhoods.features.find((f) => f.properties.id === areaId);
if (!boundary) throw new Error(`No boundary for ${areaId} in backend/data/neighborhoods.json`);
const rings = boundary.geometry.type === "Polygon" ? [boundary.geometry.coordinates[0]] : boundary.geometry.coordinates.map((poly) => poly[0]);

/**
 * @summary How useful a place's kind is to someone choosing where to live: 10 (weekly needs) to 2.
 * Syntax: `osmKind` is "shop=<value>" for shops, else the amenity or tourism value.
 * Logic: an editorial order, not data: it only decides who is written first. Nothing about a
 *   place is changed by it. Connection: the greedy pick below.
 */
const SHOP_WEIGHT = { supermarket: 10, greengrocer: 9, grocery: 9, laundry: 9, hardware: 9, doityourself: 9, dry_cleaning: 7, convenience: 7, bakery: 8, deli: 7, butcher: 7, seafood: 7, bicycle: 6, books: 6, hairdresser: 5, department_store: 6, mobile_phone: 5, optician: 5, alcohol: 5, wine: 5, variety_store: 6, second_hand: 5, charity: 5, pet: 5, florist: 4, clothes: 4, shoes: 4, furniture: 5, houseware: 6, electronics: 5, copyshop: 5, stationery: 5 };
function weight(p) {
  if (p.kind === "pharmacy") return 10;
  if (p.kind === "coffee") return 8;
  if (p.kind === "food") return p.osmKind === "restaurant" ? 7.5 : 6.5;
  if (p.kind === "bar") return 5.5;
  if (p.kind === "culture") return 5;
  if (p.kind === "hotel") return 2;
  return SHOP_WEIGHT[String(p.osmKind ?? "").replace("shop=", "")] ?? 3;
}

/* Section: the greedy pick. Syntax: a Map counts picks per 250 m square (and per square and
   kind). Logic: weight, minus 20 when the place is outside the area's own boundary (so those
   come last), minus 0.5 per place already picked in its square and 1 more per place of the same
   kind there. Ties keep the import order (nearest a listed home first). */
const cell = (p) => `${Math.floor((p.lat * 111320) / 250)}:${Math.floor((p.lng * 82300) / 250)}`;
// A place another area's selection already holds is left to that area: its card is copied here
// by a later `--share-only` run, so no place is paid for twice.
const taken = new Set(readdirSync(DIR).filter((f) => f.endsWith(".selection.json") && f !== `${areaId}.selection.json`).flatMap((f) => JSON.parse(readFileSync(`${DIR}/${f}`, "utf8")).ids));
const pool = osm.places.filter((p) => !written?.places[p.id] && !copies[p.id] && !taken.has(p.id)).map((p) => ({ p, base: weight(p) - (rings.some((r) => inRing([p.lng, p.lat], r)) ? 0 : 20) }));
const perCell = new Map(), perCellKind = new Map(), chosen = [];
/* Section: a later, second pick (when money is left). Logic: the ids chosen before stay at the
   head of the saved list, and every place that already has a card counts in its square, so the
   added picks go where few cards are. `--count` is then the number of places to add. */
const selectionFile = `${DIR}/${areaId}.selection.json`;
const before = existsSync(selectionFile) ? JSON.parse(readFileSync(selectionFile, "utf8")).ids : [];
for (const p of osm.places.filter((x) => written?.places[x.id] || copies[x.id])) {
  perCell.set(cell(p), (perCell.get(cell(p)) ?? 0) + 1);
  perCellKind.set(`${cell(p)}:${p.kind}`, (perCellKind.get(`${cell(p)}:${p.kind}`) ?? 0) + 1);
}
while (chosen.length < COUNT && pool.length) {
  let best = 0, bestScore = -Infinity;
  for (let i = 0; i < pool.length; i++) {
    const c = cell(pool[i].p);
    const score = pool[i].base - 0.5 * (perCell.get(c) ?? 0) - (perCellKind.get(`${c}:${pool[i].p.kind}`) ?? 0);
    if (score > bestScore) {
      bestScore = score;
      best = i;
    }
  }
  const { p } = pool.splice(best, 1)[0];
  const c = cell(p);
  perCell.set(c, (perCell.get(c) ?? 0) + 1);
  perCellKind.set(`${c}:${p.kind}`, (perCellKind.get(`${c}:${p.kind}`) ?? 0) + 1);
  chosen.push(p);
}
const ids = [...new Set([...before, ...chosen.map((p) => p.id)])];
writeFileSync(selectionFile, JSON.stringify({ area: areaId, rule: "scripts/select-places.mjs: usefulness of the kind, inside the area's boundary first, spread over 250 m squares", count: ids.length, of: osm.places.length, ids }, null, 1) + "\n");
const kinds = {};
for (const p of chosen) kinds[p.kind] = (kinds[p.kind] ?? 0) + 1;
console.log(`${areaId}: ${chosen.length} of ${osm.places.length} places chosen for writing`, kinds, `squares used: ${perCell.size}`);
