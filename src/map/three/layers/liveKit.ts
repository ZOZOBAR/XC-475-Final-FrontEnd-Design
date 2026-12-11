import type * as THREE from "three";
import type { Map as MapLibreMap } from "maplibre-gl";
import type { LayerContext } from "../types";
import "./liveKit.css";

/**
 * @summary Three small tools the live layers (buses, bikes) share: a low-poly model builder, a
 *   one-draw set of number badges, and one HTML tag that follows the thing under the pointer.
 * Syntax: plain functions that return objects with their own `dispose`. `ctx.THREE` is the
 *   three.js module the host already loaded, so this file imports types only.
 * Logic: see each function. Nothing here knows about buses or bikes.
 * Connection: three/layers/buses.ts and three/layers/bikes.ts.
 */
export type Part = { geometry: THREE.BufferGeometry; colour: number; at?: [number, number, number]; turn?: [number, number, number] };

/**
 * @summary Merges painted boxes and cylinders into ONE geometry with a colour per vertex.
 * Syntax: `toNonIndexed()` gives every triangle its own three vertices (flat, faceted shading);
 *   `Float32Array.set(part, offset)` copies each part into the merged arrays. `new Color(hex)`
 *   converts the hex colour into the renderer's working space, as a lit material expects.
 * Logic: place each part (turn, then move), paint all of its vertices one colour, append. One
 *   geometry means one draw call however many parts the little model has. The parts are freed.
 * Connection: the bus, the dock slot, the kiosk and the bike are each built with this.
 */
export function lowPoly(T: typeof THREE, parts: Part[]): THREE.BufferGeometry {
  const pieces = parts.map((part) => {
    const g = part.geometry.index ? part.geometry.toNonIndexed() : part.geometry.clone();
    if (part.turn) g.applyMatrix4(new T.Matrix4().makeRotationFromEuler(new T.Euler(...part.turn)));
    if (part.at) g.translate(...part.at);
    part.geometry.dispose();
    return { g, colour: new T.Color(part.colour) };
  });
  const total = pieces.reduce((n, p) => n + p.g.getAttribute("position").count, 0);
  const position = new Float32Array(total * 3),
    normal = new Float32Array(total * 3),
    colour = new Float32Array(total * 3);
  let offset = 0;
  for (const { g, colour: c } of pieces) {
    const count = g.getAttribute("position").count;
    position.set(g.getAttribute("position").array as Float32Array, offset * 3);
    normal.set(g.getAttribute("normal").array as Float32Array, offset * 3);
    for (let i = 0; i < count; i++) colour.set([c.r, c.g, c.b], (offset + i) * 3);
    offset += count;
    g.dispose();
  }
  const merged = new T.BufferGeometry();
  merged.setAttribute("position", new T.BufferAttribute(position, 3));
  merged.setAttribute("normal", new T.BufferAttribute(normal, 3));
  merged.setAttribute("color", new T.BufferAttribute(colour, 3));
  return merged;
}

/**
 * @summary Small text badges (a route number, a bike count) floating over things, in one draw.
 * Syntax: `THREE.Points` draws one screen-facing square per vertex; `gl_PointCoord` is the
 *   position inside that square (0..1). A 512 px canvas is cut into 8 x 8 cells, one per distinct
 *   text; the `aCell` attribute says which cell a point shows. `uDpr` keeps the size in CSS pixels.
 * Logic: a badge is a rounded card with a border and dark text, drawn once into its cell when a
 *   text is first asked for. Colours are sampled raw (no colour-space conversion), so the badge
 *   has exactly the canvas colours. Badges fade out when the camera is far (`uFade`).
 *   Cheaper than HTML labels: no DOM, no per-frame layout, one draw for every badge.
 * Connection: buses.ts shows the route on each bus; bikes.ts shows "bikes now" on each dock.
 */
