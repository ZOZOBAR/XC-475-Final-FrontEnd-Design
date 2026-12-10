import type * as THREE from "three";
import type { LayerContext, NextLayer, WorldState } from "../types";
import { featurePolygons, toPlan, triangulate } from "./shared";
import { sceneFlags } from "./state";

/**
 * @summary T5. Shadows from the real sun: every building in the area casts a shadow on the
 *   ground and on its neighbours, at the angle the sun has over Boston right now.
 * Syntax: MapLibre draws the buildings, so three.js cannot see them. This layer rebuilds every
 *   footprint as one merged mesh (walls + roof) that is invisible except for the shadow that
 *   falls on it: `ShadowMaterial` draws nothing but shadow. A large ground plane with the same
 *   material catches shadows on streets and parks. `polygonOffset` pulls the shadow a hair
 *   toward the camera so it does not flicker against MapLibre's own walls.
 * Logic: the shared directional light in host.ts is aimed with the sun's real azimuth and
 *   altitude (src/map/sunPosition.ts) and refreshed once a minute; the shadow map is redrawn
 *   only when the sun or the casters change, not every frame. After sunset there are no sun
 *   shadows, so the layer hides. This is the most expensive layer (cost 5): the watchdog
 *   switches it off first.
 * Connection: footprints and heights from CityMap via `world`; `ctx.sun` from host.ts; trees and
 *   the ballpark (models.ts) cast into the same shadow map; switch `layers.shadows`.
 */
let ctx: LayerContext | null = null;
let group: THREE.Group | null = null;
let builtFor = 0;
let phase = "day";
let wallMaterial: THREE.ShadowMaterial | null = null;
let groundMaterial: THREE.ShadowMaterial | null = null;

function build(world: WorldState) {
  if (!ctx || world.footprints.length === builtFor) return;
  builtFor = world.footprints.length;
  const { THREE, root, area } = ctx;
  const [w, s, e, n] = area.bounds;
  const position: number[] = [], index: number[] = [];
  for (const f of world.footprints) {
    if (String(f.properties?.id) === area.landmarkFootprint) continue; // the ballpark model casts its own
    const height = Number(f.properties?.height) || 10;
    for (const poly of featurePolygons(f)) {
      const first = poly[0]?.[0];
      if (!first || first[0] < w || first[0] > e || first[1] < s || first[1] > n) continue;
      const rings = toPlan(ctx, poly);
      // Roof.
      const { points, triangles } = triangulate(THREE, rings);
      const base = position.length / 3;
      for (const p of points) position.push(p.x, height, p.y);
      for (const t of triangles) index.push(base + t[0], base + t[1], base + t[2]);
      // Walls: two triangles per edge of every ring.
      for (const ring of rings) {
        for (let i = 0; i < ring.length - 1; i++) {
          const a = ring[i], b = ring[i + 1], at = position.length / 3;
          position.push(a.x, 0, a.y, b.x, 0, b.y, a.x, height, a.y, b.x, height, b.y);
          index.push(at, at + 1, at + 2, at + 1, at + 3, at + 2);
        }
      }
    }
  }
  if (group) {
    group.traverse((o) => (o as THREE.Mesh).geometry?.dispose());
    root.remove(group);
  }
  group = new THREE.Group();
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(position, 3));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  const onWalls = new THREE.ShadowMaterial({ opacity: 0.2, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -6 });
  onWalls.shadowSide = THREE.DoubleSide;
  wallMaterial = onWalls;
  const casters = new THREE.Mesh(geometry, onWalls);
  casters.castShadow = true;
  casters.receiveShadow = true;
  const sw = ctx.toScene(w, s), ne = ctx.toScene(e, n);
  groundMaterial = new THREE.ShadowMaterial({ opacity: 0.26 });
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(ne.x - sw.x, sw.z - ne.z), groundMaterial);
  ground.rotation.x = -Math.PI / 2;
  ground.position.set((sw.x + ne.x) / 2, 0.12, (sw.z + ne.z) / 2);
  ground.receiveShadow = true;
  group.add(casters, ground);
  group.traverse((o) => (o.frustumCulled = false));
  root.add(group);
  ctx.shadowsDirty();
  ctx.log("shadow casters:", index.length / 3, "triangles");
}

export const shadowsLayer: NextLayer = {
  id: "shadows",
  cost: 5,
  enabledFor: () => true,
  attach(context) {
    ctx = context;
  },
  world(world) {
    phase = world.phase;
    build(world);
  },
  update(frame) {
    if (!group || !ctx) return false;
    // Sun shadows only while the sun is up, and only near enough for them to read.
    const show = ctx.sun.up && phase !== "night" && frame.zoom >= 14;
    const dusk = phase === "dusk";
    if (wallMaterial && groundMaterial) {
      wallMaterial.opacity = dusk ? 0.14 : 0.2;
      groundMaterial.opacity = dusk ? 0.18 : 0.26;
    }
    // While the game look draws (and casts for) the buildings, the plain blocks here step aside;
    // the ground plane that receives the shadows stays.
    const casters = group.children[0];
    if (casters && casters.visible === sceneFlags.buildings3d) {
      casters.visible = !sceneFlags.buildings3d;
      ctx.shadowsDirty();
    }
    if (group.visible !== show) {
      group.visible = show;
      if (show) ctx.shadowsDirty();
    }
    return false;
  },
  detach() {
    ctx = null;
    group = null;
    wallMaterial = null;
    groundMaterial = null;
    builtFor = 0;
  },
};
