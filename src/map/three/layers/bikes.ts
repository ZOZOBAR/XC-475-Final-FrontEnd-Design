import type * as THREE from "three";
import { docksNow, setDocksWanted, startDocks, subscribeDocks } from "../../../live/bikeDocks";
import type { Dock } from "../../../live/bluebikes";
import type { LayerContext, NextLayer, WorldState } from "../types";
import { createBadges, createHoverTag, lowPoly, type Badges, type HoverTag } from "./liveKit";
import { liveReach } from "./shared";

/**
 * @summary Bluebikes stations as small 3D docks whose bikes are the live count (brief 18 §4b).
 * Syntax: three `THREE.InstancedMesh`es (dock slots, kiosks, bikes), each one geometry and one
 *   draw call for every station together; a slot or bike is one matrix (`setMatrixAt`).
 * Logic: TRUE THINGS ONLY. The feed (src/live/bikeDocks.ts, asked once a minute) says how many
 *   bikes and how many free docks each station has now, and where the station is. So each
 *   station is drawn at its real place as a low rail of slots with a kiosk at one end, and
 *   exactly as many bikes stand in it as the feed counts (at most 12 are drawn; the badge above
 *   and the hover tag always carry the true number). When the counts change, bikes appear or
 *   leave the rail. The feed does not say where a moving bike is, so no bike is ever drawn
 *   riding around. Drawing choices, not data: the rail is turned along the nearest street of
 *   the map tiles when one is within 60 m (otherwise east to west), the bikes fill the rail
 *   from the kiosk end, and everything is drawn about three times life size (more when the camera is far) so it reads at zoom 16.
 *   Feed down or empty: nothing is drawn.
 * Connection: three/host.ts; data in src/live/bikeDocks.ts; switch `layers.bikes`; the legend
 *   row and the Bluebikes credit in map/LiveLegend.tsx.
 */
const MAX_STATIONS = 80;
const MAX_DRAWN = 12;
/** Metres from one slot to the next along the rail. */
const PITCH = 1.9;
const MIN_ZOOM = 14;
let ctx: LayerContext | null = null;
let slots: THREE.InstancedMesh | null = null;
let kiosks: THREE.InstancedMesh | null = null;
let bikes: THREE.InstancedMesh | null = null;
let badges: Badges | null = null;
let tag: HoverTag | null = null;
let stop: (() => void) | null = null;
let unsubscribe: (() => void) | null = null;
let applied = -1;
let shown: Dock[] = [];
/** How much larger than the model the docks are drawn now (grows as the camera moves away). */
let scale = 1.6;
let latest: Dock[] = [];
/** station id → the rail's turn about the up axis, once a street was found for it. */
const turns = new Map<string, number>();

/**
 * @summary The three little models: a dock slot, the station kiosk and a bike.
 * Syntax: boxes and short cylinders merged by lowPoly(); metres; the rail runs along +X, a bike
 *   stands across it (front wheel toward -Z, at the post).
 * Logic: about twice life size and chunky, in the blue of a shared bike with a light frame
 *   line, so a row of them reads as "bikes in a dock" from far above. No logo.
 * Connection: attach() below.
 */
function models(T: typeof THREE) {
  const blue = 0x3d95e8,
    deep = 0x2563a8,
    metal = 0xd3dade,
    plate = 0xa9b3bb,
    tyre = 0x2a2623,
    cream = 0xfff6e2;
  const box = (x: number, y: number, z: number) => new T.BoxGeometry(x, y, z);
  const wheel = () => new T.CylinderGeometry(0.72, 0.72, 0.22, 10);
  const slot = lowPoly(T, [
    { geometry: box(PITCH, 0.22, 3.4), colour: plate, at: [0, 0.11, 0.4] },
    { geometry: box(0.5, 1.5, 0.5), colour: metal, at: [0, 0.95, -1.0] },
    { geometry: box(0.6, 0.22, 0.6), colour: deep, at: [0, 1.75, -1.0] },
  ]);
  const kiosk = lowPoly(T, [
    { geometry: box(1.3, 0.3, 1.3), colour: plate, at: [0, 0.15, -0.6] },
    { geometry: box(0.9, 3.6, 0.7), colour: deep, at: [0, 2.1, -0.6] },
    { geometry: box(0.7, 1.0, 0.76), colour: cream, at: [0, 2.9, -0.6] },
    { geometry: box(1.2, 0.3, 1.0), colour: blue, at: [0, 4.05, -0.6] },
  ]);
  const bike = lowPoly(T, [
    { geometry: wheel(), colour: tyre, at: [0, 0.72, -0.35], turn: [0, 0, Math.PI / 2] },
    { geometry: wheel(), colour: tyre, at: [0, 0.72, 1.75], turn: [0, 0, Math.PI / 2] },
    { geometry: box(0.26, 0.26, 2.0), colour: blue, at: [0, 1.25, 0.7] },
    { geometry: box(0.24, 0.9, 0.24), colour: blue, at: [0, 1.15, -0.2] },
    { geometry: box(0.24, 0.8, 0.24), colour: blue, at: [0, 1.5, 1.2] },
    { geometry: box(0.5, 0.2, 0.7), colour: tyre, at: [0, 1.95, 1.25] },
    { geometry: box(1.2, 0.18, 0.2), colour: tyre, at: [0, 1.75, -0.25] },
    { geometry: box(0.34, 0.5, 0.7), colour: deep, at: [0, 1.25, 1.75] },
  ]);
  return { slot, kiosk, bike };
}

