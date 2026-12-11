import { mkdir, writeFile, rename } from "node:fs/promises";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import simplify from "@turf/simplify";
import { pointInGeometry, bboxOfGeometry, validPoint } from "../backend/geo.mjs";
/**
 * @summary Downloads MassGIS "Building Structures (2-D)" footprints for the four pilot planning
 *   areas and writes one GeoJSON per area to backend/data/footprints/ plus a manifest.
 * Syntax: top-level await; `URLSearchParams` builds the ArcGIS query; `resultOffset` paging walks
 *   the service 2,000 features at a time (its maxRecordCount); `simplify()` is @turf/simplify.
 * Logic: 1) read the pilot polygons from backend/data/neighborhoods.json; 2) query the MassGIS
 *   hosted FeatureServer for everything in the union bounding box (preferred source; the state
 *   ArcGIS server mirror is tried second; `--shapefile` forces the MassGIS shapefile + shpjs
 *   fallback); 3) keep a footprint when any vertex or its centroid lies inside a pilot polygon and
 *   tag it with that area; 4) drop footprints under 20 m² and simplify lightly; 5) MassGIS has no
 *   height or storey field, so `height` (metres) is joined from other published sources in this
 *   order: City of Boston Planning "Building Roofprints" `Bld_Height_Ft` (`heightSource`
 *   "boston-roofprints"), else the OSM `height` tag ("osm-height"), else OSM `building:levels` ×
 *   3.2 m ("osm-levels"), else 10 m ("default") so nobody reads an unmeasured block as data;
 *   6) OSM supermarkets, convenience stores and cafes are clipped to each pilot polygon and written
 *   to `{area}-amenities.geojson`. Every network fetch happens before the first file is written, so
 *   a failed run leaves the previous files untouched.
 * Connection: CityMap.tsx imports these files as hashed Vite assets (no API route is needed because
 *   they total ~5 MB); .github/workflows/refresh-footprints.yml runs this for review.
 *   npm run refresh:footprints.
 */
const services = [
  "https://services1.arcgis.com/hGdibHYSPO59RG1h/arcgis/rest/services/Building_Structures/FeatureServer/0",
  "https://arcgisserver.digital.mass.gov/arcgisserver/rest/services/AGOL/BuildingStructures2D/FeatureServer/0",
];
const shapefileLinks =
  "https://arcgisserver.digital.mass.gov/arcgisserver/rest/services/AGOL/DownloadStructuresLinks/FeatureServer/0/query";
const docsUrl = "https://www.mass.gov/info-details/massgis-data-building-structures-2-d";
/**
 * @summary Endpoints and constants for the height and amenity sources.
 * Syntax: plain `const`s; `overpassEndpoints` is tried in order; `userAgent` is a generic client
 *   name (no personal or project details) sent to every non-MassGIS service.
 * Logic: `cityLayer` is the City of Boston Planning Department "Boston Buildings with Roof Breaks"
 *   layer (roof parts with `Bld_Height_Ft`, alias Build_Height_Feet); `cityItem` is its ArcGIS item
 *   record, read at run time so the manifest quotes the publisher's own license and credits.
 *   3.2 m per storey and the 300 m plausibility ceiling come from the task brief.
 * Connection: used by cityHeights(), overpass(), osmHeights() and osmAmenities() below.
 */
const cityLayer = "https://gis.bostonplans.org/hosting/rest/services/Boston_Building_Roofprints/FeatureServer/15";
const cityItem = "https://www.arcgis.com/sharing/rest/content/items/08e73b746cac46efbf12a3ea37ad49cd";
const cityDocsUrl = "https://data.boston.gov/dataset/boston-buildings-with-roof-breaks";
const overpassEndpoints = ["https://overpass-api.de/api/interpreter", "https://overpass.kumi.systems/api/interpreter"];
const userAgent = "footprint-height-import/1.0";
const METRES_PER_FOOT = 0.3048;
const METRES_PER_LEVEL = 3.2;
const MAX_HEIGHT_M = 300;
const DEFAULT_HEIGHT_M = 10;
const outDir = "backend/data/footprints";
const retrievedAt = new Date().toISOString();
const geo = JSON.parse(readFileSync("backend/data/neighborhoods.json", "utf8"));
/**
 * @summary `--only=<area id>[,<area id>]`: add footprints for areas outside the data coverage
 *   list without touching the files that already exist (brief 19 §1, Back Bay).
 * Syntax: `process.argv.find(...)` reads the flag; `only` is the list of ids or null.
 * Logic: Back Bay is offered in the interface but is not in `coverage` (it has no area stats, which
 *   are a separate dataset). Its planning polygon is in neighborhoods.json, so the same sources
 *   and the same steps can produce its footprints honestly. A full run would also rewrite the
 *   four existing files (new retrieval time, new hashes, perhaps changed ids, which the map's
 *   tour and listing joins depend on). So with `--only` the script clips against the coverage
 *   areas FIRST (a building on a border stays in the file it is already in), writes only the
 *   named areas' files, skips the amenity fetch (scripts/import-area-amenities.mjs covers it),
 *   and adds its own dated entry to the manifest instead of replacing the manifest.
 * Connection: `npm run refresh:footprints -- --only=back-bay`; manifest.json `partialRuns`.
 */
