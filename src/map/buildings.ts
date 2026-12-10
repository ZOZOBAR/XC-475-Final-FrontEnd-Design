import type { Building } from "../../backend/address.mjs";
import type { Home } from "../data/demo";
import type { ListingEvidence } from "../data/listingEvidence";
import { footprintCentre, insideFootprint, metresToFootprint } from "../components/mapGame";
import type { ColourMode } from "./nextConfig";

/**
 * @summary Pure data shaping for the roof card: which City records and which listed homes belong
 *   to which drawn building, and the colours for "colour the city by data".
 * Syntax: plain functions over GeoJSON features and the site's existing types; no MapLibre,
 *   three.js or React. `Map` objects are the indexes.
 * Logic (how buildings link to listings):
 *   1. City parcel -> footprint. Each residential parcel in the building index has a parcel-centre
 *      point. The footprint that contains the point is its building ("inside"); if none does, the
 *      nearest footprint within NEAR_PARCEL_M is used and marked "nearest".
 *   2. Listing -> footprint. A listing with a VERIFIED parcel match goes to that parcel's
 *      footprint and may say "in this building". A verified listing whose parcel is not in the
 *      residential index is a non-housing match (docs/review/non-housing-matches.csv is exactly
 *      that set) and is attached nowhere. Any other listing is attached to the nearest footprint
 *      within NEAR_LISTING_M of its pin and may only say "listed near this building".
 *   3. Known bad fact: the tax record repeats the year 1999 for condominium buildings, so that
 *      year is removed before anything shows or colours it.
 * Connection: areaData.ts loads the inputs and calls buildAreaIndex(); RoofCard.tsx, colourBy.ts
 *   and the tour read the result.
 */
type Coord = [number, number];
export const NEAR_PARCEL_M = 12;
export const NEAR_LISTING_M = 30;

export type AttachedHome = { home: Home; evidence: ListingEvidence | undefined; where: "in" | "near" };
export type AreaBuilding = {
  footprintId: string;
  height: number;
  heightSource: string;
  /** Where the roof card is anchored: a point on the roof, [lng, lat]. */
  anchor: Coord;
  /** City residential parcels joined to this footprint: the one with a listed home first, then most units. */
  parcels: { building: Building; join: "inside" | "nearest" }[];
  homes: AttachedHome[];
};
export type AreaIndex = {
  areaId: string;
  buildings: Map<string, AreaBuilding>;
  byParcel: Map<string, string>;
  counts: { footprints: number; withParcel: number; withHomes: number; homes: number; nonHousingHomes: number };
};

/** Syntax: returns a copy with the year blanked. Logic: rule 3 above. Connection: buildAreaIndex. */
export function cleanBuilding(b: Building): Building {
  if (b.buildingType.value === "Condominium building" && b.yearBuilt.value === 1999)
    return { ...b, yearBuilt: { value: null, state: "data_unavailable", note: "The tax record repeats 1999 for condominium buildings, so the year is not shown." } };
  return b;
}

type Box = { f: GeoJSON.Feature; minX: number; minY: number; maxX: number; maxY: number };
const ringsOf = (g: GeoJSON.Geometry): number[][][] =>
  g.type === "Polygon" ? g.coordinates : g.type === "MultiPolygon" ? g.coordinates.flat() : [];
function boxes(features: GeoJSON.Feature[]): Box[] {
  return features.map((f) => {
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (const ring of ringsOf(f.geometry)) for (const [x, y] of ring) {
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }
    return { f, minX, minY, maxX, maxY };
  });
}
/** About 0.0004 degrees is 33 to 45 m in Boston: the pad for "near" bounding-box candidates. */
const PAD = 0.0004;
function locate(point: Coord, all: Box[], nearM: number): { id: string; how: "inside" | "nearest" } | null {
  let best: { id: string; d: number } | null = null;
  for (const b of all) {
    if (point[0] < b.minX - PAD || point[0] > b.maxX + PAD || point[1] < b.minY - PAD || point[1] > b.maxY + PAD) continue;
    const id = String(b.f.properties?.id);
    if (insideFootprint(point, b.f.geometry)) return { id, how: "inside" };
    const d = metresToFootprint(point, b.f.geometry);
    if (d <= nearM && (!best || d < best.d)) best = { id, d };
  }
  return best ? { id: best.id, how: "nearest" } : null;
}
/** Syntax: the footprint's centre if it lies inside the shape, else the middle of its first edge.
 *  Logic: an L-shaped building's centre can fall in its courtyard; the card must sit on a roof. */
function roofAnchor(f: GeoJSON.Feature): Coord {
  const c = footprintCentre(f.geometry);
  if (c && insideFootprint(c, f.geometry)) return c;
  const ring = ringsOf(f.geometry)[0] ?? [];
  if (ring.length >= 2) {
    const far = ring[Math.floor(ring.length / 2)];
    const mid: Coord = [(ring[0][0] + far[0]) / 2, (ring[0][1] + far[1]) / 2];
    if (insideFootprint(mid, f.geometry)) return mid;
    return [ring[0][0], ring[0][1]];
  }
  return c ?? [0, 0];
}