/**
 * @summary The direction of the street nearest a station, from the map tiles on screen.
 * Syntax: `querySourceFeatures` returns the road lines already loaded (source layer
 *   `transportation`); the nearest stretch within 60 m gives an angle about the up axis.
 * Logic: a real dock stands along its kerb. The feed does not give that direction, so the rail
 *   borrows the street's; nothing found (tiles not loaded yet) leaves it east to west and the
 *   next answer tries again. A drawing choice, said as such in the header above.
 * Connection: rebuild() below.
 */
function streetTurn(x: number, z: number, roads: [number, number, number, number][]): number | null {
  let best = 60 * 60,
    turn: number | null = null;
  for (const [x1, z1, x2, z2] of roads) {
    const dx = x2 - x1,
      dz = z2 - z1;
    const t = Math.max(0, Math.min(1, ((x - x1) * dx + (z - z1) * dz) / (dx * dx + dz * dz || 1)));
    const px = x1 + dx * t - x,
      pz = z1 + dz * t - z;
    const d = px * px + pz * pz;
    if (d < best) {
      best = d;
      turn = -Math.atan2(dz, dx);
    }
  }
  return turn;
}
function roadsOnScreen(): [number, number, number, number][] {
  if (!ctx) return [];
  let found: GeoJSON.Feature[];
  try {
    found = ctx.map.querySourceFeatures("openmaptiles", { sourceLayer: "transportation", filter: ["in", ["get", "class"], ["literal", ["primary", "secondary", "tertiary", "minor", "service", "trunk"]]] });
  } catch {
    return [];
  }
  const out: [number, number, number, number][] = [];
  const a = new ctx.THREE.Vector3(),
    b = new ctx.THREE.Vector3();
  for (const f of found) {
    const lines = f.geometry.type === "LineString" ? [f.geometry.coordinates] : f.geometry.type === "MultiLineString" ? f.geometry.coordinates : [];
    for (const line of lines)
      for (let i = 1; i < line.length && out.length < 20000; i++) {
        ctx.toScene(line[i - 1][0], line[i - 1][1], 0, a);
        ctx.toScene(line[i][0], line[i][1], 0, b);
        out.push([a.x, a.z, b.x, b.z]);
      }
  }
  return out;
}

/** "7 bikes · 12 free docks · Name": the words of the tag, from the feed's own numbers only. */
const words = (d: Dock) =>
  d.bikes + (d.bikes === 1 ? " bike" : " bikes") + (d.docksFree === null ? "" : " · " + d.docksFree + (d.docksFree === 1 ? " free dock" : " free docks")) + " · " + d.name + (d.renting ? "" : " · not renting now");

/**
 * @summary Lays every station out again from the newest answer.
 * Syntax: writes one matrix per slot, kiosk and bike, then sets each mesh's `count`.
 * Logic: slots drawn = bikes + free docks (or the station's capacity), at most 12, at least 2;
 *   bikes drawn = the live count, at most the slots drawn. The rail is centred on the
 *   station's real position.
 * Connection: update() calls it when the store has a new answer.
 */
