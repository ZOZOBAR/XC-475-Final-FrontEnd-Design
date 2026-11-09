// All coordinates use GeoJSON order: [longitude, latitude], WGS84 degrees.
export function validPoint(point) {
  return (
    Array.isArray(point) &&
    point.length === 2 &&
    point.every(Number.isFinite) &&
    Math.abs(point[0]) <= 180 &&
    Math.abs(point[1]) <= 90
  );
}

function ringContains([x, y], ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i],
      [xj, yj] = ring[j];
    const cross = (x - xi) * (yj - yi) - (y - yi) * (xj - xi);
    if (
      Math.abs(cross) < 1e-12 &&
      x >= Math.min(xi, xj) &&
      x <= Math.max(xi, xj) &&
      y >= Math.min(yi, yj) &&
      y <= Math.max(yi, yj)
    )
      return true;
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi)
      inside = !inside;
  }
  return inside;
}

export function pointInGeometry(point, geometry) {
  if (!validPoint(point)) return false;
  const polygons =
    geometry.type === "Polygon"
      ? [geometry.coordinates]
      : geometry.type === "MultiPolygon"
        ? geometry.coordinates
        : [];
  return polygons.some(
    ([outer, ...holes]) =>
      ringContains(point, outer) &&
      !holes.some((ring) => ringContains(point, ring)),
  );
}

export function bboxOfGeometry(geometry) {
  const points =
    geometry.type === "Polygon"
      ? geometry.coordinates.flat()
      : geometry.type === "MultiPolygon"
        ? geometry.coordinates.flat(2)
        : [];
  if (!points.length || points.some((point) => !validPoint(point)))
    throw new Error("Invalid polygon coordinates");
  return points.reduce(
    ([w, s, e, n], [x, y]) => [
      Math.min(w, x),
      Math.min(s, y),
      Math.max(e, x),
      Math.max(n, y),
    ],
    [180, 90, -180, -90],
  );
}

export function pointInBbox([x, y], [w, s, e, n]) {
  return x >= w && x <= e && y >= s && y <= n;
}

// Great-circle distance is an approximation, never a route or travel time.
export function haversineKm(a, b) {
  if (!validPoint(a) || !validPoint(b)) throw new Error("Invalid coordinates");
  const rad = (degrees) => (degrees * Math.PI) / 180;
  const h =
    Math.sin(rad(b[1] - a[1]) / 2) ** 2 +
    Math.cos(rad(a[1])) *
      Math.cos(rad(b[1])) *
      Math.sin(rad(b[0] - a[0]) / 2) ** 2;
  return 6371.0088 * 2 * Math.asin(Math.min(1, Math.sqrt(h)));
}

/**
 * @summary Area-weighted centroid of a Polygon or MultiPolygon, in [longitude, latitude].
 * Syntax: the shoelace formula; `cross = x_i*y_j - x_j*y_i` accumulates twice the signed area and
 *   the weighted coordinate sums. Only outer rings are used (holes are rare in planning polygons
 *   and would shift the point very little).
 * Logic: sum every outer ring's signed area and moment, divide once at the end so a MultiPolygon
 *   is weighted by its parts. Falls back to the bounding-box center if the area is ~0.
 * Connection: backend/api.mjs uses it as the "from" point for straight-line commute and transit
 *   distances in /api/neighborhoods/:id/evaluation. It is an approximation of the area, not an
 *   address.
 */
export function centroidOfGeometry(geometry) {
  const rings =
    geometry.type === "Polygon"
      ? [geometry.coordinates[0]]
      : geometry.type === "MultiPolygon"
        ? geometry.coordinates.map((polygon) => polygon[0])
        : [];
  let area = 0,
    cx = 0,
    cy = 0;
  for (const ring of rings)
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const [xi, yi] = ring[i],
        [xj, yj] = ring[j];
      const cross = xj * yi - xi * yj;
      area += cross;
      cx += (xj + xi) * cross;
      cy += (yj + yi) * cross;
    }
  if (Math.abs(area) < 1e-12) {
    const [w, s, e, n] = bboxOfGeometry(geometry);
    return [(w + e) / 2, (s + n) / 2];
  }
  return [cx / (3 * area), cy / (3 * area)];
}
