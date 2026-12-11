import { localFrame } from "./roads";

/**
 * @summary Keeps a free walker out of buildings: a move that would end inside a footprint slides
 *   along the wall it hit instead.
 * Syntax: footprints become rings of local metres (a Float64Array of x, y pairs) with a bounding
 *   box, filed in a grid of 40 m cells. `resolve(fx, fy, tx, ty, out)` writes the allowed end
 *   point into `out` and allocates nothing.
 * Logic: 1) the wanted end point is outside every footprint: allowed. 2) the walker is already
 *   inside one (the walk began over a roof): allowed, so nobody is ever trapped. 3) otherwise
 *   find the wall of that footprint nearest the wanted point, keep only the part of the step that
 *   runs along the wall, and allow that if it is clear; if not, stay.
 * Connection: built once per area by Walk.tsx from the footprints; called by walk/engine.ts on
 *   every free-walk step. Street walking does not need it (streets do not cross buildings).
 */
type Poly = { ring: Float64Array; box: [number, number, number, number] };
export type Collider = {
  resolve(fx: number, fy: number, tx: number, ty: number, out: [number, number]): void;
  /** True when the point and four points `pad` metres around it are outside every building. */
  open(x: number, y: number, pad: number): boolean;
};

const CELL = 40;

export function buildCollider(origin: [number, number], features: GeoJSON.Feature[]): Collider {
  const { toLocal } = localFrame(origin);
  const grid = new Map<string, Poly[]>();
  for (const f of features) {
    const g = f.geometry;
    const polys = g.type === "Polygon" ? [g.coordinates] : g.type === "MultiPolygon" ? g.coordinates : [];
    for (const poly of polys) {
      const outer = poly[0];
      if (!outer || outer.length < 4) continue;
      const ring = new Float64Array(outer.length * 2);
      let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
      outer.forEach(([lng, lat], i) => {
        const [x, y] = toLocal(lng, lat);
        ring[i * 2] = x;
        ring[i * 2 + 1] = y;
        minX = Math.min(minX, x);
        maxX = Math.max(maxX, x);
        minY = Math.min(minY, y);
        maxY = Math.max(maxY, y);
      });
      const p: Poly = { ring, box: [minX, minY, maxX, maxY] };
      for (let cx = Math.floor(minX / CELL); cx <= Math.floor(maxX / CELL); cx++)
        for (let cy = Math.floor(minY / CELL); cy <= Math.floor(maxY / CELL); cy++) {
          const k = cx + "," + cy;
          (grid.get(k) ?? grid.set(k, []).get(k)!).push(p);
        }
    }
  }
  const inside = (x: number, y: number, ring: Float64Array) => {
    let hit = false;
    for (let i = 0, j = ring.length / 2 - 1; i < ring.length / 2; j = i++) {
      const xi = ring[i * 2], yi = ring[i * 2 + 1], xj = ring[j * 2], yj = ring[j * 2 + 1];
      if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) hit = !hit;
    }
    return hit;
  };
  const at = (x: number, y: number): Poly | null => {
    for (const p of grid.get(Math.floor(x / CELL) + "," + Math.floor(y / CELL)) ?? [])
      if (x >= p.box[0] && x <= p.box[2] && y >= p.box[1] && y <= p.box[3] && inside(x, y, p.ring)) return p;
    return null;
  };
  return {
    open: (x, y, pad) => !at(x, y) && !at(x + pad, y) && !at(x - pad, y) && !at(x, y + pad) && !at(x, y - pad),
    resolve(fx, fy, tx, ty, out) {
      out[0] = tx;
      out[1] = ty;
      const wall = at(tx, ty);
      if (!wall || at(fx, fy)) return;
      // The wall nearest the wanted point, and its direction.
      const ring = wall.ring;
      let bestD = Infinity, wx = 1, wy = 0;
      for (let i = 0, j = ring.length / 2 - 1; i < ring.length / 2; j = i++) {
        const ax = ring[j * 2], ay = ring[j * 2 + 1], ex = ring[i * 2] - ax, ey = ring[i * 2 + 1] - ay;
        const len2 = ex * ex + ey * ey;
        if (len2 < 1e-6) continue;
        const t = Math.max(0, Math.min(1, ((tx - ax) * ex + (ty - ay) * ey) / len2));
        const d = Math.hypot(ax + ex * t - tx, ay + ey * t - ty);
        if (d < bestD) {
          bestD = d;
          const len = Math.sqrt(len2);
          wx = ex / len;
          wy = ey / len;
        }
      }
      const along = (tx - fx) * wx + (ty - fy) * wy;
      const sx = fx + wx * along, sy = fy + wy * along;
      if (at(sx, sy)) {
        out[0] = fx;
        out[1] = fy;
      } else {
        out[0] = sx;
        out[1] = sy;
      }
    },
  };
}
