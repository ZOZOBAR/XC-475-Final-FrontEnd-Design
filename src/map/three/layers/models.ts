import type * as THREE from "three";
import type { LayerContext, NextLayer, WorldState } from "../types";
import { featurePolygons, hash, inRings, tilePolygons, toPlan, triangulate } from "./shared";

/**
 * @summary T2. Two kinds of code-built models: the ballpark on its real footprint, and trees
 *   in the parks. No model files are downloaded; everything is made from plain shapes here.
 * Syntax: `InstancedMesh` draws every tree trunk in one draw call and every crown in another;
 *   `setMatrixAt` places each copy. The ballpark is three small meshes built from the footprint
 *   outline (wall, sloped stands, field). `map.setFeatureState(..., { sunk: true })` asks
 *   blockPaint.ts to flatten the plain block that would otherwise stand in the same place.
 * Logic: the ballpark is a stylised stand-in on the real outline: outer wall, seating that
 *   slopes to a green field, and light towers that glow after dusk. It is not a survey of the
 *   real park. Trees are decoration too: they are scattered on a fixed grid inside the park
 *   polygons of the map tiles (never in water), at spots fixed by a hash, so they do not move
 *   between visits; they are not the City's tree inventory. Trees are built once the map has
 *   loaded close-up tiles of the area.
 * Connection: `area.landmarkFootprint` in nextConfig.ts; footprints via `world`; park and water
 *   polygons from the "openmaptiles" source; three/host.ts; switch `layers.models`.
 */
const TREE_GRID = 30;
const TREE_MAX = 1600;
let ctx: LayerContext | null = null;
let stadiumBuilt = false;
let treesFor = "";
let trees: THREE.Object3D[] = [];
let lamps: THREE.MeshBasicMaterial | null = null;
let onIdle: (() => void) | null = null;

function buildStadium(world: WorldState) {
  if (!ctx || stadiumBuilt || !ctx.area.landmarkFootprint) return;
  const feature = world.footprints.find((f) => String(f.properties?.id) === ctx!.area.landmarkFootprint);
  if (!feature) return;
  const { THREE, root } = ctx;
  const outer = toPlan(ctx, featurePolygons(feature)[0] ?? [])[0];
  if (!outer || outer.length < 4) return;
  stadiumBuilt = true;
  const ring = outer[0].equals(outer[outer.length - 1]) ? outer.slice(0, -1) : outer;
  const centre = ring.reduce((sum, p) => sum.add(p), new THREE.Vector2()).divideScalar(ring.length);
  const inner = ring.map((p) => p.clone().sub(centre).multiplyScalar(0.52).add(centre));
  const TOP = 19, FIELD = 1.2;
  const strip = (lowA: (i: number) => [number, number, number], lowB: (i: number) => [number, number, number]) => {
    const v: number[] = [];
    for (let i = 0; i < ring.length; i++) {
      const j = (i + 1) % ring.length;
      v.push(...lowA(i), ...lowB(i), ...lowA(j), ...lowB(i), ...lowB(j), ...lowA(j));
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(v, 3));
    g.computeVertexNormals();
    return g;
  };
  const wall = new THREE.Mesh(
    strip((i) => [ring[i].x, 0, ring[i].y], (i) => [ring[i].x, TOP, ring[i].y]),
    new THREE.MeshLambertMaterial({ color: 0x8a5a44, side: THREE.DoubleSide }),
  );
  const stands = new THREE.Mesh(
    strip((i) => [inner[i].x, FIELD + 1.5, inner[i].y], (i) => [ring[i].x, TOP, ring[i].y]),
    new THREE.MeshLambertMaterial({ color: 0xb9c2c9, side: THREE.DoubleSide }),
  );
  const { points, triangles } = triangulate(THREE, [inner]);
  const fieldGeometry = new THREE.BufferGeometry();
  fieldGeometry.setAttribute("position", new THREE.Float32BufferAttribute(points.flatMap((p) => [p.x, FIELD, p.y]), 3));
  fieldGeometry.setIndex(triangles.flat());
  fieldGeometry.computeVertexNormals();
  const field = new THREE.Mesh(fieldGeometry, new THREE.MeshLambertMaterial({ color: 0x4d9a55, side: THREE.DoubleSide }));
  // The infield: a small brown diamond toward one corner of the field.
  const infield = new THREE.Mesh(new THREE.CircleGeometry(17, 4), new THREE.MeshLambertMaterial({ color: 0xb98a5e, side: THREE.DoubleSide }));
  infield.rotation.x = -Math.PI / 2;
  const corner = inner.reduce((best, p) => (p.y - p.x > best.y - best.x ? p : best), inner[0]);
  infield.position.set(centre.x + (corner.x - centre.x) * 0.5, FIELD + 0.15, centre.y + (corner.y - centre.y) * 0.5);
  const group = new THREE.Group();
  group.add(wall, stands, field, infield);
  // Six light towers on the rim.
  lamps = new THREE.MeshBasicMaterial({ color: 0xd9d2c6 });
  const poleMaterial = new THREE.MeshLambertMaterial({ color: 0x6e6a66 });
  for (let k = 0; k < 6; k++) {
    const p = ring[Math.floor((k / 6) * ring.length)];
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.9, 40, 6), poleMaterial);
    pole.position.set(p.x, 20, p.y);
    const lamp = new THREE.Mesh(new THREE.BoxGeometry(9, 4.5, 1.2), lamps);
    lamp.position.set(p.x, 41, p.y);
    lamp.lookAt(centre.x, 20, centre.y);
    group.add(pole, lamp);
  }
  group.traverse((o) => {
    o.frustumCulled = false;
    o.castShadow = true;
  });
  root.add(group);
  ctx.map.setFeatureState({ source: "footprints", id: ctx.area.landmarkFootprint }, { sunk: true });
  ctx.shadowsDirty();
}