const onlyArg = process.argv.find((a) => a.startsWith("--only="));
const only = onlyArg ? onlyArg.slice(7).split(",").map((s) => s.trim()).filter(Boolean) : null;
const covered = geo.neighborhoods.features.filter((f) => geo.coverage.includes(f.properties.id));
const extra = only ? geo.neighborhoods.features.filter((f) => only.includes(f.properties.id) && !geo.coverage.includes(f.properties.id)) : [];
if (only && extra.length !== only.length) throw new Error("--only names an area that is unknown or already in coverage: " + only.join(", "));
// Order matters: the first polygon that holds a footprint wins, so coverage areas keep their border buildings.
const pilots = only ? [...covered, ...extra] : covered;
// Download only around the areas being written.
const wanted = only ? extra : pilots;
const union = wanted.map((f) => f.bbox).reduce(
  ([w, s, e, n], b) => [Math.min(w, b[0]), Math.min(s, b[1]), Math.max(e, b[2]), Math.max(n, b[3])],
  [180, 90, -180, -90],
);
async function fetchJson(url, init) {
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const r = await fetch(url, { ...init, signal: AbortSignal.timeout(120000) });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      const j = await r.json();
      if (j.error) throw new Error(j.error.message || "Service error");
      return j;
    } catch (e) {
      if (attempt === 2) throw e;
    }
  }
}
/**
 * @summary Pages through one ArcGIS FeatureServer layer inside the union bbox.
 * Syntax: loop until a page returns fewer rows than requested and `exceededTransferLimit` is false.
 * Logic: `returnCountOnly` first so a truncated download is detected, not silently published.
 * Connection: used for the preferred service and its mirror.
 */
async function fromService(base) {
  const params = {
    where: "1=1",
    geometry: union.join(","),
    geometryType: "esriGeometryEnvelope",
    inSR: "4326",
    spatialRel: "esriSpatialRelIntersects",
    outFields: "STRUCT_ID,AREA_SQ_FT,SOURCEDATE,SOURCETYPE",
    outSR: "4326",
    f: "geojson",
  };
  const count = (await fetchJson(base + "/query?" + new URLSearchParams({ ...params, f: "json", returnCountOnly: "true" }))).count;
  // The layer's own last-edit timestamp is the closest thing to a publication date for the dataset.
  const layerMeta = await fetchJson(base + "?f=json").catch(() => ({}));
  const lastEdit = layerMeta.editingInfo?.lastEditDate ?? layerMeta.editingInfo?.dataLastEditDate ?? null;
  const features = [];
  for (let offset = 0; ; offset += 2000) {
    const page = await fetchJson(
      base + "/query?" + new URLSearchParams({ ...params, resultOffset: String(offset), resultRecordCount: "2000" }),
    );
    features.push(...(page.features ?? []));
    if (!page.features?.length || (!page.properties?.exceededTransferLimit && page.features.length < 2000)) break;
  }
  if (features.length !== count) throw new Error(`Downloaded ${features.length} of ${count} features`);
  return {
    features,
    sourceUrl: base,
    method: "ArcGIS FeatureServer query, 2,000-row pages inside the pilot bounding box",
    sourceLastEdited: lastEdit ? new Date(lastEdit).toISOString() : null,
  };
}
/**
 * @summary Fallback: MassGIS per-town shapefile for Boston parsed with shpjs.
 * Syntax: dynamic `import("shpjs")` so the dependency only loads when needed.
 * Logic: the DownloadStructuresLinks service names the Boston zip; shpjs reads the .prj and returns
 *   WGS84 GeoJSON. Field names differ in case from the service, so they are normalised below.
 * Connection: only used with `--shapefile` or when both services fail.
 */
async function fromShapefile() {
  const { default: shp } = await import("shpjs");
  const links = await fetchJson(
    shapefileLinks + "?" + new URLSearchParams({ where: "TOWN='BOSTON'", outFields: "SHP_LINK", returnGeometry: "false", f: "json" }),
  );
  const zipUrl = links.features?.[0]?.attributes?.SHP_LINK;
  if (!zipUrl) throw new Error("Boston shapefile link not found");
  const r = await fetch(zipUrl, { signal: AbortSignal.timeout(300000) });
  if (!r.ok) throw new Error(`Shapefile HTTP ${r.status}`);
  const parsed = await shp(await r.arrayBuffer());
  const collection = Array.isArray(parsed) ? parsed[0] : parsed;
  for (const f of collection.features) {
    const p = f.properties;
    f.properties = { STRUCT_ID: p.STRUCT_ID ?? p.struct_id, AREA_SQ_FT: p.AREA_SQ_FT ?? p.area_sq_ft, SOURCEDATE: p.SOURCEDATE ?? p.sourcedate, SOURCETYPE: p.SOURCETYPE ?? p.sourcetype };
  }
  return { features: collection.features, sourceUrl: zipUrl, method: "MassGIS Boston structures shapefile parsed with shpjs", sourceLastEdited: r.headers.get("last-modified") ? new Date(r.headers.get("last-modified")).toISOString() : null };
}
let result;
if (process.argv.includes("--shapefile")) result = await fromShapefile();
else {
  const errors = [];
  for (const base of services) {
    try {
      result = await fromService(base);
      break;
    } catch (e) {
      errors.push(base + ": " + e.message);
    }
  }
  if (!result) {
    console.warn("Feature services failed, using shapefile fallback:\n" + errors.join("\n"));
    result = await fromShapefile();
  }
}
/**
 * @summary Clip to pilot areas, tag, filter, simplify and round.
 * Syntax: `flat(depth)` collects polygon vertices; `toFixed(6)` keeps ~11 cm precision and halves
 *   the file size.
 * Logic: a footprint belongs to the first pilot polygon containing any of its vertices or its
 *   bbox centre; multi-area straddlers are tagged once. Footprints under 20 m² (215 sq ft) are
 *   noise at this zoom and are dropped.
 * Connection: `area` is the key CityMap uses to pick the current layer.
 */
