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
