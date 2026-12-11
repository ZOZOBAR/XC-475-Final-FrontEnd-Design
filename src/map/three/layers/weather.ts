import type * as THREE from "three";
import type { LayerContext, NextLayer, WorldState } from "../types";
import { SIZE_GLSL } from "./shared";

/**
 * @summary T3. Rain and snow with depth: drops fall between the buildings, in front of and
 *   behind them, instead of on a flat sheet over the map.
 * Syntax: one `THREE.Points` object; every particle is a random spot in a unit box, and the
 *   vertex shader does all the motion (`mod` wraps a drop back to the top, and wraps the box so
 *   it always surrounds the point the camera looks at). Nothing is updated on the CPU per drop.
 * Logic: Boston's real weather preset decides the mode (rain or snow; other weather draws
 *   nothing). Rain is a thin fast streak, snow a slow soft dot that sways. Depth testing against
 *   the buildings is what gives the depth. While this layer draws, CityMap's flat weather canvas
 *   rests (MapNext `onOwnsWeather`), so the two never stack. Reduced motion never reaches the
 *   full tier, so this layer is not built for those visitors.
 * Connection: weather from src/live/weather.ts through `world.weather` (or ?wx=rain|snow for a
 *   test); three/host.ts; switch `layers.weather`.
 */
const COUNT = 9000;
let ctx: LayerContext | null = null;
let points: THREE.Points | null = null;
let material: THREE.ShaderMaterial | null = null;
let mode: "rain" | "snow" | null = null;

export const weatherLayer: NextLayer = {
  id: "weather",
  cost: 3,
  enabledFor: () => true,
  attach(context) {
    ctx = context;
    const { THREE, root } = context;
    const position = new Float32Array(COUNT * 3);
    const seed = new Float32Array(COUNT);
    for (let i = 0; i < COUNT; i++) {
      position[i * 3] = Math.random();
      position[i * 3 + 1] = Math.random();
      position[i * 3 + 2] = Math.random();
      seed[i] = Math.random();
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.BufferAttribute(position, 3));
    geometry.setAttribute("aSeed", new THREE.BufferAttribute(seed, 1));
    material = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uCenter: { value: new THREE.Vector3() },
        uSnow: { value: 0 },
        uWind: { value: new THREE.Vector2(6, 2) },
        uBox: { value: new THREE.Vector3(900, 340, 900) },
        uViewport: { value: new THREE.Vector2(1, 1) },
      },
      vertexShader: `
        uniform float uTime; uniform vec3 uCenter; uniform float uSnow; uniform vec2 uWind; uniform vec3 uBox;
        attribute float aSeed; varying float vFade;
        ${SIZE_GLSL}
        void main() {
          float fall = mix(110.0, 11.0, uSnow) * (0.75 + 0.5 * aSeed);
          vec3 p = position * uBox;
          p.y = mod(p.y - uTime * fall, uBox.y);
          p.xz += uWind * uTime * mix(1.0, 0.45, uSnow);
          p.x += uSnow * sin(uTime * 0.9 + aSeed * 40.0) * 4.0;
          vec2 rel = mod(p.xz - uCenter.xz, uBox.xz) - uBox.xz * 0.5;
          vec3 world = vec3(uCenter.x + rel.x, p.y, uCenter.z + rel.y);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(world, 1.0);
          float px = nxPixels(world, mix(9.0, 1.5, uSnow));
          gl_PointSize = clamp(px, mix(3.0, 1.5, uSnow), mix(46.0, 9.0, uSnow));
          vFade = smoothstep(0.0, 30.0, p.y) * (1.0 - smoothstep(uBox.x * 0.38, uBox.x * 0.5, length(rel)));
        }`,
      fragmentShader: `
        uniform float uSnow; varying float vFade;
        void main() {
          vec2 q = gl_PointCoord - 0.5;
          float streak = smoothstep(0.07, 0.0, abs(q.x)) * smoothstep(0.5, 0.2, abs(q.y));
          float flake = smoothstep(0.5, 0.15, length(q));
          float a = mix(streak * 0.5, flake * 0.92, uSnow) * vFade;
          if (a < 0.01) discard;
          gl_FragColor = vec4(mix(vec3(0.72, 0.8, 0.9), vec3(1.0), uSnow), a);
        }`,
      transparent: true,
      depthWrite: false,
    });
    points = new THREE.Points(geometry, material);
    points.frustumCulled = false;
    points.visible = false;
    root.add(points);
  },
  world(world: WorldState) {
    mode = world.weather === "rain" || world.weather === "snow" ? world.weather : null;
    if (!points || !material) return;
    points.visible = mode !== null;
    material.uniforms.uSnow.value = mode === "snow" ? 1 : 0;
    material.uniforms.uWind.value.set(world.windy ? 26 : 7, world.windy ? 9 : 2);
    ctx?.repaint();
  },
  update(frame) {
    if (!points || !material || !ctx || mode === null) return false;
    // Far above the city the drops would be specks: rest until the visitor is near the streets.
    points.visible = frame.zoom >= 14;
    if (!points.visible) return false;
    const canvas = ctx.map.getCanvas();
    material.uniforms.uTime.value = frame.time;
    material.uniforms.uCenter.value.copy(frame.target);
    material.uniforms.uViewport.value.set(canvas.width, canvas.height);
    return true;
  },
  detach() {
    ctx = null;
    points = null;
    material = null;
    mode = null;
  },
};