/**
 * @summary The BU Center for Computing & Data Sciences (665 Commonwealth Ave), code-built.
 * Syntax: `ctx.toScene(lng, lat)` gives the anchor in scene metres; every block is a BoxGeometry
 *   inside one Group turned to Commonwealth Avenue's direction (`rotation.y`).
 * Logic (Dec 11, Demo Day is held in this building): the City footprints predate it (finished
 *   2022), so the map showed an empty lot. This is a stylised stand-in, not a survey: a five-storey
 *   podium and a tower of stacked, offset "neighbourhood" blocks with green terraces on the
 *   exposed roofs, topped by an open three-storey pavilion. Published facts it follows: 19 storeys,
 *   305 ft (93 m) tall, five-storey podium, staggered green-roofed terraces (BU, BPDA, STRUCTURE
 *   magazine). Plan sizes and offsets are estimates. Anchor: the Saxbys café on its ground floor
 *   (OpenStreetMap point in public/places/fenway.json), moved a little north into the block.
 * Connection: called from `world()` below when the area is Fenway; switch `layers.models`.
 */
const CDS = { lng: -71.10335, lat: 42.35021, turn: -0.18 };
let cdsBuilt = false;
function buildCds() {
  if (!ctx || cdsBuilt || ctx.area.id !== "fenway") return;
  cdsBuilt = true;
  const { THREE, root } = ctx;
  const glass = new THREE.MeshLambertMaterial({ color: 0x9fb1ba });
  const podiumGlass = new THREE.MeshLambertMaterial({ color: 0xb7aa9b });
  const band = new THREE.MeshLambertMaterial({ color: 0x5f6a70 });
  const green = new THREE.MeshLambertMaterial({ color: 0x7fa86b });
  const frame = new THREE.MeshLambertMaterial({ color: 0xd9d4cc });
  const group = new THREE.Group();
  const FLOOR = 4.6;
  // A block: glass box, a dark line at every floor, a green roof if `terrace`.
  const block = (w: number, d: number, floors: number, y: number, x: number, z: number, mat: THREE.Material, terrace: boolean) => {
    const h = floors * FLOOR;
    const box = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    box.position.set(x, y + h / 2, z);
    group.add(box);
    for (let f = 1; f < floors; f++) {
      const line = new THREE.Mesh(new THREE.BoxGeometry(w + 0.3, 0.35, d + 0.3), band);
      line.position.set(x, y + f * FLOOR, z);
      group.add(line);
    }
    if (terrace) {
      const roof = new THREE.Mesh(new THREE.BoxGeometry(w - 1, 0.6, d - 1), green);
      roof.position.set(x, y + h + 0.3, z);
      group.add(roof);
    }
    return y + h;
  };
  // Podium: five storeys, wider than the tower, along the avenue.
  let y = block(66, 40, 5, 0, 0, 4, podiumGlass, true);
  // Tower: stacked neighbourhoods, each shifted so its roof edge shows as a terrace.
  const stack: [number, number, number, number, number][] = [
    [42, 26, 3, -6, -2],
    [40, 25, 3, 4, -4],
    [42, 26, 3, -3, -1],
    [38, 24, 3, 6, -3],
  ];
  for (const [w, d, floors, x, z] of stack) y = block(w, d, floors, y, x, z, glass, true);
  // Pavilion: three storeys of open frame (posts and a roof), about 93 m at the top.
  const PAV = 3 * FLOOR;
  const roof = new THREE.Mesh(new THREE.BoxGeometry(36, 1, 22), frame);
  roof.position.set(1, y + PAV, -3);
  group.add(roof);
  for (const [px, pz] of [[-16, -13], [18, -13], [-16, 7], [18, 7], [1, -13], [1, 7]]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(1, PAV, 1), frame);
    post.position.set(px, y + PAV / 2, pz);
    group.add(post);
  }
  const at = ctx.toScene(CDS.lng, CDS.lat);
  group.position.set(at.x, 0, at.z);
  group.rotation.y = CDS.turn;
  group.traverse((o) => {
    o.frustumCulled = false;
    o.castShadow = true;
  });
  group.name = "cds";
  root.add(group);
  ctx.shadowsDirty();
}

