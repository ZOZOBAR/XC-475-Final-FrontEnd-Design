import { createReadStream } from "node:fs";
import { readFile, writeFile, mkdir, rm } from "node:fs/promises";
import { parse } from "csv-parse";
import { recordManifest } from "./lib/manifest.mjs";
import { pointInGeometry, pointInBbox, bboxOfGeometry } from "../backend/geo.mjs";

/**
 * @summary Builds the citywide building index: one record per residential parcel in Boston, plus
 *   the building record matched to every MAPC listing.
 * Syntax: `node --max-old-space-size=6144 scripts/build-building-index.mjs <Parcels_2025.geojson>
 *   <fy2026-assessment.csv> <rentsmart.csv>`. csv-parse streams the CSVs; Maps keyed by parcel id.
 * Logic: 1) FY2026 assessment rows are grouped by GIS_ID (the parcel a tax record sits on), so a
 *   condo building's unit rows roll up to one building; 2) each parcel outline gives a centroid
 *   and neighbourhood; 3) RentSmart reports are counted per parcel by the City's own six types;
 *   4) nearest T stop, park edge, major road and nearby noise reports are measured straight-line;
 *   5) maintenance and quiet scores are ranks among comparable Boston buildings (see below);
 *   6) every MAPC listing is matched to the parcel whose outline CONTAINS its point, else to the
 *   nearest parcel centroid among ALL parcels (not only parcels that have complaints).
 *   Nothing is estimated: a blank source field stays null with a state.
 * Connection: writes public/buildings/<zip>.json + index.json (address lookup, loaded on demand by
 *   src/data/buildingLookup.ts), backend/data/listing-buildings.json (read by
 *   scripts/refresh-listing-evidence.mjs) and backend/data/building-benchmarks.json.
 *   Run after import-context-layers.mjs: `npm run refresh:buildings-index -- <3 paths>`.
 */
const [parcelsPath, assessmentPath, rentsmartPath] = process.argv.slice(2);
if (!rentsmartPath) {
  console.error("usage: node scripts/build-building-index.mjs <parcels.geojson> <assessment.csv> <rentsmart.csv>");
  process.exit(2);
}
const read = async (p) => JSON.parse(await readFile(p, "utf8"));
const [geo, mbta, parksDoc, roadsDoc, noiseDoc, listings] = await Promise.all([
  read("backend/data/neighborhoods.json"),
  read("backend/data/mbta-stations.json"),
  read("backend/data/parks.json"),
  read("backend/data/major-roads.json"),
  read("backend/data/noise-reports.json"),
  read("src/data/listings-snapshot.json"),
]);
const retrievedAt = new Date().toISOString();
const areas = geo.neighborhoods.features;
const areaOf = (pt) => areas.find((f) => pointInBbox(pt, f.bbox) && pointInGeometry(pt, f.geometry))?.properties ?? null;
const num = (v) => {
  const n = Number(String(v ?? "").replace(/[^0-9.]/g, ""));
  return Number.isFinite(n) && n !== 0 ? n : null;
};
const clean = (v) => {
  const s = String(v ?? "").trim();
  return s && s.toUpperCase() !== "NA" && s.toUpperCase() !== "NULL" ? s : null;
};
// Title-case words but leave letters that follow a digit upper-case ("1152B Commonwealth Av").
const title = (s) => s.toLowerCase().replace(/\b[a-z]/g, (c) => c.toUpperCase()).replace(/(\d)([a-z])\b/g, (_, d, c) => d + c.toUpperCase());

/**
 * @summary Metres between two lon/lat points, and from a point to a line segment.
 * Syntax: equirectangular projection around the point (accurate to well under 1% at city scale).
 * Logic: `segDist` projects the point onto the segment and clamps to its ends.
 * Connection: used by every nearest-thing measurement below.
 */
const R = 6371000;
const rad = Math.PI / 180;
function metres(aLon, aLat, bLon, bLat) {
  const x = (bLon - aLon) * rad * Math.cos(((aLat + bLat) / 2) * rad);
  const y = (bLat - aLat) * rad;
  return Math.sqrt(x * x + y * y) * R;
}
function segDist(pLon, pLat, a, b) {
  const k = Math.cos(pLat * rad);
  const ax = (a[0] - pLon) * k, ay = a[1] - pLat, bx = (b[0] - pLon) * k, by = b[1] - pLat;
  const dx = bx - ax, dy = by - ay;
  const t = dx || dy ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / (dx * dx + dy * dy))) : 0;
  const x = ax + t * dx, y = ay + t * dy;
  return Math.sqrt(x * x + y * y) * rad * R;
}
/**
 * @summary A simple spatial grid: items bucketed into ~330 m cells for fast nearest searches.
 * Syntax: Map<"cy,cx", item[]>; `near(lon, lat, rings)` yields items from the surrounding cells.
 * Logic: nearest-neighbour by scanning growing rings; stops once a hit is closer than the ring.
 * Connection: stations, park edges, road segments, noise points and parcel centroids all use it.
 */
