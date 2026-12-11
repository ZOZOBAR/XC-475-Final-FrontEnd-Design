import type * as THREE from "three";
import type { LayerContext, NextLayer, WorldState } from "../types";
import { SIZE_GLSL, featurePolygons, hash } from "./shared";
import { CITY_ID } from "../../cityArea";

/**
 * @summary T4. Lit windows at dusk and night: thousands of warm lights on the real building
 *   walls, each with a soft halo (the "bloom"), a few of them switching on and off slowly.
 * Syntax: one `THREE.Points` with additive blending (light adds to what is behind it); the halo
 *   is a soft falloff computed in the fragment shader, sized in metres by `nxPixels`.
 * Logic: lights are placed along each footprint's outer walls, on floor lines 3.2 m apart, in
 *   numbers that follow the wall length and height, at spots fixed by a hash (they do not jump
 *   between visits). They are pushed half a metre off the wall and depth-tested, so a nearer
 *   building hides the lights behind it. A real post-processing bloom would need its own render
 *   target and a second full-screen pass inside MapLibre's frame; additive halos give the same
 *   read at a fraction of the cost. Decoration: which window is lit is not data.
 * Connection: `world.phase` from src/live/sun.ts; footprints from CityMap; switch `layers.night`.
 */
const MAX = 14000;
let ctx: LayerContext | null = null;
let points: THREE.Points | null = null;
let material: THREE.ShaderMaterial | null = null;
let builtFor = 0;
let strength = 0;

function build(world: WorldState) {
  if (!ctx || !material || world.footprints.length === builtFor) return;
  builtFor = world.footprints.length;
  const { THREE, root, area } = ctx;
  const [w, s, e, n] = area.bounds;
  const position: number[] = [], seed: number[] = [];
  const a = new THREE.Vector3(), b = new THREE.Vector3();
  let fi = 0;
  /* Brief 21: for the whole city the cap counts per area (each area gets up to MAX lights, as it
     did alone); otherwise the first areas in the file order would take every light. */
  const city = area.id === CITY_ID;
  const perArea = new Map<string, number>();
  let cap = MAX * 3;
  for (const f of world.footprints) {
    fi++;
    if (city) {
      const key = String(f.properties?.area ?? "");
      if (!perArea.has(key)) perArea.set(key, position.length);
      cap = perArea.get(key)! + MAX * 3;
    }
    const height = Number(f.properties?.height) || 10;
    for (const poly of featurePolygons(f)) {
      const ring = poly[0];
      if (!ring?.length || ring[0][0] < w || ring[0][0] > e || ring[0][1] < s || ring[0][1] > n) continue;
      // Signed area tells which way the ring winds, so "outward" is known for every wall.
      let area2 = 0;
      for (let i = 0; i < ring.length - 1; i++) area2 += ring[i][0] * ring[i + 1][1] - ring[i + 1][0] * ring[i][1];
      const out = area2 > 0 ? 1 : -1;
      const floors = Math.max(1, Math.floor((height - 2) / 3.2));
      for (let i = 0; i < ring.length - 1 && position.length < cap; i++) {
        ctx.toScene(ring[i][0], ring[i][1], 0, a);
        ctx.toScene(ring[i + 1][0], ring[i + 1][1], 0, b);
        const dx = b.x - a.x, dz = b.z - a.z, len = Math.hypot(dx, dz);
        if (len < 4) continue;
        // In scene space +Z is south, so the outward normal of a wall flips sign with the winding.
        const nx = (dz / len) * out * -1, nz = (-dx / len) * out * -1;
        const count = Math.min(40, Math.round((len / 7) * floors * 0.34));
        for (let k = 0; k < count; k++) {
          const r1 = hash(fi * 31 + i, k), r2 = hash(k + 7, fi * 17 + i);
          const t = 0.08 + r1 * 0.84, floor = Math.floor(r2 * floors);
          position.push(a.x + dx * t + nx * 0.6, 2.6 + floor * 3.2, a.z + dz * t + nz * 0.6);
          seed.push(hash(fi + k, i + floor));
        }
      }
    }
  }
  if (points) {
    points.geometry.dispose();
    root.remove(points);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(position, 3));
  geometry.setAttribute("aSeed", new THREE.Float32BufferAttribute(seed, 1));
  points = new THREE.Points(geometry, material);
  points.frustumCulled = false;
  root.add(points);
  ctx.log("night lights:", seed.length);
}

export const nightLayer: NextLayer = {
  id: "night",
  cost: 3,
  enabledFor: () => true,
  attach(context) {
    ctx = context;
    const { THREE } = context;
    material = new THREE.ShaderMaterial({
      uniforms: { uTime: { value: 0 }, uStrength: { value: 0 }, uViewport: { value: new THREE.Vector2(1, 1) } },
      vertexShader: `
        uniform float uTime; attribute float aSeed; varying float vOn; varying float vSeed;
        ${SIZE_GLSL}
        void main() {
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          gl_PointSize = clamp(nxPixels(position, 5.5), 2.0, 34.0);
          // About one light in six breathes on a slow private clock; the rest stay on.
          float slow = sin(uTime * (0.15 + aSeed * 0.2) + aSeed * 60.0);
          vOn = aSeed > 0.84 ? smoothstep(-0.2, 0.2, slow) : 1.0;
          vSeed = aSeed;
        }`,
      fragmentShader: `
        uniform float uStrength; varying float vOn; varying float vSeed;
        void main() {
          float d = length(gl_PointCoord - 0.5) * 2.0;
          float core = smoothstep(0.34, 0.0, d);
          float halo = pow(max(0.0, 1.0 - d), 2.4) * 0.5;
          vec3 warm = mix(vec3(1.0, 0.78, 0.42), vec3(1.0, 0.93, 0.74), fract(vSeed * 7.0));
          float a = (core + halo) * vOn * uStrength;
          gl_FragColor = vec4(warm * a, a);
        }`,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
  },
  world(world: WorldState) {
    strength = world.phase === "night" ? 1 : world.phase === "dusk" ? 0.6 : 0;
    if (strength > 0) build(world);
    if (points) points.visible = strength > 0;
    if (material) material.uniforms.uStrength.value = strength;
    ctx?.repaint();
  },
  update(frame) {
    if (!points || !material || !ctx || strength === 0) return false;
    points.visible = frame.zoom >= 13.4;
    const canvas = ctx.map.getCanvas();
    material.uniforms.uViewport.value.set(canvas.width, canvas.height);
    material.uniforms.uTime.value = frame.time;
    return points.visible && !ctx.reduceMotion;
  },
  detach() {
    material?.dispose();
    ctx = null;
    points = null;
    material = null;
    builtFor = 0;
    strength = 0;
  },
};
