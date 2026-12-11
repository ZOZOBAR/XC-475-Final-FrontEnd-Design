import type { LayerContext, NextLayer } from "../types";

/**
 * @summary The T0 test beacon: three plain shapes that prove the shared scene is placed, scaled
 *   and depth-tested correctly against MapLibre's extruded buildings. Off unless ?layers=probe.
 * Syntax: a `NextLayer` object; meshes are added to `ctx.root` and disposed by the host.
 * Logic: at the area centre: a 20 m lit box standing on the ground (a building-sized reference),
 *   a 60 m pole (height reference) and a ring 100 m up that turns slowly (animation + repaint).
 *   If the box sinks, floats, drifts when the map tilts, or shows through nearer buildings, the
 *   matrix or the depth sharing is wrong. Clearly a test object: it never looks like data.
 * Connection: three/host.ts; switched by `layers.probe` in nextConfig.ts.
 */
let ring: import("three").Mesh | null = null;
export const probeLayer: NextLayer = {
  id: "probe",
  cost: 1,
  enabledFor: () => true,
  attach(ctx: LayerContext) {
    const { THREE, root, area } = ctx;
    const at = ctx.toScene(area.center[0], area.center[1], 0);
    const box = new THREE.Mesh(new THREE.BoxGeometry(20, 20, 20), new THREE.MeshLambertMaterial({ color: 0x1f6b45 }));
    box.position.set(at.x, 10, at.z);
    box.castShadow = true;
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 60, 12), new THREE.MeshLambertMaterial({ color: 0xb5583f }));
    pole.position.set(at.x + 30, 30, at.z);
    ring = new THREE.Mesh(new THREE.TorusGeometry(18, 2, 10, 40), new THREE.MeshLambertMaterial({ color: 0x3f5fa0 }));
    ring.position.set(at.x, 100, at.z);
    ring.rotation.x = Math.PI / 2;
    root.add(box, pole, ring);
  },
  update(frame) {
    if (ring) ring.rotation.z = frame.time * 0.8;
    return true;
  },
  detach() {
    ring = null;
  },
};
