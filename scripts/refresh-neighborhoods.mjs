import { mkdir, writeFile, rename } from "node:fs/promises";
import {
  pointInGeometry,
  bboxOfGeometry,
  validPoint,
} from "../backend/geo.mjs";
const api = "https://data.boston.gov/api/3/action/";
const areas = ["Allston", "Brighton", "Fenway", "Mission Hill"];
export const rentSmartResourceId = "dc615ff7-2ff3-416a-922b-f0f334f085d0";
/**
 * @summary Source labels to download from RentSmart.
 * Syntax: spread copies the pilot list and appends one more label.
 * Logic: RentSmart never labels a row "Fenway"; Fenway, Back Bay, South End and the
 *   downtown core all carry the label "Boston". Fetching "Boston" too and then keeping only
 *   rows whose point falls inside a pilot polygon is what gives Fenway its evidence.
 * Connection: used by the paging loop below; the rows are later assigned a planning
 *   neighborhood by point-in-polygon, never by this label alone.
 */
const sourceLabels = [...areas, "Boston"];
export const slug = (name) =>
  name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/-$/, "");
export async function get(url) {
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const r = await fetch(url, { signal: AbortSignal.timeout(60000) });
      if (!r.ok) throw new Error(`Source HTTP ${r.status}`);
      const data = await r.json();
      if (data.success === false) throw new Error("Source query failed");
      return data.result ?? data;
    } catch (error) {
      if (attempt === 2) throw error;
    }
  }
}
const ckan = (action, params) =>
  get(api + action + "?" + new URLSearchParams(params));
/**
 * @summary Assigns one RentSmart row to a planning neighborhood.
 * Syntax: `find` returns the first polygon containing the point or undefined; `?.` reads
 *   a property only when a match exists; `??` falls through to the next rule.
 * Logic: 1) a row with valid coordinates takes the polygon it falls in; 2) a row with no
 *   coordinates falls back to its RentSmart label when that label names a planning area;
 *   3) anything else is null and counted as unassigned. Coordinates win over labels because
 *   the label is a coarse source field ("Boston" covers several planning areas).
 * Connection: called once per row in importSnapshot; the result is `neighborhoodId`, the
 *   field every /api/charts, /api/compare and /api/reports filter uses. Without it Fenway
 *   would count zero rows again.
 */