const perArea = Object.fromEntries(wanted.map((f) => [f.properties.id, []]));
let dropped = 0,
  outside = 0;
for (const f of result.features) {
  if (!f.geometry || !["Polygon", "MultiPolygon"].includes(f.geometry.type)) continue;
  const sqft = Number(f.properties.AREA_SQ_FT);
  if (Number.isFinite(sqft) && sqft < 215.3) {
    dropped++;
    continue;
  }
  const vertices = f.geometry.type === "Polygon" ? f.geometry.coordinates.flat() : f.geometry.coordinates.flat(2);
  if (!vertices.every(validPoint)) continue;
  const [w, s, e, n] = bboxOfGeometry(f.geometry);
  const probes = [[(w + e) / 2, (s + n) / 2], ...vertices];
  const area = pilots.find((p) => probes.some((pt) => pointInGeometry(pt, p.geometry)));
  if (!area) {
    outside++;
    continue;
  }
  const simplified = simplify(f, { tolerance: 0.000005, highQuality: false, mutate: true });
  const round = (ring) => ring.map(([x, y]) => [Number(x.toFixed(6)), Number(y.toFixed(6))]);
  simplified.geometry.coordinates =
    simplified.geometry.type === "Polygon"
      ? simplified.geometry.coordinates.map(round)
      : simplified.geometry.coordinates.map((poly) => poly.map(round));
  if (only && !only.includes(area.properties.id)) continue; // belongs to an existing file: left alone
  perArea[area.properties.id].push({
    type: "Feature",
    id: f.properties.STRUCT_ID,
    geometry: simplified.geometry,
    properties: {
      id: f.properties.STRUCT_ID,
      area: area.properties.id,
      sqft: Number.isFinite(sqft) ? Math.round(sqft) : null,
      sourceDate: f.properties.SOURCEDATE ?? null,
      // MassGIS publishes 2-D roofprints only: no height or storey field exists. Every block starts
      // at the brief's 10 m default, labelled as a default; joinHeights() below replaces it where a
      // published height exists.
      height: DEFAULT_HEIGHT_M,
      heightSource: "default",
    },
  });
}
for (const [id, features] of Object.entries(perArea)) if (!features.length) throw new Error("No footprints for " + id);
/**
 * @summary Small spatial helpers shared by the height joins.
 * Syntax: `gridOf` returns a Map keyed "col,row" of 0.002° cells (~200 m); `near` reads one cell;
 *   `outerArea` is the shoelace formula over outer rings (degrees², only used to rank sizes);
 *   `usableHeight` returns a number or null.
 * Logic: the grid keeps the joins near-linear (20,000 roof parts × 11,500 footprints otherwise).
 *   `usableHeight` rounds to 0.1 m and rejects ≤ 0 or > 300 m instead of clamping; callers count
 *   the rejects for the manifest.
 * Connection: used by joinHeights(), cityHeights() and osmHeights().
 */
const CELL = 0.002;
function gridOf(items, geometryOf) {
  const grid = new Map();
  for (const item of items) {
    const [w, s, e, n] = bboxOfGeometry(geometryOf(item));
    for (let x = Math.floor(w / CELL); x <= Math.floor(e / CELL); x++)
      for (let y = Math.floor(s / CELL); y <= Math.floor(n / CELL); y++) {
        const key = x + "," + y;
        if (!grid.has(key)) grid.set(key, []);
        grid.get(key).push(item);
      }
  }
  return grid;
}
function near(grid, [x, y]) {
  return grid.get(Math.floor(x / CELL) + "," + Math.floor(y / CELL)) ?? [];
}
function outerArea(geometry) {
  const rings = geometry.type === "Polygon" ? [geometry.coordinates[0]] : geometry.coordinates.map((poly) => poly[0]);
  let total = 0;
  for (const ring of rings) {
    let twice = 0;
    const [ox, oy] = ring[0]; // relative to the first vertex so small buildings keep their precision
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) twice += (ring[j][0] - ox) * (ring[i][1] - oy) - (ring[i][0] - ox) * (ring[j][1] - oy);
    total += Math.abs(twice) / 2;
  }
  return total;
}
/**
 * @summary A point that is guaranteed to lie inside a polygon (not in a courtyard hole).
 * Syntax: first the area centroid of the outer rings (shoelace formula, with every coordinate taken
 *   relative to the first vertex); if that misses, a horizontal scanline at the bbox's middle
 *   latitude collects every ring crossing, sorts them, and pairs them up (inside spans run from an
 *   odd crossing to the next even one); the midpoint of the widest span is returned.
 * Logic: the centroid is computed here rather than with geo.mjs `centroidOfGeometry` because that
 *   one multiplies raw degrees (-71 × 42), which loses all precision on a 10 m building and returns
 *   points tens of metres away; subtracting the first vertex keeps the arithmetic exact enough.
 *   The area centroid of an L-shaped block, or of a building wrapped around a courtyard, falls
 *   outside the shape, and a centroid-in-polygon join then silently misses it. The scanline point is
 *   always interior. Nothing about the height is estimated here; this only picks where to test.
 * Connection: used for both the source polygons and the footprints in joinHeights(); without it
 *   large courtyard buildings stay "default" even though a published height exists.
 */