const CELL = 0.003;
class Grid {
  constructor() {
    this.cells = new Map();
  }
  add(lon, lat, item) {
    const k = `${Math.round(lat / CELL)},${Math.round(lon / CELL)}`;
    let a = this.cells.get(k);
    if (!a) this.cells.set(k, (a = []));
    a.push(item);
  }
  *near(lon, lat, rings) {
    const cy = Math.round(lat / CELL), cx = Math.round(lon / CELL);
    for (let dy = -rings; dy <= rings; dy++) for (let dx = -rings; dx <= rings; dx++) yield* this.cells.get(`${cy + dy},${cx + dx}`) ?? [];
  }
  nearest(lon, lat, dist, maxRings = 8) {
    let best = null, bestD = Infinity;
    for (let rings = 1; rings <= maxRings; rings++) {
      for (const it of this.near(lon, lat, rings)) {
        const d = dist(it);
        if (d < bestD) (bestD = d), (best = it);
      }
      if (best && bestD <= rings * CELL * 111000 * 0.7) break;
    }
    return best && { item: best, distM: Math.round(bestD) };
  }
}
const stationGrid = new Grid();
for (const s of mbta.stations) stationGrid.add(s.longitude, s.latitude, s);
const parkGrid = new Grid();
for (const p of parksDoc.parks) for (const [x, y] of p.edge) parkGrid.add(x, y, { x, y, name: p.name, acres: p.acres, type: p.type });
const roadGrid = new Grid();
for (const l of roadsDoc.lines)
  for (let i = 0; i < l.line.length - 1; i++) {
    const a = l.line[i], b = l.line[i + 1];
    // Logic: long segments are registered at both ends and the middle so no cell misses them.
    for (const [x, y] of [a, b, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]]) roadGrid.add(x, y, { a, b, name: l.name, cls: l.cls });
  }
const noiseGrid = new Grid();
for (const [x, y] of noiseDoc.points) noiseGrid.add(x, y, [x, y]);
const NOISE_RADIUS_M = 250;

// ---- 1. Assessment → buildings keyed by GIS_ID ------------------------------------------
const RES = new Set(["R1", "R2", "R3", "R4", "A", "RC", "CM", "CD"]);
const SIZE = {
  R1: { label: "Single-family", units: 1 },
  R2: { label: "Two-family", units: 2 },
  R3: { label: "Three-family", units: 3 },
  R4: { label: "Apartments, 4-6 units", range: "4-6" },
  A: { label: "Apartment building, 7+ units", range: "7 or more" },
  RC: { label: "Residential + commercial", range: null },
  CM: { label: "Condominium building" },
};
const pidToGis = new Map();
const byGis = new Map();
let assessRows = 0;
for await (const r of createReadStream(assessmentPath).pipe(parse({ columns: true, bom: true, relax_column_count: true }))) {
  assessRows++;
  const gis = clean(r.GIS_ID) ?? clean(r.PID);
  pidToGis.set(String(r.PID).trim(), gis);
  let b = byGis.get(gis);
  if (!b) byGis.set(gis, (b = { gis, rows: [] }));
  b.rows.push(r);
}
/**
 * @summary Rolls the tax rows on one parcel up to one building record.
 * Syntax: `main` is the condo-main row when present, else the first residential row.
 * Logic: condo unit rows (CD) are counted and their owner-occupancy shared out; a non-condo
 *   building keeps its single owner of record. Unit counts come from RES_UNITS (condo main) or
 *   the land-use class itself (1/2/3-family); 4-6 and 7+ classes keep a RANGE, never a number.
 * Connection: used for both the lookup index rows and the listing-matched building detail.
 */
