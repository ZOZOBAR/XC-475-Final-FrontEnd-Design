import type * as THREE from "three";
import { ACCENTS, lookOf, type BuildingLook } from "../../gameLook";
import { FOCUS_COLOUR, HOVER_COLOUR } from "../../blockPaint";
import { CITY_ID } from "../../cityArea";
import type { FrameState, LayerContext, LookState, NextLayer, WorldState } from "../types";
import { FRAGMENT_FINISH, FRAGMENT_PAINT, FRAGMENT_PARS, KIND_CODE, LIFT_M, LIFT_STEP, VERTEX_PARS, hexBytes, offsetRing, quad, type Parts } from "./buildings";
import { featurePolygons, hash, toPlan, triangulate, type Rings } from "./shared";
import { sceneFlags } from "./state";

/**
 * @summary Brief 21: the game-map look for EVERY enabled area at once, with level of detail.
 *   The same painted buildings as buildings.ts (brief 17 B), drawn for the whole city.
 * Syntax: three.js meshes built from plain arrays a few milliseconds per frame by generators
 *   (`function*`, one `.next()` per drawn frame). One small `DataTexture` holds three texels per
 *   building, laid out 2,048 buildings to a band of three rows: the wall colour, the state
 *   (hovered, open, coloured by data, lift) and the detail flag. Shaders read them with
 *   `texelFetch`, so a colour, a hover or a change of detail is a texel write, never a rebuild.
 * Logic:
 *   - Cheap version, every area: walls, a flat roof at the real height and the ink outline (corner
 *     lines, roof edge), painted by the same shader (windows, doors, roof colours, night windows).
 *     Merged per area in parts of about 40,000 triangles, so the whole city is a few dozen draws.
 *     Built area by area: the one under the camera first, the others right after.
 *   - Full version, near the camera only: parapet, cornice, shop awnings, roof props (tanks,
 *     vents, chimneys) and the soft contact shadow, built per 400 m tile once the camera is at
 *     street zoom (15.8 and closer). A shown full tile sets its buildings' detail flag, and the
 *     cheap shader folds those buildings to nothing (no double roofs). Up to 24 built tiles are
 *     kept and only hidden when the camera leaves; the farthest are freed beyond that.
 *   - The split was chosen by measuring (see the brief 21 report): below 15.8 a cornice or a roof
 *     tank is under a pixel on a 1,150 px wide map, and the cheap version has about a quarter of
 *     the triangles of the full one.
 *   - An area is built once its building types are known (its data loaded, as `world.typedAreas`
 *     says) or 2.5 s after its footprints arrived, so no area is built twice. Until then, and
 *     always while a part is not built yet, MapLibre's own blocks stay: never an empty lot.
 *   - "farAreas" (a second, empty layer below) is the watchdog's first thing to switch off: then
 *     the areas the camera is not over go back to MapLibre's plain blocks.
 *   - The truth rules of buildings.ts hold: outline and height are the real ones, everything else
 *     is decoration that does not look like data (gameLook.ts).
 * Connection: three/host.ts attaches this instead of buildings.ts when the scene is the whole
 *   city (cityArea.ts, MapNext.tsx with `features.allAreasAtOnce`). World and look state come from
 *   MapNext.tsx; clicks are found by pick.ts; shadows.ts reads sceneFlags. Switch `layers.gameLook`.
 */
const W = 2048; // buildings per band of the data texture (WebGL2 guarantees textures at least this wide)
const SLICE_MS = 5;
const CHUNK_INDICES = 120000; // one mesh per about 40,000 triangles
const TYPES_WAIT_MS = 2500;
const TILE_M = 400;
const FULL_ZOOM = 15.8;
const KEEP_TILES = 24;

type Item = { id: string; area: string; i: number; polys: Rings[]; H: number; style: BuildingLook; tile: string; x: number; z: number };
type Tile = { key: string; items: Item[]; x: number; z: number; objects: THREE.Object3D[] | null; shown: boolean; usedAt: number };
type Job = { label: string; steps: Generator<void, void, void> };

let ctx: LayerContext | null = null;
let items: Item[] = [];
const byId = new Map<string, Item>();
const tiles = new Map<string, Tile>();
const areas = new Map<string, { features: GeoJSON.Feature[]; seenAt: number; built: boolean; objects: THREE.Object3D[]; visible: boolean }>();
let typed = new Set<string>();
let landmarks = new Set<string>();
let seen: GeoJSON.Feature[] | null = null;
let job: Job | null = null;
let gl: { data: THREE.DataTexture; bytes: Uint8Array; capacity: number; uniforms: Record<string, { value: unknown }>; full: THREE.MeshToonMaterial; cheap: THREE.MeshToonMaterial; ink: THREE.ShaderMaterial; cheapInk: THREE.ShaderMaterial; skirt: THREE.ShaderMaterial; props: THREE.MeshToonMaterial[]; steps: THREE.DataTexture } | null = null;
let look: LookState = { hover: null, tint: null, noData: "#CFCAC2", tintArea: null };
let focusId: string | null = null;
let lift = 0;
let phase = "day";
let snow = 0;
let farOn = false;
const stats = { cheapTriangles: 0, fullTriangles: 0, cheapBytes: 0, fullBytes: 0, fullTilesBuilt: 0, worstSliceMs: 0 };

