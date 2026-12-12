import type * as THREE from "three";
import type { LayerContext, NextLayer, WorldState } from "../types";
import { featurePolygons, hash, inRings, tilePolygons, toPlan, triangulate } from "./shared";
import { CITY_ID } from "../../cityArea";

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
 * @summary The BU Center for Computing & Data Sciences (665 Commonwealth Ave), code-built on its
 *   real outline.
 * Syntax: `tilePolygons(map, "building", box)` reads OpenStreetMap building outlines from the
 *   basemap tiles already on screen; `inRings` picks the one that contains the anchor point.
 *   The longest edge gives the building's direction; the outline is turned into that frame to get
 *   its length and depth, and the tower blocks are laid out in it (one Group, `rotation.y`).
 * Logic (Dec 11, Demo Day is held in this building): the City footprints predate it (finished
 *   2022), so the map drew nothing there. The podium is the real OSM outline raised five storeys
 *   (so it lines up with the streets and its neighbours); above it a stylised tower of stacked,
 *   offset blocks with green terraces and an open pavilion, 93 m at the top. Published facts it
 *   follows: 19 storeys, 305 ft (93 m), five-storey podium, staggered green-roofed terraces (BU,
 *   BPDA, STRUCTURE magazine). Tower sizes and offsets are estimates, not a survey. Until close-up
 *   tiles are loaded it waits; if no outline is found by zoom 16 it falls back to an estimated
 *   rectangle at the anchor. Anchor: the Saxbys café on its ground floor (OSM point in
 *   public/places/fenway.json).
 * Connection: `world()` and the map's "idle" event below, only in Fenway; switch `layers.models`.
 */
const CDS = { lng: -71.103321, lat: 42.350023, turn: -0.18 };
let cdsBuilt = false;
let cdsTries = 0;
/**
 * @summary CDS from OpenStreetMap's own building parts (preferred path).
 * Syntax: `querySourceFeatures` on the basemap's "building" layer; each part carries
 *   `render_min_height` and `render_height` in metres and the OSM `colour` tag.
 * Logic: OSM maps CDS as stacked parts, all tagged colour #5a81a0. Every such part whose centre is
 *   within 80 m of the anchor is raised from its own bottom to its own top, so the model has the
 *   real outline, offsets and heights and sits exactly on the basemap streets. Tiles repeat a
 *   feature at their edges, so parts are de-duplicated by their first point and heights. Exposed
 *   tops below the highest are drawn green (the terraces). Returns false if fewer than 3 parts.
 * Connection: buildCds() below; Map data © OpenStreetMap contributors (credited in the map's ⓘ).
 */
