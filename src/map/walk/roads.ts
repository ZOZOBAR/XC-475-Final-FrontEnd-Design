import type { Map as MapLibreMap } from "maplibre-gl";
import { toLines } from "../../components/walkMode";

/**
 * @summary The street network for "Walk this street": road centre lines read from the map's own
 *   tiles, turned into short straight pieces in local metres with a grid for fast lookups.
 * Syntax: a `Seg` is one straight piece from (ax, ay) to (bx, by) in metres east and north of
 *   `origin`; (hx, hy) is its unit direction and `len` its length. `grid` maps a cell key to the
 *   pieces that touch that cell. `Out` is one way a walker can leave a point: which piece, where
 *   on it (`u`, metres from its start) and in which direction (`sign`).
 * Logic: `map.querySourceFeatures` returns the road lines already downloaded for drawing
 *   (OpenStreetMap data in OpenFreeMap tiles), so nothing new is fetched and nothing is invented.
 *   Only streets a person can walk are kept (the same classes the older walk used: primary,
 *   secondary, tertiary, residential and pedestrian streets, no tunnels, no service alleys).
 *   Tiles cut roads at their borders and repeat pieces, so junctions are found by distance, not
 *   by shared ids: `outgoing(p)` lists every direction that leaves within JOIN metres of a point
 *   and merges near-identical ones. Street names come from the tiles' separate name lines; each
 *   piece takes the name of the nearest name line within 14 m of its middle.
 * Connection: built by Walk.tsx when a street walk starts and again when new tiles arrive;
 *   walk/engine.ts moves along it.
 */
export type Seg = { ax: number; ay: number; bx: number; by: number; hx: number; hy: number; len: number; name: string | null };
export type Out = { seg: Seg; u: number; sign: 1 | -1; dx: number; dy: number };
export type RoadNet = {
  origin: [number, number];
  segs: Seg[];
  /** The nearest point on any street within `max` metres, or null. */
  snap(x: number, y: number, max: number): { seg: Seg; u: number; d: number } | null;
  /** Every direction that leaves the point (x, y), duplicates merged. */
  outgoing(x: number, y: number): Out[];
};

const CELL = 30; // metres
const JOIN = 2.4; // two line ends closer than this are one junction
const key = (cx: number, cy: number) => cx + "," + cy;

/** Syntax: metres per degree at a latitude. Logic: a flat local map is exact to centimetres over a neighbourhood. */
export function localFrame(origin: [number, number]) {
  const kx = Math.cos((origin[1] * Math.PI) / 180) * 111320,
    ky = 110540;
  return {
    toLocal: (lng: number, lat: number): [number, number] => [(lng - origin[0]) * kx, (lat - origin[1]) * ky],
    toLngLat: (x: number, y: number): [number, number] => [origin[0] + x / kx, origin[1] + y / ky],
  };
}

/** Syntax: the closest point on a piece to (x, y). Returns metres along the piece and the distance. */
function project(seg: Seg, x: number, y: number) {
  const u = Math.max(0, Math.min(seg.len, (x - seg.ax) * seg.hx + (y - seg.ay) * seg.hy));
  return { u, d: Math.hypot(seg.ax + seg.hx * u - x, seg.ay + seg.hy * u - y) };
}