function rollup(b) {
  const main = b.rows.find((r) => r.LU === "CM") ?? b.rows.find((r) => r.LU !== "CD") ?? b.rows[0];
  const condoUnits = b.rows.filter((r) => r.LU === "CD");
  const isCondo = main.LU === "CM" || (condoUnits.length > 0 && main.LU === "CD");
  const cls = isCondo ? "CM" : main.LU;
  const size = SIZE[cls] ?? { label: main.LU_DESC };
  const units = isCondo ? num(main.RES_UNITS) ?? (condoUnits.length || null) : size.units ?? num(main.RES_UNITS);
  const mode = (xs) => {
    const c = new Map();
    for (const x of xs.map(clean).filter(Boolean)) c.set(x, (c.get(x) || 0) + 1);
    return [...c.entries()].sort((a, b2) => b2[1] - a[1])[0]?.[0] ?? null;
  };
  // Logic: "1152" + alpha "B" → "1152B"; a second number is appended as a range only when it differs.
  const alpha = /^[A-Z]{1,2}$/i.test(clean(main.ST_ALPHA) ?? "") ? clean(main.ST_ALPHA) : ""; // the source sometimes puts stray digits here
  const n1 = (clean(main.ST_NUM) ?? "") + alpha;
  const n2 = clean(main.ST_NUM2);
  const stNum = n1 && n2 && n2 !== clean(main.ST_NUM) ? `${n1}-${n2}` : n1 || n2 || "";
  const address = [stNum, clean(main.ST_NAME)].filter(Boolean).join(" ");
  const occ = condoUnits.filter((r) => r.OWN_OCC === "Y").length;
  const stripCode = (v) => (clean(v) ? clean(v).replace(/^[A-Z0-9]{1,2} - /, "") : null);
  return {
    gis: b.gis,
    address: address ? title(address) : null,
    streetKey: clean(main.ST_NAME)?.toUpperCase().replace(/\s+/g, " ") ?? null,
    stNum: clean(main.ST_NUM),
    stNum2: clean(main.ST_NUM2),
    zip: clean(main.ZIP_CODE)?.slice(0, 5) ?? null,
    cls,
    type: size.label,
    landUseDesc: clean(main.LU_DESC),
    units: units ?? null,
    unitsRange: units ? null : size.range ?? null,
    isCondo,
    condoUnitRecords: condoUnits.length || null,
    owner: isCondo ? null : clean(main.OWNER),
    ownerNote: isCondo ? `Condominium: ${condoUnits.length || "several"} separately owned units` : null,
    ownerOccupied: isCondo ? null : main.OWN_OCC === "Y" ? true : main.OWN_OCC === "N" ? false : null,
    ownerOccupiedUnits: isCondo && condoUnits.length ? occ : null,
    yearBuilt: num(main.YR_BUILT) ?? num(mode(b.rows.map((r) => r.YR_BUILT))),
    yearRemodel: num(main.YR_REMODEL) ?? num(mode(b.rows.map((r) => r.YR_REMODEL))),
    heat: stripCode(mode(b.rows.map((r) => r.HEAT_TYPE))),
    ac: stripCode(mode(b.rows.map((r) => r.AC_TYPE))),
    parking: b.rows.reduce((s, r) => s + (num(r.NUM_PARKING) ?? 0), 0) || null,
    bedrooms: isCondo ? null : num(main.BED_RMS),
    fullBaths: isCondo ? null : num(main.FULL_BTH),
    halfBaths: isCondo ? null : num(main.HLF_BTH),
    condition: stripCode(isCondo ? mode(condoUnits.map((r) => r.OVERALL_COND)) : main.OVERALL_COND),
    livingAreaSqFt: b.rows.reduce((s, r) => s + (num(r.LIVING_AREA) ?? 0), 0) || null,
    assessedValue: b.rows.reduce((s, r) => s + (num(r.TOTAL_VALUE) ?? 0), 0) || null,
    buildingsOnParcel: num(main.NUM_BLDGS),
  };
}
// Logic: `buildings` = residential parcels (the lookup index). `otherParcels` = every other class
//   (exempt, commercial, mixed), kept only so a listing MAPC placed on such a parcel still gets
//   that parcel's real tax record instead of a neighbour's.
const buildings = new Map();
const otherParcels = new Map();
for (const b of byGis.values()) {
  const resRows = b.rows.filter((r) => RES.has(r.LU));
  if (resRows.length) buildings.set(b.gis, rollup({ gis: b.gis, rows: resRows }));
  else otherParcels.set(b.gis, rollup(b));
}
byGis.clear();

