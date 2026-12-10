import type * as THREE from "three";
import type { LayerContext, NextLayer, WorldState } from "../types";

/**
 * @summary A soft glowing crown around the roof edge of the building whose card is open.
 * Syntax: a quad strip built from the footprint's outline (two vertices per corner, bottom and
 *   top of a low band); a small `ShaderMaterial` fades it upward with additive blending.
 * Logic: the lite tier marks the focused building with colour and lift only (and at night the
 *   window pattern hides the colour); in the full tier this band of light makes the focus read
 *   at any hour. It breathes slowly, and is still when the visitor prefers reduced motion.
 *   Decoration tied to the focus state: it is not data.
 * Connection: `world.focus` from MapNext.tsx (the open building); footprints from CityMap.
 */
const BAND = 9;
const LIFT = 4;
let ctx: LayerContext | null = null;
let mesh: THREE.Mesh | null = null;
let shownId: string | null = null;
let material: THREE.ShaderMaterial | null = null;

function rebuild(world: WorldState) {
  if (!ctx) return;
  const { THREE, root } = ctx;
  const id = world.focus?.footprintId ?? null;
  if (id === shownId) return;
  shownId = id;
  if (mesh) {
    mesh.geometry.dispose();
    root.remove(mesh);
    mesh = null;
  }
  const feature = id ? world.footprints.find((f) => String(f.properties?.id) === id) : null;
  if (!feature || !world.focus || !material) return ctx.repaint();
  const rings: number[][][] = feature.geometry.type === "Polygon" ? feature.geometry.coordinates : feature.geometry.type === "MultiPolygon" ? feature.geometry.coordinates.flat() : [];
  const positions: number[] = [],
    uvs: number[] = [],
    indices: number[] = [];
  const y = world.focus.height + LIFT;
  const p = new THREE.Vector3();
  for (const ring of rings) {
    const start = positions.length / 3;
    ring.forEach(([lng, lat]) => {
      ctx!.toScene(lng, lat, 0, p);
      positions.push(p.x, y, p.z, p.x, y + BAND, p.z);
      uvs.push(0, 0, 0, 1);
    });
    for (let i = 0; i < ring.length - 1; i++) {
      const a = start + i * 2;
      indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  mesh = new THREE.Mesh(geometry, material);
  mesh.frustumCulled = false;
  root.add(mesh);
  ctx.repaint();
}

export const focusGlowLayer: NextLayer = {
  id: "focusGlow",
  cost: 1,
  enabledFor: (_area, flags) => flags.features.roofCard,
  attach(context) {
    ctx = context;
    const { THREE } = context;
    material = new THREE.ShaderMaterial({
      uniforms: { uTime: { value: 0 }, uColor: { value: new THREE.Color("#F6D48B") } },
      vertexShader: "varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
      fragmentShader:
        "uniform float uTime; uniform vec3 uColor; varying vec2 vUv; void main() { float fade = pow(1.0 - vUv.y, 2.2); float breathe = 0.72 + 0.28 * sin(uTime * 2.2); gl_FragColor = vec4(uColor * fade * breathe * 0.9, fade * breathe * 0.9); }",
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
    });
  },
  world: rebuild,
  update(frame) {
    if (!mesh || !material || !ctx) return false;
    material.uniforms.uTime.value = ctx.reduceMotion ? 0.7 : frame.time;
    return !ctx.reduceMotion;
  },
  detach() {
    material?.dispose();
    ctx = null;
    mesh = null;
    material = null;
    shownId = null;
  },
};