export function buildRoadNet(
  origin: [number, number],
  lines: { coords: [number, number][] }[],
  names: { name: string; coords: [number, number][] }[],
): RoadNet {
  const { toLocal } = localFrame(origin);
  // Name lines into a grid of their own, so each street piece finds its name without a full scan.
  const nameGrid = new Map<string, { name: string; seg: Seg }[]>();
  const piece = (a: [number, number], b: [number, number]): Seg | null => {
    const [ax, ay] = toLocal(a[0], a[1]),
      [bx, by] = toLocal(b[0], b[1]);
    const len = Math.hypot(bx - ax, by - ay);
    return len < 0.3 ? null : { ax, ay, bx, by, hx: (bx - ax) / len, hy: (by - ay) / len, len, name: null };
  };
  const cellsOf = (seg: Seg, each: (k: string) => void) => {
    const x0 = Math.floor(Math.min(seg.ax, seg.bx) / CELL), x1 = Math.floor(Math.max(seg.ax, seg.bx) / CELL);
    const y0 = Math.floor(Math.min(seg.ay, seg.by) / CELL), y1 = Math.floor(Math.max(seg.ay, seg.by) / CELL);
    for (let cx = x0; cx <= x1; cx++) for (let cy = y0; cy <= y1; cy++) each(key(cx, cy));
  };
  for (const line of names)
    for (let i = 0; i < line.coords.length - 1; i++) {
      const seg = piece(line.coords[i], line.coords[i + 1]);
      if (seg) cellsOf(seg, (k) => (nameGrid.get(k) ?? nameGrid.set(k, []).get(k)!).push({ name: line.name, seg }));
    }
  const nameAt = (x: number, y: number) => {
    let best: string | null = null, bestD = 14;
    const cx = Math.floor(x / CELL), cy = Math.floor(y / CELL);
    for (let i = cx - 1; i <= cx + 1; i++) for (let j = cy - 1; j <= cy + 1; j++)
      for (const n of nameGrid.get(key(i, j)) ?? []) {
        const d = project(n.seg, x, y).d;
        if (d < bestD) {
          bestD = d;
          best = n.name;
        }
      }
    return best;
  };

  const segs: Seg[] = [];
  const grid = new Map<string, Seg[]>();
  const seen = new Set<string>();
  for (const line of lines)
    for (let i = 0; i < line.coords.length - 1; i++) {
      const seg = piece(line.coords[i], line.coords[i + 1]);
      if (!seg) continue;
      // The same piece arrives once per tile that holds it: keep one (rounded to 0.5 m, either direction).
      const r = (v: number) => Math.round(v * 2);
      const a = r(seg.ax) + ":" + r(seg.ay), b = r(seg.bx) + ":" + r(seg.by);
      const id = a < b ? a + "|" + b : b + "|" + a;
      if (seen.has(id)) continue;
      seen.add(id);
      seg.name = nameAt((seg.ax + seg.bx) / 2, (seg.ay + seg.by) / 2);
      segs.push(seg);
      cellsOf(seg, (k) => (grid.get(k) ?? grid.set(k, []).get(k)!).push(seg));
    }

  const near = (x: number, y: number, reach: number, each: (seg: Seg) => void) => {
    const x0 = Math.floor((x - reach) / CELL), x1 = Math.floor((x + reach) / CELL);
    const y0 = Math.floor((y - reach) / CELL), y1 = Math.floor((y + reach) / CELL);
    const done = new Set<Seg>();
    for (let cx = x0; cx <= x1; cx++) for (let cy = y0; cy <= y1; cy++)
      for (const seg of grid.get(key(cx, cy)) ?? []) {
        if (done.has(seg)) continue;
        done.add(seg);
        each(seg);
      }
  };

  return {
    origin,
    segs,
    snap(x, y, max) {
      let best: { seg: Seg; u: number; d: number } | null = null;
      // Named streets win a near tie, so a walk starts on a street the HUD can name.
      const score = (seg: Seg, d: number) => d + (seg.name ? 0 : 12);
      near(x, y, max, (seg) => {
        const p = project(seg, x, y);
        if (p.d <= max && (!best || score(seg, p.d) < score(best.seg, best.d))) best = { seg, u: p.u, d: p.d };
      });
      return best;
    },
    outgoing(x, y) {
      const found: Out[] = [];
      near(x, y, JOIN, (seg) => {
        const da = Math.hypot(seg.ax - x, seg.ay - y), db = Math.hypot(seg.bx - x, seg.by - y);
        if (da <= JOIN && da <= db) found.push({ seg, u: 0, sign: 1, dx: seg.hx, dy: seg.hy });
        else if (db <= JOIN) found.push({ seg, u: seg.len, sign: -1, dx: -seg.hx, dy: -seg.hy });
        else {
          // A street that passes through this point without a corner here: both ways are open.
          const p = project(seg, x, y);
          if (p.d <= JOIN * 0.7) {
            found.push({ seg, u: p.u, sign: 1, dx: seg.hx, dy: seg.hy });
            found.push({ seg, u: p.u, sign: -1, dx: -seg.hx, dy: -seg.hy });
          }
        }
      });
      // Near-identical directions (tile overlaps) become one: keep the longer run ahead.
      const kept: Out[] = [];
      const ahead = (o: Out) => (o.sign === 1 ? o.seg.len - o.u : o.u);
      for (const o of found.sort((p, q) => ahead(q) - ahead(p)))
        if (!kept.some((k) => k.dx * o.dx + k.dy * o.dy > 0.978)) kept.push(o); // within about 12 degrees
      return kept;
    },
  };
}

/**
 * Syntax: reads the tiles that are already loaded; `filter` is a MapLibre expression.
 * Logic: see the summary. Returns null when the tiles hold no street yet (the caller tries again).
 * Connection: Walk.tsx on start, and when the "openmaptiles" source reports new tiles.
 */
export function readRoadNet(map: MapLibreMap, origin: [number, number]): RoadNet | null {
  const lineFeatures = map.querySourceFeatures("openmaptiles", {
    sourceLayer: "transportation",
    filter: [
      "all",
      ["!=", ["get", "brunnel"], "tunnel"],
      [
        "any",
        ["in", ["get", "class"], ["literal", ["primary", "secondary", "tertiary", "minor"]]],
        ["all", ["==", ["get", "class"], "path"], ["==", ["get", "subclass"], "pedestrian"]],
      ],
    ],
  });
  if (!lineFeatures.length) return null;
  const nameFeatures = map.querySourceFeatures("openmaptiles", { sourceLayer: "transportation_name" });
  const names = nameFeatures.flatMap((f) => {
    const name = f.properties?.name;
    return name ? toLines([f]).map((l) => ({ name: String(name), coords: l.coords })) : [];
  });
  return buildRoadNet(origin, toLines(lineFeatures), names);
}