function insidePoint(geometry) {
  const outers = geometry.type === "Polygon" ? [geometry.coordinates[0]] : geometry.coordinates.map((poly) => poly[0]);
  const [ox, oy] = outers[0][0];
  let area = 0,
    cx = 0,
    cy = 0;
  for (const ring of outers)
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const xi = ring[i][0] - ox,
        yi = ring[i][1] - oy,
        xj = ring[j][0] - ox,
        yj = ring[j][1] - oy;
      const cross = xj * yi - xi * yj;
      area += cross;
      cx += (xj + xi) * cross;
      cy += (yj + yi) * cross;
    }
  const [w, s, e, n] = bboxOfGeometry(geometry);
  const centre = area ? [ox + cx / (3 * area), oy + cy / (3 * area)] : [(w + e) / 2, (s + n) / 2];
  if (pointInGeometry(centre, geometry)) return centre;
  const y = (s + n) / 2 + 1e-9; // nudged so the line does not run exactly through a rounded vertex
  const rings = geometry.type === "Polygon" ? geometry.coordinates : geometry.coordinates.flat();
  const xs = [];
  for (const ring of rings)
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const [xi, yi] = ring[i],
        [xj, yj] = ring[j];
      if (yi > y !== yj > y) xs.push(xi + ((y - yi) * (xj - xi)) / (yj - yi));
    }
  xs.sort((a, b) => a - b);
  let best = centre,
    width = 0;
  for (let k = 0; k + 1 < xs.length; k += 2)
    if (xs[k + 1] - xs[k] > width) {
      width = xs[k + 1] - xs[k];
      best = [(xs[k] + xs[k + 1]) / 2, y];
    }
  return best;
}
function usableHeight(metres) {
  const rounded = Math.round(metres * 10) / 10;
  return Number.isFinite(rounded) && rounded > 0 && rounded <= MAX_HEIGHT_M ? rounded : null;
}
function validPolygon(geometry) {
  if (!geometry || !["Polygon", "MultiPolygon"].includes(geometry.type)) return false;
  const points = geometry.type === "Polygon" ? geometry.coordinates.flat() : geometry.coordinates.flat(2);
  return points.length >= 4 && points.every(validPoint);
}
/**
 * @summary Gives each still-"default" footprint the height of the matching source polygon.
 * Syntax: `candidates` are `{ geometry, centroid, size, height, source }`; a `Map` keyed by the
 *   footprint object remembers its best candidate; `>` (not `>=`) keeps the first of equal sizes so
 *   the result does not depend on anything but the sorted input order.
 * Logic: "centroid" below means insidePoint(): the centroid, or an interior point when the centroid
 *   falls outside the shape. 1) for every candidate, find the footprint that contains the candidate's centroid; a
 *   footprint covered by several candidates (roof parts, or row houses the other source splits)
 *   takes the largest one, which stands in for "largest overlap" without a polygon-clipping
 *   library; 2) a footprint with no such candidate takes the largest candidate that contains the
 *   footprint's own centroid; 3) otherwise it is left alone. Heights are copied, never averaged or
 *   interpolated.
 * Connection: called once with City of Boston roof parts, then with OSM buildings, so the source
 *   priority is the call order. Returns the match counts recorded in manifest.json.
 */
function joinHeights(features, candidates) {
  const todo = features.filter((f) => f.properties.heightSource === "default");
  const footprintGrid = gridOf(todo, (f) => f.geometry);
  const best = new Map();
  for (const c of candidates)
    for (const f of near(footprintGrid, c.centroid)) {
      if (!pointInGeometry(c.centroid, f.geometry)) continue;
      const current = best.get(f);
      if (!current || c.size > current.size) best.set(f, c);
    }
  const candidateGrid = gridOf(candidates, (c) => c.geometry);
  const matched = { sourceCentroidInFootprint: 0, footprintCentroidInSource: 0, unmatched: 0 };
  for (const f of todo) {
    let c = best.get(f);
    if (c) matched.sourceCentroidInFootprint++;
    else {
      const centre = insidePoint(f.geometry);
      for (const k of near(candidateGrid, centre))
        if (pointInGeometry(centre, k.geometry) && (!c || k.size > c.size)) c = k;
      if (c) matched.footprintCentroidInSource++;
    }
    if (!c) {
      matched.unmatched++;
      continue;
    }
    f.properties.height = c.height;
    f.properties.heightSource = c.source;
  }
  return matched;
}
/**
 * @summary Downloads City of Boston roof parts with a published building height for the pilot bbox.
 * Syntax: same ArcGIS paging as fromService(), plus `orderByFields` so pages are stable and
 *   `outStatistics` to read the layer's newest edit date; `geometryPrecision: 6` trims the payload.
 * Logic: `Bld_Height_Ft` (alias Build_Height_Feet; in the sampled rows it equals Roof_Elev_Ft −
 *   Gnd_Elev_Ft) is converted feet → metres. Parts with no value or an implausible one are counted
 *   and skipped. The publisher describes the heights as coming from 2011 photogrammetry, 3-D models,
 *   Nearmap elevation data and LiDAR, with no per-feature method field, so they are labelled
 *   "boston-roofprints", not "lidar". License and credits are read from the ArcGIS item record.
 * Connection: first (preferred) input to joinHeights(); its `meta` becomes
 *   manifest.sources.bostonRoofprints. If this throws, the run continues with OSM and the error is
 *   recorded in the manifest.
 */