/** Syntax: a lookup of the texel of building i, row r. Logic: 2,048 buildings per band of three rows. */
const texel = (i: number, row: number) => ((Math.floor(i / W) * 3 + row) * W + (i % W)) * 4;

/* Shader pieces. Syntax: GLSL ES 3.00 (`int % int`, texelFetch). Logic: the building's texels
   come from its band; the cheap version folds a building whose full version is on screen to
   one point (its triangles then have no area, so nothing is drawn). */
const VERTEX_CITY = /* glsl */ `
int nxI = int(aMeta.y + 0.5);
ivec2 nxAt = ivec2(nxI % ${W}, (nxI / ${W}) * 3);
vec4 nxState = texelFetch(uData, nxAt + ivec2(0, 1), 0);
vec3 transformed = vec3(position);
transformed.y += nxState.a * 255.0 * ${LIFT_STEP.toFixed(2)} * step(0.5, position.y);
#ifdef NX_CHEAP
transformed *= 1.0 - step(0.5, texelFetch(uData, nxAt + ivec2(0, 2), 0).r);
#endif
vBaseN = texelFetch(uData, nxAt, 0).rgb; vStateN = nxState.rgb; vUvN = aUv; vMetaN = aMeta; vWorldN = transformed; vNrmN = normal;`;
const INK_VERTEX = (cheap: boolean) => /* glsl */ `uniform sampler2D uData; attribute float aIdx;
  void main() {
    int i = int(aIdx + 0.5);
    ivec2 at = ivec2(i % ${W}, (i / ${W}) * 3);
    vec4 st = texelFetch(uData, at + ivec2(0, 1), 0);
    vec3 p = position; p.y += st.a * 255.0 * ${LIFT_STEP.toFixed(2)} * step(0.5, position.y);
    ${cheap ? "p *= 1.0 - step(0.5, texelFetch(uData, at + ivec2(0, 2), 0).r);" : ""}
    gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
  }`;