// ---- 2. Parcel outlines → centroid, neighbourhood, and a containment grid ----------------
const parcelDoc = JSON.parse(await readFile(parcelsPath, "utf8"));
const polyGrid = new Grid();
const centroidGrid = new Grid();
// Logic: LOC_ID "F_<x>_<y>" is the parcel's State Plane position in feet; bucket by 10 ft.
const locGrid = new Map();
let parcelCount = 0;
for (const f of parcelDoc.features) {
  const id = clean(f.properties?.MAP_PAR_ID);
  if (!id || !f.geometry) continue;
  parcelCount++;
  const [w, s, e, n] = bboxOfGeometry(f.geometry);
  const ring = f.geometry.type === "Polygon" ? f.geometry.coordinates[0] : f.geometry.coordinates.reduce((a, p) => (p[0].length > a.length ? p[0] : a), []);
  const lon = ring.reduce((t, c) => t + c[0], 0) / ring.length;
  const lat = ring.reduce((t, c) => t + c[1], 0) / ring.length;
  const rec = { id, lon, lat, bbox: [w, s, e, n], geometry: f.geometry, loc: null };
  centroidGrid.add(lon, lat, rec);
  const lm = /^F_(\d+)_(\d+)$/.exec(f.properties.LOC_ID ?? "");
  if (lm) {
    rec.loc = [Number(lm[1]), Number(lm[2])];
    const k = `${Math.round(rec.loc[0] / 10)},${Math.round(rec.loc[1] / 10)}`;
    let a = locGrid.get(k);
    if (!a) locGrid.set(k, (a = []));
    a.push(rec);
  }
  // Logic: register the outline in every grid cell its bounding box touches (parcels are small).
  for (let cy = Math.round(s / CELL); cy <= Math.round(n / CELL); cy++)
    for (let cx = Math.round(w / CELL); cx <= Math.round(e / CELL); cx++) {
      const k = `${cy},${cx}`;
      let a = polyGrid.cells.get(k);
      if (!a) polyGrid.cells.set(k, (a = []));
      a.push(rec);
    }
  const b = buildings.get(id);
  if (b && b.lon === undefined) {
    b.lon = Number(lon.toFixed(6));
    b.lat = Number(lat.toFixed(6));
    const a = areaOf([lon, lat]);
    b.area = a?.id ?? null;
    b.areaName = a?.name ?? null;
  }
}

// ---- 3. RentSmart → reports per parcel ----------------------------------------------------
const TYPE_KEY = {
  "Housing Violations": "housingViolations",
  "Building Violations": "buildingViolations",
  "Enforcement Violations": "enforcementViolations",
  "Housing Complaints": "housingComplaints",
  "Sanitation Requests": "sanitationRequests",
  "Civic Maintenance Requests": "civicMaintenanceRequests",
};
const reports = new Map();
let rsRows = 0, rsNewest = "", rsOldest = "9999";
const rsAll = [];
for await (const r of createReadStream(rentsmartPath).pipe(parse({ columns: true, bom: true, relax_column_count: true }))) {
  rsRows++;
  const date = (r.date || "").slice(0, 10);
  if (date > rsNewest) rsNewest = date;
  if (date && date < rsOldest) rsOldest = date;
  const pid = clean(r.parcel);
  if (!pid) continue;
  rsAll.push([pidToGis.get(pid) ?? pid, date, r.violation_type, r.description]);
}
// Logic: the maintenance window is the 5 years up to the newest record (or the file's start).
const fiveYearsAgo = `${Number(rsNewest.slice(0, 4)) - 5}${rsNewest.slice(4)}`;
const windowStart = fiveYearsAgo > rsOldest ? fiveYearsAgo : rsOldest;
for (const [gis, date, type, description] of rsAll) {
  let a = reports.get(gis);
  if (!a) reports.set(gis, (a = { total: 0, byType: {}, violationsInWindow: 0, earliest: null, latest: null, recent: [] }));
  a.total++;
  const key = TYPE_KEY[type] ?? "other";
  a.byType[key] = (a.byType[key] || 0) + 1;
  if (key.endsWith("Violations") && date >= windowStart) a.violationsInWindow++;
  if (date && (!a.earliest || date < a.earliest)) a.earliest = date;
  if (date && (!a.latest || date > a.latest)) a.latest = date;
  a.recent.push([date, type, clean(description)]);
}
rsAll.length = 0;

