import type * as THREE from "three";
import type { LayerContext, NextLayer, WorldState } from "../types";

/**
 * @summary T7. The sky, seen from above: soft cloud shadows drifting across the streets.
 * Syntax: one large plane just above the ground with a fragment shader; `noise` is a small
 *   value-noise function summed at three scales ("fbm"), which gives cloud-like blotches.
 * Logic: MapLibre already paints the sky colour, horizon and fog for the hour
 *   (cityStyle.ts `map.setSky`), and from the map's high camera the sky itself is rarely in
 *   view. What a person does see of the sky from above is its shadow on the ground. The
 *   shadows are faint on a clear day, heavier when Boston's weather is cloudy, rain or snow,
 *   drift with the wind, and rest at night. They fall on the ground only (the buildings hide
 *   the plane by depth). Decoration: the cloud shapes are not weather data, only their amount
 *   follows the real weather preset.
 * Connection: `world.weather` and `world.windy` from src/live/weather.ts; three/host.ts; switch
 *   `layers.sky`.
 */
let ctx: LayerContext | null = null;
let mesh: THREE.Mesh | null = null;
let material: THREE.ShaderMaterial | null = null;
let amount = 0;

export const skyLayer: NextLayer = {
  id: "sky",
  cost: 2,
  enabledFor: () => true,
  attach(context) {
    ctx = context;
    const { THREE, root } = context;
    material = new THREE.ShaderMaterial({
      uniforms: { uTime: { value: 0 }, uAmount: { value: 0.1 }, uWind: { value: new THREE.Vector2(9, 3) } },
      vertexShader: "varying vec2 vPlan; void main() { vPlan = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
      fragmentShader: `
        uniform float uTime; uniform float uAmount; uniform vec2 uWind; varying vec2 vPlan;
        float rnd(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float noise(vec2 p) {
          vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
          return mix(mix(rnd(i), rnd(i + vec2(1.0, 0.0)), f.x), mix(rnd(i + vec2(0.0, 1.0)), rnd(i + vec2(1.0, 1.0)), f.x), f.y);
        }
        void main() {
          vec2 p = (vPlan + uWind * uTime) / 520.0;
          float n = noise(p) * 0.55 + noise(p * 2.1 + 7.0) * 0.3 + noise(p * 4.3 + 19.0) * 0.15;
          float cloud = smoothstep(0.48, 0.72, n);
          float edge = 1.0 - smoothstep(2200.0, 3000.0, length(vPlan));
          gl_FragColor = vec4(0.16, 0.14, 0.2, cloud * uAmount * edge);
        }`,
      transparent: true,
      depthWrite: false,
    });
    const geometry = new THREE.PlaneGeometry(6000, 6000);
    geometry.rotateX(-Math.PI / 2);
    mesh = new THREE.Mesh(geometry, material);
    mesh.position.y = 0.2;
    mesh.frustumCulled = false;
    root.add(mesh);
  },
  world(world: WorldState) {
    if (!material || !mesh) return;
    const heavy = world.weather === "cloudy" || world.weather === "rain" || world.weather === "snow" || world.weather === "fog";
    amount = world.phase === "night" ? 0 : (heavy ? 0.24 : 0.13) * (world.phase === "dusk" ? 0.6 : 1);
    material.uniforms.uAmount.value = amount;
    material.uniforms.uWind.value.set(world.windy ? 30 : 10, world.windy ? 10 : 3);
    mesh.visible = amount > 0;
  },
  update(frame) {
    if (!mesh || !material || !ctx || amount === 0) return false;
    mesh.visible = frame.zoom >= 13;
    if (ctx.reduceMotion || !mesh.visible) return false;
    material.uniforms.uTime.value = frame.time;
    return true;
  },
  detach() {
    ctx = null;
    mesh = null;
    material = null;
    amount = 0;
  },
};
