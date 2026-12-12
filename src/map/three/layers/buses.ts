import type * as THREE from "three";
import { BUS_POLL_MS, busesNow, setBusesWanted, startBuses, subscribeBuses, type Bus } from "../../../live/mbtaBuses";
import type { LayerContext, NextLayer, WorldState } from "../types";
import { createBadges, createHoverTag, lowPoly, type Badges, type HoverTag } from "./liveKit";
import { liveReach } from "./shared";

/**
 * @summary The MBTA's live buses as small low-poly 3D buses that glide between reports
 *   (brief 18 §4b).
 * Syntax: one `THREE.InstancedMesh` draws every bus with one geometry and one draw call (a second
 *   one draws the soft patch under each bus, and one `Points` object the route badges); each
 *   bus is one 4 x 4 matrix (`setMatrixAt`). The bus model is built nose-forward along +X, so a
 *   compass bearing b (0 = north, clockwise) is a turn of PI/2 - b about the up axis, exactly as
 *   the trains do it. `subscribeBuses` calls back when the store has a new answer.
 * Logic: LIVE OR NOTHING. Positions come from src/live/mbtaBuses.ts (one MBTA request every
 *   20 s, only while wanted). When a report arrives each bus gets a new target and glides there
 *   over the 20 s until the next report, turning smoothly to the reported bearing; a jump of more
 *   than 500 m (a bus re-assigned, a GPS fix) is placed at once instead of flown across town.
 *   Nothing is guessed ahead of the data. Feed down or empty: no bus is drawn.
 *   Real positions, drawn larger than life (a 12 m bus is drawn about 19 m, and grows when the
 *   camera is far so it stays a readable marker). One look for every bus, in the warm yellow of
 *   a city bus with a cream roof; no logo, no livery copied.
 *   Asking stops when the camera is zoomed out past about 14 or away from the area (`wanted`).
 *   The route number rides above each bus as a badge (one extra draw, no DOM); pointing at a bus
 *   shows "Route 57 bus" in a small tag.
 *   At dusk and at night the buses carry a little light of their own (a warm emissive tint), so
 *   they do not sink into the dark streets; a drawing choice.
 * Connection: three/host.ts; data and budget in src/live/mbtaBuses.ts; switch `layers.buses`;
 *   the legend row and the MBTA credit in map/LiveLegend.tsx.
 */
const CAPACITY = 200;
const GLIDE = BUS_POLL_MS / 1000;
const JUMP = 500;
/** Below this zoom buses are neither asked for nor drawn. */
const MIN_ZOOM = 13.8;
type Glider = {
  from: THREE.Vector3;
  to: THREE.Vector3;
  at: THREE.Vector3;
  t: number;
  /** Heading drawn now and the reported one (radians about +Y). */
  turn: number;
  wanted: number;
  route: string;
  seen: number;
  /** Where the bus is drawn now in lng/lat, for the hover tag. */
  lngLat: [number, number];
  fromLngLat: [number, number];
  toLngLat: [number, number];
};
let ctx: LayerContext | null = null;
let mesh: THREE.InstancedMesh | null = null;
let shade: THREE.InstancedMesh | null = null;
let badges: Badges | null = null;
let tag: HoverTag | null = null;
let stop: (() => void) | null = null;
let unsubscribe: (() => void) | null = null;
const buses = new Map<string, Glider>();
let applied = -1;
let generation = 0;
let matrix: THREE.Matrix4 | null = null;
let spin: THREE.Quaternion | null = null;
let size: THREE.Vector3 | null = null;
let up: THREE.Vector3 | null = null;

/**
 * @summary The little bus: body, cream roof, dark window band, windscreen, wheels, lamps.
 * Syntax: boxes merged by lowPoly() into one geometry with vertex colours; metres; the nose
 *   points along +X and the wheels stand on y = 0.
 * Logic: chunky proportions on purpose (short, tall, big windows) so it reads at a glance at
 *   zoom 16 beside the stylised buildings.
 * Connection: attach() below; liveKit.ts lowPoly().
 */
