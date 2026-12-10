import type * as THREE from "three";
import type { LayerContext, NextLayer } from "../types";

/**
 * @summary T1. A few aircraft crossing high above the area on SAMPLE paths.
 * Syntax: each path is a `CatmullRomCurve3` (a smooth curve through waypoints, in metres from
 *   the area centre: east, up, south). A plane is a small group of plain shapes; `lookAt` turns
 *   its nose along the curve.
 * Logic: NOT live traffic. No free aircraft feed can be read from a browser (adsb.lol and
 *   adsb.fi send no CORS header, OpenSky allows only its own site, airplanes.live needs a key),
 *   and the brief forbids a new Worker route. So these are fixed sample paths at arrival
 *   heights, drawn larger than life so they read from the map camera, and MapNext shows the
 *   label from nextConfig.planes ("Sample flight paths near Logan, not live aircraft") while
 *   this layer draws. With reduced motion the planes hold still.
 * Connection: three/host.ts; label in MapNext.tsx; switch `layers.planes` + `planes.source`.
 */
const PATHS: { points: [number, number, number][]; seconds: number; offset: number }[] = [
  { points: [[-5200, 950, 1900], [-2400, 820, 900], [300, 700, 150], [3000, 560, -700], [6000, 420, -1500]], seconds: 70, offset: 0 },
  { points: [[5600, 1500, 2600], [2600, 1650, 1300], [-200, 1800, 300], [-3200, 1950, -500], [-6200, 2100, -1200]], seconds: 85, offset: 0.45 },
  { points: [[-1500, 1200, -5200], [-600, 1150, -2400], [500, 1100, 200], [1400, 1050, 2800], [2200, 1000, 5600]], seconds: 95, offset: 0.2 },
];
const SCALE = 2.4;
let ctx: LayerContext | null = null;
let planes: { group: THREE.Group; curve: THREE.CatmullRomCurve3; seconds: number; offset: number; beacon: THREE.Mesh }[] = [];
const ahead = { x: 0, y: 0, z: 0 };

export const planesLayer: NextLayer = {
  id: "planes",
  cost: 1,
  enabledFor: (_area, flags) => flags.config.planes.source === "sample",
  attach(context) {
    ctx = context;
    const { THREE, root } = context;
    const body = new THREE.MeshLambertMaterial({ color: 0xf7f4ee });
    const accent = new THREE.MeshLambertMaterial({ color: 0x6e5546 });
    const light = new THREE.MeshBasicMaterial({ color: 0xff5a3c });
    planes = PATHS.map((path) => {
      const group = new THREE.Group();
      // Built nose-forward along -Z, which is the direction `lookAt` points an object.
      const fuselage = new THREE.Mesh(new THREE.CapsuleGeometry(2, 30, 4, 10), body);
      fuselage.rotation.x = Math.PI / 2;
      const wings = new THREE.Mesh(new THREE.BoxGeometry(34, 0.6, 5), body);
      wings.position.set(0, -0.4, 1);
      const tail = new THREE.Mesh(new THREE.BoxGeometry(12, 0.5, 3), body);
      tail.position.set(0, 0.4, 15);
      const fin = new THREE.Mesh(new THREE.BoxGeometry(0.6, 6, 4), accent);
      fin.position.set(0, 3.4, 15);
      const beacon = new THREE.Mesh(new THREE.SphereGeometry(1.1, 8, 6), light);
      beacon.position.set(0, -2.4, 0);
      group.add(fuselage, wings, tail, fin, beacon);
      group.scale.setScalar(SCALE);
      group.traverse((o) => (o.frustumCulled = false));
      root.add(group);
      const curve = new THREE.CatmullRomCurve3(path.points.map(([x, y, z]) => new THREE.Vector3(x, y, z)));
      return { group, curve, seconds: path.seconds, offset: path.offset, beacon };
    });
    place(0);
  },
  update(frame) {
    if (!ctx || ctx.reduceMotion) return false;
    place(frame.time);
    return true;
  },
  detach() {
    ctx = null;
    planes = [];
  },
};
function place(time: number) {
  for (const p of planes) {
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
