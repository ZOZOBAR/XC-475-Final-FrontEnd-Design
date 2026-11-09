import { bearing, metres, type Coord } from "./walkMode";

/**
 * @summary Pure helpers for the map's game layer (brief 04 §A–C): distances, clustering, building
 *   lookups and "what is that way" facts for walk-mode direction chips.
 * Syntax: coordinates are [longitude, latitude] (`Coord` from walkMode.ts); every function is a
 *   plain function of its arguments, so none of them touch MapLibre, React or the network.
 * Logic: everything here is computed from data the app already holds (listing points, MBTA
 *   stations from /api/map, destinations.json, footprint polygons). Nothing is estimated beyond
 *   straight-line distance and compass bearing, and callers label those as straight-line.
 * Connection: CityMap.tsx, MiniMap.tsx and the listing cards in screens.tsx import these; the
 *   Playwright specs assert on the strings they produce (for example "km").
 */
export type Place = { id: string; name: string; longitude: number; latitude: number };

/** Straight-line kilometres between two points, rounded to one decimal for display. */
export function kmBetween(a: Coord, b: Coord): number {
  return Math.round(metres(a, b) / 100) / 10;
}
/** "0.4 km" style label; under 100 m reads "under 0.1 km" so a rounded zero is never shown. */
export function kmLabel(a: Coord, b: Coord): string {
  const km = kmBetween(a, b);
  return km < 0.1 ? "under 0.1 km" : km.toFixed(1) + " km";
}
/**
 * @summary Nearest place to a point, with its straight-line distance.
 * Syntax: a `for…of` scan keeping the smallest `metres()`; returns null for an empty list.
 * Logic: used for "nearest T stop" on pins, cards, the building panel and the live strip.
 * Connection: places are MBTA stations from /api/map (`amenities`) or Bluebikes docks.
 */
export function nearestPlace<T extends Place>(point: Coord, places: T[]): { place: T; km: number } | null {
  let best: { place: T; d: number } | null = null;
  for (const place of places) {
    const d = metres(point, [place.longitude, place.latitude]);
    if (!best || d < best.d) best = { place, d };
  }
  return best ? { place: best.place, km: Math.round(best.d / 100) / 10 } : null;
}
const compassNames = ["north", "north-east", "east", "south-east", "south", "south-west", "west", "north-west"];
/** Eight-point compass word for a bearing in degrees (0 = north). */
export function compassWord(degrees: number): string {
  return compassNames[Math.round((((degrees % 360) + 360) % 360) / 45) % 8];
}
/** Smallest signed difference between two bearings, in the range −180…180. */
export function turnAngle(from: number, to: number): number {
  return ((to - from + 540) % 360) - 180;
}
/** Arrow glyph for a direction relative to the way the walker faces. */
export function relativeArrow(heading: number, target: number): string {
  const d = turnAngle(heading, target);
  if (Math.abs(d) <= 45) return "↑";
  if (Math.abs(d) >= 135) return "↓";
  return d < 0 ? "←" : "→";
}
/**
 * @summary Groups pins whose boxes would overlap on screen into clusters (brief 04 §A3).
 * Syntax: `items` carry projected pixel positions; the result is a list of id groups. A greedy
 *   pass seeds a cluster with the first unplaced pin and absorbs every pin within the box size.
 * Logic: pins sorted by rent so a cluster's first member is its cheapest home ("from $2,275").
 *   `keepAlone` (the selected home) is never absorbed, so the selected pin stays individually
 *   clickable and keeps its aria-pressed state. Groups of one render as ordinary pins.
 * Connection: CityMap.tsx calls this after every camera move at overview zoom; the cluster
 *   button zooms to the bounds of its members.
 */
export function clusterPins(
  items: { id: string; x: number; y: number; rent: number }[],
  keepAlone: string | undefined,
  boxWidth = 92,
  boxHeight = 40,
): string[][] {
  const sorted = [...items].sort((a, b) => a.rent - b.rent);
  const used = new Set<string>();
  const groups: string[][] = [];
  for (const seed of sorted) {
    if (used.has(seed.id)) continue;
    used.add(seed.id);
    const group = [seed.id];
    if (seed.id !== keepAlone)
      for (const other of sorted) {
        if (used.has(other.id) || other.id === keepAlone) continue;
        if (Math.abs(other.x - seed.x) < boxWidth && Math.abs(other.y - seed.y) < boxHeight) {
          used.add(other.id);
          group.push(other.id);
        }
      }
    groups.push(group);
  }
  return groups;
}
type Ring = number[][];
const outerRings = (geometry: GeoJSON.Geometry): Ring[] =>
  geometry.type === "Polygon"
    ? [geometry.coordinates[0]]
    : geometry.type === "MultiPolygon"
      ? geometry.coordinates.map((poly) => poly[0])
      : [];