// ---- 4. Context per building + peer benchmarks -------------------------------------------
/**
 * @summary Straight-line context for one point: T stop, park edge, major road, noise reports.
 * Syntax: returns plain objects; every distance is rounded metres.
 * Logic: nearest of each kind from the grids; noise = count of 311/police noise reports within
 *   NOISE_RADIUS_M in the noise file's window. All are straight-line, so states say not_verified.
 * Connection: used for index rows and for listing-matched buildings.
 */
function contextFor(lon, lat) {
  const t = stationGrid.nearest(lon, lat, (s) => metres(lon, lat, s.longitude, s.latitude), 12);
  const p = parkGrid.nearest(lon, lat, (q) => metres(lon, lat, q.x, q.y), 10);
  const rd = roadGrid.nearest(lon, lat, (q) => segDist(lon, lat, q.a, q.b), 8);
  let noise = 0;
  for (const [x, y] of noiseGrid.near(lon, lat, 1)) if (metres(lon, lat, x, y) <= NOISE_RADIUS_M) noise++;
  return {
    tStop: t ? { name: t.item.name, distM: t.distM } : null,
    park: p ? { name: p.item.name, type: p.item.type, acres: p.item.acres, distM: p.distM } : null,
    majorRoad: rd ? { name: rd.item.name ? title(rd.item.name) : null, class: roadsDoc.classes[rd.item.cls], distM: rd.distM } : null,
    noiseReports: noise,
  };
}
const peerClass = (b) => (b.cls === "CM" ? (b.units && b.units <= 6 ? "condo-small" : "condo-large") : b.cls);
const all = [...buildings.values()].filter((b) => b.lon !== undefined);
for (const b of all) {
  b.ctx = contextFor(b.lon, b.lat);
  b.rs = reports.get(b.gis) ?? null;
  b.viol = b.rs?.violationsInWindow ?? 0;
}
/**
 * @summary Rank helpers: 1–10 score from a value's position among sorted peers.
 * Syntax: binary search (`lowerBound`) over a sorted number array.
 * Logic: score 10 = at or below the lowest peer value; ties share the better score. `invert`
 *   false flips it for "more is better" inputs (distance from a major road).
 * Connection: maintenance (violations vs same-size buildings) and quiet (road distance + noise).
 */
const lowerBound = (s, v) => {
  let lo = 0, hi = s.length;
  while (lo < hi) {
    const m = (lo + hi) >> 1;
    if (s[m] < v) lo = m + 1;
    else hi = m;
  }
  return lo;
};
const upperBound = (s, v) => lowerBound(s, v + 1e-9);
const pctBelow = (s, v) => (s.length > 1 ? lowerBound(s, v) / (s.length - 1) : 0);
const toScore = (p) => Math.max(1, Math.min(10, Math.round((1 - Math.min(1, p)) * 9 + 1)));
const MIN_PEERS = 30;
const peerSets = new Map();
for (const b of all) {
  for (const k of [`${b.area}|${peerClass(b)}`, `*|${peerClass(b)}`]) {
    let a = peerSets.get(k);
    if (!a) peerSets.set(k, (a = []));
    a.push(b.viol);
  }
}
for (const a of peerSets.values()) a.sort((x, y) => x - y);
const roadDists = all.map((b) => b.ctx.majorRoad?.distM).filter((v) => v != null).sort((x, y) => x - y);
const noiseCounts = all.map((b) => b.ctx.noiseReports).sort((x, y) => x - y);
function scoresFor(b) {
  const local = peerSets.get(`${b.area}|${peerClass(b)}`) ?? [];
  const useLocal = b.area && local.length >= MIN_PEERS;
  const peers = useLocal ? local : peerSets.get(`*|${peerClass(b)}`) ?? [];
  const where = useLocal ? b.areaName : "Boston";
  const maintenance =
    peers.length >= MIN_PEERS
      ? {
          score: toScore(pctBelow(peers, b.viol)),
          state: "records_found",
          basis: `${b.viol} violation record${b.viol === 1 ? "" : "s"} since ${windowStart} vs ${peers.length} ${b.type.toLowerCase()} buildings in ${where}`,
          peers: [peers.length, where],
          peerShareWithNone: Number((upperBound(peers, 0) / peers.length).toFixed(2)),
        }
      : { score: null, state: "not_enough_data", have: peers.length, need: MIN_PEERS };
  const p90 = peers.length ? peers[Math.floor(peers.length * 0.9)] : null;
  const flags = [];
  if (peers.length >= MIN_PEERS && b.viol >= 3 && b.viol > p90)
    flags.push({ type: "high_violation_rate", severity: "medium", evidence: `${b.viol} violation records since ${windowStart}; 9 in 10 ${b.type.toLowerCase()} buildings in ${where} have ${p90} or fewer`, source: "RentSmart" });
  const rd = b.ctx.majorRoad?.distM;
  const quiet =
    rd != null
      ? {
          // Logic: mean of two ranks: farther from a major road is quieter; fewer noise reports is quieter.
          score: toScore(((1 - pctBelow(roadDists, rd)) + pctBelow(noiseCounts, b.ctx.noiseReports)) / 2),
          state: "not_verified",
          basis: `${rd} m from the nearest major road and ${b.ctx.noiseReports} noise report${b.ctx.noiseReports === 1 ? "" : "s"} within ${NOISE_RADIUS_M} m, ranked among Boston residential buildings`,
          note: "A proxy from road class and complaints, not a sound measurement.",
        }
      : { score: null, state: "data_unavailable" };
  return { maintenance, quiet, flags };
}
for (const b of all) Object.assign(b, scoresFor(b));

