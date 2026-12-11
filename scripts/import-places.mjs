/**
 * @summary Downloads the named shops, restaurants, bars, hotels and venues of one map area from
 *   OpenStreetMap and saves them as the place list the place cards start from (brief 18 §4c).
 * Syntax: `node scripts/import-places.mjs [areaId]` (default fenway). Top-level await; one POST to
 *   the Overpass API with an Overpass QL query; `out center tags` gives ways a centre point.
 * Logic: 1) one polite request for nodes and ways inside the area's bounds whose tags say food,
 *   drink, shop, hotel or venue; 2) unnamed and vacant features are skipped; 3) each kept place
 *   gets our `kind` (one of KINDS), its OSM tags we use (address, opening_hours, website, phone,
 *   cuisine), its OSM id and the fetch time; 4) the same business mapped twice (same name within
 *   40 m) is kept once; 5) places are sorted nearest-to-a-listed-home first, so a partial
 *   pre-write run covers the most useful ones. Nothing is added or guessed: a missing tag is null.
 * Connection: writes backend/data/places/<area>.osm.json (read by scripts/prewrite-places.mjs) and
 *   a row in backend/data/manifest.json. Bounds must match src/map/nextConfig.ts `areas[].bounds`.
 */
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { recordManifest } from "./lib/manifest.mjs";

// [west, south, east, north], copied from src/map/nextConfig.ts (the owner config is TypeScript).
export const AREA_BOUNDS = {
  fenway: { name: "Fenway", bounds: [-71.1125, 42.3355, -71.0835, 42.3525] },
  allston: { name: "Allston", bounds: [-71.148, 42.343, -71.11, 42.368] },
  brighton: { name: "Brighton", bounds: [-71.175, 42.33, -71.135, 42.362] },
  "mission-hill": { name: "Mission Hill", bounds: [-71.116, 42.324, -71.092, 42.339] },
  // Back Bay (brief 19): on the map though not in the data coverage list; it has no listed homes,
  // so its places keep OSM id order (nearestHomeM is null for all of them).
  "back-bay": { name: "Back Bay", bounds: [-71.0917, 42.3415, -71.0699, 42.357] },
};
export const OSM_LICENCE = "© OpenStreetMap contributors. Open Data Commons Open Database License (ODbL) 1.0, https://www.openstreetmap.org/copyright";
// The main Overpass server first, then two public mirrors of it: each is asked once, in turn, only
// when the one before failed (the main server often answers 502 or 504).
const OVERPASS_SERVERS = ["https://overpass-api.de/api/interpreter", "https://overpass.kumi.systems/api/interpreter", "https://overpass.private.coffee/api/interpreter"];

/**
 * @summary Turns OSM tags into one of our place kinds, or null when the feature is not a place.
 * Syntax: a chain of plain `if`s over the tag object; Sets hold the tag values of a kind.
 * Logic: food, coffee (cafés and ice cream), bar, groceries, pharmacy, hotel, culture (cinema,
 *   theatre, music venue), and "shop" for every other named shop. Vacant shops are not places.
 * Connection: the kind picks the marker icon and colour in src/map/placesLayer.ts.
 */
const GROCERY = new Set(["supermarket", "convenience", "greengrocer", "grocery", "bakery", "deli", "butcher", "seafood", "alcohol", "wine", "beverages"]);
export function kindOf(t) {
  if (t.amenity === "restaurant" || t.amenity === "fast_food" || t.amenity === "food_court") return "food";
  if (t.amenity === "cafe" || t.amenity === "ice_cream") return "coffee";
  if (t.amenity === "bar" || t.amenity === "pub" || t.amenity === "nightclub" || t.amenity === "biergarten") return "bar";
  if (t.amenity === "pharmacy" || t.shop === "chemist") return "pharmacy";
  if (t.amenity === "cinema" || t.amenity === "theatre" || t.amenity === "music_venue" || t.amenity === "arts_centre") return "culture";
  if (t.tourism === "hotel" || t.tourism === "hostel" || t.tourism === "guest_house") return "hotel";
  if (t.shop && t.shop !== "vacant" && t.shop !== "no") return GROCERY.has(t.shop) ? "groceries" : "shop";
  return null;
}

/** Syntax: haversine metres between [lng, lat] pairs. Connection: de-duplication and ordering. */
export function metres(a, b) {
  const rad = Math.PI / 180;
  const s = Math.sin(((b[1] - a[1]) * rad) / 2) ** 2 + Math.cos(a[1] * rad) * Math.cos(b[1] * rad) * Math.sin(((b[0] - a[0]) * rad) / 2) ** 2;
  return 2 * 6371000 * Math.asin(Math.sqrt(s));
}

