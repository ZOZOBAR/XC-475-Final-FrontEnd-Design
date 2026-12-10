import type * as THREE from "three";
import type { LayerContext, NextLayer } from "../types";
import { planesNow, startPlanes, type LivePlane } from "../../livePlanes";

/**
 * @summary T1. Real aircraft over Boston, gliding between position reports (brief 17 D).
 * Syntax: each aircraft is a small group of plain shapes, built nose-forward along -Z.
 *   Scene space is metres from the area centre: +X east, +Y up, +Z south, so a compass
 *   heading h (0 = north, clockwise) is the direction (sin h, 0, -cos h).
 * Logic: LIVE OR NOTHING. Positions come from GET /api/live/planes (src/map/livePlanes.ts)
 *   every 15 seconds. Between reports each aircraft flies on along its reported heading at its
 *   reported speed, and a new report is blended in over about two seconds, so nothing jumps.
 *   When the feed is down or empty, nothing is drawn. Where an aircraft is on the map is real.
 *   Two things are a drawing choice and are said in the credit line: the model is larger than
 *   life, and heights above 600 m are compressed (a jet at 12 km would be far outside the
 *   view), so higher still looks higher.
 *   The old fixed sample paths remain for tests only, behind ?planes=sample, and are labeled.
 *   With reduced motion, aircraft stay where they were last reported.
 * Connection: three/host.ts; credit line in MapNext.tsx; switch `layers.planes` and
 *   `planes.source` in nextConfig.ts.
 */
const SAMPLE_PATHS: { points: [number, number, number][]; seconds: number; offset: number }[] = [
  { points: [[-5200, 950, 1900], [-2400, 820, 900], [300, 700, 150], [3000, 560, -700], [6000, 420, -1500]], seconds: 70, offset: 0 },
  { points: [[5600, 1500, 2600], [2600, 1650, 1300], [-200, 1800, 300], [-3200, 1950, -500], [-6200, 2100, -1200]], seconds: 85, offset: 0.45 },
  { points: [[-1500, 1200, -5200], [-600, 1150, -2400], [500, 1100, 200], [1400, 1050, 2800], [2200, 1000, 5600]], seconds: 95, offset: 0.2 },
];
const SCALE = 2.4;
const KNOT = 0.5144; // metres a second
const FOOT = 0.3048;
/** Drawn height: true up to 600 m, then 12% of the rest (12 km is drawn at about 2 km). */
const drawnHeight = (feet: number) => {
  const m = feet * FOOT;
  return m <= 600 ? m : 600 + (m - 600) * 0.12;
};

type Craft = { group: THREE.Group; beacon: THREE.Mesh };
type Live = Craft & {
  /** Where the last report put it, and how it was moving (scene metres, metres a second). */
  base: THREE.Vector3;
  velocity: THREE.Vector3;
  /** The gap between where it was drawn and the new report, shrinking to zero. */
  slip: THREE.Vector3;
  at: number;
  seen: number;
};
let ctx: LayerContext | null = null;
let build: (() => Craft) | null = null;
let sample: (Craft & { curve: THREE.CatmullRomCurve3; seconds: number; offset: number })[] = [];
const live = new Map<string, Live>();
let stop: (() => void) | null = null;
let applied = -1;
const ahead = { x: 0, y: 0, z: 0 };