function busGeometry(T: typeof THREE): THREE.BufferGeometry {
  const body = 0xf2b632,
    roof = 0xfff6e2,
    glass = 0x2f3a45,
    tyre = 0x2a2623,
    lamp = 0xfff3c4,
    tail = 0xd6452f;
  const box = (x: number, y: number, z: number) => new T.BoxGeometry(x, y, z);
  return lowPoly(T, [
    { geometry: box(15, 3.6, 4.6), colour: body, at: [0, 2.7, 0] },
    { geometry: box(14.2, 0.5, 4.0), colour: roof, at: [0, 4.75, 0] },
    { geometry: box(4.2, 0.45, 2.2), colour: 0xe2d8c8, at: [-3.5, 5.2, 0] },
    // windows: one band each side, slightly proud of the body, and the windscreen
    { geometry: box(12.6, 1.4, 4.74), colour: glass, at: [-0.4, 3.45, 0] },
    { geometry: box(0.3, 1.9, 4.0), colour: glass, at: [7.42, 3.3, 0] },
    { geometry: box(0.3, 1.1, 3.6), colour: glass, at: [-7.42, 3.6, 0] },
    // wheels
    { geometry: box(2.0, 1.8, 4.9), colour: tyre, at: [4.6, 0.9, 0] },
    { geometry: box(2.0, 1.8, 4.9), colour: tyre, at: [-4.4, 0.9, 0] },
    // head and tail lamps
    { geometry: box(0.3, 0.5, 0.9), colour: lamp, at: [7.45, 1.5, 1.5] },
    { geometry: box(0.3, 0.5, 0.9), colour: lamp, at: [7.45, 1.5, -1.5] },
    { geometry: box(0.3, 0.5, 0.8), colour: tail, at: [-7.45, 1.6, 1.6] },
    { geometry: box(0.3, 0.5, 0.8), colour: tail, at: [-7.45, 1.6, -1.6] },
  ]);
}

/**
 * @summary Applies one answer from the store: new targets for known buses, new buses, gone buses.
 * Syntax: `buses` maps the MBTA vehicle id to its glide state; `generation` marks who was seen.
 * Logic: a known bus glides from where it is DRAWN now to the new report (so a late report never
 *   snaps); a new bus appears at its report; a bus missing from the answer is removed.
 * Connection: update() below calls it once per new answer.
 */
function take(list: Bus[]) {
  if (!ctx) return;
  const { THREE: T } = ctx;
  generation++;
  const target = new T.Vector3();
  for (const bus of list) {
    ctx.toScene(bus.longitude, bus.latitude, 0, target);
    const turn = bus.bearing === null ? null : Math.PI / 2 - (bus.bearing * Math.PI) / 180;
    let g = buses.get(bus.id);
    if (!g) {
      g = { from: target.clone(), to: target.clone(), at: target.clone(), t: 1, turn: turn ?? 0, wanted: turn ?? 0, route: bus.route, seen: generation, lngLat: [bus.longitude, bus.latitude], fromLngLat: [bus.longitude, bus.latitude], toLngLat: [bus.longitude, bus.latitude] };
      buses.set(bus.id, g);
      continue;
    }
    g.seen = generation;
    g.route = bus.route;
    if (turn !== null) g.wanted = turn;
    const far = g.at.distanceTo(target) > JUMP;
    if (far || ctx.reduceMotion) {
      // Too far to be the same trip, or the visitor asked for no motion: place it, do not fly it.
      g.from.copy(target);
      g.at.copy(target);
      g.fromLngLat = [bus.longitude, bus.latitude];
      g.lngLat = [bus.longitude, bus.latitude];
      g.turn = g.wanted;
      g.t = 1;
    } else if (g.to.distanceToSquared(target) > 0.25) {
      g.from.copy(g.at);
      g.fromLngLat = [g.lngLat[0], g.lngLat[1]];
      g.t = 0;
    }
    g.to.copy(target);
    g.toLngLat = [bus.longitude, bus.latitude];
  }
  for (const [id, g] of buses) if (g.seen !== generation) buses.delete(id);
}