/** Syntax: OSM addr:* tags in, one address line or null out. Logic: no tag, no address. */
export function osmAddress(t) {
  const street = [t["addr:housenumber"], t["addr:street"]].filter(Boolean).join(" ");
  if (!t["addr:street"]) return null;
  return [street, t["addr:city"], [t["addr:state"], t["addr:postcode"]].filter(Boolean).join(" ")].filter(Boolean).join(", ");
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const areaId = process.argv[2] ?? "fenway";
  const area = AREA_BOUNDS[areaId];
  if (!area) throw new Error(`Unknown area ${areaId}`);
  const [w, s, e, n] = area.bounds;
  const box = `(${s},${w},${n},${e})`;
  const query = `[out:json][timeout:60];(nwr["amenity"~"^(restaurant|cafe|bar|pub|fast_food|ice_cream|food_court|nightclub|biergarten|pharmacy|cinema|theatre|music_venue|arts_centre)$"]["name"]${box};nwr["shop"]["name"]${box};nwr["tourism"~"^(hotel|hostel|guest_house)$"]["name"]${box};);out center tags;`;
  const retrievedAt = new Date().toISOString();
  let raw = null, OVERPASS = null;
  for (const server of OVERPASS_SERVERS) {
    const response = await fetch(server, { method: "POST", headers: { "User-Agent": "nestq-places-script", "Content-Type": "application/x-www-form-urlencoded" }, body: "data=" + encodeURIComponent(query), signal: AbortSignal.timeout(90000) }).catch((error) => ({ ok: false, status: error.name }));
    if (response.ok) {
      raw = await response.json();
      OVERPASS = server;
      break;
    }
    console.log(`${server} answered ${response.status}; trying the next server`);
  }
  if (!raw) throw new Error("No Overpass server answered");

  // Listed homes of this area: their points order the places (nearest a home first).
  const homes = JSON.parse(readFileSync("src/data/listings-snapshot.json", "utf8")).homes
    .filter((h) => h.area === area.name && Number.isFinite(h.listing?.longitude))
    .map((h) => [h.listing.longitude, h.listing.latitude]);

  const places = [];
  for (const el of raw.elements ?? []) {
    const t = el.tags ?? {};
    const kind = kindOf(t);
    const lng = el.lon ?? el.center?.lon, lat = el.lat ?? el.center?.lat;
    if (!kind || !t.name || !Number.isFinite(lng) || !Number.isFinite(lat)) continue;
    if (t.disused === "yes" || t.abandoned === "yes") continue;
    if (places.some((p) => p.name.toLowerCase() === t.name.toLowerCase() && metres([p.lng, p.lat], [lng, lat]) < 40)) continue;
    places.push({
      id: `${el.type[0]}${el.id}`,
      osm: `${el.type}/${el.id}`,
      name: t.name,
      kind,
      osmKind: t.amenity ?? t.tourism ?? (t.shop ? `shop=${t.shop}` : null),
      lng: +lng.toFixed(6),
      lat: +lat.toFixed(6),
      address: osmAddress(t),
      openingHours: t.opening_hours ?? null,
      website: t.website ?? t["contact:website"] ?? null,
      phone: t.phone ?? t["contact:phone"] ?? null,
      cuisine: t.cuisine ?? null,
      nearestHomeM: homes.length ? Math.round(Math.min(...homes.map((h) => metres(h, [lng, lat])))) : null,
    });
  }
  places.sort((a, b) => (a.nearestHomeM ?? 1e9) - (b.nearestHomeM ?? 1e9) || a.id.localeCompare(b.id));

  mkdirSync("backend/data/places", { recursive: true });
  const file = `backend/data/places/${areaId}.osm.json`;
  writeFileSync(file, JSON.stringify({ area: areaId, bounds: area.bounds, source: "OpenStreetMap via the Overpass API", sourceUrl: OVERPASS, licence: OSM_LICENCE, retrievedAt, osmTimestamp: raw.osm3s?.timestamp_osm_base ?? null, places }, null, 1) + "\n");
  await recordManifest(`places-osm-${areaId}`, { label: `Named shops, food, drink, hotels and venues in ${area.name} (OpenStreetMap)`, sourceUrl: OVERPASS, license: OSM_LICENCE, retrievedAt, observedAt: raw.osm3s?.timestamp_osm_base ?? "OpenStreetMap at retrieval", file, rows: places.length });
  const counts = {};
  for (const p of places) counts[p.kind] = (counts[p.kind] ?? 0) + 1;
  console.log(`${places.length} named places in ${area.name}`, counts, `with opening_hours: ${places.filter((p) => p.openingHours).length}, with address: ${places.filter((p) => p.address).length}`);
}