function rebuild(docks: Dock[], fresh: boolean) {
  if (!ctx || !slots || !kiosks || !bikes || !badges) return;
  latest = docks;
  const { THREE: T } = ctx;
  shown = docks.slice(0, MAX_STATIONS);
  // Streets are looked up only when a new answer arrived, never while the camera is zooming.
  const roads = fresh && shown.some((d) => !turns.has(d.id)) ? roadsOnScreen() : [];
  const at = new T.Vector3(),
    place = new T.Vector3(),
    one = new T.Vector3(scale, scale, scale),
    up = new T.Vector3(0, 1, 0),
    spin = new T.Quaternion(),
    matrix = new T.Matrix4();
  let s = 0,
    b = 0,
    k = 0;
  badges.begin();
  for (const dock of shown) {
    ctx.toScene(dock.longitude, dock.latitude, 0, at);
    if (!turns.has(dock.id)) {
      const found = streetTurn(at.x, at.z, roads);
      if (found !== null) turns.set(dock.id, found);
    }
    const turn = turns.get(dock.id) ?? 0;
    spin.setFromAxisAngle(up, turn);
    const total = dock.docksFree === null ? (dock.capacity ?? dock.bikes) : dock.bikes + dock.docksFree;
    const drawnSlots = Math.max(2, Math.min(MAX_DRAWN, total));
    const drawnBikes = Math.min(dock.bikes, drawnSlots);
    const along = (i: number) => {
      // i = -1 is the kiosk; slots run from there. The rail is centred on the station.
      const offset = (i - (drawnSlots - 2) / 2) * PITCH * scale;
      return place.set(Math.cos(turn) * offset + at.x, 0, -Math.sin(turn) * offset + at.z);
    };
    kiosks.setMatrixAt(k++, matrix.compose(along(-1), spin, one));
    for (let i = 0; i < drawnSlots; i++) {
      matrix.compose(along(i), spin, one);
      slots.setMatrixAt(s++, matrix);
      if (i < drawnBikes) bikes.setMatrixAt(b++, matrix);
    }
    badges.add(at.x, 6.5 * scale, at.z, String(dock.bikes));
  }
  badges.end();
  slots.count = s;
  kiosks.count = k;
  bikes.count = b;
  slots.instanceMatrix.needsUpdate = kiosks.instanceMatrix.needsUpdate = bikes.instanceMatrix.needsUpdate = true;
}

export const bikesLayer: NextLayer = {
  id: "bikes",
  cost: 1,
  enabledFor: () => true,
  attach(context) {
    ctx = context;
    const { THREE: T, root } = context;
    const { slot, kiosk, bike } = models(T);
    const material = new T.MeshLambertMaterial({ vertexColors: true });
    slots = new T.InstancedMesh(slot, material, MAX_STATIONS * MAX_DRAWN);
    kiosks = new T.InstancedMesh(kiosk, material, MAX_STATIONS);
    bikes = new T.InstancedMesh(bike, material, MAX_STATIONS * MAX_DRAWN);
    for (const mesh of [slots, kiosks, bikes]) {
      mesh.count = 0;
      mesh.frustumCulled = false;
      // Buildings' shadows fall on the docks (they cast none themselves).
      mesh.receiveShadow = true;
    }
    badges = createBadges(context, MAX_STATIONS, { fill: "#2f7fd1", ink: "#ffffff", edge: "#ffffff" });
    root.add(slots, kiosks, bikes, badges.object);
    tag = createHoverTag(context.map, "dock", () => (slots?.visible ? shown.map((d) => ({ lng: d.longitude, lat: d.latitude, text: words(d) })) : []));
    stop = startDocks(context.area.bounds);
    unsubscribe = subscribeDocks(() => context.repaint());
  },
  /* Syntax: `world` arrives when the hour changes; the three meshes share one material.
     Logic: at dusk and night the docks get a little light of their own (a cool emissive tint) so
     they stay readable on the dark streets; a drawing choice. Connection: three/host.ts setWorld(). */
  world(world: WorldState) {
    if (!slots) return;
    const material = slots.material as THREE.MeshLambertMaterial;
    material.emissive.setHex(0x2b5c96);
    material.emissiveIntensity = world.phase === "night" ? 0.6 : world.phase === "dusk" ? 0.25 : 0;
    ctx?.repaint();
  },
  update(frame) {
    if (!ctx || !slots || !kiosks || !bikes || !badges) return false;
    const reach = liveReach(ctx); // brief 21: the whole city when every area is drawn
    const near = frame.zoom >= MIN_ZOOM && Math.abs(frame.target.x) < reach && Math.abs(frame.target.z) < reach;
    setDocksWanted(near);
    const now = docksNow();
    // Far out a dock would be a speck: draw it larger, in steps so the rail is laid out again only now and then.
    const wantedScale = Math.round(Math.max(1.6, Math.min(3.2, 1.6 * Math.pow(2, 16.8 - frame.zoom))) * 5) / 5;
    if (now.receivedAt !== applied) {
      applied = now.receivedAt;
      scale = wantedScale;
      rebuild(now.status === "live" ? now.docks : [], true);
    } else if (wantedScale !== scale) {
      scale = wantedScale;
      rebuild(latest, false);
    }
    slots.visible = kiosks.visible = bikes.visible = near && shown.length > 0;
    badges.setFade(slots.visible ? Math.max(0, Math.min(1, (frame.zoom - 15) / 0.6)) : 0);
    tag?.follow();
    // Docks stand still: nothing here asks for another frame.
    return false;
  },
  detach() {
    stop?.();
    unsubscribe?.();
    tag?.dispose();
    stop = unsubscribe = null;
    tag = null;
    slots = kiosks = bikes = null;
    badges = null;
    shown = [];
    latest = [];
    turns.clear();
    applied = -1;
    ctx = null;
  },
};
