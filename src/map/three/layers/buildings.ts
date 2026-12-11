import type * as THREE from "three";
import { ACCENTS, lookOf, type LookKind } from "../../gameLook";
import { FOCUS_COLOUR, HOVER_COLOUR } from "../../blockPaint";
import type { LayerContext, LookState, NextLayer, WorldState } from "../types";
import { featurePolygons, hash, toPlan, triangulate } from "./shared";
import { sceneFlags } from "./state";
import { CITY_ID } from "../../cityArea";

/**
 * @summary B (brief 17). The game-map look: every building of the area as part of ONE merged
 *   three.js mesh with painted walls, stylised windows and doors, a parapet and cornice, a roof
 *   deck with small props, shop awnings, ink lines on the edges and a soft contact shadow on
 *   the ground. Banded ("toon") light, shadows from the real sun, warm windows after dark.
 * Syntax: `BufferGeometry` with four attributes per corner: position, normal, `aUv` (metres
 *   along the wall, metres up, wall length, building height) and `aMeta` (part, building
 *   number, seed, kind). The material is three's `MeshToonMaterial` (it already knows the
 *   scene's sun, sky light and shadow map); `onBeforeCompile` adds our painting to its shader.
 *   A two-row `DataTexture` holds one texel per building: its wall colour, and its state
 *   (hovered, open, coloured by data, lift), read in the shader with `texelFetch`, so changing
 *   a building's colour is one texel write, never a rebuild.
 * Logic, and the truth rules:
 *   - Outline and height are the real ones (the City footprint, the measured height). The
 *     parapet top is at the real height; the roof deck sits just below it. Only small rooftop
 *     props (tanks, vents, chimneys) rise above, as on a real roof.
 *   - Everything else is decoration and is made not to look like data: where the windows and
 *     doors are, which roof has a tank, the wall colour (gameLook.ts).
 *   - With "Colour by" on, the wall, trim and roof take the data colour with gentle flat
 *     shading and the windows fade back, so the legend's colour is the building's colour.
 *   - MapLibre's own block for each building is flattened while this layer draws (`sunk`), and
 *     comes back by itself when the layer is switched off or fails.
 *   Draw calls: buildings 1, ink lines 1, contact shadow 1, props 3. About 1,150 buildings.
 * Connection: three/host.ts; WorldState.types and LookState from MapNext.tsx; clicks are found
 *   by pick.ts; shadows.ts reads sceneFlags.buildings3d; switch `layers.gameLook`.
 */
export const KIND_CODE: Record<LookKind, number> = { row: 0, block: 1, shop: 2, tower: 3, civic: 4 };
export const LIFT_M = 4;
export const LIFT_STEP = 0.05;

export type Parts = { position: number[]; normal: number[]; uv: number[]; meta: number[]; index: number[] };
type Built = {
  ids: string[];
  at: Map<string, number>;
  skin: Uint8Array;
  data: THREE.DataTexture;
  material: THREE.MeshToonMaterial;
  uniforms: Record<string, { value: unknown }>;
};
let ctx: LayerContext | null = null;
let built: Built | null = null;
let builtKey = "";
let look: LookState = { hover: null, tint: null, noData: "#CFCAC2" };
let focusId: string | null = null;
let lift = 0;
let phase = "day";
let snow = 0;