/** Even-odd ray cast: is the point inside this ring? */
function inRing(point: Coord, ring: Ring): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i],
      [xj, yj] = ring[j];
    if (yi > point[1] !== yj > point[1] && point[0] < ((xj - xi) * (point[1] - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}
/** True when the point falls inside the footprint's outer ring(s); holes are ignored on purpose. */
export function insideFootprint(point: Coord, geometry: GeoJSON.Geometry): boolean {
  return outerRings(geometry).some((ring) => inRing(point, ring));
}
/** Mean of the largest outer ring's vertices: a label/camera point, not a surveyed centroid. */
export function footprintCentre(geometry: GeoJSON.Geometry): Coord | null {
  const ring = outerRings(geometry).sort((a, b) => b.length - a.length)[0];
  if (!ring?.length) return null;
  const sum = ring.reduce(([x, y], [px, py]) => [x + px, y + py], [0, 0]);
  return [sum[0] / ring.length, sum[1] / ring.length];
}
/**
 * @summary Metres from a point to a footprint (0 when inside), measured to its vertices.
 * Syntax: `Math.min(...ring.map(metres))` over every outer-ring vertex.
 * Logic: footprints are small and densely vertexed, so vertex distance is within a few metres of
 *   true edge distance, which is enough for the "in or adjacent (≤ 30 m)" listing count.
 * Connection: the building panel in CityMap.tsx.
 */
export function metresToFootprint(point: Coord, geometry: GeoJSON.Geometry): number {
  if (insideFootprint(point, geometry)) return 0;
  let best = Infinity;
  for (const ring of outerRings(geometry))
    for (const v of ring) best = Math.min(best, metres(point, v as Coord));
  return best;
}
/**
 * @summary Share of footprints by height source, for the map footer and source strip.
 * Syntax: reads `properties.heightSource`; returns counts plus the percentage that is "default".
 * Logic: City roofprint and OSM heights are source values; "default" (10 m) is a drawing placeholder, so
 *   the footer states how much of the skyline is not data.
 * Connection: heights are written by scripts/download-footprints.mjs; text is shown under the map.
 */
export function heightStats(features: GeoJSON.Feature[]): { total: number; counts: Record<string, number>; defaultPercent: number | null } {
  const counts: Record<string, number> = {};
  for (const f of features) {
    const source = String(f.properties?.heightSource ?? "default");
    counts[source] = (counts[source] ?? 0) + 1;
  }
  const total = features.length;
  return { total, counts, defaultPercent: total ? Math.round(((counts.default ?? 0) / total) * 100) : null };
}
const heightSourceNames: Record<string, string> = {
  // The City layer mixes photogrammetry, 3D models and elevation data; its publisher does not
  // call it LiDAR, so neither do we.
  "boston-roofprints": "City of Boston roofprints (published roof height)",
  "osm-height": "OSM height tag",
  "osm-levels": "OSM levels × 3.2 m",
  default: "default 10 m (not measured)",
};
/** Human label for a `heightSource` value; unknown values are shown as written. */
export const heightSourceLabel = (source: unknown) => heightSourceNames[String(source)] ?? String(source ?? "default");
/**
 * @summary Facts about what lies in one walking direction, for a direction chip (brief 04 §A5).
 * Syntax: `within(target)` keeps points whose bearing from `origin` is inside a ±50° cone around
 *   `heading`; each fact is a short string or omitted.
 * Logic: nearest T stop in that direction (≤ 1.5 km), the destination when it lies that way, the
 *   nearest park vertex (≤ 600 m) and the number of homes that way within 400 m. Straight-line
 *   only; an empty list means nothing we hold data for lies that way, not that nothing is there.
 * Connection: CityMap.tsx builds the chips from walkMode.ts turns plus these facts.
 */
export function directionFacts(
  origin: Coord,
  heading: number,
  context: { stations: Place[]; destination: Place | null; parks: Coord[]; homes: Coord[] },
): string[] {
  const within = (target: Coord) => Math.abs(turnAngle(heading, bearing(origin, target))) <= 50;
  const facts: string[] = [];
  const stop = nearestPlace(
    origin,
    context.stations.filter((s) => within([s.longitude, s.latitude])),
  );
  if (stop && stop.km <= 1.5) facts.push(stop.place.name + " T · " + kmLabel(origin, [stop.place.longitude, stop.place.latitude]));
  const d = context.destination;
  if (d && within([d.longitude, d.latitude])) facts.push(d.name + " · " + kmLabel(origin, [d.longitude, d.latitude]));
  let park = Infinity;
  for (const p of context.parks) if (within(p)) park = Math.min(park, metres(origin, p));
  if (park <= 600) facts.push("park · " + (park < 100 ? "under 0.1 km" : (park / 1000).toFixed(1) + " km"));
  const homes = context.homes.filter((h) => within(h) && metres(origin, h) <= 400).length;
  if (homes) facts.push(homes + (homes === 1 ? " home" : " homes"));
  return facts;
}
/** Whole days between an ISO date (YYYY-MM-DD…) and now; null when the date cannot be parsed. */
export function daysSince(isoDate: string | null | undefined, now = Date.now()): number | null {
  if (!isoDate) return null;
  const then = Date.parse(isoDate.length <= 10 ? isoDate + "T12:00:00Z" : isoDate);
  if (!Number.isFinite(then)) return null;
  return Math.max(0, Math.floor((now - then) / 86400000));
}