export type Badges = { object: THREE.Points; begin(): void; add(x: number, y: number, z: number, text: string): void; end(): void; setFade(alpha: number): void };
export function createBadges(ctx: LayerContext, capacity: number, look: { fill: string; ink: string; edge: string }): Badges {
  const { THREE: T } = ctx;
  const CELLS = 8,
    SIZE = 64;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = CELLS * SIZE;
  const pen = canvas.getContext("2d")!;
  const texture = new T.CanvasTexture(canvas);
  texture.flipY = false;
  texture.colorSpace = T.NoColorSpace;
  texture.minFilter = T.LinearFilter;
  texture.generateMipmaps = false;
  const cells = new Map<string, number>();
  const cellOf = (text: string) => {
    const known = cells.get(text);
    if (known !== undefined) return known;
    // Out of cells (more than 64 different texts at once never happens here): reuse the last one.
    const cell = Math.min(cells.size, CELLS * CELLS - 1);
    cells.set(text, cell);
    const x = (cell % CELLS) * SIZE,
      y = Math.floor(cell / CELLS) * SIZE;
    pen.clearRect(x, y, SIZE, SIZE);
    pen.fillStyle = look.fill;
    pen.strokeStyle = look.edge;
    pen.lineWidth = 3;
    pen.beginPath();
    pen.roundRect(x + 4, y + 14, SIZE - 8, SIZE - 28, 12);
    pen.fill();
    pen.stroke();
    pen.fillStyle = look.ink;
    pen.font = "700 " + (text.length > 3 ? 19 : text.length > 2 ? 23 : 27) + "px system-ui, -apple-system, 'Segoe UI', sans-serif";
    pen.textAlign = "center";
    pen.textBaseline = "middle";
    pen.fillText(text, x + SIZE / 2, y + SIZE / 2 + 1, SIZE - 14);
    texture.needsUpdate = true;
    return cell;
  };
  const position = new T.BufferAttribute(new Float32Array(capacity * 3), 3);
  const cell = new T.BufferAttribute(new Float32Array(capacity), 1);
  position.setUsage(T.DynamicDrawUsage);
  cell.setUsage(T.DynamicDrawUsage);
  const geometry = new T.BufferGeometry();
  geometry.setAttribute("position", position);
  geometry.setAttribute("aCell", cell);
  geometry.setDrawRange(0, 0);
  const material = new T.ShaderMaterial({
    uniforms: { uAtlas: { value: texture }, uDpr: { value: Math.min(window.devicePixelRatio || 1, 3) }, uFade: { value: 1 } },
    vertexShader: `
      attribute float aCell;
      uniform float uDpr;
      varying vec2 vCell;
      void main() {
        vCell = vec2(mod(aCell, 8.0), floor(aCell / 8.0));
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        gl_PointSize = 34.0 * uDpr;
      }`,
    fragmentShader: `
      uniform sampler2D uAtlas;
      uniform float uFade;
      varying vec2 vCell;
      void main() {
        vec4 c = texture2D(uAtlas, (vCell + gl_PointCoord) / 8.0);
        if (c.a * uFade < 0.03) discard;
        gl_FragColor = vec4(c.rgb, c.a * uFade);
      }`,
    transparent: true,
    depthWrite: false,
  });
  const object = new T.Points(geometry, material);
  object.frustumCulled = false;
  object.renderOrder = 5;
  let n = 0;
  return {
    object,
    begin() {
      n = 0;
    },
    add(x, y, z, text) {
      if (n >= capacity) return;
      position.setXYZ(n, x, y, z);
      cell.setX(n, cellOf(text));
      n++;
    },
    end() {
      position.needsUpdate = true;
      cell.needsUpdate = true;
      geometry.setDrawRange(0, n);
    },
    setFade(alpha) {
      material.uniforms.uFade.value = alpha;
      object.visible = alpha > 0.02;
    },
  };
}

/**
 * @summary One small HTML tag that names the live thing under the pointer and follows it.
 * Syntax: `map.project([lng, lat])` gives the pixel of a point on the ground (buses and docks
 *   stand on the ground, so no height is needed); `map.on("mousemove")` reports the pointer in
 *   the same pixels. The tag is one `div` in the map's own container, moved with `transform`.
 * Logic: on a pointer move, find the nearest thing within 30 px; show its text above it. While a
 *   tag is up, `follow()` (called by the layer each frame) keeps it on a moving bus. Leaving the
 *   map or moving away hides it. One element for the whole layer: cheaper than a tag per thing,
 *   and nothing is created per frame. The text is set with `textContent`, never as HTML.
 * Connection: buses.ts ("Route 57 bus") and bikes.ts ("7 bikes · 12 free docks · name").
 */
export type HoverItem = { lng: number; lat: number; text: string };
export type HoverTag = { follow(): void; dispose(): void };
export function createHoverTag(map: MapLibreMap, kind: string, items: () => HoverItem[]): HoverTag {
  const tag = document.createElement("div");
  tag.className = "nx-live-tag";
  tag.setAttribute("data-kind", kind);
  tag.hidden = true;
  map.getContainer().appendChild(tag);
  let shown = -1;
  const place = () => {
    const item = items()[shown];
    if (!item) {
      shown = -1;
      tag.hidden = true;
      return;
    }
    const p = map.project([item.lng, item.lat]);
    tag.style.transform = "translate(" + Math.round(p.x) + "px, " + Math.round(p.y) + "px) translate(-50%, -100%) translateY(-34px)";
    if (tag.textContent !== item.text) tag.textContent = item.text;
  };
  const move = (event: { point: { x: number; y: number } }) => {
    let best = -1,
      bestD = 30 * 30;
    items().forEach((item, i) => {
      const p = map.project([item.lng, item.lat]);
      const d = (p.x - event.point.x) ** 2 + (p.y - event.point.y) ** 2;
      if (d < bestD) {
        bestD = d;
        best = i;
      }
    });
    shown = best;
    tag.hidden = best < 0;
    if (best >= 0) place();
  };
  const leave = () => {
    shown = -1;
    tag.hidden = true;
  };
  map.on("mousemove", move);
  map.on("mouseout", leave);
  return {
    follow() {
      if (shown >= 0) place();
    },
    dispose() {
      map.off("mousemove", move);
      map.off("mouseout", leave);
      tag.remove();
    },
  };
}
