import type * as THREE from "three";
import { lineColor } from "../../../live/mbta";
import type { LayerContext, NextLayer, WorldState } from "../types";

/**
 * @summary T2. The MBTA's live trains as small two-car 3D trains in their line colour.
 * Syntax: `world.vehicles` is the same list the flat dots use (src/live/mbta.ts, polled every
 *   12 s by useLiveCity). A `Map` keeps one group per vehicle id between polls.
 * Logic: when a poll arrives each train gets a new target; it glides there over 12 s (no
 *   guessing ahead of the data) and turns to the reported bearing. Trains more than 5 km from
 *   the area centre are not built. Real positions, drawn larger than life: a marker, not a
 *   survey. Plain boxes in the MBTA's published line colours; no logo.
 *   Tunnels (brief 17 E): the map tiles mark which stretches of track are underground
 *   (OpenStreetMap `tunnel`). A train within 30 m of such a stretch is drawn faint and without
 *   its lamp, so a Green Line train under Kenmore does not look as if it were driving down
 *   Commonwealth Avenue. The stretches come from the tiles on screen, so a train far outside
 *   the view may stay solid; nothing is guessed.
 * Connection: three/host.ts; data from CityMap's `live.vehicles`; switch `layers.trains`.
 */
const REACH = 5000;
const GLIDE = 12;
const NEAR_TUNNEL = 30;
type Train = { group: THREE.Group; from: THREE.Vector3; to: THREE.Vector3; t: number; turn: number; route: string; under: boolean };
/** Underground track, as flat segments in scene metres [x1, z1, x2, z2], keyed so a stretch is kept once. */
const tunnels = new Map<string, [number, number, number, number]>();
const ghosts = new Map<string, THREE.Material>();
let ghostRoof: THREE.Material | null = null;
let ctx: LayerContext | null = null;
const trains = new Map<string, Train>();
const materials = new Map<string, THREE.Material>();
let carGeometry: THREE.BoxGeometry | null = null;
let roofGeometry: THREE.BoxGeometry | null = null;
let lampGeometry: THREE.SphereGeometry | null = null;
let roofMaterial: THREE.Material | null = null;
let lampMaterial: THREE.Material | null = null;

/**
 * @summary Collects the underground rail stretches from the map tiles on screen.
 * Syntax: `querySourceFeatures` returns the vector-tile features already loaded; `brunnel` is
 *   the tile schema's word for bridge or tunnel. Lines arrive as [lng, lat] lists.
 * Logic: keep every tunnel stretch of a transit line (subway, light rail) once, in scene metres.
 * Connection: world() below calls it on each 12-second poll, so newly loaded tiles are added.
 */
function readTunnels() {
  if (!ctx || tunnels.size > 4000) return;
  let found: GeoJSON.Feature[];
  try {
    found = ctx.map.querySourceFeatures("openmaptiles", { sourceLayer: "transportation", filter: ["all", ["==", ["get", "class"], "transit"], ["==", ["get", "brunnel"], "tunnel"]] });
  } catch {
    return;
  }
  const a = new ctx.THREE.Vector3(),
    b = new ctx.THREE.Vector3();
  for (const f of found) {
    const lines = f.geometry.type === "LineString" ? [f.geometry.coordinates] : f.geometry.type === "MultiLineString" ? f.geometry.coordinates : [];
    for (const line of lines)
      for (let i = 1; i < line.length; i++) {
        ctx.toScene(line[i - 1][0], line[i - 1][1], 0, a);
        ctx.toScene(line[i][0], line[i][1], 0, b);
        tunnels.set(Math.round(a.x) + "," + Math.round(a.z) + "," + Math.round(b.x) + "," + Math.round(b.z), [a.x, a.z, b.x, b.z]);
      }
  }
}
/** Syntax: distance from a point to a segment, squared. Logic: is this train on an underground stretch? */
function underground(x: number, z: number): boolean {
  for (const [x1, z1, x2, z2] of tunnels.values()) {
    const dx = x2 - x1,
      dz = z2 - z1;
    const t = Math.max(0, Math.min(1, ((x - x1) * dx + (z - z1) * dz) / (dx * dx + dz * dz || 1)));
    const px = x1 + dx * t - x,
      pz = z1 + dz * t - z;
    if (px * px + pz * pz < NEAR_TUNNEL * NEAR_TUNNEL) return true;
  }
  return false;
}
/**
 * @summary Draws one train solid (in the open) or faint (in a tunnel).
 * Syntax: a train's group holds car, roof, car, roof, lamp, in that order (see build()).
 * Logic: swap the shared materials, hide the lamp underground; done only when the state changes.
 */
