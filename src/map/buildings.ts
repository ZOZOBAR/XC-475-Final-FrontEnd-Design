import type { Building } from "../../backend/address.mjs";
import type { Home } from "../data/demo";
import type { ListingEvidence } from "../data/listingEvidence";
import { footprintCentre, insideFootprint, metresToFootprint } from "../components/mapGame";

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
/**
 * @summary A coarse grid over the footprints, so a point is tested against the few boxes near
 *   it instead of every building of the area.
 * Syntax: `WeakMap` keeps one grid per box list and lets it be freed with the list; a cell is
 *   0.002 degrees (about 160 to 220 m); each box is filed, padded, in every cell it touches.
 * Logic (brief 19 §2): Brighton is 4,300 parcels against 6,600 footprints: 28 million box tests
 *   froze the page for a tenth of a second. Each cell's list keeps the file order, so the
 *   answer ("the first footprint that contains the point, else the nearest") is unchanged.
 * Connection: locate() below.
 */
const CELL = 0.002;
const grids = new WeakMap<Box[], Map<string, Box[]>>();
function gridOf(all: Box[]): Map<string, Box[]> {
  let grid = grids.get(all);
  if (grid) return grid;
  grid = new Map();
  for (const b of all) {
    for (let x = Math.floor((b.minX - PAD) / CELL); x <= Math.floor((b.maxX + PAD) / CELL); x++)
      for (let y = Math.floor((b.minY - PAD) / CELL); y <= Math.floor((b.maxY + PAD) / CELL); y++) {
        const key = x + ":" + y;
        const cell = grid.get(key);
        if (cell) cell.push(b);
        else grid.set(key, [b]);
      }
  }
  grids.set(all, grid);
  return grid;
}
function locate(point: Coord, all: Box[], nearM: number): { id: string; how: "inside" | "nearest" } | null {
  let best: { id: string; d: number } | null = null;
  for (const b of gridOf(all).get(Math.floor(point[0] / CELL) + ":" + Math.floor(point[1] / CELL)) ?? []) {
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

/**
 * @summary The join, written so it can pause: the same steps as before, as a generator.
 * Syntax: `function*` with a `yield` wherever more than `SLICE_MS` have passed; the finished
 *   index is the generator's return value. buildAreaIndex() runs it in one go (same result as
 *   always); buildAreaIndexSliced() gives the browser a frame between slices.
 * Logic (brief 19 §2): Brighton's join (6,600 footprints, 4,300 parcels) took a tenth of a
 *   second in one piece, which is a visible hitch while the camera is flying in.
 * Connection: areaData.ts awaits buildAreaIndexSliced().
 */
const SLICE_MS = 6;
export function buildAreaIndex(...args: Parameters<typeof indexSteps>): AreaIndex {
  const steps = indexSteps(...args);
  for (;;) {
    const step = steps.next();
    if (step.done) return step.value;
  }
}
export async function buildAreaIndexSliced(...args: Parameters<typeof indexSteps>): Promise<AreaIndex> {
  const steps = indexSteps(...args);
  for (;;) {
    const step = steps.next();
    if (step.done) return step.value;
    await new Promise((resume) => setTimeout(resume, 0));
  }
}
function* indexSteps(
  areaId: string,
  footprints: GeoJSON.Feature[],
  parcels: Building[],
  homes: Home[],
  evidenceFor: (id: string) => ListingEvidence | undefined,
): Generator<void, AreaIndex, void> {
  let sliceStart = performance.now();
  const due = () => performance.now() - sliceStart > SLICE_MS;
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
    if (due()) {
      yield;
      sliceStart = performance.now();
    }
  }
  const byParcel = new Map<string, string>();
  for (const raw of parcels) {
    if (due()) {
      yield;
      sliceStart = performance.now();
    }
    const hit = locate([raw.location.lon, raw.location.lat], all, NEAR_PARCEL_M);
    if (!hit) continue;
    buildings.get(hit.id)!.parcels.push({ building: cleanBuilding(raw), join: hit.how });
    byParcel.set(raw.id, hit.id);
  }
  const residential = new Set(parcels.map((p) => p.id));
  let attached = 0, nonHousing = 0;
  yield;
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
  yield;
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