// ---- 5. Write the lookup index, one file per ZIP -----------------------------------------
// rsByType is an array in RS_TYPES order; maintenancePeers is [count, "where"] so the UI can rebuild the basis sentence.
const RS_TYPES = Object.values(TYPE_KEY);
const COLUMNS = ["id", "address", "stNum", "stNum2", "street", "lat", "lon", "area", "type", "units", "unitsRange", "owner", "ownerNote", "ownerOccupied", "ownerOccupiedUnits", "yearBuilt", "yearRemodel", "heat", "ac", "parking", "bedrooms", "condition", "assessedValue", "rsTotal", "rsByType", "rsLatest", "violationsInWindow", "maintenanceScore", "maintenancePeers", "quietScore", "tStopName", "tStopDistM", "parkName", "parkDistM", "roadName", "roadClass", "roadDistM", "noiseReports", "flags"];
const row = (b) => [b.gis, b.address, b.stNum, b.stNum2, b.streetKey, b.lat, b.lon, b.area, b.type, b.units, b.unitsRange, b.owner, b.ownerNote, b.ownerOccupied, b.ownerOccupiedUnits, b.yearBuilt, b.yearRemodel, b.heat, b.ac, b.parking, b.bedrooms, b.condition, b.assessedValue, b.rs?.total ?? 0, b.rs ? RS_TYPES.map((k) => b.rs.byType[k] ?? 0) : null, b.rs?.latest ?? null, b.viol, b.maintenance.score, b.maintenance.peers ?? null, b.quiet.score, b.ctx.tStop?.name ?? null, b.ctx.tStop?.distM ?? null, b.ctx.park?.name ?? null, b.ctx.park?.distM ?? null, b.ctx.majorRoad?.name ?? null, b.ctx.majorRoad?.class ?? null, b.ctx.majorRoad?.distM ?? null, b.ctx.noiseReports, b.flags.map((f) => f.type)];
const outDir = "public/buildings";
await rm(outDir, { recursive: true, force: true });
await mkdir(outDir, { recursive: true });
const byZip = new Map();
for (const b of all) {
  if (!b.zip || !b.address || !b.streetKey) continue;
  let a = byZip.get(b.zip);
  if (!a) byZip.set(b.zip, (a = []));
  a.push(b);
}
const zipMeta = {};
const streets = {};
let indexed = 0;
for (const [zip, list] of [...byZip.entries()].sort()) {
  list.sort((a, b) => a.streetKey.localeCompare(b.streetKey) || (Number(a.stNum) || 0) - (Number(b.stNum) || 0));
  const body = JSON.stringify({ zip, columns: COLUMNS, rows: list.map(row) });
  await writeFile(`${outDir}/${zip}.json`, body);
  zipMeta[zip] = { buildings: list.length, bytes: Buffer.byteLength(body) };
  indexed += list.length;
  for (const b of list) {
    const s = (streets[b.streetKey] ??= []);
    if (!s.includes(zip)) s.push(zip);
  }
}
const indexDoc = {
  schemaVersion: 1,
  builtAt: retrievedAt,
  unit: "one row per residential parcel (condo unit records rolled up to their building)",
  sources: {
    assessment: { label: "City of Boston FY2026 Property Assessment", sourceUrl: "https://data.boston.gov/dataset/property-assessment", license: "Open Data Commons Public Domain Dedication and License (PDDL)" },
    parcels: { label: "City of Boston Parcels 2025 (outlines)", sourceUrl: "https://data.boston.gov/dataset/parcels-2025", license: "Open Data Commons Public Domain Dedication and License (PDDL)" },
    rentsmart: { label: "City of Boston RentSmart", sourceUrl: "https://data.boston.gov/dataset/rentsmart", license: "Open Data Commons Public Domain Dedication and License (PDDL)", period: `${rsOldest} to ${rsNewest}` },
    transit: { label: mbta.source, sourceUrl: mbta.sourceUrl },
    parks: { label: parksDoc.source, sourceUrl: parksDoc.sourceUrl },
    roads: { label: roadsDoc.source, sourceUrl: roadsDoc.sourceUrl },
    noise: { label: "311 + police noise reports", window: noiseDoc.window },
  },
  landUseKept: [...RES],
  maintenanceWindowStart: windowStart,
  noiseRadiusM: NOISE_RADIUS_M,
  caveats: [
    "Owner of record is the tax record's owner, not necessarily who manages the building or is responsible for a problem.",
    "A complaint or violation record is a report, not a repair status; the source has no open/closed field.",
    "Bedrooms, heating and condition are the assessor's building record, not a specific rental unit.",
    "Distances are straight-line from the parcel's centre. Unit counts for 4-6 and 7+ unit classes are a range, not a number.",
    "Quiet is a proxy (road class + complaints), not a sound measurement. Scores are ranks, not verdicts; there is no overall score.",
  ],
  columns: COLUMNS,
  rsByTypeOrder: RS_TYPES,
  counts: { assessmentRows: assessRows, parcels: parcelCount, residentialBuildings: buildings.size, located: all.length, indexed, rentsmartRows: rsRows },
  zips: zipMeta,
  streets,
};
await writeFile(`${outDir}/index.json`, JSON.stringify(indexDoc));

