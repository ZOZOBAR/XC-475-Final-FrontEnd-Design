import { mkdir, writeFile, rename } from "node:fs/promises";
import { recordManifest } from "./lib/manifest.mjs";
/**
 * @summary Commute destinations used by /api/neighborhoods/:id/evaluation.
 * Syntax: an array of plain objects; `query` is the exact Nominatim search string so the lookup
 *   is repeatable. `setTimeout` inside a Promise is a sleep; Nominatim asks for ≤ 1 request/s.
 * Logic: for each destination ask OpenStreetMap's Nominatim for the best match, keep its
 *   coordinates plus the OSM object type/id as the citation, and write backend/data/destinations.json.
 *   The script fails loudly if any destination has no match, instead of guessing coordinates.
 * Connection: backend/api.mjs reads destinations.json to compute straight-line kilometres from each
 *   planning-area centroid. Travel minutes stay null until a routing source is approved.
 */
const destinations = [
  { id: "bu-charles-river", name: "BU Charles River Campus", osm: "R6587738" },
  { id: "bu-medical", name: "BU Medical Campus (Boston Medical Center)", query: "Boston Medical Center, Harrison Avenue, Boston, MA", expect: "amenity/hospital" },
  { id: "northeastern", name: "Northeastern University", query: "Northeastern University, Huntington Avenue, Boston, MA", expect: "amenity/university" },
  { id: "longwood-medical", name: "Longwood Medical Area (Green Line stop)", osm: "N7762578818" },
  { id: "downtown-crossing", name: "Downtown Crossing", osm: "N5331978048" },
  { id: "harvard-square", name: "Harvard Square", query: "Harvard Square, Cambridge, MA", expect: "place/square" },
  { id: "mit", name: "MIT", osm: "R65066" },
];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const headers = {
  "User-Agent": "NestQ-data-review/1.0 (student project; https://github.com/VedantKejariwal/xc475Codebase)",
};
const items = [];
/**
 * @summary Resolves one destination to a cited OSM point.
 * Syntax: `d.osm` like "R65066" is an OSM relation/way/node id; Nominatim's `lookup` endpoint takes
 *   those directly, which is deterministic. `d.query` falls back to free-text search and `expect`
 *   names the category/type the top hit must have, so a wrong object (e.g. a gym instead of a
 *   campus) fails loudly instead of being written.
 * Logic: lookup when pinned, otherwise search; verify; record lat/lon, OSM type/id and display name.
 * Connection: output rows become destinations.json items used by the evaluation commute block.
 */
for (const d of destinations) {
  const url = d.osm
    ? "https://nominatim.openstreetmap.org/lookup?format=jsonv2&osm_ids=" + d.osm
    : "https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&q=" +
      encodeURIComponent(d.query);
  const r = await fetch(url, { headers, signal: AbortSignal.timeout(30000) });
  if (!r.ok) throw new Error(`Nominatim HTTP ${r.status} for ${d.name}`);
  const [hit] = await r.json();
  if (!hit) throw new Error(`No OSM match for ${d.name}`);
  const category = hit.category + "/" + hit.type;
  if (d.expect && category !== d.expect)
    throw new Error(`Unexpected OSM object for ${d.name}: ${category}`);
  items.push({
    id: d.id,
    name: d.name,
    lookup: d.osm ?? d.query,
    longitude: Number(hit.lon),
    latitude: Number(hit.lat),
    osmType: hit.osm_type,
    osmId: hit.osm_id,
    osmUrl: `https://www.openstreetmap.org/${hit.osm_type}/${hit.osm_id}`,
    displayName: hit.display_name,
    category,
  });
  await sleep(1100);
}
const retrievedAt = new Date().toISOString();
const snapshot = {
  schemaVersion: 1,
  source: "OpenStreetMap via Nominatim",
  sourceUrl: "https://nominatim.openstreetmap.org/",
  license: "Data © OpenStreetMap contributors, ODbL 1.0. http://osm.org/copyright",
  retrievedAt,
  method:
    "One Nominatim lookup (pinned OSM id) or search per destination; the object's representative point is kept with its OSM id. Points are campus/area representatives, not building entrances.",
  items,
};
await mkdir("backend/data", { recursive: true });
await writeFile("backend/data/destinations.json.tmp", JSON.stringify(snapshot, null, 2) + "\n");
await rename("backend/data/destinations.json.tmp", "backend/data/destinations.json");
console.log(
  JSON.stringify(
    await recordManifest("destinations", {
      label: "Commute destinations (OpenStreetMap/Nominatim)",
      sourceUrl: snapshot.sourceUrl,
      license: snapshot.license,
      retrievedAt,
      observedAt: retrievedAt,
      file: "backend/data/destinations.json",
    }),
  ),
);
