import { createReadStream } from "node:fs";
import { readFile, writeFile } from "node:fs/promises";
import { parse } from "csv-parse";
import { recordManifest } from "./lib/manifest.mjs";
import { pointInGeometry, pointInBbox } from "../backend/geo.mjs";

/**
 * @summary Builds four slim context layers from raw public downloads:
 *   safety-context.json (police incident counts per neighbourhood), noise-reports.json (311 + police
 *   noise reports as points), parks.json (City open space outlines) and major-roads.json (arterials).
 * Syntax: `node scripts/import-context-layers.mjs <crime.csv> <311.csv> <open_space.geojson>
 *   <roads_major.geojson>`; csv-parse streams the big CSVs row by row (`for await`).
 * Logic: 1) every located incident is assigned to a Boston planning area by point-in-polygon;
 *   2) incidents in the 12 complete months before the newest month are counted by three plain
 *   groups (violent, property, other reports) and turned into a rate per 1,000 residents using the
 *   real ACS population; 3) a 1–10 neighbourhood safety score ranks (violent + property) per 1,000
 *   among areas with at least MIN_POP residents. The score is RELATIVE and PROVISIONAL: it reflects
 *   reports to police, not personal risk, and it is flagged for team/ethics review; 4) noise
 *   reports, parks and major roads are only reshaped, never estimated.
 * Connection: outputs are build-time inputs to scripts/refresh-listing-evidence.mjs and
 *   scripts/build-building-index.mjs; safety-context.json is also small enough to serve. Sources
 *   and licences are written into each file and backend/data/manifest.json.
 */
const [crimePath, c311Path, openSpacePath, roadsPath] = process.argv.slice(2);
if (!roadsPath) {
  console.error("usage: node scripts/import-context-layers.mjs <crime.csv> <311.csv> <open_space.geojson> <roads_major.geojson>");
  process.exit(2);
}
const read = async (p) => JSON.parse(await readFile(p, "utf8"));
const [geo, acs] = await Promise.all([read("backend/data/neighborhoods.json"), read("backend/data/acs-context.json")]);
const areas = geo.neighborhoods.features;
const areaOf = (pt) => areas.find((f) => pointInBbox(pt, f.bbox) && pointInGeometry(pt, f.geometry))?.properties ?? null;
const retrievedAt = new Date().toISOString();
const MIN_POP = 2000;
const r5 = (n) => Number(n.toFixed(5));

/**
 * @summary Sorts a police offense description into one of three plain groups, or "noise".
 * Syntax: regular expressions tested against the upper-case OFFENSE_DESCRIPTION.
 * Logic: violent = assault, robbery, homicide, kidnapping; property = larceny, burglary, auto
 *   theft, vandalism, break-ins, arson; everything else (medical assists, lost property, traffic,
 *   investigations) is "other" and never enters the score. Noise-type reports are also kept as
 *   points for the quiet layer.
 * Connection: used once per row in the crime loop; the group lists are published in the output.
 */
const GROUPS = {
  violent: /^(ASSAULT|ROBBERY|MURDER|MANSLAUGHTER - NEGLIGENCE|KIDNAPPING|AFFRAY)/,
  property: /^(LARCENY|BURGLARY|AUTO THEFT|VANDALISM|BREAKING AND ENTERING|ARSON|GRAFFITI)/,
};
const NOISE = /^(NOISY PARTY|DISTURBING THE PEACE)/;
const groupOf = (d) => (GROUPS.violent.test(d) ? "violent" : GROUPS.property.test(d) ? "property" : "other");