function show(train: Train, under: boolean) {
  if (!ctx || train.under === under) return;
  train.under = under;
  const { THREE } = ctx;
  const colour = lineColor(train.route);
  if (!ghosts.has(colour)) ghosts.set(colour, new THREE.MeshBasicMaterial({ color: colour, transparent: true, opacity: 0.28, depthWrite: false }));
  ghostRoof ??= new THREE.MeshBasicMaterial({ color: 0xf0e6df, transparent: true, opacity: 0.22, depthWrite: false });
  train.group.children.forEach((child, i) => {
    const mesh = child as THREE.Mesh;
    if (i === 4) mesh.visible = !under;
    else if (i % 2 === 0) mesh.material = under ? ghosts.get(colour)! : materials.get(colour)!;
    else mesh.material = under ? ghostRoof! : roofMaterial!;
  });
}

function build(route: string): THREE.Group {
  const { THREE } = ctx!;
  const colour = lineColor(route);
  if (!materials.has(colour)) materials.set(colour, new THREE.MeshLambertMaterial({ color: colour }));
  const group = new THREE.Group();
  for (const x of [-13.5, 13.5]) {
    const car = new THREE.Mesh(carGeometry!, materials.get(colour));
    car.position.set(x, 4.2, 0);
    const roof = new THREE.Mesh(roofGeometry!, roofMaterial!);
    roof.position.set(x, 7.6, 0);
    group.add(car, roof);
  }
  const lamp = new THREE.Mesh(lampGeometry!, lampMaterial!);
  lamp.position.set(27, 3.4, 0);
  group.add(lamp);
  group.traverse((o) => (o.frustumCulled = false));
  return group;
}

export const trainsLayer: NextLayer = {
  id: "trains",
  cost: 2,
  enabledFor: () => true,
  attach(context) {
    ctx = context;
    const { THREE } = context;
    carGeometry = new THREE.BoxGeometry(25, 6.4, 6);
    roofGeometry = new THREE.BoxGeometry(23, 0.8, 4.6);
    lampGeometry = new THREE.SphereGeometry(1.3, 8, 6);
    roofMaterial = new THREE.MeshLambertMaterial({ color: 0xf0e6df });
    lampMaterial = new THREE.MeshBasicMaterial({ color: 0xfff3c4 });
  },
  world(world: WorldState) {
    if (!ctx) return;
    const seen = new Set<string>();
    const at = new ctx.THREE.Vector3();
    readTunnels();
    for (const v of world.vehicles) {
      ctx.toScene(v.longitude, v.latitude, 0, at);
      if (Math.hypot(at.x, at.z) > REACH) continue;
      seen.add(v.id);
      let train = trains.get(v.id);
      if (!train) {
        train = { group: build(v.route), from: at.clone(), to: at.clone(), t: 1, turn: 0, route: v.route, under: false };
        train.group.position.copy(at);
        ctx.root.add(train.group);
        trains.set(v.id, train);
      } else if (train.to.distanceToSquared(at) > 1) {
        train.from.copy(train.group.position);
        train.to.copy(at);
        train.t = ctx.reduceMotion ? 1 : 0;
        if (ctx.reduceMotion) train.group.position.copy(at);
      }
      show(train, underground(at.x, at.z));
      // Bearing is degrees clockwise from north; the cars lie along local +X (see build()).
      if (v.bearing !== null) train.group.rotation.y = Math.PI / 2 - (v.bearing * Math.PI) / 180;
    }
    for (const [id, train] of trains) {
      if (seen.has(id)) continue;
      ctx.root.remove(train.group);
      trains.delete(id);
    }
    ctx.repaint();
  },
  update(frame) {
    let moving = false;
    for (const train of trains.values()) {
      if (train.t >= 1) continue;
      train.t = Math.min(1, train.t + frame.dt / GLIDE);
      train.group.position.lerpVectors(train.from, train.to, train.t);
      moving = true;
    }
    return moving;
  },
  detach() {
    // Shared geometries and materials are disposed by the host when it walks this layer's group;
    // these cover the case where no train was ever built.
    carGeometry?.dispose();
    roofGeometry?.dispose();
    lampGeometry?.dispose();
    roofMaterial?.dispose();
    lampMaterial?.dispose();
    for (const m of materials.values()) m.dispose();
    materials.clear();
    for (const m of ghosts.values()) m.dispose();
    ghosts.clear();
    ghostRoof?.dispose();
    ghostRoof = null;
    tunnels.clear();
    trains.clear();
    ctx = null;
  },
};