export function assignNeighborhood(row, features) {
  const point = [row.longitude, row.latitude];
  if (validPoint(point)) {
    const hit = features.find((f) => pointInGeometry(point, f.geometry));
    return hit?.properties.id ?? null;
  }
  const byLabel = slug(row.sourceNeighborhood || "");
  return features.some((f) => f.properties.id === byLabel) ? byLabel : null;
}
// Stable _id pagination and total checks prevent publishing a truncated import.
export async function importSnapshot() {
  const capturedAt = new Date().toISOString();
  const metadata = await ckan("package_show", {
    id: "bpda-neighborhood-boundaries",
  });
  const resource = metadata.resources.find(
    (r) => r.id === "e5849875-a6f6-4c9c-9d8a-5048b0fbd03e",
  );
  const boundaries = await get(resource.url);
  const neighborhoods = {
    type: "FeatureCollection",
    features: boundaries.features.map((f) => ({
      type: "Feature",
      properties: {
        id: slug(f.properties.name),
        name: f.properties.name,
        sourceNeighborhoodId: f.properties.neighborhood_id,
        sourceId: "boundaries",
      },
      bbox: bboxOfGeometry(f.geometry),
      geometry: f.geometry,
    })),
  };
  if (neighborhoods.features.length < 20)
    throw new Error("Boundary coverage unexpectedly small");
  const records = [];
  for (const area of sourceLabels) {
    let total = Infinity,
      offset = 0;
    while (offset < total) {
      const page = await ckan("datastore_search", {
        resource_id: rentSmartResourceId,
        filters: JSON.stringify({ neighborhood: area }),
        sort: "_id asc",
        limit: "5000",
        offset: String(offset),
      });
      if (
        !Number.isInteger(page.total) ||
        (Number.isFinite(total) && page.total !== total)
      )
        throw new Error("Source changed during import; retry");
      total = page.total;
      if (!page.records.length && offset < total)
        throw new Error("Incomplete records");
      records.push(...page.records);
      offset += page.records.length;
    }
  }
  /**
   * @summary Validates, deduplicates and spatially assigns every downloaded row.
   * Syntax: `.filter` drops duplicates by `_id`; `.map` reshapes a CKAN row into the
   *   snapshot's report shape; a second `.filter` decides what to keep. `Number(x)` turns the
   *   CKAN text coordinate into a number; `?.trim()` guards empty strings.
   * Logic: every row keeps its RentSmart label as `sourceNeighborhood` for audit, and gets
   *   `neighborhoodId` from assignNeighborhood. Rows are retained when their label is a pilot
   *   area (as before) or when their point lands in a pilot polygon (new: this is how
   *   "Boston"-labelled Fenway rows arrive). "Boston" rows outside the pilot polygons are
   *   dropped and counted so the snapshot stays bounded to the four pilot areas.
   * Connection: `reports` is the array backing /api/charts, /api/compare, /api/reports and
   *   the evaluation endpoint. `importStats` is shown in the evaluation `evidence` block.
   */
  const pilotIds = areas.map(slug);
  const seen = new Set();
  const stats = { unassigned: 0, relabeled: 0, outsideCoverage: 0 };
  const reports = records
    .filter((r) => {
      if (
        !r._id ||
        !r.address ||
        !r.date ||
        !r.violation_type ||
        !/^\d{4}-\d{2}-\d{2}/.test(r.date) ||
        !Number.isFinite(Date.parse(r.date))
      )
        throw new Error("RentSmart schema changed");
      if (seen.has(r._id)) return false;
      seen.add(r._id);
      return true;
    })
    .map((r) => {
      const row = {
        id: String(r._id),
        date: r.date.slice(0, 10),
        neighborhoodId: null,
        sourceNeighborhood: r.neighborhood,
        type: r.violation_type,
        address: r.address,
        parcelId: r.parcel || null,
        longitude: r.longitude?.trim() ? Number(r.longitude) : null,
        latitude: r.latitude?.trim() ? Number(r.latitude) : null,
      };
      row.neighborhoodId = assignNeighborhood(row, neighborhoods.features);
      return row;
    })
    .filter((row) => {
      const pilotLabel = areas.includes(row.sourceNeighborhood);
      const inPilot = pilotIds.includes(row.neighborhoodId);
      if (!pilotLabel && !inPilot) {
        stats.outsideCoverage++;
        return false;
      }
      if (row.neighborhoodId === null) stats.unassigned++;
      else if (row.neighborhoodId !== slug(row.sourceNeighborhood))
        stats.relabeled++;
      return true;
    });
  const properties = new Map();
  for (const r of reports) {
    const point = [r.longitude, r.latitude];
    if (!validPoint(point)) continue;
    const neighborhood = neighborhoods.features.find((f) =>
      pointInGeometry(point, f.geometry),
    );
    if (
      !neighborhood ||
      !areas.some((a) => slug(a) === neighborhood.properties.id)
    )
      continue;
    const id = r.parcelId
      ? "parcel-" + r.parcelId
      : "address-" + slug(r.address);
    if (!properties.has(id))
      properties.set(id, {
        id,
        address: r.address,
        parcelId: r.parcelId,
        longitude: r.longitude,
        latitude: r.latitude,
        neighborhoodId: neighborhood.properties.id,
        sourceId: "rentsmart",
        coordinateMethod:
          "Source-reported point; planning-boundary spatial join. Unit unverified.",
        listingAvailability: null,
        rent: null,
      });
  }
  const stops = await get(
    "https://api-v3.mbta.com/stops?filter[location_type]=1&page[limit]=1000",
  );
  if (stops.links?.next) throw new Error("Transit pagination required");
  const amenities = stops.data.flatMap((s) => {
    const point = [s.attributes.longitude, s.attributes.latitude];
    if (!validPoint(point)) return [];
    const n = neighborhoods.features.find((f) =>
      pointInGeometry(point, f.geometry),
    );
    return n
      ? [
          {
            id: s.id,
            name: s.attributes.name,
            kind: "Transit station",
            longitude: point[0],
            latitude: point[1],
            neighborhoodId: n.properties.id,
            sourceId: "mbta",
          },
        ]
      : [];
  });
  /**
   * @summary Per-area row counts kept in the snapshot for review.
   * Syntax: reduce builds an object keyed by neighborhoodId; `?? "unassigned"` groups nulls.
   * Logic: lets a reviewer compare counts between two imports without re-running SQL.
   * Connection: printed by the CLI below and surfaced via evaluation.evidence.importStats.
   */
  const byArea = reports.reduce((acc, r) => {
    const key = r.neighborhoodId ?? "unassigned";
    acc[key] = (acc[key] || 0) + 1;
    return acc;
  }, {});
  return {
    schemaVersion: 1,
    capturedAt,
    coverage: areas.map(slug),
    neighborhoods,
    properties: [...properties.values()],
    amenities,
    reports,
    importStats: {
      rawRows: records.length,
      distinctRows: reports.length,
      duplicatesRemoved: records.length - reports.length - stats.outsideCoverage,
      outsideCoverage: stats.outsideCoverage,
      unassigned: stats.unassigned,
      relabeled: stats.relabeled,
      sourceLabels,
      assignment:
        "neighborhoodId by point-in-polygon against planning boundaries; RentSmart label kept as sourceNeighborhood; label used only when coordinates are missing.",
      byArea,
    },
    sources: [
      {
        id: "boundaries",
        label: "Boston Planning Department boundaries",
        url: "https://data.boston.gov/dataset/bpda-neighborhood-boundaries",
        capturedAt,
        updatedAt: resource.last_modified ?? metadata.metadata_modified,
        coverage:
          "26 approximate planning/research boundaries; not legal boundaries.",
      },
      {
        id: "rentsmart",
        label: "Boston RentSmart",
        url: "https://data.boston.gov/dataset/rentsmart",
        resourceId: rentSmartResourceId,
        capturedAt,
        coverage:
          "Complete source rows for Allston, Brighton, Fenway and Mission Hill at capture; Fenway rows come from RentSmart's 'Boston' label and are assigned by planning polygon. Properties are report-derived addresses, not rental listings or a housing inventory. RentSmart overlaps ISD/311; never add those feeds.",
      },
      {
        id: "mbta",
        label: "MBTA V3 stations",
        url: "https://www.mbta.com/developers/v3-api",
        capturedAt,
        coverage:
          "Station locations within Boston planning boundaries. Not every bus stop or amenity. No route times calculated.",
      },
    ],
  };
}
if (process.argv[1]?.endsWith("refresh-neighborhoods.mjs")) {
  const snapshot = await importSnapshot();
  await mkdir("backend/data", { recursive: true });
  await writeFile(
    "backend/data/neighborhoods.json.tmp",
    JSON.stringify(snapshot),
  );
  await rename(
    "backend/data/neighborhoods.json.tmp",
    "backend/data/neighborhoods.json",
  );
  console.log(
    JSON.stringify({
      capturedAt: snapshot.capturedAt,
      ...snapshot.importStats,
      properties: snapshot.properties.length,
      stations: snapshot.amenities.length,
    }),
  );
}