// ---- 1. Police incidents ---------------------------------------------------------------
const rows = [];
let newest = "";
for await (const r of createReadStream(crimePath).pipe(parse({ columns: true, bom: true, relax_column_count: true }))) {
  const date = (r.OCCURRED_ON_DATE || "").slice(0, 10);
  if (!date) continue;
  if (date > newest) newest = date;
  rows.push({ date, d: (r.OFFENSE_DESCRIPTION || "").toUpperCase(), lat: Number(r.Lat), lon: Number(r.Long), shooting: r.SHOOTING === "1" });
}
// Logic: window = the 12 complete calendar months before the newest (partial) month.
const endMonth = newest.slice(0, 7);
const [ey, em] = endMonth.split("-").map(Number);
const start = `${ey - 1}-${String(em).padStart(2, "0")}-01`;
const end = `${endMonth}-01`;
const windowLabel = `${start} to ${new Date(Date.parse(end) - 86400000).toISOString().slice(0, 10)}`;
const perArea = Object.fromEntries(areas.map((f) => [f.properties.id, { violent: 0, property: 0, other: 0, shootings: 0 }]));
const noisePoints = [];
let inWindow = 0;
let located = 0;
for (const r of rows) {
  if (r.date < start || r.date >= end) continue;
  inWindow++;
  if (!Number.isFinite(r.lat) || !Number.isFinite(r.lon) || r.lat === 0) continue;
  const a = areaOf([r.lon, r.lat]);
  if (!a) continue;
  located++;
  const g = groupOf(r.d);
  perArea[a.id][g]++;
  if (r.shooting) perArea[a.id].shootings++;
  if (NOISE.test(r.d)) noisePoints.push({ lon: r5(r.lon), lat: r5(r.lat), date: r.date, source: "bpd", type: r.d.slice(0, 40) });
}
const safetyAreas = {};
for (const f of areas) {
  const id = f.properties.id;
  const c = perArea[id];
  const pop = acs.areas?.[id]?.measures?.population?.total ?? null;
  const rate = (n) => (pop && pop >= MIN_POP ? Number(((n / pop) * 1000).toFixed(1)) : null);
  safetyAreas[id] = {
    name: f.properties.name,
    population: pop,
    counts: { violent: c.violent, property: c.property, otherReports: c.other, shootingReports: c.shootings, total: c.violent + c.property + c.other },
    per1000: { violent: rate(c.violent), property: rate(c.property), violentPlusProperty: rate(c.violent + c.property) },
    state: pop && pop >= MIN_POP ? "records_found" : "not_enough_data",
  };
}
const median = (xs) => {
  const s = [...xs].sort((a, b) => a - b);
  return s.length ? (s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2) : null;
};
const rated = Object.values(safetyAreas).filter((a) => a.per1000.violentPlusProperty !== null);
const cityMedian = {
  violent: median(rated.map((a) => a.per1000.violent)),
  property: median(rated.map((a) => a.per1000.property)),
  violentPlusProperty: median(rated.map((a) => a.per1000.violentPlusProperty)),
};
/**
 * @summary 1–10 relative score: 10 = lowest reported rate among rated Boston neighbourhoods.
 * Syntax: rank position / (n - 1) gives a 0–1 percentile, mapped linearly onto 10..1.
 * Logic: purely a rank of police-reported violent + property incidents per 1,000 residents.
 *   Areas under MIN_POP residents get no score (their rate is dominated by visitors).
 * Connection: listing evidence copies this as ratings.safety with provisional=true.
 */