/** Syntax: creates the shared texture and materials once. Logic: every mesh of every area and tile shares them. */
function setup(host: LayerContext) {
  const { THREE } = host;
  const capacity = W * 8;
  const bytes = new Uint8Array(capacity * 3 * 4);
  const data = new THREE.DataTexture(bytes, W, (capacity / W) * 3, THREE.RGBAFormat, THREE.UnsignedByteType);
  data.colorSpace = THREE.SRGBColorSpace;
  data.magFilter = data.minFilter = THREE.NearestFilter;
  data.generateMipmaps = false;
  const steps = new THREE.DataTexture(new Uint8Array([150, 150, 150, 255, 172, 172, 172, 255, 224, 224, 224, 255, 255, 255, 255, 255]), 4, 1, THREE.RGBAFormat, THREE.UnsignedByteType);
  steps.magFilter = steps.minFilter = THREE.NearestFilter;
  steps.generateMipmaps = false;
  steps.needsUpdate = true;
  const uniforms: Record<string, { value: unknown }> = {
    uData: { value: data },
    uEye: { value: new THREE.Vector3() },
    uSun: { value: host.sun.direction },
    uNight: { value: 0 },
    uSnow: { value: 0 },
    uHover: { value: new THREE.Color(HOVER_COLOUR) },
    uFocus: { value: new THREE.Color(FOCUS_COLOUR) },
    uAccent: { value: ACCENTS.map((hex) => new THREE.Color(hex)) },
  };
  const toon = (cheap: boolean) => {
    const m = new THREE.MeshToonMaterial({ color: 0xffffff, gradientMap: steps });
    if (cheap) m.defines = { NX_CHEAP: "" };
    m.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, uniforms);
      shader.vertexShader = shader.vertexShader.replace("#include <common>", "#include <common>\n" + VERTEX_PARS).replace("#include <begin_vertex>", VERTEX_CITY);
      shader.fragmentShader = shader.fragmentShader
        .replace("#include <common>", "#include <common>\n" + FRAGMENT_PARS)
        .replace("#include <color_fragment>", "#include <color_fragment>\n" + FRAGMENT_PAINT)
        .replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\ntotalEmissiveRadiance += nxEmissive;")
        .replace("#include <opaque_fragment>", FRAGMENT_FINISH + "\n#include <opaque_fragment>");
    };
    m.customProgramCacheKey = () => (cheap ? "nx-city-cheap-1" : "nx-city-full-1");
    return m;
  };
  const ink = (cheap: boolean) =>
    new THREE.ShaderMaterial({
      uniforms: { uData: uniforms.uData, uNight: uniforms.uNight },
      vertexShader: INK_VERTEX(cheap),
      fragmentShader: `uniform float uNight; void main() { gl_FragColor = vec4(0.16, 0.10, 0.07, mix(0.42, 0.2, uNight)); }`,
      transparent: true,
      depthWrite: false,
    });
  const skirt = new THREE.ShaderMaterial({
    uniforms: { uNight: uniforms.uNight },
    vertexShader: `attribute float aA; varying float vA; void main() { vA = aA; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `uniform float uNight; varying float vA; void main() { float a = vA * vA * mix(0.30, 0.42, uNight); gl_FragColor = vec4(0.15, 0.11, 0.09, a); }`,
    transparent: true,
    depthWrite: false,
    depthTest: false,
    side: THREE.DoubleSide,
  });
  const props = [new THREE.MeshToonMaterial({ color: 0xffffff, gradientMap: steps }), new THREE.MeshToonMaterial({ color: 0x8a6b58, gradientMap: steps }), new THREE.MeshToonMaterial({ color: 0x5b4336, gradientMap: steps })];
  gl = { data, bytes, capacity, uniforms, full: toon(false), cheap: toon(true), ink: ink(false), cheapInk: ink(true), skirt, props, steps };
}

/** Syntax: swaps in a larger texture, keeping every texel. Logic: room for more buildings than the first guess (2,048 x 8). */
function grow(need: number) {
  if (!gl || !ctx || need <= gl.capacity) return;
  const { THREE } = ctx;
  const capacity = Math.ceil(need / W) * W;
  const bytes = new Uint8Array(capacity * 3 * 4);
  bytes.set(gl.bytes);
  const data = new THREE.DataTexture(bytes, W, (capacity / W) * 3, THREE.RGBAFormat, THREE.UnsignedByteType);
  data.colorSpace = THREE.SRGBColorSpace;
  data.magFilter = data.minFilter = THREE.NearestFilter;
  data.generateMipmaps = false;
  data.needsUpdate = true;
  gl.data.dispose();
  gl.uniforms.uData.value = data;
  Object.assign(gl, { data, bytes, capacity });
}

/** Syntax: rewrites rows 0 and 1 of every building. Logic: the data colour while "Colour by" is on for that building's area, else its own wall; then hover, open, tinted and lift. */
function paint() {
  if (!gl) return;
  const b = gl.bytes;
  const blank = hexBytes(look.noData);
  for (const it of items) {
    const tinted = look.tint !== null && it.area === look.tintArea;
    const c = tinted ? (look.tint!.has(it.id) ? hexBytes(look.tint!.get(it.id)!) : blank) : hexBytes(it.style.colour);
    const o = texel(it.i, 0), s = texel(it.i, 1);
    b[o] = c[0];
    b[o + 1] = c[1];
    b[o + 2] = c[2];
    b[o + 3] = 255;
    b[s] = it.id === look.hover && it.id !== focusId ? 255 : 0;
    b[s + 1] = it.id === focusId ? 255 : 0;
    b[s + 2] = tinted ? 255 : 0;
    b[s + 3] = it.id === focusId ? Math.round(lift / LIFT_STEP) : 0;
  }
  gl.data.needsUpdate = true;
}
/** Syntax: row 2 of one tile's buildings. Logic: 255 = its full version is on screen, so the cheap one folds away. */
function flagTile(tile: Tile, on: boolean) {
  if (!gl) return;
  for (const it of tile.items) gl.bytes[texel(it.i, 2)] = on ? 255 : 0;
  gl.data.needsUpdate = true;
}

/**
 * @summary Writes one building's corners into the collecting arrays: the cheap version, or the full one.
 * Syntax: `quad` (buildings.ts) pushes a four-corner face with its normal; rings are in scene x/z.
 * Logic: the same steps as buildings.ts, with `full` deciding the parapet, cornice, awnings,
 *   contact shadow and roof props. The cheap roof sits at the real height (the full deck sits
 *   below its parapet), so both versions have the same outline and top.
 * Connection: cheapSteps() and fullSteps() below.
 */
type Out = { parts: Parts; lines: number[]; lineIdx: number[]; skirt: number[]; skirtAlpha: number[]; skirtIndex: number[]; boxes: { m: THREE.Matrix4; c: string }[]; tanks: THREE.Matrix4[]; caps: THREE.Matrix4[] };
const fresh = (): Out => ({ parts: { position: [], normal: [], uv: [], meta: [], index: [] }, lines: [], lineIdx: [], skirt: [], skirtAlpha: [], skirtIndex: [], boxes: [], tanks: [], caps: [] });
function emit(host: LayerContext, out: Out, it: Item, full: boolean) {
  const { THREE } = host;
  const { parts, lines, lineIdx, skirt, skirtAlpha, skirtIndex } = out;
  const { H, style } = it;
  const idx = it.i;
  const code = KIND_CODE[style.kind];
  const seed = style.seed;
  const parapet = style.kind === "tower" ? 1.2 : style.kind === "row" ? 0.55 : 0.9;
  const deck = full ? H - parapet : H;
  const wallMeta = [0, idx, seed, code], deckMeta = [1, idx, seed, code], trimMeta = [2, idx, seed, code], awningMeta = [3, idx, seed, code];
  const UP: [number, number, number] = [0, 1, 0];
  const q = new THREE.Quaternion(), sc = new THREE.Vector3(), tr = new THREE.Vector3(), yAxis = new THREE.Vector3(0, 1, 0);
  const place = (x: number, y: number, z: number, sx: number, sy: number, sz: number, turn: number) => new THREE.Matrix4().compose(tr.set(x, y, z), q.setFromAxisAngle(yAxis, turn), sc.set(sx, sy, sz));
  for (const poly of it.polys) {
    const rings = toPlan(host, poly).map((r) => (r.length > 1 && r[0].equals(r[r.length - 1]) ? r.slice(0, -1) : r)).filter((r) => r.length >= 3);
    if (!rings.length) continue;
    rings.forEach((ring, ri) => {
      let area2 = 0;
      for (let i = 0; i < ring.length; i++) {
        const a = ring[i], b = ring[(i + 1) % ring.length];
        area2 += a.x * b.y - b.x * a.y;
      }
      const turn = area2 > 0 ? 1 : -1;
      const out2 = ring.map((a, i) => {
        const b = ring[(i + 1) % ring.length];
        const dx = b.x - a.x, dz = b.y - a.y, len = Math.hypot(dx, dz) || 1;
        return { x: (dz / len) * turn, y: (-dx / len) * turn, len };
      });
      const face = ri === 0 ? out2 : out2.map((o) => ({ x: -o.x, y: -o.y, len: o.len }));
      ring.forEach((a, i) => {
        const b = ring[(i + 1) % ring.length], o = face[i], len = out2[i].len;
        if (len < 0.3) return;
        quad(parts, [[a.x, 0, a.y], [b.x, 0, b.y], [b.x, H, b.y], [a.x, H, a.y]], [o.x, 0, o.y], [[0, 0, len, H], [len, 0, len, H], [len, H, len, H], [0, H, len, H]], wallMeta);
        const prev = face[(i + ring.length - 1) % ring.length];
        if (prev.x * o.x + prev.y * o.y < 0.86) {
          lines.push(a.x + o.x * 0.04, 0.3, a.y + o.y * 0.04, a.x + o.x * 0.04, H, a.y + o.y * 0.04);
          lineIdx.push(idx, idx);
        }
      });
      if (ri !== 0) return;
      if (!full) {
        // Cheap: the roof edge outline only.
        ring.forEach((a, i) => {
          const b = ring[(i + 1) % ring.length];
          lines.push(a.x, H + 0.03, a.y, b.x, H + 0.03, b.y);
          lineIdx.push(idx, idx);
        });
        return;
      }
      const inner = offsetRing(ring, out2, 0.45);
      const cornice = style.kind === "tower" || style.kind === "civic" ? null : offsetRing(ring, out2, -0.32);
      const rim = cornice ?? ring.map((p) => ({ x: p.x, y: p.y }));
      ring.forEach((a, i) => {
        const j = (i + 1) % ring.length, b = ring[j], o = out2[i];
        if (o.len < 0.3) return;
        quad(parts, [[rim[i].x, H, rim[i].y], [rim[j].x, H, rim[j].y], [inner[j].x, H, inner[j].y], [inner[i].x, H, inner[i].y]], UP, [[0, H, o.len, H], [o.len, H, o.len, H], [o.len, H, o.len, H], [0, H, o.len, H]], trimMeta);
        quad(parts, [[inner[i].x, deck, inner[i].y], [inner[j].x, deck, inner[j].y], [inner[j].x, H, inner[j].y], [inner[i].x, H, inner[i].y]], [-o.x, 0, -o.y], [[0, deck, o.len, H], [o.len, deck, o.len, H], [o.len, H, o.len, H], [0, H, o.len, H]], trimMeta);
        if (cornice) {
          const c0 = cornice[i], c1 = cornice[j], low = H - 0.5;
          quad(parts, [[c0.x, low, c0.y], [c1.x, low, c1.y], [c1.x, H, c1.y], [c0.x, H, c0.y]], [o.x, 0, o.y], [[0, low, o.len, H], [o.len, low, o.len, H], [o.len, H, o.len, H], [0, H, o.len, H]], trimMeta);
          quad(parts, [[a.x, low, a.y], [b.x, low, b.y], [c1.x, low, c1.y], [c0.x, low, c0.y]], [0, -1, 0], [[0, low, o.len, H], [o.len, low, o.len, H], [o.len, low, o.len, H], [0, low, o.len, H]], trimMeta);
        }
        lines.push(rim[i].x, H + 0.03, rim[i].y, rim[j].x, H + 0.03, rim[j].y);
        lineIdx.push(idx, idx);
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
      const far = offsetRing(ring, out2, -4.5);
      const sBase = skirt.length / 3;
      ring.forEach((a, i) => {
        skirt.push(a.x, 0.06, a.y, far[i].x, 0.06, far[i].y);
        skirtAlpha.push(1, 0);
        const j = (i + 1) % ring.length;
        skirtIndex.push(sBase + i * 2, sBase + j * 2, sBase + j * 2 + 1, sBase + i * 2, sBase + j * 2 + 1, sBase + i * 2 + 1);
      });
    });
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
    if (!full || !triangles.length || style.areaM2 < 60) continue;
    const spot = (k: number) => {
      const t = triangles[Math.floor(hash(idx + k, 3) * triangles.length) % triangles.length];
      const u = 0.25 + hash(idx, k) * 0.3, v = 0.25 + hash(k, idx + 9) * 0.3, r = 1 - u - v;
      return { x: points[t[0]].x * u + points[t[1]].x * v + points[t[2]].x * r, z: points[t[0]].y * u + points[t[1]].y * v + points[t[2]].y * r };
    };
    const spin = hash(idx, 5) * Math.PI;
    if (style.kind === "row") {
      const p = spot(1);
      out.boxes.push({ m: place(p.x, deck + 0.7, p.z, 0.7, 1.4, 0.7, spin), c: "#9A5444" });
    } else {
      const vents = Math.min(style.kind === "tower" ? 3 : 2, Math.floor(style.areaM2 / 400));
      for (let k = 0; k < vents; k++) {
        const p = spot(10 + k);
        out.boxes.push({ m: place(p.x, deck + 0.45, p.z, 1.8, 0.9, 1.3, spin), c: "#E3DED5" });
      }
      if (style.areaM2 > 350 && hash(idx, 21) < 0.4) {
        const p = spot(30);
        out.boxes.push({ m: place(p.x, deck + 1.1, p.z, 2.6, 2.2, 2.6, spin), c: "#D8CDBE" });
      }
      if (style.kind === "block" && H > 13 && H < 45 && hash(idx, 33) < 0.3) {
        const p = spot(40);
        out.tanks.push(place(p.x, deck + 2.1, p.z, 1.5, 2.2, 1.5, 0));
        out.caps.push(place(p.x, deck + 3.6, p.z, 1.7, 0.9, 1.7, 0));
        out.boxes.push({ m: place(p.x, deck + 0.5, p.z, 2.2, 1.0, 2.2, 0.78), c: "#5B4336" });
      }
    }
  }
}

/**
 * @summary Frees a geometry's CPU copy once the GPU has it.
 * Syntax: `onUpload(cb)` is three.js's hook that runs right after an attribute is sent to the GPU;
 *   `this` inside it is the attribute. Logic: bounding volumes are computed first (three.js reads
 *   the positions for them lazily, which would hit the emptied array), then every array is
 *   dropped after upload: the merged city meshes are never edited again, so only the GPU needs
 *   them. Measured: about 90 MB less JS heap with all five areas.
 * Connection: flush() below; the state texture (paint) is a separate DataTexture and stays.
 */
function lean(geometry: THREE.BufferGeometry) {
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  const free = function (this: { array: unknown }) {
    this.array = null;
  };
  for (const a of Object.values(geometry.attributes)) (a as THREE.BufferAttribute).onUpload(free);
  geometry.index?.onUpload(free);
  return geometry;
}

/** Syntax: turns the collected arrays into meshes and empties them. Logic: one mesh and one line set (plus, full, the contact shadow); returns what it made. */
function flush(host: LayerContext, out: Out, full: boolean): THREE.Object3D[] {
  const { THREE, root } = host;
  if (!gl || !out.parts.index.length) return [];
  const { parts } = out;
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(parts.position, 3));
  geometry.setAttribute("normal", new THREE.Float32BufferAttribute(parts.normal, 3));
  geometry.setAttribute("aUv", new THREE.Float32BufferAttribute(parts.uv, 4));
  geometry.setAttribute("aMeta", new THREE.Float32BufferAttribute(parts.meta, 4));
  geometry.setIndex(parts.index);
  const bytes = parts.position.length * 4 * (14 / 3) + parts.index.length * 4;
  const triangles = parts.index.length / 3;
  if (full) {
    stats.fullTriangles += triangles;
    stats.fullBytes += bytes;
  } else {
    stats.cheapTriangles += triangles;
    stats.cheapBytes += bytes;
  }
  const mesh = new THREE.Mesh(lean(geometry), full ? gl.full : gl.cheap);
  // Remembered on the mesh so drop() can take a freed tile back out of the live totals.
  mesh.userData.cost = { full, triangles, bytes };
  mesh.receiveShadow = true;
  mesh.castShadow = true;
  const ink = new THREE.BufferGeometry();
  ink.setAttribute("position", new THREE.Float32BufferAttribute(out.lines, 3));
  ink.setAttribute("aIdx", new THREE.Float32BufferAttribute(out.lineIdx, 1));
  const made: THREE.Object3D[] = [mesh, new THREE.LineSegments(lean(ink), full ? gl.ink : gl.cheapInk)];
  if (full && out.skirtIndex.length) {
    const s = new THREE.BufferGeometry();
    s.setAttribute("position", new THREE.Float32BufferAttribute(out.skirt, 3));
    s.setAttribute("aA", new THREE.Float32BufferAttribute(out.skirtAlpha, 1));
    s.setIndex(out.skirtIndex);
    const contact = new THREE.Mesh(lean(s), gl.skirt);
    contact.layers.set(1);
    made.push(contact);
  }
  if (full && out.boxes.length + out.tanks.length) {
    const box = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), gl.props[0], Math.max(1, out.boxes.length));
    box.count = out.boxes.length;
    const tint = new THREE.Color();
    out.boxes.forEach((b, i) => {
      box.setMatrixAt(i, b.m);
      box.setColorAt(i, tint.set(b.c));
    });
    const tank = new THREE.InstancedMesh(new THREE.CylinderGeometry(1, 1, 1, 12), gl.props[1], Math.max(1, out.tanks.length));
    tank.count = out.tanks.length;
    out.tanks.forEach((m, i) => tank.setMatrixAt(i, m));
    const cap = new THREE.InstancedMesh(new THREE.ConeGeometry(1, 1, 12), gl.props[2], Math.max(1, out.caps.length));
    cap.count = out.caps.length;
    out.caps.forEach((m, i) => cap.setMatrixAt(i, m));
    for (const p of [box, tank, cap]) {
      p.castShadow = true;
      p.receiveShadow = true;
    }
    made.push(box, tank, cap);
  }
  for (const m of made) {
    m.frustumCulled = false;
    root.add(m);
  }
  for (const list of [parts.position, parts.normal, parts.uv, parts.meta, parts.index, out.lines, out.lineIdx, out.skirt, out.skirtAlpha, out.skirtIndex]) list.length = 0;
  out.boxes.length = out.tanks.length = out.caps.length = 0;
  host.shadowsDirty();
  host.repaint();
  return made;
}

/** Syntax: removes objects and frees their geometry (the shared materials stay). Logic: the live totals in `stats` go down by what flush() added, so they report memory in use, not memory ever used. */
function drop(objects: THREE.Object3D[]) {
  for (const o of objects) {
    const m = o as THREE.Mesh;
    const cost = o.userData.cost as { full: boolean; triangles: number; bytes: number } | undefined;
    if (cost?.full) {
      stats.fullTriangles -= cost.triangles;
      stats.fullBytes -= cost.bytes;
    } else if (cost) {
      stats.cheapTriangles -= cost.triangles;
      stats.cheapBytes -= cost.bytes;
    }
    m.geometry?.dispose();
    (m as unknown as { dispose?: () => void }).dispose?.();
    o.removeFromParent();
  }
}

/**
 * @summary One area: list its buildings (a texel each), then build its cheap version.
 * Syntax: generator; `yield` hands the frame back. Logic: listing is sliced too (Brighton has
 *   6,600 buildings); MapLibre's blocks of a part are flattened only once that part's mesh exists.
 * Connection: chosen by nextJob(); sinks with feature state `sunk` (blockPaint.ts).
 */
function* cheapSteps(areaId: string): Generator<void, void, void> {
  const host = ctx;
  const entry = areas.get(areaId);
  if (!host || !entry || !gl) return;
  let start = performance.now();
  const mine: Item[] = [];
  for (const f of entry.features) {
    const id = String(f.properties?.id ?? "");
    if (!id || landmarks.has(id) || byId.has(id)) continue;
    const polys = featurePolygons(f);
    const first = polys[0]?.[0]?.[0];
    if (!first) continue;
    const p = host.toScene(first[0], first[1]);
    const it: Item = { id, area: areaId, i: items.length, polys, H: Math.max(3.5, Number(f.properties?.height) || 10), style: lookOf(f, lastTypes?.get(id)), tile: Math.floor(p.x / TILE_M) + ":" + Math.floor(p.z / TILE_M), x: p.x, z: p.z };
    items.push(it);
    byId.set(id, it);
    mine.push(it);
    let tile = tiles.get(it.tile);
    if (!tile) tiles.set(it.tile, (tile = { key: it.tile, items: [], x: (Math.floor(p.x / TILE_M) + 0.5) * TILE_M, z: (Math.floor(p.z / TILE_M) + 0.5) * TILE_M, objects: null, shown: false, usedAt: 0 }));
    tile.items.push(it);
    if (performance.now() - start > SLICE_MS) {
      yield;
      start = performance.now();
    }
  }
  grow(items.length);
  paint();
  yield;
  const out = fresh();
  let from = 0;
  const sinkTo = (to: number) => {
    for (let k = from; k < to; k++) host.map.setFeatureState({ source: "footprints", id: mine[k].id }, { sunk: true });
    from = to;
  };
  start = performance.now();
  for (let k = 0; k < mine.length; k++) {
    emit(host, out, mine[k], false);
    if (out.parts.index.length >= CHUNK_INDICES) {
      yield;
      entry.objects.push(...flush(host, out, false));
      sinkTo(k + 1);
      sceneFlags.buildings3d = true;
      yield;
      start = performance.now();
    } else if (performance.now() - start > SLICE_MS) {
      yield;
      start = performance.now();
    }
  }
  yield;
  entry.objects.push(...flush(host, out, false));
  sinkTo(mine.length);
  sceneFlags.buildings3d = true;
  entry.built = true;
  entry.visible = true;
  entry.features = [];
  host.log("game look, " + areaId + ":", mine.length, "buildings (cheap version),", Math.round(stats.cheapTriangles), "cheap triangles in all");
}

/** Syntax: generator for one tile's full version. Logic: as cheapSteps, full detail, one set of meshes per tile. */
function* fullSteps(tile: Tile): Generator<void, void, void> {
  const host = ctx;
  if (!host || !gl) return;
  const out = fresh();
  let start = performance.now();
  for (const it of tile.items) {
    emit(host, out, it, true);
    if (performance.now() - start > SLICE_MS) {
      yield;
      start = performance.now();
    }
  }
  yield;
  tile.objects = flush(host, out, true);
  stats.fullTilesBuilt++;
  for (const o of tile.objects) o.visible = false;
  tile.shown = false;
}

let lastTypes: Map<string, string> | null = null;
let lastTarget = { lng: 0, lat: 0 };

/** Syntax: true when the point is inside the area's box grown by `pad` degrees. */
const near = (areaId: string, pad: number) => {
  const a = ctx?.flags.areas.find((x) => x.id === areaId);
  if (!a) return false;
  const [w, s, e, n] = a.bounds;
  return lastTarget.lng >= w - pad && lastTarget.lng <= e + pad && lastTarget.lat >= s - pad * 0.74 && lastTarget.lat <= n + pad * 0.74;
};

/** Syntax: picks the next piece of work. Logic: the area under the camera first, then the full tiles the camera needs, then the other areas, nearest first. */
function nextJob(frame: FrameState, needed: Tile[]): Job | null {
  if (!ctx) return null;
  const now = performance.now();
  const ready = [...areas.entries()].filter(([id, a]) => !a.built && a.features.length && (typed.has(id) || now - a.seenAt > TYPES_WAIT_MS));
  const centre = (id: string) => ctx!.flags.areas.find((x) => x.id === id)?.center ?? [0, 0];
  const dist = (id: string) => Math.hypot((centre(id)[0] - lastTarget.lng) * 0.74, centre(id)[1] - lastTarget.lat);
  ready.sort((a, b) => Number(near(b[0], 0)) - Number(near(a[0], 0)) || dist(a[0]) - dist(b[0]));
  if (ready.length && near(ready[0][0], 0)) return { label: "cheap " + ready[0][0], steps: cheapSteps(ready[0][0]) };
  const tile = needed.find((t) => !t.objects);
  if (tile && frame.zoom >= FULL_ZOOM) return { label: "full " + tile.key, steps: fullSteps(tile) };
  if (ready.length) return { label: "cheap " + ready[0][0], steps: cheapSteps(ready[0][0]) };
  return null;
}

/** Syntax: tiles whose centre is within reach of the point the camera looks at. Logic: reach in metres from the zoom (about 700 screen pixels), 250 to 700 m. */
function neededTiles(frame: FrameState): Tile[] {
  if (frame.zoom < FULL_ZOOM) return [];
  const mpp = (78271.517 * Math.cos((lastTarget.lat * Math.PI) / 180)) / Math.pow(2, frame.zoom);
  const reach = Math.min(700, Math.max(250, mpp * 700)) + TILE_M * 0.71;
  const list: [Tile, number][] = [];
  for (const t of tiles.values()) {
    const d = Math.hypot(t.x - frame.target.x, t.z - frame.target.z);
    if (d < reach) list.push([t, d]);
  }
  return list.sort((a, b) => a[1] - b[1]).map(([t]) => t);
}

/** Syntax: shows the full tiles in `needed`, hides the rest, frees the oldest beyond KEEP_TILES. */
function showTiles(needed: Tile[]) {
  const want = new Set(needed);
  const now = performance.now();
  for (const t of tiles.values()) {
    if (!t.objects) continue;
    const on = want.has(t) && (farOn || near(t.items[0]?.area ?? "", 0.01));
    if (on) t.usedAt = now;
    if (on === t.shown) continue;
    t.shown = on;
    for (const o of t.objects) o.visible = on;
    flagTile(t, on);
    ctx?.shadowsDirty();
  }
  const built = [...tiles.values()].filter((t) => t.objects && !t.shown).sort((a, b) => a.usedAt - b.usedAt);
  let count = [...tiles.values()].filter((t) => t.objects).length;
  for (const t of built) {
    if (count <= KEEP_TILES) break;
    drop(t.objects!);
    t.objects = null;
    count--;
  }
}

/** Syntax: hides or shows each built area. Logic: with "farAreas" off (the watchdog's first step), only areas within about 800 m of the camera keep the game look; the others go back to MapLibre's blocks. */
function showAreas() {
  if (!ctx) return;
  for (const [id, a] of areas) {
    if (!a.built) continue;
    const on = farOn || near(id, 0.01);
    if (on === a.visible) continue;
    a.visible = on;
    for (const o of a.objects) o.visible = on;
    for (const it of items) if (it.area === id) ctx.map.setFeatureState({ source: "footprints", id: it.id }, { sunk: on });
    ctx.shadowsDirty();
    ctx.repaint();
  }
}

function clear() {
  if (!ctx) return;
  sceneFlags.buildingsPending = false;
  sceneFlags.buildings3d = false;
  for (const it of items) {
    try {
      ctx.map.setFeatureState({ source: "footprints", id: it.id }, { sunk: false });
    } catch {
      break; // the map is closing
    }
  }
  for (const a of areas.values()) drop(a.objects);
  for (const t of tiles.values()) if (t.objects) drop(t.objects);
  if (gl) {
    for (const m of [gl.full, gl.cheap, gl.ink, gl.cheapInk, gl.skirt, ...gl.props]) m.dispose();
    gl.data.dispose();
    gl.steps.dispose();
  }
  gl = null;
  items = [];
  byId.clear();
  tiles.clear();
  areas.clear();
  ctx.shadowsDirty();
}

export const cityBuildingsLayer: NextLayer = {
  id: "gameLook",
  cost: 2,
  enabledFor: (area) => area.id === CITY_ID,
  attach(context) {
    ctx = context;
    landmarks = new Set(context.flags.areas.map((a) => a.landmarkFootprint).filter((id): id is string => Boolean(id)));
    setup(context);
  },
  world(world: WorldState) {
    if (!ctx) return;
    phase = world.phase;
    snow = world.weather === "snow" ? 1 : 0;
    lastTypes = world.types;
    typed = new Set(world.typedAreas ?? []);
    if (world.footprints !== seen) {
      seen = world.footprints;
      const now = performance.now();
      const groups = new Map<string, GeoJSON.Feature[]>();
      for (const f of world.footprints) {
        const id = String(f.properties?.area ?? "");
        if (!ctx.flags.areas.some((a) => a.id === id)) continue;
        let list = groups.get(id);
        if (!list) groups.set(id, (list = []));
        list.push(f);
      }
      for (const [id, list] of groups) {
        if (areas.has(id)) continue;
        areas.set(id, { features: list, seenAt: now, built: false, objects: [], visible: false });
        sceneFlags.buildingsPending = true;
        // Wake the frame loop when the wait for this area's types is over.
        setTimeout(() => ctx?.repaint(), TYPES_WAIT_MS + 50);
      }
    }
    const next = world.focus?.footprintId ?? null;
    if (next !== focusId) {
      focusId = next;
      lift = ctx.reduceMotion && next ? LIFT_M : 0;
      paint();
    }
    ctx.repaint();
  },
  look(next: LookState) {
    look = next;
    paint();
  },
  update(frame) {
    if (!ctx || !gl) return false;
    const c = ctx.map.getCenter();
    lastTarget = { lng: c.lng, lat: c.lat };
    const needed = neededTiles(frame);
    showTiles(needed);
    showAreas();
    let working = false;
    if (!job) job = nextJob(frame, needed);
    if (job) {
      const t0 = performance.now();
      try {
        if (job.steps.next().done) job = null;
      } catch (error) {
        job = null;
        throw error; // the host switches this layer off; MapLibre's own blocks come back
      }
      stats.worstSliceMs = Math.max(stats.worstSliceMs, performance.now() - t0);
      working = true;
    }
    if (![...areas.values()].some((a) => !a.built)) sceneFlags.buildingsPending = false;
    const u = gl.uniforms;
    (u.uEye.value as THREE.Vector3).copy(frame.camera);
    u.uNight.value = phase === "night" ? 1 : phase === "dusk" ? 0.5 : 0;
    u.uSnow.value = snow;
    if (focusId && lift < LIFT_M) {
      lift = Math.min(LIFT_M, lift + frame.dt * 22);
      paint();
      return true;
    }
    // Keep frames coming while there is work left (an area waiting for its types wakes itself by timer).
    return working || needed.some((t) => !t.objects);
  },
  detach() {
    job = null;
    clear();
    ctx = null;
    seen = null;
    lastTypes = null;
    focusId = null;
    lift = 0;
    look = { hover: null, tint: null, noData: "#CFCAC2", tintArea: null };
    for (const k of Object.keys(stats) as (keyof typeof stats)[]) stats[k] = 0;
  },
};

/**
 * @summary The far areas' game look as its own switch, so the watchdog can drop it first (brief 21).
 * Syntax: a layer with no objects; `cost` 6 is above every other layer, and the watchdog switches
 *   the costliest off first. Logic: attached = every area keeps the game look; detached (slow
 *   frames, or ?layers=-farAreas) = only the area under the camera does, the others show
 *   MapLibre's plain blocks again. Connection: cityBuildings above reads `farOn`; switch
 *   `layers.farAreas` in nextConfig.ts.
 */
export const farAreasLayer: NextLayer = {
  id: "farAreas",
  cost: 6,
  enabledFor: (area, flags) => area.id === CITY_ID && flags.layers.gameLook,
  attach() {
    farOn = true;
  },
  update: () => false,
  detach() {
    farOn = false;
    ctx?.repaint();
  },
};

/** For the report and Ved's console: triangles, bytes and timing of the whole-city buildings. */
export const cityBuildingStats = () => ({ ...stats, buildings: items.length, areasBuilt: [...areas.entries()].filter(([, a]) => a.built).map(([id]) => id), fullTilesShown: [...tiles.values()].filter((t) => t.shown).length, fullTilesKept: [...tiles.values()].filter((t) => t.objects).length, job: job?.label ?? null });