export const busesLayer: NextLayer = {
  id: "buses",
  cost: 2,
  enabledFor: () => true,
  attach(context) {
    ctx = context;
    const { THREE: T, root } = context;
    mesh = new T.InstancedMesh(busGeometry(T), new T.MeshLambertMaterial({ vertexColors: true }), CAPACITY);
    mesh.count = 0;
    mesh.frustumCulled = false;
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    // Buildings' shadows fall on the buses (read from the shared shadow map; the buses cast none,
    // because a moving caster would redraw the 4096 px shadow map every frame).
    mesh.receiveShadow = true;
    /* Syntax: a second InstancedMesh that SHARES the first one's matrices (`instanceMatrix`), so it
       costs one draw and no extra bookkeeping. Logic: a soft dark patch under each bus grounds it
       on the street, standing in for the shadow it does not cast. Connection: update() sets both counts. */
    const patch = new T.PlaneGeometry(17.5, 6.6);
    patch.rotateX(-Math.PI / 2);
    patch.translate(0.6, 0.12, 0.5);
    shade = new T.InstancedMesh(patch, new T.MeshBasicMaterial({ color: 0x1c1410, transparent: true, opacity: 0.2, depthWrite: false }), CAPACITY);
    shade.instanceMatrix = mesh.instanceMatrix;
    shade.count = 0;
    shade.frustumCulled = false;
    root.add(shade);
    badges = createBadges(context, CAPACITY, { fill: "#fffdfa", ink: "#2a2420", edge: "#f2b632" });
    root.add(mesh, badges.object);
    matrix = new T.Matrix4();
    spin = new T.Quaternion();
    size = new T.Vector3();
    up = new T.Vector3(0, 1, 0);
    tag = createHoverTag(context.map, "bus", () => (mesh?.visible ? [...buses.values()].map((g) => ({ lng: g.lngLat[0], lat: g.lngLat[1], text: "Route " + g.route + " bus" })) : []));
    stop = startBuses(context.area.bounds);
    unsubscribe = subscribeBuses(() => context.repaint());
  },
  /* Syntax: `world` arrives when the hour or weather changes. Logic: by day the bus is lit by the
     shared sun only; at dusk and night a warm emissive tint is added so it stays readable.
     Connection: three/host.ts setWorld(). */
  world(world: WorldState) {
    if (!mesh) return;
    const material = mesh.material as THREE.MeshLambertMaterial;
    material.emissive.setHex(0x8a5a14);
    material.emissiveIntensity = world.phase === "night" ? 0.55 : world.phase === "dusk" ? 0.25 : 0;
  },
  update(frame) {
    if (!ctx || !mesh || !badges || !matrix || !spin || !size || !up) return false;
    // Asked for only when the camera is near enough to see a bus and looking at this area (plus about 1.5 km).
    const reach = liveReach(ctx); // brief 21: the whole city when every area is drawn
    const near = frame.zoom >= MIN_ZOOM && Math.abs(frame.target.x) < reach && Math.abs(frame.target.z) < reach;
    setBusesWanted(near);
    const now = busesNow();
    if (now.receivedAt !== applied) {
      applied = now.receivedAt;
      take(now.status === "live" ? now.buses : []);
    }
    mesh.visible = near && buses.size > 0;
    if (shade) shade.visible = mesh.visible;
    badges.setFade(near ? Math.max(0, Math.min(1, (frame.zoom - 15) / 0.6)) : 0);
    if (!mesh.visible) {
      // No buses (feed down, or none nearby): the badges of the last answer must go too.
      badges.begin();
      badges.end();
      return false;
    }
    // Far out a true-size bus is a speck: grow it (up to 2.6 times) so it stays a readable marker.
    const grow = Math.max(1.25, Math.min(2.6, Math.pow(2, 17.6 - frame.zoom)));
    size.set(grow, grow, grow);
    let moving = false,
      i = 0;
    badges.begin();
    for (const g of buses.values()) {
      if (g.t < 1) {
        g.t = Math.min(1, g.t + frame.dt / GLIDE);
        g.at.lerpVectors(g.from, g.to, g.t);
        g.lngLat[0] = g.fromLngLat[0] + (g.toLngLat[0] - g.fromLngLat[0]) * g.t;
        g.lngLat[1] = g.fromLngLat[1] + (g.toLngLat[1] - g.fromLngLat[1]) * g.t;
        moving = true;
      }
      // Turn by the short way round, a little each frame (about half the gap every 0.35 s).
      const gap = Math.atan2(Math.sin(g.wanted - g.turn), Math.cos(g.wanted - g.turn));
      if (Math.abs(gap) > 0.002) {
        g.turn += ctx.reduceMotion ? gap : gap * Math.min(1, frame.dt * 2);
        moving = true;
      }
      if (i >= CAPACITY) continue;
      spin.setFromAxisAngle(up, g.turn);
      matrix.compose(g.at, spin, size);
      mesh.setMatrixAt(i++, matrix);
      badges.add(g.at.x, g.at.y + 11.5 * grow, g.at.z, g.route);
    }
    badges.end();
    mesh.count = i;
    if (shade) shade.count = i;
    mesh.instanceMatrix.needsUpdate = true;
    tag?.follow();
    return moving;
  },
  detach() {
    stop?.();
    unsubscribe?.();
    tag?.dispose();
    stop = unsubscribe = null;
    tag = null;
    mesh = null;
    shade = null;
    badges = null;
    buses.clear();
    applied = -1;
    ctx = null;
  },
};
