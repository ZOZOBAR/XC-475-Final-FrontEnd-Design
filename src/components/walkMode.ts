/**
 * @summary Pure geometry for walk mode: snap to a road centreline, step along it, find turns.
 * Syntax: coordinates are [longitude, latitude]; `Pos` points at a vertex span of one line
 *   (`segment`, fraction `t`) plus a travel direction `dir` (+1 toward higher indexes). Distances
 *   use a local equirectangular approximation (longitude scaled by cos(latitude)), which is
 *   accurate to well under a metre at street scale.
 * Logic: the map's vector tiles already contain road LineStrings (OpenMapTiles `transportation`)
 *   and separate name lines (`transportation_name`). CityMap reads them with querySourceFeatures
 *   and hands them here; nothing is fetched or invented. `stepAlong` moves ~8 m, crossing vertices
 *   and stopping at a line's end; `turnsAt` lists other roads within a few metres so the HUD can
 *   offer up to four named turns.
 * Connection: used only by CityMap.tsx walk mode (brief 02 §6a). Street View links in the HUD use
 *   the current point from `pointOf`.
 */
export type Coord = [number, number];
export type RoadLine = { id: string; coords: Coord[] };
export type NamedLine = { name: string; coords: Coord[] };
export type Pos = { line: RoadLine; segment: number; t: number; dir: 1 | -1 };

const M_PER_DEG_LAT = 111320;
const scale = (lat: number) => Math.cos((lat * Math.PI) / 180);
/** Planar metres between two coordinates (local approximation). */
export function metres(a: Coord, b: Coord): number {
  const k = scale((a[1] + b[1]) / 2);
  const dx = (b[0] - a[0]) * M_PER_DEG_LAT * k,
    dy = (b[1] - a[1]) * M_PER_DEG_LAT;
  return Math.hypot(dx, dy);
}
/** Compass bearing in degrees from a to b (0 = north, 90 = east). */
export function bearing(a: Coord, b: Coord): number {
  const k = scale((a[1] + b[1]) / 2);
  const dx = (b[0] - a[0]) * k,
    dy = b[1] - a[1];
  return ((Math.atan2(dx, dy) * 180) / Math.PI + 360) % 360;
}
/** Flattens GeoJSON LineString/MultiLineString geometries into simple lines. */
export function toLines(
  features: { id?: string | number; properties?: Record<string, unknown> | null; geometry: GeoJSON.Geometry }[],
): RoadLine[] {
  const out: RoadLine[] = [];
  const seen = new Set<string>();
  features.forEach((f, i) => {
    const parts =
      f.geometry.type === "LineString"
        ? [f.geometry.coordinates]
        : f.geometry.type === "MultiLineString"
          ? f.geometry.coordinates
          : [];
    parts.forEach((coords, j) => {
      if (coords.length < 2) return;
      // Tiles repeat features at their borders; drop exact duplicates by first/last vertex.
      const key = coords[0].join(",") + "|" + coords[coords.length - 1].join(",") + "|" + coords.length;
      if (seen.has(key)) return;
      seen.add(key);
      out.push({ id: String(f.id ?? i) + ":" + j, coords: coords as Coord[] });
    });
  });
  return out;
}
/** Closest point on segment ab to p, as a fraction t in [0,1] and the point itself. */
function projectOnSegment(p: Coord, a: Coord, b: Coord): { t: number; point: Coord } {
  const k = scale(p[1]);
  const ax = a[0] * k, ay = a[1], bx = b[0] * k, by = b[1], px = p[0] * k, py = p[1];
  const dx = bx - ax, dy = by - ay;
  const len2 = dx * dx + dy * dy;
  const t = len2 ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / len2)) : 0;
  return { t, point: [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t] };
}
/** Geographic point for a position. */
export function pointOf(pos: Pos): Coord {
  const a = pos.line.coords[pos.segment],
    b = pos.line.coords[pos.segment + 1];
  return [a[0] + (b[0] - a[0]) * pos.t, a[1] + (b[1] - a[1]) * pos.t];
}
/** Heading of travel at a position (direction along the segment in `dir`). */
export function headingOf(pos: Pos): number {
  const a = pos.line.coords[pos.segment],
    b = pos.line.coords[pos.segment + 1];
  return pos.dir === 1 ? bearing(a, b) : bearing(b, a);
}
/** Nearest road position to a tapped point, or null when nothing is within `maxMetres`. */
export function snapToRoad(p: Coord, lines: RoadLine[], maxMetres = 40): Pos | null {
  let best: { d: number; pos: Pos } | null = null;
  for (const line of lines)
    for (let s = 0; s < line.coords.length - 1; s++) {
      const { t, point } = projectOnSegment(p, line.coords[s], line.coords[s + 1]);
      const d = metres(p, point);
      if (!best || d < best.d) best = { d, pos: { line, segment: s, t, dir: 1 } };
    }
  return best && best.d <= maxMetres ? best.pos : null;
}
/** Moves `distance` metres along the line in `pos.dir`; returns the new position and whether the line ended. */
export function stepAlong(pos: Pos, distance: number): { pos: Pos; ended: boolean } {
  let { segment, t } = pos;
  const { line, dir } = pos;
  let remaining = distance;
  for (let guard = 0; guard < 500 && remaining > 0; guard++) {
    const a = line.coords[segment],
      b = line.coords[segment + 1];
    const segLen = metres(a, b);
    const ahead = dir === 1 ? (1 - t) * segLen : t * segLen;
    if (remaining <= ahead) {
      t += (dir * remaining) / segLen;
      return { pos: { line, segment, t, dir }, ended: false };
    }
    remaining -= ahead;
    const next = segment + dir;
    if (next < 0 || next >= line.coords.length - 1)
      return { pos: { line, segment, t: dir === 1 ? 1 : 0, dir }, ended: true };
    segment = next;
    t = dir === 1 ? 0 : 1;
  }
  return { pos: { line, segment, t, dir }, ended: false };
}
export type Turn = { pos: Pos; heading: number; name: string | null };
/** Other roads passing within `radius` metres of the point, as up to four turn options. */
export function turnsAt(point: Coord, current: RoadLine, lines: RoadLine[], names: NamedLine[], radius = 8): Turn[] {
  const turns: Turn[] = [];
  for (const line of lines) {
    if (line.id === current.id) continue;
    const pos = snapToRoad(point, [line], radius);
    if (!pos) continue;
    const here = pointOf(pos);
    // Offer both directions of a crossing street; skip the one that points straight back.
    for (const dir of [1, -1] as const) {
      const candidate: Pos = { ...pos, dir };
      const probe = stepAlong(candidate, 10);
      if (probe.ended && metres(pointOf(probe.pos), here) < 2) continue;
      turns.push({ pos: candidate, heading: headingOf(candidate), name: nameNear(here, names) });
    }
  }
  // Prefer distinct headings; cap at four chips.
  const picked: Turn[] = [];
  for (const t of turns.sort((a, b) => a.heading - b.heading))
    if (!picked.some((p) => Math.abs(p.heading - t.heading) < 25)) picked.push(t);
  return picked.slice(0, 4);
}
/** Name of the nearest named road line within 20 m, or null. */
export function nameNear(point: Coord, names: NamedLine[]): string | null {
  let best: { d: number; name: string } | null = null;
  for (const n of names)
    for (let s = 0; s < n.coords.length - 1; s++) {
      const { point: q } = projectOnSegment(point, n.coords[s], n.coords[s + 1]);
      const d = metres(point, q);
      if (!best || d < best.d) best = { d, name: n.name };
    }
  return best && best.d <= 20 ? best.name : null;
}