function cdsFromParts(): boolean {
  if (!ctx) return false;
  const { THREE, root, map } = ctx;
  let features: GeoJSON.Feature[];
  try {
    features = map.querySourceFeatures("openmaptiles", { sourceLayer: "building" }) as unknown as GeoJSON.Feature[];
  } catch {
    return false;
  }
  const seen = new Set<string>();
  const parts: { ring: [number, number][]; lo: number; hi: number }[] = [];
  for (const f of features) {
    if (String(f.properties?.colour ?? "").toLowerCase() !== "#5a81a0") continue;
    for (const rings of featurePolygons(f)) {
      const ring = rings[0];
      if (!ring || ring.length < 4) continue;
      const cx = ring.reduce((a, q) => a + q[0], 0) / ring.length, cy = ring.reduce((a, q) => a + q[1], 0) / ring.length;
      if (Math.hypot((cx - CDS.lng) * 82000, (cy - CDS.lat) * 111000) > 80) continue;
      const lo = Number(f.properties?.render_min_height ?? 0), hi = Number(f.properties?.render_height ?? 0);
      const key = ring[0].map((n) => n.toFixed(6)).join(",") + "|" + lo + "|" + hi;
      if (hi <= lo || seen.has(key)) continue;
      seen.add(key);
      parts.push({ ring, lo, hi });
    }
  }
  if (parts.length < 3) return false;
  const top = Math.max(...parts.map((q) => q.hi));
  const glassA = new THREE.MeshLambertMaterial({ color: 0x9fb1ba, side: THREE.DoubleSide });
  const glassB = new THREE.MeshLambertMaterial({ color: 0x8ea2ad, side: THREE.DoubleSide });
  const green = new THREE.MeshLambertMaterial({ color: 0x7fa86b, side: THREE.DoubleSide });
  const roofTop = new THREE.MeshLambertMaterial({ color: 0xd9d4cc, side: THREE.DoubleSide });
  const all = new THREE.Group();
  all.name = "cds";
  parts.forEach(({ ring, lo, hi }, k) => {
    const plan = toPlan(ctx!, [ring])[0];
    const r = plan.length > 1 && plan[0].equals(plan[plan.length - 1]) ? plan.slice(0, -1) : plan;
    const v: number[] = [];
    r.forEach((p, i) => {
      const q = r[(i + 1) % r.length];
      v.push(p.x, lo, p.y, p.x, hi, p.y, q.x, lo, q.y, p.x, hi, p.y, q.x, hi, q.y, q.x, lo, q.y);
    });
    const walls = new THREE.BufferGeometry();
    walls.setAttribute("position", new THREE.Float32BufferAttribute(v, 3));
    walls.computeVertexNormals();
    all.add(new THREE.Mesh(walls, k % 2 ? glassA : glassB));
    const { points, triangles } = triangulate(THREE, [r]);
    if (!triangles.length) return;
    const cap = new THREE.BufferGeometry();
    cap.setAttribute("position", new THREE.Float32BufferAttribute(points.flatMap((p) => [p.x, hi + 0.05, p.y]), 3));
    cap.setIndex(triangles.flat());
    cap.computeVertexNormals();
    all.add(new THREE.Mesh(cap, hi >= top - 0.5 ? roofTop : green));
  });
  all.traverse((o) => {
    o.frustumCulled = false;
    o.castShadow = true;
  });
  root.add(all);
  ctx.shadowsDirty();
  ctx.repaint();
  return true;
}