async function cityHeights() {
  const init = { headers: { "User-Agent": userAgent } };
  const params = {
    where: "1=1",
    geometry: union.join(","),
    geometryType: "esriGeometryEnvelope",
    inSR: "4326",
    spatialRel: "esriSpatialRelIntersects",
    outFields: "OBJECTID,BLD_PART_ID,Bld_Height_Ft",
    orderByFields: "OBJECTID",
    outSR: "4326",
    geometryPrecision: "6",
    f: "geojson",
  };
  const count = (await fetchJson(cityLayer + "/query?" + new URLSearchParams({ ...params, f: "json", returnCountOnly: "true" }), init)).count;
  const parts = [];
  for (let offset = 0; ; offset += 2000) {
    const page = await fetchJson(cityLayer + "/query?" + new URLSearchParams({ ...params, resultOffset: String(offset), resultRecordCount: "2000" }), init);
    parts.push(...(page.features ?? []));
    if (!page.features?.length || (!page.properties?.exceededTransferLimit && page.features.length < 2000)) break;
  }
  if (parts.length !== count) throw new Error(`Downloaded ${parts.length} of ${count} roof parts`);
  const stats = await fetchJson(
    cityLayer + "/query?" + new URLSearchParams({ where: "1=1", outStatistics: JSON.stringify([{ statisticType: "max", onStatisticField: "last_edited_date", outStatisticFieldName: "lastEdit" }]), f: "json" }),
    init,
  ).catch(() => ({}));
  const lastEdit = stats.features?.[0]?.attributes?.lastEdit ?? null;
  const item = await fetchJson(cityItem + "?f=json", init).catch(() => ({}));
  const strip = (html) => (html ? html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim() : null);
  const discarded = { noGeometry: 0, noHeight: 0, implausible: 0 };
  const candidates = [];
  for (const p of parts) {
    if (!validPolygon(p.geometry)) discarded.noGeometry++;
    else if (p.properties.Bld_Height_Ft === null || p.properties.Bld_Height_Ft === undefined) discarded.noHeight++;
    else {
      const height = usableHeight(Number(p.properties.Bld_Height_Ft) * METRES_PER_FOOT);
      if (height === null) discarded.implausible++;
      else candidates.push({ geometry: p.geometry, centroid: insidePoint(p.geometry), size: outerArea(p.geometry), height, source: "boston-roofprints" });
    }
  }
  return {
    candidates,
    meta: {
      status: "ok",
      source: "City of Boston Planning Department: Boston Buildings with Roof Breaks (Building Roofprints layer)",
      sourceUrl: cityLayer,
      itemUrl: cityItem,
      docsUrl: cityDocsUrl,
      field: "Bld_Height_Ft (alias Build_Height_Feet), feet converted to metres (× 0.3048), rounded to 0.1 m",
      license: strip(item.licenseInfo) || "not specified",
      attribution: strip(item.accessInformation),
      publisherDescription: strip(item.description),
      retrievedAt,
      sourceLastEdited: lastEdit ? new Date(lastEdit).toISOString() : null,
      itemModified: item.modified ? new Date(item.modified).toISOString() : null,
      observedAt: null,
      observedAtNote: "The layer publishes no per-feature survey date. See publisherDescription for the publisher's own statement of data sources and years.",
      heightSource: "boston-roofprints",
      downloadedParts: parts.length,
      usableParts: candidates.length,
      discarded,
    },
  };
}
/**
 * @summary Runs one Overpass QL query, politely.
 * Syntax: POST with a form-encoded `data=` body; `setTimeout` wrapped in a Promise is the backoff
 *   sleep; the outer loop walks attempts, the inner loop walks the two public endpoints.
 * Logic: up to four rounds over both endpoints with 10 s, 30 s and 60 s waits (the public servers
 *   answer 502/504 or hang when busy). Overpass answers 200 with a `remark` when a query times out
 *   server-side, so that is treated as a failure too. The error lists every URL and status tried so
 *   a blocked network is reported exactly.
 * Connection: used once by osmData(); `osm3s.timestamp_osm_base` in the reply is the OSM data
 *   timestamp recorded as the observation time in the manifest.
 */
async function overpass(query) {
  const errors = [];
  for (let attempt = 0; attempt < 4; attempt++) {
    if (attempt) await new Promise((resolve) => setTimeout(resolve, [10000, 30000, 60000][attempt - 1]));
    for (const endpoint of overpassEndpoints) {
      try {
        const r = await fetch(endpoint, {
          method: "POST",
          headers: { "User-Agent": userAgent, "Content-Type": "application/x-www-form-urlencoded" },
          body: new URLSearchParams({ data: query }),
          signal: AbortSignal.timeout(150000),
        });
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        const j = await r.json();
        if (j.remark) throw new Error(j.remark);
        return { ...j, endpoint };
      } catch (e) {
        errors.push(`${endpoint}: ${e.message}`);
      }
    }
  }
  throw new Error("Overpass failed: " + errors.join("; "));
}
// Overpass bounding boxes are south,west,north,east; `union` is west,south,east,north.
const overpassBox = [union[1], union[0], union[3], union[2]].join(",");
/**
 * @summary One shared Overpass request for both the tagged buildings and the amenities.
 * Syntax: `->.b` / `->.a` name two result sets; `.b out tags geom` prints buildings with inline
 *   coordinates and `.a out tags center` prints amenities with a centre point. `??=` stores the
 *   Promise the first time, so the second caller awaits the same request (or the same failure).
 * Logic: one request instead of two halves the load on the public servers and the chance of a
 *   half-finished run. Callers tell the two outputs apart by shape: building ways carry `geometry`
 *   (relations carry `members`), amenity ways carry `center`, and nodes are always amenities.
 * Connection: awaited by osmHeights() and osmAmenities().
 */
