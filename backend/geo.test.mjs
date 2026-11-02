import test from "node:test";
import assert from "node:assert/strict";
import {
  bboxOfGeometry,
  haversineKm,
  pointInBbox,
  pointInGeometry,
  validPoint,
} from "./geo.mjs";

const outer = [
  [0, 0],
  [4, 0],
  [4, 4],
  [0, 4],
  [0, 0],
];
const hole = [
  [1, 1],
  [2, 1],
  [2, 2],
  [1, 2],
  [1, 1],
];
const polygon = { type: "Polygon", coordinates: [outer, hole] };

test("geographic filter handles polygon boundaries, holes and multipolygons", () => {
  assert.equal(pointInGeometry([3, 3], polygon), true);
  assert.equal(pointInGeometry([0, 2], polygon), true);
  assert.equal(pointInGeometry([1.5, 1.5], polygon), false);
  assert.equal(pointInGeometry([5, 3], polygon), false);
  assert.equal(
    pointInGeometry([3, 3], {
      type: "MultiPolygon",
      coordinates: [polygon.coordinates],
    }),
    true,
  );
  assert.equal(pointInGeometry([NaN, 3], polygon), false);
});

test("bounds and coordinate validation retain real geographic extents", () => {
  assert.deepEqual(bboxOfGeometry(polygon), [0, 0, 4, 4]);
  assert.equal(pointInBbox([4, 4], [0, 0, 4, 4]), true);
  assert.equal(pointInBbox([5, 4], [0, 0, 4, 4]), false);
  assert.equal(validPoint([-71.1, 42.3]), true);
  assert.equal(validPoint([42.3, 181]), false);
  assert.throws(() => bboxOfGeometry({ type: "Point", coordinates: [0, 0] }));
});

test("distance uses spherical kilometres and rejects invalid input", () => {
  assert.equal(haversineKm([-71.1, 42.3], [-71.1, 42.3]), 0);
  assert.ok(Math.abs(haversineKm([0, 0], [1, 0]) - 111.195) < 0.001);
  assert.throws(() => haversineKm([Infinity, 0], [0, 0]));
});