function buildCds() {
  // Brief 21: "the area holds CDS" instead of "the area is Fenway", so the whole-city scene builds it too (same answer for one area).
  if (!ctx || cdsBuilt || !inBox(CDS.lng, CDS.lat, ctx.area.bounds)) return;
  const { THREE, root, map } = ctx;
  /* Syntax: `getBounds().contains` tests a point against the visible map. Logic (brief 21): the
     whole-city scene starts at city zoom, where reading every basemap building in every tile took
     60 to 80 ms (one frame); and with the camera in another area at street zoom the CDS tiles are
     not loaded, so "no outline found" would wrongly build the estimated rectangle. So the city
     scene looks for CDS only close up (14.5, where the building parts are read anyway) and with
     CDS on screen. Connection: one area (Fenway) behaves as before. */
  if (ctx.area.id === CITY_ID && (map.getZoom() < 14.5 || !map.getBounds().contains([CDS.lng, CDS.lat]))) return;
  if (map.getZoom() >= 14.5 && cdsFromParts()) {
    cdsBuilt = true;
    return;
  }
  const d = 0.0012;
  const outline = tilePolygons(map, "building", [CDS.lng - d, CDS.lat - d, CDS.lng + d, CDS.lat + d]).find((rings) => inRings(CDS.lng, CDS.lat, rings));
  if (!outline) {
    // Close-up tiles may not be in yet: try again on the next idle, then fall back.
    if (map.getZoom() < 16 || ++cdsTries < 3) return;
  }
  cdsBuilt = true;
  // Plan of the outline in scene x/z (or an estimated rectangle around the anchor).
  const at = ctx.toScene(CDS.lng, CDS.lat);
  let ring: THREE.Vector2[];
  if (outline) {
    const r = toPlan(ctx, outline)[0];
    ring = r.length > 1 && r[0].equals(r[r.length - 1]) ? r.slice(0, -1) : r;
  } else {
    const [c, sn] = [Math.cos(-CDS.turn), Math.sin(-CDS.turn)];
    ring = [[-33, -16], [33, -16], [33, 24], [-33, 24]].map(([u, v]) => new THREE.Vector2(at.x + u * c - v * sn, at.z + u * sn + v * c));
  }
  // Direction: the longest edge. Frame: u along it, v across it.
  let angle = 0, longest = 0;
  ring.forEach((p, i) => {
    const q = ring[(i + 1) % ring.length];
    const len = p.distanceTo(q);
    if (len > longest) [longest, angle] = [len, Math.atan2(q.y - p.y, q.x - p.x)];
  });
  const [ca, sa] = [Math.cos(angle), Math.sin(angle)];
  let [u0, u1, v0, v1] = [Infinity, -Infinity, Infinity, -Infinity];
  for (const p of ring) {
    const u = p.x * ca + p.y * sa, v = -p.x * sa + p.y * ca;
    [u0, u1, v0, v1] = [Math.min(u0, u), Math.max(u1, u), Math.min(v0, v), Math.max(v1, v)];
  }
  const L = u1 - u0, W = v1 - v0;
  const [cu, cv] = [(u0 + u1) / 2, (v0 + v1) / 2];
  const centre = new THREE.Vector2(cu * ca - cv * sa, cu * sa + cv * ca);

  const glass = new THREE.MeshLambertMaterial({ color: 0x9fb1ba });
  const podiumGlass = new THREE.MeshLambertMaterial({ color: 0xb7aa9b, side: THREE.DoubleSide });
  const band = new THREE.MeshLambertMaterial({ color: 0x5f6a70 });
  const green = new THREE.MeshLambertMaterial({ color: 0x7fa86b, side: THREE.DoubleSide });
  const frame = new THREE.MeshLambertMaterial({ color: 0xd9d4cc });
  const FLOOR = 4.6;
  const all = new THREE.Group();
  all.name = "cds";

  // Podium: the outline itself, five storeys, green roof.
  const PODIUM = 5 * FLOOR;
  const wallV: number[] = [];
  ring.forEach((p, i) => {
    const q = ring[(i + 1) % ring.length];
    wallV.push(p.x, 0, p.y, p.x, PODIUM, p.y, q.x, 0, q.y, p.x, PODIUM, p.y, q.x, PODIUM, q.y, q.x, 0, q.y);
  });
  const wallG = new THREE.BufferGeometry();
  wallG.setAttribute("position", new THREE.Float32BufferAttribute(wallV, 3));
  wallG.computeVertexNormals();
  all.add(new THREE.Mesh(wallG, podiumGlass));
  const { points, triangles } = triangulate(THREE, [ring]);
  const roofG = new THREE.BufferGeometry();
  roofG.setAttribute("position", new THREE.Float32BufferAttribute(points.flatMap((p) => [p.x, PODIUM + 0.3, p.y]), 3));
  roofG.setIndex(triangles.flat());
  roofG.computeVertexNormals();
  all.add(new THREE.Mesh(roofG, green));

  // Tower in the building's own frame, centred on the outline.
  const tower = new THREE.Group();
  const block = (w: number, dd: number, floors: number, y: number, x: number, z: number) => {
    const h = floors * FLOOR;
    const box = new THREE.Mesh(new THREE.BoxGeometry(w, h, dd), glass);
    box.position.set(x, y + h / 2, z);
    tower.add(box);
    for (let f = 1; f < floors; f++) {
      const line = new THREE.Mesh(new THREE.BoxGeometry(w + 0.3, 0.35, dd + 0.3), band);
      line.position.set(x, y + f * FLOOR, z);
      tower.add(line);
    }
    const roof = new THREE.Mesh(new THREE.BoxGeometry(w - 1, 0.6, dd - 1), green);
    roof.position.set(x, y + h + 0.3, z);
    tower.add(roof);
    return y + h;
  };
  // Four stacked "neighbourhoods", each shifted along and across so its edge reads as a terrace.
  const tw = Math.min(L * 0.62, 44), td = Math.min(W * 0.7, 27);
  let y = PODIUM;
  for (const [fw, fd, du, dv] of [[1, 1, -0.08, 0.04], [0.95, 0.96, 0.06, -0.06], [1, 1, -0.04, 0.02], [0.9, 0.92, 0.08, -0.04]])
    y = block(tw * fw, td * fd, 3, y, du * tw, dv * td);
  // Pavilion: three storeys of open frame on top, about 93 m.
  const PAV = 3 * FLOOR;
  const top = new THREE.Mesh(new THREE.BoxGeometry(tw * 0.85, 1, td * 0.85), frame);
  top.position.set(0, y + PAV, 0);
  tower.add(top);
  for (const [px, pz] of [[-0.42, -0.42], [0.42, -0.42], [-0.42, 0.42], [0.42, 0.42], [0, -0.42], [0, 0.42]]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(1, PAV, 1), frame);
    post.position.set(px * tw, y + PAV / 2, pz * td);
    tower.add(post);
  }
  tower.position.set(centre.x, 0, centre.y);
  tower.rotation.y = -angle;
  all.add(tower);
  all.traverse((o) => {
    o.frustumCulled = false;
    o.castShadow = true;
  });
  root.add(all);
  ctx.shadowsDirty();
  ctx.repaint();
}