export function buildAreaIndex(
  areaId: string,
  footprints: GeoJSON.Feature[],
  parcels: Building[],
  homes: Home[],
  evidenceFor: (id: string) => ListingEvidence | undefined,
): AreaIndex {
  const mine = footprints.filter((f) => f.properties?.area === areaId);
  const all = boxes(mine);
  const buildings = new Map<string, AreaBuilding>();
  for (const f of mine) {
    const id = String(f.properties?.id);
    const height = Number(f.properties?.height);
    buildings.set(id, {
      footprintId: id,
      height: Number.isFinite(height) ? height : 10,
      heightSource: String(f.properties?.heightSource ?? "default"),
      anchor: roofAnchor(f),
      parcels: [],
      homes: [],
    });
  }
  const byParcel = new Map<string, string>();
  for (const raw of parcels) {
    const hit = locate([raw.location.lon, raw.location.lat], all, NEAR_PARCEL_M);
    if (!hit) continue;
    buildings.get(hit.id)!.parcels.push({ building: cleanBuilding(raw), join: hit.how });
    byParcel.set(raw.id, hit.id);
  }
  const residential = new Set(parcels.map((p) => p.id));
  let attached = 0, nonHousing = 0;
  for (const home of homes) {
    if (!home.listing) continue;
    const evidence = evidenceFor(home.id) ?? home.evidence;
    const verified = evidence?.parcel.match === "verified" ? evidence.parcel.parcelId : null;
    if (verified) {
      if (!residential.has(verified)) {
        nonHousing++;
        continue;
      }
      const footprintId = byParcel.get(verified);
      if (footprintId) {
        buildings.get(footprintId)!.homes.push({ home, evidence, where: "in" });
        attached++;
      }
      continue;
    }
    const hit = locate([home.listing.longitude, home.listing.latitude], all, NEAR_LISTING_M);
    if (hit) {
      buildings.get(hit.id)!.homes.push({ home, evidence, where: "near" });
      attached++;
    }
  }
  let withParcel = 0, withHomes = 0;
  for (const b of buildings.values()) {
    b.homes.sort((x, y) => x.home.rent - y.home.rent);
    // The parcel a listed home is matched to comes first, then the one with the most units.
    const listed = new Set(b.homes.map((h) => h.evidence?.parcel.parcelId));
    b.parcels.sort(
      (x, y) =>
        Number(listed.has(y.building.id)) - Number(listed.has(x.building.id)) ||
        (y.building.unitsInBuilding.value ?? 0) - (x.building.unitsInBuilding.value ?? 0),
    );
    if (b.parcels.length) withParcel++;
    if (b.homes.length) withHomes++;
  }
  return { areaId, buildings, byParcel, counts: { footprints: mine.length, withParcel, withHomes, homes: attached, nonHousingHomes: nonHousing } };
}

/**
 * @summary One number per building for a colour mode, or null when the data has none.
 * Syntax: a switch over the mode; `median` of the rents listed in the building.
 * Logic: rent = the middle asking rent of the homes listed in the building (Sept 2026 ads);
 *   violations = City reports on record since December 2021 (RentSmart), summed over the
 *   building's parcels; year = year built from the tax record (condominium 1999 removed).
 *   A building with no parcel record or no listing returns null and is drawn neutral.
 * Connection: colourBy.ts turns these into bins and paints them with feature state.
 */
const median = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b);
  return s.length ? (s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2) : null;
};
export function colourValue(b: AreaBuilding, mode: ColourMode): number | null {
  if (mode === "rent") return median(b.homes.map((h) => h.home.rent));
  if (!b.parcels.length) return null;
  if (mode === "violations") return b.parcels.reduce((n, p) => n + (p.building.records.rentsmart.total ?? 0), 0);
  const years = b.parcels.map((p) => p.building.yearBuilt.value).filter((y): y is number => typeof y === "number" && y > 1600);
  return years.length ? Math.min(...years) : null;
}

export type ColourScale = { mode: ColourMode; breaks: number[]; colours: string[]; withData: number; total: number };
const ramps: Record<ColourMode, string[]> = {
  // Light to dark single-hue ramps from the brand palette (sand to forest, sand to brick, deep brown to cream).
  rent: ["#DCEBDD", "#A9CDB0", "#6FAE83", "#3F8A5E", "#1F6B45"],
  violations: ["#F3E6DA", "#E8C4A6", "#D99A6C", "#B5583F", "#7A2E22"],
  year: ["#5B4336", "#8A6B58", "#B79B86", "#DCC7B5", "#F3E9DF"],
};
export const noDataColour = "#CFCAC2";
/** Syntax: quantile breaks (four cut points for five bins) over the values that exist.
 *  Logic: quantiles keep every colour in use even when a few buildings have very large counts. */
export function colourScale(index: AreaIndex, mode: ColourMode): ColourScale {
  const values = [...index.buildings.values()].map((b) => colourValue(b, mode)).filter((v): v is number => v !== null).sort((a, b) => a - b);
  const at = (q: number) => values[Math.min(values.length - 1, Math.floor(q * values.length))] ?? 0;
  const breaks = [...new Set([at(0.2), at(0.4), at(0.6), at(0.8)])];
  return { mode, breaks, colours: ramps[mode], withData: values.length, total: index.buildings.size };
}
export function colourFor(scale: ColourScale, value: number | null): string {
  if (value === null) return noDataColour;
  let bin = 0;
  while (bin < scale.breaks.length && value > scale.breaks[bin]) bin++;
  // Fewer distinct breaks than four: spread the bins over the ramp so both ends are still used.
  const step = scale.breaks.length ? (scale.colours.length - 1) / scale.breaks.length : 0;
  return scale.colours[Math.round(bin * step)];
}
