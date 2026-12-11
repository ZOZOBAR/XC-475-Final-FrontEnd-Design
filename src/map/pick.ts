import * as maplibregl from "maplibre-gl";

/**
 * @summary Finds the building under a screen point by geometry, for when the buildings are
 *   drawn by three.js and MapLibre's own blocks are flattened (brief 17 B).
 * Syntax: everything is in MapLibre's mercator units (x east, y south, z up). `ray` is the
 *   line of sight through the pointer, from near to far. Each building is a prism: its
 *   footprint ring raised to its height.
 * Logic: for each building, 1) cut the ray to the part between the ground and the roof height;
 *   2) seen from above that part is a short segment: the ray hits the building where the
 *   segment starts inside the footprint (it came in through the roof) or first crosses a wall.
 *   The nearest hit wins, so a tall building in front hides the ones behind it, exactly as
 *   drawn. About 1,150 buildings with a bounding-box test first: far under a millisecond.
 * Connection: MapNext.tsx builds one per area and hands `pick` to focus.ts; the ray comes from
 *   SceneLayer.ray(). Decoration (awnings, rooftop props) is not clickable: outline and height are.
 */
type Prism = { id: string; ring: Float64Array; top: number; box: [number, number, number, number] };
export type Ray = { from: [number, number, number]; to: [number, number, number] };

export function createPicker(features: GeoJSON.Feature[], ids: { has(id: string): boolean }) {
  const prisms: Prism[] = [];
  for (const f of features) {
    const id = String(f.properties?.id ?? "");
    if (!ids.has(id)) continue;
    const g = f.geometry;
    const polys = g.type === "Polygon" ? [g.coordinates] : g.type === "MultiPolygon" ? g.coordinates : [];
    for (const poly of polys) {
      const outer = poly[0];
      if (!outer || outer.length < 4) continue;
      const ring = new Float64Array(outer.length * 2);
      let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity, scale = 0;
      outer.forEach(([lng, lat], i) => {
        const m = maplibregl.MercatorCoordinate.fromLngLat([lng, lat], 0);
        if (i === 0) scale = m.meterInMercatorCoordinateUnits();
        ring[i * 2] = m.x;
        ring[i * 2 + 1] = m.y;
        minX = Math.min(minX, m.x);
        maxX = Math.max(maxX, m.x);
        minY = Math.min(minY, m.y);
        maxY = Math.max(maxY, m.y);
      });
      prisms.push({ id, ring, top: (Number(f.properties?.height) || 10) * scale, box: [minX, minY, maxX, maxY] });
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
  return {
    count: prisms.length,
    /** The building hit first along the ray and where (0 = the ray's start, 1 = its end); null for none. Brief 21: lets MapNext ask several areas' pickers and keep the nearest. */
    hit(ray: Ray): { id: string; t: number } | null {
      const [x0, y0, z0] = ray.from;
      const dx = ray.to[0] - x0, dy = ray.to[1] - y0, dz = ray.to[2] - z0;
      if (Math.abs(dz) < 1e-18) return null;
      let best: string | null = null, bestT = Infinity;
      for (const p of prisms) {
        const tA = (p.top - z0) / dz, tB = -z0 / dz;
        const t0 = Math.max(0, Math.min(tA, tB)), t1 = Math.min(1, Math.max(tA, tB));
        if (t0 > t1 || t0 >= bestT) continue;
        const ax = x0 + dx * t0, ay = y0 + dy * t0, bx = x0 + dx * t1, by = y0 + dy * t1;
        if (Math.max(ax, bx) < p.box[0] || Math.min(ax, bx) > p.box[2] || Math.max(ay, by) < p.box[1] || Math.min(ay, by) > p.box[3]) continue;
        let s = inside(ax, ay, p.ring) ? 0 : Infinity;
        if (s !== 0) {
          const ex = bx - ax, ey = by - ay;
          for (let i = 0, j = p.ring.length / 2 - 1; i < p.ring.length / 2; j = i++) {
            const px = p.ring[j * 2], py = p.ring[j * 2 + 1], qx = p.ring[i * 2] - px, qy = p.ring[i * 2 + 1] - py;
            const den = ex * qy - ey * qx;
            if (Math.abs(den) < 1e-30) continue;
            const u = ((px - ax) * qy - (py - ay) * qx) / den, v = ((px - ax) * ey - (py - ay) * ex) / den;
            if (u >= 0 && u <= 1 && v >= 0 && v <= 1 && u < s) s = u;
          }
        }
        if (s === Infinity) continue;
        const t = t0 + s * (t1 - t0);
        if (t < bestT) {
          bestT = t;
          best = p.id;
        }
      }
      return best === null ? null : { id: best, t: bestT };
    },
    pick(ray: Ray): string | null {
      return this.hit(ray)?.id ?? null;
    },
  };
}
export type Picker = ReturnType<typeof createPicker>;