function buildTrees() {
  if (!ctx) return;
  const { THREE, root, map, area } = ctx;
  if (map.getZoom() < 13.5) return;
  // Parks, plus the grass and woods of the land-cover layer (the Fens are drawn from there).
  const parks = [...tilePolygons(map, "park", area.bounds), ...tilePolygons(map, "landcover", area.bounds, ["grass", "wood", "park"])];
  const key = parks.length + "@" + Math.floor(map.getZoom());
  if (!parks.length || key === treesFor || trees.length) return;
  treesFor = key;
  const water = tilePolygons(map, "water", area.bounds);
  const [w, s, e, n] = area.bounds;
  const sw = ctx.toScene(w, s), ne = ctx.toScene(e, n);
  const planParks = parks.map((p) => toPlan(ctx!, p).map((r) => r.map((v) => [v.x, v.y])));
  const planWater = water.map((p) => toPlan(ctx!, p).map((r) => r.map((v) => [v.x, v.y])));
  const spots: [number, number, number][] = [];
  for (let gx = Math.ceil(sw.x / TREE_GRID); gx * TREE_GRID < ne.x && spots.length < TREE_MAX; gx++) {
    for (let gz = Math.ceil(ne.z / TREE_GRID); gz * TREE_GRID < sw.z && spots.length < TREE_MAX; gz++) {
      if (hash(gx, gz) < 0.3) continue; // gaps, so the planting does not read as a grid
      const x = (gx + hash(gx + 5, gz) - 0.5) * TREE_GRID, z = (gz + hash(gx, gz + 9) - 0.5) * TREE_GRID;
      if (!planParks.some((p) => inRings(x, z, p))) continue;
      if (planWater.some((p) => inRings(x, z, p))) continue;
      spots.push([x, z, hash(gx * 3, gz * 5)]);
    }
  }
  if (!spots.length) return;
  const trunks = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.5, 0.7, 5, 5), new THREE.MeshLambertMaterial({ color: 0x7a5a44 }), spots.length);
  // Game look (brief 17 B): round, soft crowns in brighter greens with a smaller second puff on
  // top; otherwise the faceted crowns of brief 16.
  const game = ctx.flags.layers.gameLook;
  const crowns = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(4.6, game ? 2 : 0), new THREE.MeshLambertMaterial({ color: 0xffffff }), spots.length);
  const puffs = game ? new THREE.InstancedMesh(new THREE.IcosahedronGeometry(3.1, 2), new THREE.MeshLambertMaterial({ color: 0xffffff }), spots.length) : null;
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), v = new THREE.Vector3(), sc = new THREE.Vector3(), colour = new THREE.Color();
  spots.forEach(([x, z, r], i) => {
    const size = 0.8 + r * 0.7;
    trunks.setMatrixAt(i, m.compose(v.set(x, 2.5 * size, z), q.identity(), sc.set(size, size, size)));
    q.setFromAxisAngle(v.set(0, 1, 0), r * 6.28);
    crowns.setMatrixAt(i, m.compose(v.set(x, 8.2 * size, z), q, sc.set(size, size * 1.25, size)));
    crowns.setColorAt(i, game ? colour.setHSL(0.27 + r * 0.07, 0.5, 0.4 + r * 0.1) : colour.setHSL(0.29 + r * 0.06, 0.34, 0.33 + r * 0.1));
    if (puffs) {
      puffs.setMatrixAt(i, m.compose(v.set(x + (r - 0.5) * 3 * size, 11.6 * size, z + (hash(i, 3) - 0.5) * 3 * size), q, sc.set(size, size, size)));
      puffs.setColorAt(i, colour.setHSL(0.26 + r * 0.07, 0.52, 0.47 + r * 0.1));
    }
  });
  for (const mesh of puffs ? [trunks, crowns, puffs] : [trunks, crowns]) {
    mesh.frustumCulled = false;
    mesh.castShadow = true;
    root.add(mesh);
  }
  trees = puffs ? [trunks, crowns, puffs] : [trunks, crowns];
  ctx.log("trees:", spots.length);
  ctx.shadowsDirty();
  ctx.repaint();
}

export const modelsLayer: NextLayer = {
  id: "models",
  cost: 2,
  enabledFor: () => true,
  attach(context) {
    ctx = context;
    onIdle = () => {
      try {
        buildTrees();
      } catch (error) {
        context.log("trees skipped:", String(error));
      }
    };
    context.map.on("idle", onIdle);
  },
  world(world) {
    buildStadium(world);
    buildCds();
    // Tower lamps: pale by day, lit after dusk.
    lamps?.color.set(world.phase === "day" ? 0xd9d2c6 : 0xfff2c9);
  },
  update: () => false,
  detach() {
    if (ctx && onIdle) ctx.map.off("idle", onIdle);
    try {
      if (ctx?.area.landmarkFootprint && stadiumBuilt) ctx.map.setFeatureState({ source: "footprints", id: ctx.area.landmarkFootprint }, { sunk: false });
    } catch {
      /* the map is being removed */
    }
    ctx = null;
    stadiumBuilt = false;
    cdsBuilt = false;
    treesFor = "";
    trees = [];
    lamps = null;
    onIdle = null;
  },
};
