import type * as THREE from "three";
import type { Map as MapLibreMap } from "maplibre-gl";
import type { LayerContext } from "../types";
import { CITY_ID } from "../../cityArea";

/**
 * @summary Small helpers the three.js layers share: polygons from the map's vector tiles,
 *   point-in-polygon, a repeatable random number, and the GLSL that sizes a point in metres.
 * Syntax: `map.querySourceFeatures(source, { sourceLayer })` returns the features of the tiles
 *   loaded right now (pieces clipped per tile, in lng/lat). `SIZE_GLSL` is a string pasted into
 *   vertex shaders.
 * Logic: the map's camera matrix is MapLibre's, so three.js's usual "size attenuation" does not
 *   apply. `nxPixels` projects the point and two points `size` metres away (up and east) and
 *   returns the larger distance in device pixels: correct at any zoom and tilt.
 * Connection: used by models.ts (trees), water.ts, weather.ts and night.ts.
 */
export type Rings = [number, number][][];
export function tilePolygons(map: MapLibreMap, sourceLayer: string, bounds: [number, number, number, number], classes?: string[]): Rings[] {
  const [w, s, e, n] = bounds;
  const out: Rings[] = [];
  let features: GeoJSON.Feature[];
  try {
    features = map.querySourceFeatures("openmaptiles", { sourceLayer }) as unknown as GeoJSON.Feature[];
  } catch {
    return out;
  }
  for (const f of features) {
    if (classes && !classes.includes(String(f.properties?.class))) continue;
    const g = f.geometry;
    const polys = g.type === "Polygon" ? [g.coordinates] : g.type === "MultiPolygon" ? g.coordinates : [];
    for (const poly of polys) {
      const outer = poly[0];
      if (!outer || outer.length < 4) continue;
      let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
      for (const [x, y] of outer) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
      if (maxX < w || minX > e || maxY < s || minY > n) continue;
      out.push(poly as Rings);
    }
  }
  return out;
}
/** Even-odd test of a point against one polygon with holes. */
export function inRings(x: number, y: number, rings: ArrayLike<ArrayLike<number>>[]): boolean {
  let inside = false;
  for (const ring of rings) {
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const xi = ring[i][0], yi = ring[i][1], xj = ring[j][0], yj = ring[j][1];
      if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
    }
  }
  return inside;
}
/** A repeatable number in 0..1 from two integers (so trees and lights do not move between visits). */
export const hash = (a: number, b: number) => {
  const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return v - Math.floor(v);
};
/** Outer rings and holes of a footprint feature, in lng/lat. */
export const featurePolygons = (f: GeoJSON.Feature): Rings[] =>
  f.geometry.type === "Polygon" ? [f.geometry.coordinates as Rings] : f.geometry.type === "MultiPolygon" ? (f.geometry.coordinates as Rings[]) : [];
/** Triangulates one polygon (with holes) given in scene x/z; returns the flat vertex list and triangle indices. */
export function triangulate(T: typeof THREE, rings: THREE.Vector2[][]): { points: THREE.Vector2[]; triangles: number[][] } {
  const clean = rings.map((r) => (r.length > 1 && r[0].equals(r[r.length - 1]) ? r.slice(0, -1) : r)).filter((r) => r.length >= 3);
  if (!clean.length) return { points: [], triangles: [] };
  const [contour, ...holes] = clean;
  return { points: clean.flat(), triangles: T.ShapeUtils.triangulateShape(contour, holes) };
}
/** Rings of one polygon to scene x/z points. */
export const toPlan = (ctx: LayerContext, rings: Rings) => {
  const v = new ctx.THREE.Vector3();
  return rings.map((ring) => ring.map(([lng, lat]) => {
    ctx.toScene(lng, lat, 0, v);
    return new ctx.THREE.Vector2(v.x, v.z);
  }));
};
/**
 * @summary How far from the scene's origin (metres, each axis) the live layers keep asking their feed.
 * Syntax: reads ctx.area.bounds through toScene. Logic (brief 21): one area keeps the old 2,600 m;
 *   the whole city (cityArea.ts) reaches its own edges plus 1.5 km, so Brighton's buses are asked
 *   for too. Connection: buses.ts and bikes.ts update().
 */
export function liveReach(ctx: LayerContext): number {
  if (ctx.area.id !== CITY_ID) return 2600;
  const [w, s, e, n] = ctx.area.bounds;
  const a = ctx.toScene(w, s), b = ctx.toScene(e, n);
  return Math.max(Math.abs(a.x), Math.abs(b.x), Math.abs(a.z), Math.abs(b.z)) + 1500;
}
export const SIZE_GLSL = `
uniform vec2 uViewport;
float nxPixels(vec3 world, float size) {
  mat4 m = projectionMatrix * modelViewMatrix;
  vec4 a = m * vec4(world, 1.0);
  vec4 b = m * vec4(world + vec3(0.0, size, 0.0), 1.0);
  vec4 c = m * vec4(world + vec3(size, 0.0, 0.0), 1.0);
  vec2 pa = a.xy / a.w;
  float up = length((b.xy / b.w - pa) * uViewport) * 0.5;
  float east = length((c.xy / c.w - pa) * uViewport) * 0.5;
  return max(up, east);
}`;