const sortedRates = rated.map((a) => a.per1000.violentPlusProperty).sort((a, b) => a - b);
for (const a of Object.values(safetyAreas)) {
  const v = a.per1000.violentPlusProperty;
  if (v === null) {
    a.score = { score: null, state: "not_enough_data", note: `fewer than ${MIN_POP} residents; a per-resident rate would mislead` };
    continue;
  }
  const below = sortedRates.filter((x) => x < v).length;
  a.score = {
    score: Math.max(1, Math.min(10, Math.round((1 - below / (sortedRates.length - 1 || 1)) * 9 + 1))),
    state: "records_found",
    provisional: true,
    basis: `rank of ${v} reported violent+property incidents per 1,000 residents among ${sortedRates.length} Boston neighbourhoods`,
  };
  a.vsCityMedian = cityMedian.violentPlusProperty ? Number((v / cityMedian.violentPlusProperty).toFixed(2)) : null;
}
const safety = {
  schemaVersion: 1,
  retrievedAt,
  source: "Boston Police Department Crime Incident Reports (2023 to present)",
  sourceUrl: "https://data.boston.gov/dataset/crime-incident-reports-august-2015-to-date-source-new-system",
  license: "Open Data Commons Public Domain Dedication and License (PDDL)",
  populationSource: acs.source,
  window: windowLabel,
  newestIncidentDate: newest,
  groups: {
    violent: "assault, robbery, homicide, kidnapping",
    property: "larceny, burglary, auto theft, vandalism, break-ins, arson",
    otherReports: "everything else police logged (medical assists, lost property, traffic, investigations); not in the score",
  },
  coverage: { incidentsInWindow: inWindow, locatedInBoston: located, share: Number((located / inWindow).toFixed(3)) },
  cityMedianPer1000: cityMedian,
  caveats: [
    "Counts are reports made to police, not convictions and not a measure of personal risk.",
    "Reporting and policing levels differ between neighbourhoods; more reports can mean more patrols or more reporting.",
    "Rates use resident population; areas with many visitors, shops, hospitals or nightlife (Downtown, Back Bay, Fenway) look higher per resident.",
    "Incidents without coordinates are left out (see coverage). Sexual and domestic offences are not published by the City at point level.",
    "The 1-10 score is a relative rank between Boston neighbourhoods, marked provisional, and is flagged for team and ethics review. It says nothing about a specific building or street.",
  ],
  areas: safetyAreas,
};
await writeFile("backend/data/safety-context.json", JSON.stringify(safety, null, 1) + "\n");

// ---- 2. Noise reports (311 + police) ---------------------------------------------------
let c311Newest = "";
for await (const r of createReadStream(c311Path).pipe(parse({ columns: true, bom: true, relax_column_count: true }))) {
  const date = (r.open_dt || "").slice(0, 10);
  if (date > c311Newest) c311Newest = date;
  const t = `${r.type} ${r.reason}`.toLowerCase();
  if (!t.includes("noise")) continue;
  const lat = Number(r.latitude);
  const lon = Number(r.longitude);
  if (!Number.isFinite(lat) || !Number.isFinite(lon) || lat === 0) continue;
  noisePoints.push({ lon: r5(lon), lat: r5(lat), date, source: "311", type: r.type });
}
// Logic: one shared window for both sources = the part of the police window the 311 file covers.
const noiseStart = `${c311Newest.slice(0, 4)}-01-01` > start ? `${c311Newest.slice(0, 4)}-01-01` : start;
const noiseKept = noisePoints.filter((p) => p.date >= noiseStart && p.date < end);
const noise = {
  schemaVersion: 1,
  retrievedAt,
  sources: [
    { id: "311", label: "City of Boston 311 Service Requests (types containing 'Noise')", sourceUrl: "https://data.boston.gov/dataset/311-service-requests", license: "Open Data Commons Public Domain Dedication and License (PDDL)" },
    { id: "bpd", label: "Boston Police incident reports: noisy party / disturbing the peace", sourceUrl: safety.sourceUrl, license: safety.license },
  ],
  window: `${noiseStart} to ${windowLabel.split(" to ")[1]}`,
  note: "A report is a complaint someone made, not a sound measurement. Areas where people report more look louder.",
  count: noiseKept.length,
  bySource: { 311: noiseKept.filter((p) => p.source === "311").length, bpd: noiseKept.filter((p) => p.source === "bpd").length },
  points: noiseKept.map((p) => [p.lon, p.lat, p.source]),
};
await writeFile("backend/data/noise-reports.json", JSON.stringify(noise) + "\n");