export const hexBytes = (hex: string): [number, number, number] => {
  const n = parseInt(hex.replace("#", ""), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};

/** Syntax: pushes a flat four-corner face. Logic: the corner order is fixed here from the wanted normal, so no face is ever inside out. */
export function quad(parts: Parts, p: number[][], n: [number, number, number], uv: number[][], meta: number[]) {
  const base = parts.position.length / 3;
  for (let i = 0; i < 4; i++) {
    parts.position.push(p[i][0], p[i][1], p[i][2]);
    parts.normal.push(n[0], n[1], n[2]);
    parts.uv.push(uv[i][0], uv[i][1], uv[i][2], uv[i][3]);
    parts.meta.push(meta[0], meta[1], meta[2], meta[3]);
  }
  const ax = p[1][0] - p[0][0], ay = p[1][1] - p[0][1], az = p[1][2] - p[0][2];
  const bx = p[2][0] - p[0][0], by = p[2][1] - p[0][1], bz = p[2][2] - p[0][2];
  const facing = (ay * bz - az * by) * n[0] + (az * bx - ax * bz) * n[1] + (ax * by - ay * bx) * n[2];
  if (facing >= 0) parts.index.push(base, base + 1, base + 2, base, base + 2, base + 3);
  else parts.index.push(base, base + 2, base + 1, base, base + 3, base + 2);
}

/**
 * @summary Moves a ring's corners inward (d > 0) or outward (d < 0) by d metres.
 * Syntax: `out` is each edge's outward direction; a corner moves along the mitre of its two edges.
 * Logic: used for the parapet's inner edge, the cornice's outer edge and the contact shadow.
 *   The mitre is capped so a very sharp corner does not shoot away.
 */
export function offsetRing(ring: THREE.Vector2[], out: { x: number; y: number }[], d: number): { x: number; y: number }[] {
  const n = ring.length;
  return ring.map((p, i) => {
    const a = out[(i + n - 1) % n], b = out[i];
    const dot = a.x * b.x + a.y * b.y;
    let mx = a.x + b.x, my = a.y + b.y;
    const k = 1 + dot;
    if (k < 0.3) {
      mx = b.x;
      my = b.y;
    } else {
      mx /= k;
      my /= k;
    }
    return { x: p.x - mx * d, y: p.y - my * d };
  });
}

/**
 * @summary Starts (or postpones) the build of the area's buildings. The work itself is done a
 *   few milliseconds at a time by buildSteps() below, driven from update().
 * Syntax: `builtKey` remembers what was last built; `setTimeout` is the one-time wait for the
 *   building types; `steps` is the running generator.
 * Logic (brief 19 §2): an area can hold 6,500 buildings (Brighton). Built in one go that froze
 *   the page for a third of a second, three times: once here, once for the plain shadow blocks,
 *   and once more when the building types (row house, shop, tower...) arrived a moment later
 *   and everything was rebuilt. So: 1) wait up to 2.5 s for the types, so the first build is the
 *   only one; 2) build in slices of about 5 ms per frame; 3) shadows.ts no longer builds its
 *   plain blocks while this layer is at work (`sceneFlags.buildingsPending`).
 * Connection: called from world(); update() runs the slices; detach() and clear() stop them.
 */
const SLICE_MS = 5;
const CHUNK_INDICES = 120000; // one mesh per about 40,000 triangles
const TYPES_WAIT_MS = 2500;
let steps: Generator<void, void, void> | null = null;
let lastWorld: WorldState | null = null;
let typesTimer: ReturnType<typeof setTimeout> | null = null;
let typesWaited = false;

function build(world: WorldState) {
  if (!ctx) return;
  lastWorld = world;
  const key = world.footprints.length + ":" + world.types.size;
  if (key === builtKey || !world.footprints.length) return;
  sceneFlags.buildingsPending = true;
  if (!world.types.size && !typesWaited) {
    typesTimer ??= setTimeout(() => {
      typesTimer = null;
      typesWaited = true;
      if (lastWorld) build(lastWorld);
    }, TYPES_WAIT_MS);
    return;
  }
  builtKey = key;
  steps = buildSteps(world);
  ctx.repaint();
}

/**
 * @summary The build itself, as a generator: every `yield` hands the frame back to the browser.
 * Syntax: `function*` makes a generator; update() calls `.next()` once per frame and the code
 *   runs to the next `yield`. `flush()` turns the corners collected so far into one mesh.
 * Logic: 1) a quick first pass lists the buildings and their colours, so the one-texel-per-
 *   building texture and the shared material exist before any mesh; 2) then building by
 *   building, yielding when the slice's 5 ms are used; 3) every ~40,000 triangles the collected
 *   part becomes a mesh (plus its ink lines and contact shadow) and only THEN are MapLibre's own
 *   blocks for those buildings flattened, so the visitor sees the plain blocks turn into painted
 *   buildings district by district and never an empty lot; 4) roof props last, in three draws.
 *   All meshes share one material and one texture, so hover, open and "Colour by" work the same
 *   whether the area is one mesh (Fenway: 3) or seventeen (Brighton).
 * Connection: build() above starts it; `built` is what paint() and update() use.
 */
function* buildSteps(world: WorldState): Generator<void, void, void> {
  if (!ctx) return;
  const host = ctx;
  const { THREE, root, area, map } = host;
  const [w, s, e, n] = area.bounds;
  const parts: Parts = { position: [], normal: [], uv: [], meta: [], index: [] };
  const lines: number[] = [], lineIdx: number[] = [];
  const skirt: number[] = [], skirtAlpha: number[] = [], skirtIndex: number[] = [];
  const boxes: { m: THREE.Matrix4; c: string }[] = [], tanks: THREE.Matrix4[] = [], caps: THREE.Matrix4[] = [];
  const ids: string[] = [], skins: number[] = [];
  const UP: [number, number, number] = [0, 1, 0];
  const q = new THREE.Quaternion(), sc = new THREE.Vector3(), tr = new THREE.Vector3();
  const place = (x: number, y: number, z: number, sx: number, sy: number, sz: number, turn: number) =>
    new THREE.Matrix4().compose(tr.set(x, y, z), q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), turn), sc.set(sx, sy, sz));

  // First pass: which buildings, how tall, which look. No geometry yet.
  let passStart = performance.now();
  const todo: { polys: ReturnType<typeof featurePolygons>; H: number; style: ReturnType<typeof lookOf> }[] = [];
  for (const f of world.footprints) {
    const id = String(f.properties?.id ?? "");
    if (!id || id === area.landmarkFootprint) continue; // the ballpark has its own model
    const polys = featurePolygons(f);
    const first = polys[0]?.[0]?.[0];
    if (!first || first[0] < w || first[0] > e || first[1] < s || first[1] > n) continue;
    const style = lookOf(f, world.types.get(id));
    todo.push({ polys, H: Math.max(3.5, Number(f.properties?.height) || 10), style });
    ids.push(id);
    skins.push(...hexBytes(style.colour));
    // 6,500 buildings are too many to list in one frame as well.
    if (performance.now() - passStart > SLICE_MS) {
      yield;
      passStart = performance.now();
    }
  }
  if (!ids.length) return;
  clear();
  sceneFlags.buildingsPending = true;

  // One texel per building: row 0 the wall colour, row 1 its state (hover, open, coloured, lift).
  const count = ids.length;
  const bytes = new Uint8Array(count * 2 * 4);
  const data = new THREE.DataTexture(bytes, count, 2, THREE.RGBAFormat, THREE.UnsignedByteType);
  data.colorSpace = THREE.SRGBColorSpace;
  data.magFilter = data.minFilter = THREE.NearestFilter;
  data.generateMipmaps = false;
  // Light in four flat steps: two for faces turned away from the sun, two for faces toward it.
  const steps = new THREE.DataTexture(new Uint8Array([150, 150, 150, 255, 172, 172, 172, 255, 224, 224, 224, 255, 255, 255, 255, 255]), 4, 1, THREE.RGBAFormat, THREE.UnsignedByteType);
  steps.magFilter = steps.minFilter = THREE.NearestFilter;
  steps.generateMipmaps = false;
  steps.needsUpdate = true;

  const uniforms: Built["uniforms"] = {
    uData: { value: data },
    uEye: { value: new THREE.Vector3() },
    uSun: { value: ctx.sun.direction },
    uNight: { value: 0 },
    uSnow: { value: 0 },
    uHover: { value: new THREE.Color(HOVER_COLOUR) },
    uFocus: { value: new THREE.Color(FOCUS_COLOUR) },
    uAccent: { value: ACCENTS.map((hex) => new THREE.Color(hex)) },
  };
  const material = new THREE.MeshToonMaterial({ color: 0xffffff, gradientMap: steps });
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\n" + VERTEX_PARS)
      .replace("#include <begin_vertex>", VERTEX_BEGIN);
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\n" + FRAGMENT_PARS)
      .replace("#include <color_fragment>", "#include <color_fragment>\n" + FRAGMENT_PAINT)
      .replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\ntotalEmissiveRadiance += nxEmissive;")
      .replace("#include <opaque_fragment>", FRAGMENT_FINISH + "\n#include <opaque_fragment>");
  };
  material.customProgramCacheKey = () => "nx-buildings-1";

  const inkMaterial = new THREE.ShaderMaterial({
    uniforms: { uData: uniforms.uData, uNight: uniforms.uNight },
    vertexShader: `uniform sampler2D uData; attribute float aIdx;
      void main() {
        vec4 st = texelFetch(uData, ivec2(int(aIdx + 0.5), 1), 0);
        vec3 p = position; p.y += st.a * 255.0 * ${LIFT_STEP.toFixed(2)} * step(0.5, position.y);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
      }`,
    fragmentShader: `uniform float uNight; void main() { gl_FragColor = vec4(0.16, 0.10, 0.07, mix(0.42, 0.2, uNight)); }`,
    transparent: true,
    depthWrite: false,
  });
  const skirtMaterial = new THREE.ShaderMaterial({
    uniforms: { uNight: uniforms.uNight },
    vertexShader: `attribute float aA; varying float vA; void main() { vA = aA; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `uniform float uNight; varying float vA; void main() { float a = vA * vA * mix(0.30, 0.42, uNight); gl_FragColor = vec4(0.15, 0.11, 0.09, a); }`,
    transparent: true,
    depthWrite: false,
    depthTest: false,
    side: THREE.DoubleSide,
  });
  const at = new Map(ids.map((id, i) => [id, i]));
  built = { ids, at, skin: Uint8Array.from(skins), data, material, uniforms };
  paint();
  yield;

  /* Syntax: typed arrays are made from the collected numbers, then the collecting arrays are
     emptied (`length = 0`) for the next part. Logic: one mesh, one line set and one contact
     shadow per part; then MapLibre's blocks for exactly these buildings are flattened. */
  let from = 0;
  let triangles = 0;
  const flush = (to: number) => {
    if (parts.index.length) {
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute("position", new THREE.Float32BufferAttribute(parts.position, 3));
      geometry.setAttribute("normal", new THREE.Float32BufferAttribute(parts.normal, 3));
      geometry.setAttribute("aUv", new THREE.Float32BufferAttribute(parts.uv, 4));
      geometry.setAttribute("aMeta", new THREE.Float32BufferAttribute(parts.meta, 4));
      geometry.setIndex(parts.index);
      const mesh = new THREE.Mesh(geometry, material);
      // The buildings cast and take the sun's shadows themselves (shadows.ts hides its plain blocks meanwhile).
      mesh.receiveShadow = true;
      mesh.castShadow = true;
      // Ink lines: they rise with an opened building because they read the same texel.
      const ink = new THREE.BufferGeometry();
      ink.setAttribute("position", new THREE.Float32BufferAttribute(lines, 3));
      ink.setAttribute("aIdx", new THREE.Float32BufferAttribute(lineIdx, 1));
      // Contact shadow, drawn in the ground pass (under the road lines), so it reads as part of the ground.
      const skirtGeometry = new THREE.BufferGeometry();
      skirtGeometry.setAttribute("position", new THREE.Float32BufferAttribute(skirt, 3));
      skirtGeometry.setAttribute("aA", new THREE.Float32BufferAttribute(skirtAlpha, 1));
      skirtGeometry.setIndex(skirtIndex);
      const contact = new THREE.Mesh(skirtGeometry, skirtMaterial);
      contact.layers.set(1);
      for (const made of [mesh, new THREE.LineSegments(ink, inkMaterial), contact]) {
        made.frustumCulled = false;
        root.add(made);
      }
      triangles += parts.index.length / 3;
      for (const list of [parts.position, parts.normal, parts.uv, parts.meta, parts.index, lines, lineIdx, skirt, skirtAlpha, skirtIndex]) list.length = 0;
    }
    for (let i = from; i < to; i++) map.setFeatureState({ source: "footprints", id: ids[i] }, { sunk: true });
    from = to;
    sceneFlags.buildings3d = true;
    host.shadowsDirty();
    host.repaint();
  };

  let sliceStart = performance.now();
  for (let idx = 0; idx < todo.length; idx++) {
    const { polys, H, style } = todo[idx];
    const code = KIND_CODE[style.kind];
    const seed = style.seed;
    const parapet = style.kind === "tower" ? 1.2 : style.kind === "row" ? 0.55 : 0.9;
    const deck = H - parapet;
    const wallMeta = [0, idx, seed, code], deckMeta = [1, idx, seed, code], trimMeta = [2, idx, seed, code], awningMeta = [3, idx, seed, code];

    for (const poly of polys) {
      const rings = toPlan(host, poly).map((r) => (r.length > 1 && r[0].equals(r[r.length - 1]) ? r.slice(0, -1) : r)).filter((r) => r.length >= 3);
      if (!rings.length) continue;
      rings.forEach((ring, ri) => {
        // Signed area gives the winding, so "outward" is known for every wall; a hole's walls face into the hole.
        let area2 = 0;
        for (let i = 0; i < ring.length; i++) {
          const a = ring[i], b = ring[(i + 1) % ring.length];
          area2 += a.x * b.y - b.x * a.y;
        }
        const turn = area2 > 0 ? 1 : -1;
        const out = ring.map((a, i) => {
          const b = ring[(i + 1) % ring.length];
          const dx = b.x - a.x, dz = b.y - a.y, len = Math.hypot(dx, dz) || 1;
          // Away from the ring's own inside; for a hole that is into the building, so it is flipped below.
          return { x: (dz / len) * turn, y: (-dx / len) * turn, len };
        });
        const face = ri === 0 ? out : out.map((o) => ({ x: -o.x, y: -o.y, len: o.len }));
        // Walls.
        ring.forEach((a, i) => {
          const b = ring[(i + 1) % ring.length], o = face[i], len = out[i].len;
          if (len < 0.3) return;
          quad(parts, [[a.x, 0, a.y], [b.x, 0, b.y], [b.x, H, b.y], [a.x, H, a.y]], [o.x, 0, o.y], [[0, 0, len, H], [len, 0, len, H], [len, H, len, H], [0, H, len, H]], wallMeta);
          // Ink: the vertical edge at every real corner.
          const prev = face[(i + ring.length - 1) % ring.length];
          if (prev.x * o.x + prev.y * o.y < 0.86) {
            lines.push(a.x + o.x * 0.04, 0.3, a.y + o.y * 0.04, a.x + o.x * 0.04, H, a.y + o.y * 0.04);
            lineIdx.push(idx, idx);
          }
        });
        if (ri !== 0) return;
        // Parapet: a flat top at the real height and an inner face down to the roof deck.
        const inner = offsetRing(ring, out, 0.45);
        const cornice = style.kind === "tower" || style.kind === "civic" ? null : offsetRing(ring, out, -0.32);
        const rim = cornice ?? ring.map((p) => ({ x: p.x, y: p.y }));
        ring.forEach((a, i) => {
          const j = (i + 1) % ring.length, b = ring[j], o = out[i];
          if (o.len < 0.3) return;
          quad(parts, [[rim[i].x, H, rim[i].y], [rim[j].x, H, rim[j].y], [inner[j].x, H, inner[j].y], [inner[i].x, H, inner[i].y]], UP, [[0, H, o.len, H], [o.len, H, o.len, H], [o.len, H, o.len, H], [0, H, o.len, H]], trimMeta);
          quad(parts, [[inner[i].x, deck, inner[i].y], [inner[j].x, deck, inner[j].y], [inner[j].x, H, inner[j].y], [inner[i].x, H, inner[i].y]], [-o.x, 0, -o.y], [[0, deck, o.len, H], [o.len, deck, o.len, H], [o.len, H, o.len, H], [0, H, o.len, H]], trimMeta);
          if (cornice) {
            const c0 = cornice[i], c1 = cornice[j], low = H - 0.5;
            quad(parts, [[c0.x, low, c0.y], [c1.x, low, c1.y], [c1.x, H, c1.y], [c0.x, H, c0.y]], [o.x, 0, o.y], [[0, low, o.len, H], [o.len, low, o.len, H], [o.len, H, o.len, H], [0, H, o.len, H]], trimMeta);
            quad(parts, [[a.x, low, a.y], [b.x, low, b.y], [c1.x, low, c1.y], [c0.x, low, c0.y]], [0, -1, 0], [[0, low, o.len, H], [o.len, low, o.len, H], [o.len, low, o.len, H], [0, low, o.len, H]], trimMeta);
          }
          // Ink along the roof edge.
          lines.push(rim[i].x, H + 0.03, rim[i].y, rim[j].x, H + 0.03, rim[j].y);
          lineIdx.push(idx, idx);
          // Shop awning: a striped slope over the ground floor of the longer walls.
          if (style.kind === "shop" && o.len >= 7 && hash(idx, i) < 0.7) {
            const dx = (b.x - a.x) / o.len, dz = (b.y - a.y) / o.len, from = o.len * 0.1, to = o.len * 0.9;
            const x0 = a.x + dx * from, z0 = a.y + dz * from, x1 = a.x + dx * to, z1 = a.y + dz * to, reach = 1.25;
            const top = [[x0, 3.5, z0], [x1, 3.5, z1], [x1 + o.x * reach, 2.9, z1 + o.y * reach], [x0 + o.x * reach, 2.9, z0 + o.y * reach]];
            const uvs = [[from, 0, o.len, H], [to, 0, o.len, H], [to, 1, o.len, H], [from, 1, o.len, H]];
            const slope: [number, number, number] = [o.x * 0.43, 0.9, o.y * 0.43];
            quad(parts, top, slope, uvs, awningMeta);
            quad(parts, top, [-slope[0], -slope[1], -slope[2]], uvs, awningMeta);
            quad(parts, [top[3], top[2], [top[2][0], 2.6, top[2][2]], [top[3][0], 2.6, top[3][2]]], [o.x, 0, o.y], uvs, awningMeta);
          }
        });
        // Contact shadow: a soft dark band on the ground around the foot of the building.
        const far = offsetRing(ring, out, -4.5);
        const sBase = skirt.length / 3;
        ring.forEach((a, i) => {
          skirt.push(a.x, 0.06, a.y, far[i].x, 0.06, far[i].y);
          skirtAlpha.push(1, 0);
          const j = (i + 1) % ring.length;
          skirtIndex.push(sBase + i * 2, sBase + j * 2, sBase + j * 2 + 1, sBase + i * 2, sBase + j * 2 + 1, sBase + i * 2 + 1);
        });
      });
      // Roof deck, just below the parapet, with any courtyard cut out.
      const { points, triangles } = triangulate(THREE, rings);
      const base = parts.position.length / 3;
      for (const p of points) {
        parts.position.push(p.x, deck, p.y);
        parts.normal.push(0, 1, 0);
        parts.uv.push(p.x, p.y, 0, H);
        parts.meta.push(deckMeta[0], deckMeta[1], deckMeta[2], deckMeta[3]);
      }
      for (const t of triangles) {
        const a = points[t[0]], b = points[t[1]], c = points[t[2]];
        const up = (b.y - a.y) * (c.x - a.x) - (b.x - a.x) * (c.y - a.y);
        if (up >= 0) parts.index.push(base + t[0], base + t[1], base + t[2]);
        else parts.index.push(base + t[0], base + t[2], base + t[1]);
      }
      // Rooftop props, at spots fixed by a hash, always inside a roof triangle.
      if (!triangles.length || style.areaM2 < 60) continue;
      const spot = (k: number) => {
        const t = triangles[Math.floor(hash(idx + k, 3) * triangles.length) % triangles.length];
        const u = 0.25 + hash(idx, k) * 0.3, v = 0.25 + hash(k, idx + 9) * 0.3, r = 1 - u - v;
        return { x: points[t[0]].x * u + points[t[1]].x * v + points[t[2]].x * r, z: points[t[0]].y * u + points[t[1]].y * v + points[t[2]].y * r };
      };
      const spin = hash(idx, 5) * Math.PI;
      if (style.kind === "row") {
        const p = spot(1);
        boxes.push({ m: place(p.x, deck + 0.7, p.z, 0.7, 1.4, 0.7, spin), c: "#9A5444" }); // chimney
      } else {
        const vents = Math.min(style.kind === "tower" ? 3 : 2, Math.floor(style.areaM2 / 400));
        for (let k = 0; k < vents; k++) {
          const p = spot(10 + k);
          boxes.push({ m: place(p.x, deck + 0.45, p.z, 1.8, 0.9, 1.3, spin), c: "#E3DED5" }); // air handler
        }
        if (style.areaM2 > 350 && hash(idx, 21) < 0.4) {
          const p = spot(30);
          boxes.push({ m: place(p.x, deck + 1.1, p.z, 2.6, 2.2, 2.6, spin), c: "#D8CDBE" }); // stair head
        }
        if (style.kind === "block" && H > 13 && H < 45 && hash(idx, 33) < 0.3) {
          const p = spot(40);
          tanks.push(place(p.x, deck + 2.1, p.z, 1.5, 2.2, 1.5, 0));
          caps.push(place(p.x, deck + 3.6, p.z, 1.7, 0.9, 1.7, 0));
          boxes.push({ m: place(p.x, deck + 0.5, p.z, 2.2, 1.0, 2.2, 0.78), c: "#5B4336" }); // tank stand
        }
      }
    }
    if (parts.index.length >= CHUNK_INDICES) {
      yield;
      flush(idx + 1);
      yield;
      sliceStart = performance.now();
    } else if (performance.now() - sliceStart > SLICE_MS) {
      yield;
      sliceStart = performance.now();
    }
  }
  yield;
  flush(todo.length);
  yield;

  // Props: every box in one instanced draw, tank bodies in a second, tank roofs in a third.
  const propMaterial = new THREE.MeshToonMaterial({ color: 0xffffff, gradientMap: steps });
  const boxMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), propMaterial, Math.max(1, boxes.length));
  boxMesh.count = boxes.length;
  const tint = new THREE.Color();
  boxes.forEach((b, i) => {
    boxMesh.setMatrixAt(i, b.m);
    boxMesh.setColorAt(i, tint.set(b.c));
  });
  const wood = new THREE.MeshToonMaterial({ color: 0x8a6b58, gradientMap: steps });
  const tankMesh = new THREE.InstancedMesh(new THREE.CylinderGeometry(1, 1, 1, 12), wood, Math.max(1, tanks.length));
  tankMesh.count = tanks.length;
  tanks.forEach((m, i) => tankMesh.setMatrixAt(i, m));
  const capMesh = new THREE.InstancedMesh(new THREE.ConeGeometry(1, 1, 12), new THREE.MeshToonMaterial({ color: 0x5b4336, gradientMap: steps }), Math.max(1, caps.length));
  capMesh.count = caps.length;
  caps.forEach((m, i) => capMesh.setMatrixAt(i, m));
  for (const prop of [boxMesh, tankMesh, capMesh]) {
    prop.castShadow = true;
    prop.receiveShadow = true;
  }
  root.add(boxMesh, tankMesh, capMesh);
  for (const prop of [boxMesh, tankMesh, capMesh]) prop.frustumCulled = false;
  sceneFlags.buildingsPending = false;
  host.shadowsDirty();
  host.log("game look:", ids.length, "buildings,", triangles, "triangles,", boxes.length + tanks.length, "roof props");
  host.repaint();
}

/** Syntax: rewrites the two-row texture. Logic: the wall colour is the data colour while "Colour by" is on, else the building's own; then the state flags. */
function paint() {
  if (!built) return;
  const { ids, skin, data } = built;
  const bytes = data.image.data as Uint8Array;
  const n = ids.length;
  const blank = hexBytes(look.noData);
  for (let i = 0; i < n; i++) {
    const id = ids[i];
    const colour = look.tint ? (look.tint.has(id) ? hexBytes(look.tint.get(id)!) : blank) : [skin[i * 3], skin[i * 3 + 1], skin[i * 3 + 2]];
    bytes[i * 4] = colour[0];
    bytes[i * 4 + 1] = colour[1];
    bytes[i * 4 + 2] = colour[2];
    bytes[i * 4 + 3] = 255;
    const row = (n + i) * 4;
    bytes[row] = id === look.hover && id !== focusId ? 255 : 0;
    bytes[row + 1] = id === focusId ? 255 : 0;
    bytes[row + 2] = look.tint ? 255 : 0;
    bytes[row + 3] = id === focusId ? Math.round(lift / LIFT_STEP) : 0;
  }
  data.needsUpdate = true;
}

function clear() {
  if (!ctx) return;
  sceneFlags.buildingsPending = false;
  if (built) for (const id of built.ids) {
    try {
      ctx.map.setFeatureState({ source: "footprints", id }, { sunk: false });
    } catch {
      break; // the map is closing
    }
  }
  for (const child of [...ctx.root.children]) {
    child.traverse((o) => {
      const mesh = o as THREE.Mesh;
      mesh.geometry?.dispose();
      const m = mesh.material;
      for (const one of Array.isArray(m) ? m : m ? [m] : []) one.dispose();
    });
    ctx.root.remove(child);
  }
  built?.data.dispose();
  built = null;
  sceneFlags.buildings3d = false;
  ctx.shadowsDirty();
}

export const buildingsLayer: NextLayer = {
  id: "gameLook",
  cost: 2,
  // Brief 21: the whole-city scene draws its buildings with cityBuildings.ts instead.
  enabledFor: (area) => area.id !== CITY_ID,
  attach(context) {
    ctx = context;
  },
  world(world: WorldState) {
    phase = world.phase;
    snow = world.weather === "snow" ? 1 : 0;
    build(world);
    const next = world.focus?.footprintId ?? null;
    if (next !== focusId) {
      focusId = next;
      lift = ctx?.reduceMotion && next ? LIFT_M : 0;
      paint();
    }
  },
  look(next: LookState) {
    look = next;
    paint();
  },
  update(frame) {
    /* Syntax: `.next()` runs the build to its next `yield`. Logic: one slice per drawn frame;
       returning true asks the host for another frame, so the build keeps going by itself. */
    let building = false;
    if (steps && ctx) {
      try {
        if (steps.next().done) steps = null;
      } catch (error) {
        steps = null;
        throw error; // the host switches this layer off; MapLibre's own blocks stay or come back
      }
      building = true;
    }
    if (!built || !ctx) return building;
    const u = built.uniforms;
    (u.uEye.value as THREE.Vector3).copy(frame.camera);
    u.uNight.value = phase === "night" ? 1 : phase === "dusk" ? 0.5 : 0;
    u.uSnow.value = snow;
    // The opened building rises 4 m over about a fifth of a second.
    if (focusId && lift < LIFT_M) {
      lift = Math.min(LIFT_M, lift + frame.dt * 22);
      paint();
      return true;
    }
    return building;
  },
  detach() {
    steps = null;
    lastWorld = null;
    if (typesTimer) clearTimeout(typesTimer);
    typesTimer = null;
    typesWaited = false;
    clear();
    ctx = null;
    builtKey = "";
    focusId = null;
    lift = 0;
    look = { hover: null, tint: null, noData: "#CFCAC2" };
  },
};

export const VERTEX_PARS = /* glsl */ `
attribute vec4 aUv; attribute vec4 aMeta; uniform sampler2D uData;
varying vec4 vUvN; varying vec4 vMetaN; varying vec3 vBaseN; varying vec3 vStateN; varying vec3 vWorldN; varying vec3 vNrmN;`;
const VERTEX_BEGIN = /* glsl */ `
vec3 transformed = vec3(position);
ivec2 nxAt = ivec2(int(aMeta.y + 0.5), 0);
vec4 nxState = texelFetch(uData, nxAt + ivec2(0, 1), 0);
transformed.y += nxState.a * 255.0 * ${LIFT_STEP.toFixed(2)} * step(0.5, position.y);
vBaseN = texelFetch(uData, nxAt, 0).rgb; vStateN = nxState.rgb; vUvN = aUv; vMetaN = aMeta; vWorldN = transformed; vNrmN = normal;`;
export const FRAGMENT_PARS = /* glsl */ `
uniform vec3 uEye; uniform vec3 uSun; uniform float uNight; uniform float uSnow; uniform vec3 uHover; uniform vec3 uFocus; uniform vec3 uAccent[6];
varying vec4 vUvN; varying vec4 vMetaN; varying vec3 vBaseN; varying vec3 vStateN; varying vec3 vWorldN; varying vec3 vNrmN;
vec3 nxEmissive = vec3(0.0);
float nxHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float nxBox(vec2 f, vec2 lo, vec2 hi, vec2 aa) {
  vec2 a = smoothstep(lo - aa, lo + aa, f) * (1.0 - smoothstep(hi - aa, hi + aa, f));
  return a.x * a.y;
}`;
/* The painting. Part 0 wall, 1 roof deck, 2 trim (parapet, cornice), 3 awning. Kind 0 row, 1 block, 2 shop, 3 tower, 4 civic. */
export const FRAGMENT_PAINT = /* glsl */ `
{
  float part = vMetaN.x, seed = vMetaN.z, kind = vMetaN.w;
  float tinted = step(0.5, vStateN.b);
  vec3 base = vBaseN;
  vec3 col = base;
  int accent = int(mod(floor(seed * 60.0), 6.0));
  if (part < 0.5) {
    float u = vUvN.x, v = vUvN.y, len = vUvN.z, H = vUvN.w;
    float tower = step(2.5, kind) * (1.0 - step(3.5, kind));
    float shop = step(1.5, kind) * (1.0 - step(2.5, kind));
    float floorH = mix(3.2, 3.8, tower);
    float nBays = max(1.0, floor(len / mix(2.7, 2.2, tower)));
    float cell = len / nBays;
    vec2 g = vec2(u / cell, (v - 0.7) / floorH);
    vec2 id = floor(g), f = fract(g);
    float floors = max(1.0, floor((H - 2.0) / floorH));
    float inRange = step(0.7, v) * step(id.y, floors - 0.5) * step(2.2, len);
    vec2 aa = clamp(fwidth(g) * 0.75, vec2(0.0005), vec2(0.5));
    vec2 lo = mix(vec2(0.24, 0.26), vec2(0.07, 0.10), tower);
    vec2 hi = mix(vec2(0.76, 0.80), vec2(0.93, 0.90), tower);
    float shopfront = shop * (1.0 - step(0.5, id.y));
    lo = mix(lo, vec2(0.08, 0.02), shopfront);
    hi = mix(hi, vec2(0.92, 0.78), shopfront);
    float win = nxBox(f, lo, hi, aa) * inRange;
    float frame = clamp(nxBox(f, lo - vec2(0.05, 0.04), hi + vec2(0.05, 0.07), aa) * inRange - win, 0.0, 1.0);
    // Far away a window is smaller than a pixel: fade the grid into one calm tone instead of shimmering.
    float fade = 1.0 - smoothstep(0.22, 0.55, max(fwidth(g.x), fwidth(g.y)));
    float r = nxHash(id + seed * 91.0);
    col *= mix(0.88, 1.07, clamp(v / max(H, 1.0), 0.0, 1.0));
    col *= mix(0.74, 1.0, smoothstep(0.0, 1.6, v));
    vec3 trim = mix(base, vec3(1.0, 0.95, 0.88), 0.55);
    vec3 glass = mix(vec3(0.13, 0.24, 0.36), vec3(0.46, 0.68, 0.84), f.y) * mix(0.82, 1.12, r);
    float keep = mix(1.0, 0.28, tinted) * fade;
    col = mix(col, trim, frame * keep * (1.0 - tower));
    col = mix(col, glass, win * keep);
    col = mix(col, mix(base, glass, 0.12), (1.0 - fade) * inRange * (1.0 - tinted) * 0.5);
    float doorBay = floor(nBays * nxHash(vec2(seed * 37.0, len)));
    float du = abs(u - (doorBay + 0.5) * cell);
    float door = (1.0 - smoothstep(0.55, 0.62, du)) * (1.0 - smoothstep(2.25, 2.32, v)) * step(4.0, len) * (1.0 - tower) * fade;
    col = mix(col, uAccent[accent], door * (1.0 - tinted * 0.7));
    // Lit windows (brief 18 §4.2): 45 % at night, decided by Ved. A plain random number per window
    // leaves dark and bright blotches, so the choice walks a golden-ratio lattice across the wall
    // (every run of a few windows holds its share of lit ones), shifted per building and loosened
    // by a little randomness so no pattern shows. Every building looks lived in.
    float litAt = fract(nxHash(vec2(seed * 17.0, 3.0)) + id.x * 0.7548777 + id.y * 0.5698403 + (r - 0.5) * 0.28);
    nxEmissive = mix(vec3(1.0, 0.74, 0.38), vec3(1.0, 0.9, 0.66), fract(r * 7.0)) * step(litAt, uNight * 0.45) * win * fade * 0.9 * (1.0 - tinted * 0.6);
  } else if (part < 1.5) {
    vec3 roof = mix(vec3(0.60, 0.56, 0.50), vec3(0.80, 0.75, 0.66), fract(seed * 13.0));
    // A few roofs in painted tin: sage green or slate blue, as on Boston's older blocks.
    float tin = step(0.78, fract(seed * 29.0));
    roof = mix(roof, mix(vec3(0.42, 0.58, 0.50), vec3(0.45, 0.55, 0.66), step(0.5, fract(seed * 53.0))), tin * 0.75);
    // Row houses lean toward their own wall colour (tile and painted tin); big roofs stay pale gravel.
    roof = mix(roof, base * 0.82, mix(0.2, 0.5, 1.0 - step(0.5, kind))) * mix(0.97, 1.03, nxHash(floor(vWorldN.xz * 0.5)));
    col = mix(roof, base, tinted);
    col = mix(col, vec3(0.93, 0.95, 0.98), uSnow * 0.85 * (1.0 - tinted));
  } else if (part < 2.5) {
    col = mix(mix(base, vec3(1.0, 0.95, 0.88), 0.5), base * 1.06, tinted);
    col = mix(col, vec3(0.93, 0.95, 0.98), uSnow * 0.6 * step(0.9, vNrmN.y) * (1.0 - tinted));
  } else {
    col = mix(uAccent[accent], vec3(0.97, 0.93, 0.86), step(0.5, fract(vUvN.x / 0.9)));
  }
  col = mix(col, uHover, vStateN.r * 0.42);
  col = mix(col, uFocus, vStateN.g * 0.78);
  diffuseColor.rgb = col;
}`;
export const FRAGMENT_FINISH = /* glsl */ `
{
  vec3 nxN = normalize(vNrmN);
  float rim = pow(1.0 - clamp(dot(nxN, normalize(uEye - vWorldN)), 0.0, 1.0), 3.0);
  outgoingLight += diffuseColor.rgb * rim * 0.3;
  // Coloured by data: flat, gentle shading, so the legend's colour is the building's colour.
  float shade = mix(0.8, 1.0, clamp(dot(nxN, uSun) * 0.5 + 0.5, 0.0, 1.0));
  shade = mix(shade, 1.0, step(0.9, nxN.y)) * mix(1.0, 0.5, uNight);
  outgoingLight = mix(outgoingLight, diffuseColor.rgb * shade, step(0.5, vStateN.b) * (1.0 - vStateN.g));
}`;
