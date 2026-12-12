import type * as THREE from "three";
import type { LayerContext, NextLayer, WorldState } from "../types";
import { tilePolygons, toPlan, triangulate } from "./shared";
import { CITY_ID } from "../../cityArea";

/**
 * @summary T6. Moving water: the Charles and the Muddy River get slow ripples and a glint
 *   from the sun's side, in the map's own water colour for the hour.
 * Syntax: drawn in the "ground" pass (three.js layer 1), which MapLibre runs UNDER the roads,
 *   so bridges and labels stay on top. The polygons come from the map's own vector tiles and
 *   are triangulated with `ShapeUtils.triangulateShape`. A small fragment shader makes the
 *   ripples from a few sine waves in world metres, so they do not swim when the map moves.
 * Logic: the water mesh is opaque and uses the same three colours cityStyle.ts gives the flat
 *   water (day, dusk, night), so it replaces the flat fill exactly where it lies. Tile pieces
 *   overlap slightly at tile edges; being opaque, the overlap does not show. The mesh is rebuilt
 *   when the set of loaded tiles changes (on the map's "idle"), at most once per change.
 *   With reduced motion the water holds still.
 * Connection: "openmaptiles" source, "water" source-layer; colours mirror src/components/
 *   cityStyle.ts; `ctx.sun` from host.ts; switch `layers.water`.
 */
const COLOURS: Record<string, number> = { day: 0xcfe0e6, dusk: 0x5f92c2, night: 0x3f6487 };
let ctx: LayerContext | null = null;
let mesh: THREE.Mesh | null = null;
let material: THREE.ShaderMaterial | null = null;
let builtFor = "";
let onIdle: (() => void) | null = null;

function build() {
  if (!ctx || !material) return;
  const { THREE, root, map, area } = ctx;
  /* Syntax: CITY_ID marks the whole-city scene (cityArea.ts). Logic (brief 21): below 14.2 the
     ripples and glint fade to nothing (uNear), so the mesh only repeats the map's flat water; for
     the 9 km city box, reading and triangulating every water polygon of every tile at city zoom
     cost about 0.7 s of main thread in the first seconds (measured). So the city scene builds the
     water from zoom 14. Connection: one area keeps its 12.5 line. */
  if (map.getZoom() < (area.id === CITY_ID ? 14 : 12.5)) return;
  const polys = tilePolygons(map, "water", area.bounds);
  const key = polys.length + "@" + Math.floor(map.getZoom());
  if (key === builtFor) return;
  builtFor = key;
  const position: number[] = [], index: number[] = [];
  for (const poly of polys) {
    const { points, triangles } = triangulate(THREE, toPlan(ctx, poly));
    const base = position.length / 3;
    for (const p of points) position.push(p.x, 0, p.y);
    for (const t of triangles) index.push(base + t[0], base + t[1], base + t[2]);
  }
  if (mesh) {
    mesh.geometry.dispose();
    root.remove(mesh);
    mesh = null;
  }
  if (!index.length) return;
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(position, 3));
  geometry.setIndex(index);
  mesh = new THREE.Mesh(geometry, material);
  mesh.frustumCulled = false;
  mesh.layers.set(1);
  root.add(mesh);
  ctx.repaint();
}

export const waterLayer: NextLayer = {
  id: "water",
  cost: 2,
  enabledFor: () => true,
  attach(context) {
    ctx = context;
    const { THREE } = context;
    material = new THREE.ShaderMaterial({
      uniforms: { uTime: { value: 0 }, uNear: { value: 1 }, uColour: { value: new THREE.Color().setHex(COLOURS.day, THREE.LinearSRGBColorSpace) }, uSun: { value: new THREE.Vector3(0.4, 0.8, 0.3) }, uGlint: { value: 1 } },
      vertexShader: "varying vec3 vWorld; void main() { vWorld = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
      fragmentShader: `
        uniform float uTime; uniform float uNear; uniform vec3 uColour; uniform vec3 uSun; uniform float uGlint; varying vec3 vWorld;
        void main() {
          vec2 p = vWorld.xz;
          // Three wave trains at different angles and speeds; their slope stands in for the surface normal.
          float a = sin(dot(p, vec2(0.21, 0.07)) + uTime * 1.1);
          float b = sin(dot(p, vec2(-0.09, 0.19)) - uTime * 0.8);
          float c = sin(dot(p, vec2(0.05, -0.31)) + uTime * 1.5);
          float wave = (a + b + c) / 3.0;
          vec2 slope = vec2(a * 0.21 - b * 0.09 + c * 0.05, a * 0.07 + b * 0.19 - c * 0.31);
          float glint = pow(max(0.0, dot(normalize(vec3(-slope.x, 1.0, -slope.y)), normalize(uSun + vec3(0.0, 0.6, 0.0)))), 60.0);
          // uNear fades the ripples out far from the streets, where they would be finer than a pixel and shimmer.
          vec3 colour = uColour * (0.97 + 0.05 * wave * uNear) + vec3(1.0, 0.97, 0.9) * glint * 0.5 * uGlint * uNear;
          gl_FragColor = vec4(colour, 1.0);
        }`,
      depthTest: false,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    onIdle = () => {
      try {
        build();
      } catch (error) {
        context.log("water skipped:", String(error));
      }
    };
    context.map.on("idle", onIdle);
    build();
  },
  world(world: WorldState) {
    if (!material) return;
    // The shader writes straight to the screen, so the colour is kept as the sRGB hex value
    // (three.js would otherwise convert it to linear light and the water would come out darker than the map's).
    material.uniforms.uColour.value.setHex(COLOURS[world.phase] ?? COLOURS.day, ctx!.THREE.LinearSRGBColorSpace);
    material.uniforms.uGlint.value = world.phase === "night" ? 0.35 : 1;
  },
  update(frame) {
    if (!mesh || !material || !ctx) return false;
    material.uniforms.uSun.value.copy(ctx.sun.direction);
    material.uniforms.uNear.value = Math.min(1, Math.max(0, (frame.zoom - 14.2) / 1.2));
    if (ctx.reduceMotion) return false;
    material.uniforms.uTime.value = frame.time;
    return frame.zoom >= 14.2;
  },
  detach() {
    if (ctx && onIdle) ctx.map.off("idle", onIdle);
    material?.dispose();
    ctx = null;
    mesh = null;
    material = null;
    builtFor = "";
    onIdle = null;
  },
};
