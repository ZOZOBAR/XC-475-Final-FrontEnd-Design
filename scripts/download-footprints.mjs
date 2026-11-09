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
 *   tag it with that area; 4) drop footprints under 20 m² and simplify lightly; 5) `height` is the
 *   source height if present, else stories × 3.2, else 10 m. MassGIS has neither field, so every
 *   block is 10 m and `heightSource` says "default" so nobody reads the skyline as data.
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
const outDir = "backend/data/footprints";
const retrievedAt = new Date().toISOString();
const geo = JSON.parse(readFileSync("backend/data/neighborhoods.json", "utf8"));
const pilots = geo.neighborhoods.features.filter((f) => geo.coverage.includes(f.properties.id));
const union = pilots.map((f) => f.bbox).reduce(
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
const perArea = Object.fromEntries(pilots.map((f) => [f.properties.id, []]));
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
  perArea[area.properties.id].push({
    type: "Feature",
    id: f.properties.STRUCT_ID,
    geometry: simplified.geometry,
    properties: {
      id: f.properties.STRUCT_ID,
      area: area.properties.id,
      sqft: Number.isFinite(sqft) ? Math.round(sqft) : null,
      sourceDate: f.properties.SOURCEDATE ?? null,
      // MassGIS publishes 2-D roofprints only: no height or storey field exists, so the brief's
      // 10 m default applies to every block and is labelled as a default, not a measurement.
      height: 10,
      heightSource: "default",
    },
  });
}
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
  if (!features.length) throw new Error("No footprints for " + id);
  const body = JSON.stringify({ type: "FeatureCollection", area: id, features });
  await writeFile(`${outDir}/${id}.geojson.tmp`, body);
  await rename(`${outDir}/${id}.geojson.tmp`, `${outDir}/${id}.geojson`);
  files[id] = { file: `${outDir}/${id}.geojson`, features: features.length, bytes: Buffer.byteLength(body), sha256: createHash("sha256").update(body).digest("hex") };
}
const manifest = {
  schemaVersion: 1,
  source: "MassGIS Building Structures (2-D)",
  sourceUrl: result.sourceUrl,
  docsUrl,
  license: "not specified",
  licenseNote: "The feature service states no license; MassGIS publishes its data for public use (see docsUrl). Confirm before redistribution.",
  attribution: "Building footprints: MassGIS (Bureau of Geographic Information), Commonwealth of Massachusetts",
  retrievedAt,
  sourceLastEdited: result.sourceLastEdited,
  method: result.method + "; clipped to pilot planning polygons (vertex or centre inside); footprints under 20 m² dropped; @turf/simplify tolerance 0.000005; coordinates rounded to 6 decimals.",
  heights: "No height or storey field in the source; every feature has height 10 (metres) with heightSource 'default'.",
  // Observation vintage, separate from the ingestion time above: the source's own SOURCEDATE
  // (YYYYMMDD integers; 0/null when the imagery date is unknown).
  observedAt: sourceDates,
  downloaded: result.features.length,
  droppedSmall: dropped,
  outsidePilot: outside,
  files,
};
await writeFile(`${outDir}/manifest.json.tmp`, JSON.stringify(manifest, null, 2) + "\n");
await rename(`${outDir}/manifest.json.tmp`, `${outDir}/manifest.json`);
console.log(JSON.stringify({ downloaded: manifest.downloaded, droppedSmall: dropped, outsidePilot: outside, files: Object.fromEntries(Object.entries(files).map(([k, v]) => [k, v.features + " features / " + v.bytes + " bytes"])) }));