// ---- 3. Parks (City of Boston Open Space) ----------------------------------------------
const os = await read(openSpacePath);
const PARK_TYPES = new Set(["Parks, Playgrounds & Athletic Fields", "Parkways, Reservations & Beaches", "Urban Wilds", "Malls, Squares & Plazas", "Community Gardens"]);
/**
 * @summary Keeps each park's outline as a thinned list of boundary points.
 * Syntax: Polygon = [ring…]; MultiPolygon = [[ring…]…]; `flat` brings both to a list of rings.
 * Logic: distance "to the park" is measured to its edge, not its centre (a big park's centre can
 *   be 500 m from its gate), so outer-ring vertices are kept, at most ~60 per ring.
 * Connection: refresh-listing-evidence.mjs and build-building-index.mjs take the nearest vertex.
 */
const parks = os.features
  .filter((f) => PARK_TYPES.has(f.properties.TypeLong) && f.geometry)
  .map((f) => {
    const rings = (f.geometry.type === "Polygon" ? [f.geometry.coordinates] : f.geometry.coordinates).map((poly) => poly[0]);
    const pts = rings.flatMap((ring) => {
      const step = Math.max(1, Math.ceil(ring.length / 60));
      return ring.filter((_, i) => i % step === 0).map(([x, y]) => [r5(x), r5(y)]);
    });
    return { name: f.properties.SITE_NAME, type: f.properties.TypeLong, acres: Number(Number(f.properties.ACRES).toFixed(2)), edge: pts };
  });
await writeFile(
  "backend/data/parks.json",
  JSON.stringify({
    schemaVersion: 1,
    retrievedAt,
    source: "City of Boston Open Space",
    sourceUrl: "https://data.boston.gov/dataset/open-space",
    license: "Open Data Commons Public Domain Dedication and License (PDDL)",
    typesKept: [...PARK_TYPES],
    typesDropped: ["Cemeteries & Burying Grounds", "Open Land", "Harborwalk"],
    note: "Outline points are thinned; distance is to the nearest kept edge point (straight line).",
    count: parks.length,
    parks,
  }) + "\n",
);

// ---- 4. Major roads (MassDOT Road Inventory) -------------------------------------------
const roads = await read(roadsPath);
const CLASS = { 1: "interstate", 2: "freeway/expressway", 3: "principal arterial", 5: "minor arterial" };
const lines = roads.features
  .filter((f) => f.geometry)
  .flatMap((f) => (f.geometry.type === "LineString" ? [f.geometry.coordinates] : f.geometry.coordinates).map((line) => ({ cls: f.properties.F_F_Class, name: f.properties.St_Name, line: line.map(([x, y]) => [r5(x), r5(y)]) })));
await writeFile(
  "backend/data/major-roads.json",
  JSON.stringify({
    schemaVersion: 1,
    retrievedAt,
    source: "MassDOT Road Inventory (Boston, federal functional class 1, 2, 3, 5)",
    sourceUrl: "https://gis.massdot.state.ma.us/arcgis/rest/services/Roads/RoadInventory/FeatureServer/0",
    license: "not specified (MassDOT public GIS service)",
    classes: CLASS,
    note: "Functional class is a road-planning category, used here only as a traffic-noise proxy.",
    count: lines.length,
    lines,
  }) + "\n",
);

for (const [id, file, label, src, lic, observedAt] of [
  ["safety-context", "backend/data/safety-context.json", safety.source, safety.sourceUrl, safety.license, windowLabel],
  ["noise-reports", "backend/data/noise-reports.json", "311 + police noise reports (derived)", "https://data.boston.gov/dataset/311-service-requests", safety.license, noise.window],
  ["parks", "backend/data/parks.json", "City of Boston Open Space", "https://data.boston.gov/dataset/open-space", safety.license, null],
  ["major-roads", "backend/data/major-roads.json", "MassDOT Road Inventory", "https://gis.massdot.state.ma.us/arcgis/rest/services/Roads/RoadInventory/FeatureServer/0", "not specified", null],
])
  await recordManifest(id, { label, sourceUrl: src, license: lic, retrievedAt, observedAt, file });
console.log(JSON.stringify({ window: windowLabel, inWindow, located, cityMedian, noise: noise.bySource, noiseWindow: noise.window, parks: parks.length, roadLines: lines.length }, null, 1));