export const planesLayer: NextLayer = {
  id: "planes",
  cost: 1,
  enabledFor: (_area, flags) => flags.planes !== "off",
  attach(context) {
    ctx = context;
    const { THREE, root } = context;
    const body = new THREE.MeshLambertMaterial({ color: 0xf7f4ee });
    const accent = new THREE.MeshLambertMaterial({ color: 0x6e5546 });
    const light = new THREE.MeshBasicMaterial({ color: 0xff5a3c });
    const fuselageShape = new THREE.CapsuleGeometry(2, 30, 4, 10),
      wingShape = new THREE.BoxGeometry(34, 0.6, 5),
      tailShape = new THREE.BoxGeometry(12, 0.5, 3),
      finShape = new THREE.BoxGeometry(0.6, 6, 4),
      beaconShape = new THREE.SphereGeometry(1.1, 8, 6);
    build = () => {
      const group = new THREE.Group();
      const fuselage = new THREE.Mesh(fuselageShape, body);
      fuselage.rotation.x = Math.PI / 2;
      const wings = new THREE.Mesh(wingShape, body);
      wings.position.set(0, -0.4, 1);
      const tail = new THREE.Mesh(tailShape, body);
      tail.position.set(0, 0.4, 15);
      const fin = new THREE.Mesh(finShape, accent);
      fin.position.set(0, 3.4, 15);
      const beacon = new THREE.Mesh(beaconShape, light);
      beacon.position.set(0, -2.4, 0);
      group.add(fuselage, wings, tail, fin, beacon);
      group.scale.setScalar(SCALE);
      group.traverse((o) => (o.frustumCulled = false));
      root.add(group);
      return { group, beacon };
    };
    if (context.flags.planes === "sample") {
      sample = SAMPLE_PATHS.map((path) => ({
        ...build!(),
        curve: new THREE.CatmullRomCurve3(path.points.map(([x, y, z]) => new THREE.Vector3(x, y, z))),
        seconds: path.seconds,
        offset: path.offset,
      }));
      placeSample(0);
    } else {
      stop = startPlanes();
    }
  },
  update(frame) {
    if (!ctx) return false;
    if (ctx.flags.planes === "sample") {
      if (ctx.reduceMotion) return false;
      placeSample(frame.time);
      return true;
    }
    const now = planesNow();
    if (now.receivedAt !== applied) {
      applied = now.receivedAt;
      take(now.planes, frame.time);
    }
    if (live.size === 0) return false;
    // Zoomed out, a true-size aircraft would be a speck: grow the model so it stays a readable marker.
    const size = SCALE * Math.max(1, Math.pow(2, 15.5 - frame.zoom));
    for (const p of live.values()) {
      p.group.scale.setScalar(size);
      const t = ctx.reduceMotion ? 0 : frame.time - p.at;
      // The gap to the new report halves about every 0.7 s.
      const k = Math.exp(-t * 1.0);
      p.group.position.set(p.base.x + p.velocity.x * t + p.slip.x * k, p.base.y + p.slip.y * k, p.base.z + p.velocity.z * t + p.slip.z * k);
      p.beacon.visible = Math.floor(frame.time * 1.6 + p.at) % 2 === 0;
    }
    return !ctx.reduceMotion;
  },
  detach() {
    stop?.();
    stop = null;
    ctx = null;
    build = null;
    sample = [];
    live.clear();
    applied = -1;
  },
};

/**
 * @summary Applies one report from the feed: move the known aircraft, add new ones, drop the gone.
 * Syntax: `live` maps a callsign to its model. An aircraft without a callsign is keyed by its
 *   place in the list for this report only, so it is redrawn at its new position, not glided.
 * Logic: for a known aircraft, remember how far the drawn position is from the new report
 *   (`slip`) and let update() shrink that gap; point the nose along the reported heading.
 * Connection: update() above; called once per new report.
 */
function take(planes: LivePlane[], time: number) {
  if (!ctx || !build) return;
  const { THREE } = ctx;
  planes.forEach((plane, i) => {
    const key = plane.callsign ?? "unnamed-" + i;
    let p = live.get(key);
    const fresh = !p || plane.callsign === null;
    if (!p) {
      p = { ...build!(), base: new THREE.Vector3(), velocity: new THREE.Vector3(), slip: new THREE.Vector3(), at: time, seen: time };
      live.set(key, p);
    }
    const drawn = p.group.position.clone();
    ctx!.toScene(plane.lon, plane.lat, drawnHeight(plane.altitudeFt), p.base);
    const h = ((plane.headingDeg ?? 0) * Math.PI) / 180;
    const v = plane.headingDeg === null ? 0 : (plane.speedKt ?? 0) * KNOT;
    p.velocity.set(Math.sin(h) * v, 0, -Math.cos(h) * v);
    if (fresh) p.slip.set(0, 0, 0);
    else p.slip.copy(drawn).sub(p.base);
    // A gap of more than 3 km is a different aircraft reusing the callsign: do not fly across the city.
    if (p.slip.length() > 3000) p.slip.set(0, 0, 0);
    p.at = time;
    p.seen = time;
    p.group.position.copy(p.base).add(p.slip);
    if (plane.headingDeg !== null) p.group.rotation.set(0, -h, 0);
  });
  for (const [key, p] of live) {
    if (p.seen === time) continue;
    p.group.removeFromParent();
    live.delete(key);
  }
  ctx.repaint();
}

function placeSample(time: number) {
  for (const p of sample) {
    const t = (time / p.seconds + p.offset) % 1;
    p.curve.getPointAt(t, p.group.position);
    const next = p.curve.getPointAt(Math.min(1, t + 0.01));
    ahead.x = next.x;
    ahead.y = next.y;
    ahead.z = next.z;
    if (t < 0.99) p.group.lookAt(ahead.x, ahead.y, ahead.z);
    p.beacon.visible = Math.floor(time * 1.6 + p.offset * 7) % 2 === 0;
  }
}
