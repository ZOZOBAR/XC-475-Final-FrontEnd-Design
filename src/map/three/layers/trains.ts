import type * as THREE from "three";
import { lineColor } from "../../../live/mbta";
import type { LayerContext, NextLayer, WorldState } from "../types";

/**
 * @summary T2. The MBTA's live trains as small two-car 3D trains in their line colour.
 * Syntax: `world.vehicles` is the same list the flat dots use (src/live/mbta.ts, polled every
 *   12 s by useLiveCity). A `Map` keeps one group per vehicle id between polls.
 * Logic: when a poll arrives each train gets a new target; it glides there over 12 s (no
 *   guessing ahead of the data) and turns to the reported bearing. Trains more than 5 km from
 *   the area centre are not built. Real positions, but drawn at street level even where the
 *   line runs in a tunnel, and larger than life: a marker, not a survey. Plain boxes in the
 *   MBTA's published line colours; no logo.
 * Connection: three/host.ts; data from CityMap's `live.vehicles`; switch `layers.trains`.
 */
const REACH = 5000;
const GLIDE = 12;
type Train = { group: THREE.Group; from: THREE.Vector3; to: THREE.Vector3; t: number; turn: number };
let ctx: LayerContext | null = null;
const trains = new Map<string, Train>();
const materials = new Map<string, THREE.Material>();
let carGeometry: THREE.BoxGeometry | null = null;
let roofGeometry: THREE.BoxGeometry | null = null;
let lampGeometry: THREE.SphereGeometry | null = null;
let roofMaterial: THREE.Material | null = null;
let lampMaterial: THREE.Material | null = null;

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
    for (const v of world.vehicles) {
      ctx.toScene(v.longitude, v.latitude, 0, at);
      if (Math.hypot(at.x, at.z) > REACH) continue;
      seen.add(v.id);
      let train = trains.get(v.id);
      if (!train) {
        train = { group: build(v.route), from: at.clone(), to: at.clone(), t: 1, turn: 0 };
        train.group.position.copy(at);
        ctx.root.add(train.group);
        trains.set(v.id, train);
      } else if (train.to.distanceToSquared(at) > 1) {
        train.from.copy(train.group.position);
        train.to.copy(at);
        train.t = ctx.reduceMotion ? 1 : 0;
        if (ctx.reduceMotion) train.group.position.copy(at);
      }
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
    trains.clear();
    ctx = null;
  },
};