const inBox = (lng: number, lat: number, b: [number, number, number, number]) => lng >= b[0] && lng <= b[2] && lat >= b[1] && lat <= b[3];
/**
 * @summary Which box the trees are planted in: the area's, or (whole city, brief 21) the enabled
 *   area the camera is over, one area at a time, each planted once.
 * Syntax: a Set of planted area ids. Logic: planting the whole 9 km city box at once tests about
 *   40,000 grid spots against every park polygon (seconds); one area costs what it did before.
 * Connection: buildTrees() below, run on the map's "idle".
 */
const planted = new Set<string>();
function treeArea(): { id: string; bounds: [number, number, number, number] } | null {
  if (!ctx) return null;
  if (ctx.area.id !== CITY_ID) return trees.length ? null : ctx.area;
  const c = ctx.map.getCenter();
  return ctx.flags.areas.find((a) => !planted.has(a.id) && inBox(c.lng, c.lat, a.bounds)) ?? null;
}
function buildTrees() {
  if (!ctx) return;
  const { THREE, root, map } = ctx;
  if (map.getZoom() < 13.5) return;
  const area = treeArea();
  if (!area) return;
  // Parks, plus the grass and woods of the land-cover layer (the Fens are drawn from there).
  const parks = [...tilePolygons(map, "park", area.bounds), ...tilePolygons(map, "landcover", area.bounds, ["grass", "wood", "park"])];
  const key = parks.length + "@" + Math.floor(map.getZoom());
  if (!parks.length || key === treesFor) return;
  treesFor = key;
  planted.add(area.id);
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
  trees = [...trees, ...(puffs ? [trunks, crowns, puffs] : [trunks, crowns])];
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
        buildCds();
      } catch (error) {
        context.log("CDS skipped:", String(error));
      }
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
    /* Syntax: CITY_ID marks the whole-city scene (cityArea.ts). Logic (brief 21): there the world
       state changes once per area as each area's data arrives, and each buildCds() before CDS is
       found decodes every basemap building in every loaded tile (a 70 to 100 ms frame during
       load, measured). The map's "idle" event above still builds it, when nothing is moving.
       Connection: one area keeps calling it here, as before. */
    if (ctx?.area.id !== CITY_ID) buildCds();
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
    cdsTries = 0;
    treesFor = "";
    trees = [];
    planted.clear();
    lamps = null;
    onIdle = null;
  },
};