// ---- 6. Match every MAPC listing to a parcel ---------------------------------------------
/**
 * @summary Listing → parcel, using MAPC's own parcel id first and the map point second.
 * Syntax: MAPC `parloc_id` "M_<x>_<y>" is the MassGIS LOC_ID in metres; the City's parcel file
 *   carries the same id in US survey feet ("F_<x>_<y>"), so metres / 0.3048006096 converts it.
 * Logic: three honest outcomes per listing.
 *   "mapc_parcel_and_point": MAPC named a parcel AND the listing's point falls inside that same
 *     City parcel. Two independent sources agree → the strongest match we can make.
 *   "mapc_parcel_only": MAPC named a parcel but the point falls elsewhere; MAPC's parcel is used
 *     and the match stays approximate.
 *   "none": MAPC gave no parcel id. Those pins are coarse (many listings share one pin, often on
 *     public land), so NO building is attached; only pin-based context is kept, as not verified.
 *   The old rule (nearest complaint-bearing parcel within 40 m) is gone: it could attach a
 *   neighbour's complaints to a clean building.
 * Connection: backend/data/listing-buildings.json → scripts/refresh-listing-evidence.mjs.
 */
const FT = 0.3048006096;
function parcelByLoc(parloc) {
  const m = /^M_(\d+)_(\d+)$/.exec(parloc ?? "");
  if (!m) return null;
  const x = Number(m[1]) / FT, y = Number(m[2]) / FT;
  let best = null, bestD = Infinity;
  for (let dx = -1; dx <= 1; dx++)
    for (let dy = -1; dy <= 1; dy++)
      for (const p of locGrid.get(`${Math.round(x / 10) + dx},${Math.round(y / 10) + dy}`) ?? []) {
        const d = Math.hypot(p.loc[0] - x, p.loc[1] - y);
        if (d < bestD) (bestD = d), (best = p);
      }
  return best && bestD <= 6 ? best : null;
}
const matched = {};
const basisCounts = {};
for (const h of listings.homes) {
  const lon = h.listing.longitude, lat = h.listing.latitude;
  let containing = null;
  for (const p of polyGrid.near(lon, lat, 0)) if (pointInBbox([lon, lat], p.bbox) && pointInGeometry([lon, lat], p.geometry)) { containing = p; break; }
  const named = parcelByLoc(h.listing.parlocId);
  const basis = named ? (containing && containing.id === named.id ? "mapc_parcel_and_point" : "mapc_parcel_only") : "none";
  basisCounts[basis] = (basisCounts[basis] || 0) + 1;
  const hit = named;
  const ctx = contextFor(lon, lat);
  const rd = ctx.majorRoad?.distM;
  const quietAtListing = rd != null ? { score: toScore(((1 - pctBelow(roadDists, rd)) + pctBelow(noiseCounts, ctx.noiseReports)) / 2), roadDistM: rd, noiseReports: ctx.noiseReports } : null;
  if (!hit) {
    matched[h.id] = { parcelId: null, matchBasis: basis, mapcParcelId: h.listing.parlocId ?? null, pinSharedBy: null, building: null, reports: null, listingContext: ctx, quietAtListing };
    continue;
  }
  let b = buildings.get(hit.id) ?? otherParcels.get(hit.id) ?? null;
  if (b && b.lon === undefined) {
    // A non-residential parcel was not scored above; give it coordinates and scores now.
    b.lon = Number(hit.lon.toFixed(6));
    b.lat = Number(hit.lat.toFixed(6));
    const a = areaOf([hit.lon, hit.lat]);
    b.area = a?.id ?? null;
    b.areaName = a?.name ?? null;
    b.viol = reports.get(hit.id)?.violationsInWindow ?? 0;
    b.ctx = contextFor(b.lon, b.lat);
    Object.assign(b, scoresFor(b));
  }
  const rs = reports.get(hit.id) ?? null;
  matched[h.id] = {
    parcelId: hit.id,
    matchBasis: basis,
    mapcParcelId: h.listing.parlocId,
    insideParcel: containing?.id === hit.id,
    centroidDistM: Math.round(metres(lon, lat, hit.lon, hit.lat)),
    residentialRecord: buildings.has(hit.id),
    building: b && { ...b, ctx: undefined, rs: undefined },
    reports: rs && { total: rs.total, byType: rs.byType, violationsInWindow: rs.violationsInWindow, earliest: rs.earliest, latest: rs.latest, recent: [...rs.recent].sort((a, c) => (a[0] < c[0] ? 1 : -1)).slice(0, 5).map(([date, type, description]) => ({ date, type, description })) },
    listingContext: ctx,
    quietAtListing,
  };
}
// Logic: how many listings share each pin; a pin shared by many no-parcel listings is a coarse pin.
const pinCount = new Map();
const pinKey = (h) => `${h.listing.longitude.toFixed(6)},${h.listing.latitude.toFixed(6)}`;
for (const h of listings.homes) pinCount.set(pinKey(h), (pinCount.get(pinKey(h)) || 0) + 1);
for (const h of listings.homes) matched[h.id].pinSharedBy = pinCount.get(pinKey(h));
const inside = basisCounts.mapc_parcel_and_point ?? 0;
const residential = Object.values(matched).filter((m) => m.building).length;
await writeFile(
  "backend/data/listing-buildings.json",
  JSON.stringify({ schemaVersion: 1, builtAt: retrievedAt, sources: indexDoc.sources, maintenanceWindowStart: windowStart, noiseRadiusM: NOISE_RADIUS_M, noiseWindow: noiseDoc.window, rentsmartPeriod: `${rsOldest} to ${rsNewest}`, counts: { listings: listings.homes.length, matchBasis: basisCounts, withBuildingRecord: residential }, byListing: matched }) + "\n",
);
await recordManifest("building-index", { label: "NestQ citywide building index (derived: FY2026 Assessment + Parcels 2025 + RentSmart)", sourceUrl: "https://data.boston.gov/dataset/property-assessment", license: "Derived from City of Boston open data (PDDL)", retrievedAt, observedAt: `assessment FY2026; RentSmart ${rsOldest} to ${rsNewest}`, file: `${outDir}/index.json` });
await recordManifest("listing-buildings", { label: "Parcel + building record matched to each MAPC listing (derived)", sourceUrl: "https://data.boston.gov/dataset/parcels-2025", license: "Derived from City of Boston open data (PDDL)", retrievedAt, observedAt: `RentSmart ${rsOldest} to ${rsNewest}`, file: "backend/data/listing-buildings.json" });
const totalBytes = Object.values(zipMeta).reduce((s, z) => s + z.bytes, 0);
console.log(JSON.stringify({ ...indexDoc.counts, zips: Object.keys(zipMeta).length, indexBytes: totalBytes, matchBasis: basisCounts, listingsWithBuildingRecord: residential, windowStart, flagged: all.filter((b) => b.flags.length).length }, null, 1));