let osmReply;
function osmData() {
  const inBox = (filters) => filters.map((f) => `${f}(${overpassBox});`).join("");
  const buildings = ['way["building"]["height"]', 'way["building"]["building:levels"]', 'relation["building"]["height"]', 'relation["building"]["building:levels"]'];
  const places = ['node["shop"~"^(supermarket|convenience)$"]', 'way["shop"~"^(supermarket|convenience)$"]', 'node["amenity"="cafe"]', 'way["amenity"="cafe"]'];
  osmReply ??= overpass(`[out:json][timeout:120];(${inBox(buildings)})->.b;.b out tags geom;(${inBox(places)})->.a;.a out tags center;`);
  return osmReply;
}
/**
 * @summary Reads an OSM `height` tag as metres, or null when it is not a plain length.
 * Syntax: the regular expression accepts "12", "12.5", "12 m", "40 ft" and "40'"; anything else
 *   (ranges, text, feet-and-inches) returns null.
 * Logic: the OSM wiki default unit for `height` is metres; feet are converted. Unparseable values
 *   are counted, not guessed.
 * Connection: used by osmHeights().
 */
function parseOsmHeight(value) {
  const m = /^\s*(\d+(?:\.\d+)?)\s*(m|ft|')?\s*$/i.exec(String(value));
  if (!m) return null;
  return m[2] && m[2].toLowerCase() !== "m" ? Number(m[1]) * METRES_PER_FOOT : Number(m[1]);
}
/**
 * @summary Fetches OSM buildings in the pilot bbox that carry `height` or `building:levels`.
 * Syntax: reads the `out tags geom` half of osmData(): each way has its coordinates (and each
 *   relation its members' coordinates) inline.
 * Logic: a way is one polygon; a multipolygon relation contributes each closed outer member as a
 *   polygon. The `height` tag wins when it parses ("osm-height"); otherwise `building:levels` ×
 *   3.2 m ("osm-levels"). Unparseable or implausible values are counted and skipped. Elements are
 *   sorted by type and id so the output does not depend on Overpass's ordering.
 * Connection: second input to joinHeights(), only reaching footprints the City of Boston layer did
 *   not cover; its `meta` becomes manifest.sources.osmBuildings.
 */
async function osmHeights() {
  const reply = await osmData();
  const elements = reply.elements.filter((el) => el.geometry || el.members).sort((a, b) => (a.type < b.type ? -1 : a.type > b.type ? 1 : a.id - b.id));
  const discarded = { noGeometry: 0, unparseable: 0, implausible: 0 };
  const candidates = [];
  for (const el of elements) {
    const lines = el.type === "way" ? [el.geometry] : (el.members ?? []).filter((m) => m.type === "way" && m.role === "outer").map((m) => m.geometry);
    const rings = lines
      .filter((line) => line?.length >= 4)
      .map((line) => line.map((pt) => [pt.lon, pt.lat]))
      .filter((ring) => ring[0][0] === ring.at(-1)[0] && ring[0][1] === ring.at(-1)[1] && ring.every(validPoint));
    if (!rings.length) {
      discarded.noGeometry++;
      continue;
    }
    const tagged = el.tags?.height !== undefined ? parseOsmHeight(el.tags.height) : null;
    const levels = Number(el.tags?.["building:levels"]);
    let metres, source;
    if (tagged !== null) [metres, source] = [tagged, "osm-height"];
    else if (el.tags?.["building:levels"] !== undefined && Number.isFinite(levels)) [metres, source] = [levels * METRES_PER_LEVEL, "osm-levels"];
    else {
      discarded.unparseable++;
      continue;
    }
    const height = usableHeight(metres);
    if (height === null) {
      discarded.implausible++;
      continue;
    }
    for (const ring of rings) {
      const geometry = { type: "Polygon", coordinates: [ring] };
      candidates.push({ geometry, centroid: insidePoint(geometry), size: outerArea(geometry), height, source });
    }
  }
  return {
    candidates,
    meta: {
      status: "ok",
      source: "OpenStreetMap buildings via the Overpass API",
      sourceUrl: reply.endpoint,
      query: "way/relation[building] with a height or building:levels tag inside the pilot bounding box",
      rule: "height tag (metres, or feet converted) when it parses, else building:levels × 3.2 m; rounded to 0.1 m",
      license: "Open Data Commons Open Database License (ODbL) 1.0",
      licenseUrl: "https://opendatacommons.org/licenses/odbl/1-0/",
      attribution: "© OpenStreetMap contributors",
      retrievedAt,
      observedAt: reply.osm3s?.timestamp_osm_base ?? null,
      observedAtNote: "OSM database timestamp reported by Overpass; individual tags may be older.",
      downloadedElements: elements.length,
      usablePolygons: candidates.length,
      discarded,
    },
  };
}
/**
 * @summary Fetches OSM supermarkets, convenience stores and cafes and clips them to the pilot areas.
 * Syntax: reads the `out tags center` half of osmData(): nodes have their own lat/lon and ways a
 *   computed `center`; the query's regex filter `shop~"^(supermarket|convenience)$"` matches
 *   exactly those two values.
 * Logic: each element becomes a Point tagged with the first pilot
 *   polygon that contains it (same rule as footprints) and is dropped when outside all four.
 *   `kind` is the shop value when present, otherwise "cafe". `name` is the published OSM name or
 *   null; no other tags are kept. Sorted by type and id for stable files.
 * Connection: written to backend/data/footprints/{area}-amenities.geojson; CityMap.tsx globs that
 *   folder, so the `-amenities` suffix is what separates these from the footprint files.
 */
async function osmAmenities() {
  const reply = await osmData();
  const elements = reply.elements.filter((el) => el.type === "node" || el.center).sort((a, b) => (a.type < b.type ? -1 : a.type > b.type ? 1 : a.id - b.id));
  const byArea = Object.fromEntries(pilots.map((f) => [f.properties.id, []]));
  let outsidePilot = 0;
  for (const el of elements) {
    const point = el.type === "node" ? [el.lon, el.lat] : [el.center?.lon, el.center?.lat];
    const area = pilots.find((p) => pointInGeometry(point, p.geometry));
    if (!area) {
      outsidePilot++;
      continue;
    }
    const kind = ["supermarket", "convenience"].includes(el.tags?.shop) ? el.tags.shop : "cafe";
    byArea[area.properties.id].push({
      type: "Feature",
      id: `${el.type}/${el.id}`,
      geometry: { type: "Point", coordinates: point },
      properties: { id: `${el.type}/${el.id}`, kind, name: el.tags?.name ?? null, area: area.properties.id },
    });
  }
  return {
    byArea,
    meta: {
      source: "OpenStreetMap points of interest via the Overpass API",
      sourceUrl: reply.endpoint,
      query: "node/way with shop=supermarket|convenience or amenity=cafe inside the pilot bounding box (way centre used)",
      license: "Open Data Commons Open Database License (ODbL) 1.0",
      licenseUrl: "https://opendatacommons.org/licenses/odbl/1-0/",
      attribution: "© OpenStreetMap contributors",
      retrievedAt,
      observedAt: reply.osm3s?.timestamp_osm_base ?? null,
      observedAtNote: "OSM database timestamp reported by Overpass; individual elements may be older.",
      downloadedElements: elements.length,
      outsidePilot,
    },
  };
}
/**
 * @summary Runs the height sources in priority order, then the amenity fetch, before any write.
 * Syntax: `try/catch` per height source; `.sort()` on a copied array for the median.
 * Logic: a height source that cannot be reached is recorded as `status: "failed"` with the exact
 *   error and the next source is tried, so the affected footprints stay "default" rather than
 *   invented. Amenities have no fallback, so that failure stops the run before files change.
 *   `heightStats` counts and percentages per `heightSource`, overall and per area, plus
 *   min/median/max over the non-default heights only (the 10 m default is not a measurement).
 * Connection: `sources` and `heightStats` go into manifest.json; the map footer reads the
 *   percentages to say how much of the skyline is measured.
 */
const allFootprints = Object.values(perArea).flat();
const sources = {};
for (const [key, load] of [["bostonRoofprints", cityHeights], ["osmBuildings", osmHeights]]) {
  try {
    const { candidates, meta } = await load();
    sources[key] = { ...meta, join: joinHeights(allFootprints, candidates) };
  } catch (e) {
    console.warn(`Height source ${key} failed: ${e.message}`);
    sources[key] = { status: "failed", error: e.message, retrievedAt };
  }
}
const amenities = only ? { byArea: {}, meta: {} } : await osmAmenities();
const heightLabels = ["boston-roofprints", "osm-height", "osm-levels", "default"];
function heightStatsOf(features) {
  const bySource = {};
  for (const label of heightLabels) {
    const count = features.filter((f) => f.properties.heightSource === label).length;
    bySource[label] = { count, percent: Number(((100 * count) / features.length).toFixed(1)) };
  }
  const measured = features.filter((f) => f.properties.heightSource !== "default").map((f) => f.properties.height).sort((a, b) => a - b);
  const mid = measured.length >> 1;
  return {
    features: features.length,
    bySource,
    measuredHeightM: measured.length
      ? { min: measured[0], median: measured.length % 2 ? measured[mid] : Math.round((measured[mid - 1] + measured[mid]) * 5) / 10, max: measured.at(-1) }
      : { min: null, median: null, max: null },
  };
}
const heightStats = { overall: heightStatsOf(allFootprints), perArea: Object.fromEntries(Object.entries(perArea).map(([id, features]) => [id, heightStatsOf(features)])) };
const dateValues = Object.values(perArea)
  .flat()
  .map((f) => f.properties.sourceDate)
  .filter((d) => Number.isInteger(d) && d > 0);
const sourceDates = {
  earliest: dateValues.length ? Math.min(...dateValues) : null,
  latest: dateValues.length ? Math.max(...dateValues) : null,
  withDate: dateValues.length,
  withoutDate: Object.values(perArea).flat().length - dateValues.length,
  format: "YYYYMMDD from the MassGIS SOURCEDATE field",
};
await mkdir(outDir, { recursive: true });
const files = {};
for (const [id, features] of Object.entries(perArea)) {
  if (only && !only.includes(id)) continue;
  const body = JSON.stringify({ type: "FeatureCollection", area: id, features });
  await writeFile(`${outDir}/${id}.geojson.tmp`, body);
  await rename(`${outDir}/${id}.geojson.tmp`, `${outDir}/${id}.geojson`);
  files[id] = { file: `${outDir}/${id}.geojson`, features: features.length, bytes: Buffer.byteLength(body), sha256: createHash("sha256").update(body).digest("hex") };
}
/**
 * @summary Writes one amenities GeoJSON per pilot area (an empty collection is a valid result).
 * Syntax: same write-to-.tmp-then-rename as the footprint files, so a reader never sees half a file.
 * Logic: records feature count, bytes, sha256 and a per-kind count for the manifest.
 * Connection: file names are `{area}-amenities.geojson`; CityMap.tsx must treat that suffix as an
 *   amenities layer, not as another area id.
 */
const amenityFiles = {};
for (const [id, features] of Object.entries(amenities.byArea)) {
  const body = JSON.stringify({ type: "FeatureCollection", area: id, features });
  await writeFile(`${outDir}/${id}-amenities.geojson.tmp`, body);
  await rename(`${outDir}/${id}-amenities.geojson.tmp`, `${outDir}/${id}-amenities.geojson`);
  const byKind = Object.fromEntries(["supermarket", "convenience", "cafe"].map((kind) => [kind, features.filter((f) => f.properties.kind === kind).length]));
  amenityFiles[id] = { file: `${outDir}/${id}-amenities.geojson`, features: features.length, byKind, bytes: Buffer.byteLength(body), sha256: createHash("sha256").update(body).digest("hex") };
}
/**
 * @summary Provenance for everything written above.
 * Syntax: a plain object serialised with two-space indentation; `sources` and `amenities` are new
 *   in schemaVersion 2, every schemaVersion 1 field is kept with the same meaning.
 * Logic: top-level fields describe the MassGIS geometry; `sources` describes each height source
 *   (URL, license as published, retrieval time, source edit/observation time, discards, join
 *   counts); `heightStats` summarises the result; `amenities` describes the OSM points and files.
 * Connection: CLAUDE.md data rules require this per dataset; docs/data-review.md points here.
 */
if (only) {
  /* Syntax: read the existing manifest, add to it, write it back through a .tmp file.
     Logic: every existing field keeps its value (it describes the Nov 9 run of the four coverage
     areas). The new files are listed under `files` like the others, and `partialRuns` records
     this run's own retrieval time, source edit time, counts, height sources and height stats,
     so the observation date and the ingestion date of each area stay separate and true. */
  const existing = JSON.parse(readFileSync(`${outDir}/manifest.json`, "utf8"));
  const kept = (features) => features.filter((f) => only.includes(f.properties.area));
  const run = {
    areas: only,
    retrievedAt,
    sourceUrl: result.sourceUrl,
    sourceLastEdited: result.sourceLastEdited,
    method: result.method.replace("the pilot bounding box", "the named areas' bounding box") + "; clipped to the named planning polygons after the coverage polygons (a border building stays with the coverage area); the same filters and rounding as the full run.",
    downloaded: result.features.length,
    droppedSmall: dropped,
    outsideOrOtherArea: result.features.length - dropped - kept(allFootprints).length,
    sources,
    heightStats: Object.fromEntries(only.map((id) => [id, heightStatsOf(perArea[id])])),
    observedAt: sourceDates,
    files,
    note: "Footprints only. These areas are not in neighborhoods.json `coverage`: they have no area statistics.",
  };
  existing.files = { ...existing.files, ...files };
  existing.partialRuns = [...(existing.partialRuns ?? []).filter((r) => r.areas.join() !== only.join()), run];
  await writeFile(`${outDir}/manifest.json.tmp`, JSON.stringify(existing, null, 2) + "\n");
  await rename(`${outDir}/manifest.json.tmp`, `${outDir}/manifest.json`);
  console.log(JSON.stringify({ only, downloaded: run.downloaded, files: Object.fromEntries(Object.entries(files).map(([k, v]) => [k, v.features + " features / " + v.bytes + " bytes"])), heights: Object.fromEntries(only.map((id) => [id, Object.fromEntries(Object.entries(run.heightStats[id].bySource).map(([k, v]) => [k, v.count + " (" + v.percent + "%)"]))])) }));
  process.exit(0);
}
const manifest = {
  schemaVersion: 2,
  source: "MassGIS Building Structures (2-D)",
  sourceUrl: result.sourceUrl,
  docsUrl,
  license: "not specified",
  licenseNote: "The feature service states no license; MassGIS publishes its data for public use (see docsUrl). Confirm before redistribution.",
  attribution: "Building footprints: MassGIS (Bureau of Geographic Information), Commonwealth of Massachusetts",
  retrievedAt,
  sourceLastEdited: result.sourceLastEdited,
  method: result.method + "; clipped to pilot planning polygons (vertex or centre inside); footprints under 20 m² dropped; @turf/simplify tolerance 0.000005; coordinates rounded to 6 decimals.",
  heights: "Metres, rounded to 0.1. Per footprint, the first source with a usable value wins: 'boston-roofprints' (City of Boston Planning roof-part Bld_Height_Ft), 'osm-height' (OSM height tag), 'osm-levels' (OSM building:levels × 3.2 m), else 'default' (10 m, not a measurement). Join: the largest source polygon whose centroid lies inside the footprint, else the largest source polygon containing the footprint centroid (an interior point is used when a centroid falls outside its own shape). Values ≤ 0 or > 300 m are discarded and counted under sources.*.discarded; nothing is clamped, averaged or interpolated.",
  sources,
  heightStats,
  // Observation vintage, separate from the ingestion time above: the source's own SOURCEDATE
  // (YYYYMMDD integers; 0/null when the imagery date is unknown).
  observedAt: sourceDates,
  downloaded: result.features.length,
  droppedSmall: dropped,
  outsidePilot: outside,
  files,
  amenities: { ...amenities.meta, kinds: ["supermarket", "convenience", "cafe"], files: amenityFiles },
};
await writeFile(`${outDir}/manifest.json.tmp`, JSON.stringify(manifest, null, 2) + "\n");
await rename(`${outDir}/manifest.json.tmp`, `${outDir}/manifest.json`);
console.log(JSON.stringify({ downloaded: manifest.downloaded, droppedSmall: dropped, outsidePilot: outside, files: Object.fromEntries(Object.entries(files).map(([k, v]) => [k, v.features + " features / " + v.bytes + " bytes"])), heights: Object.fromEntries(Object.entries(heightStats.overall.bySource).map(([k, v]) => [k, v.count + " (" + v.percent + "%)"])), amenities: Object.fromEntries(Object.entries(amenityFiles).map(([k, v]) => [k, v.features])) }));
