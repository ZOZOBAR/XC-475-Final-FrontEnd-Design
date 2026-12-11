import type * as THREE from "three";
import type { FrameState, LayerContext, NextLayer, WorldState } from "../types";
import { featurePolygons } from "./shared";

/**
 * @summary NestQ's own bird, seven of them, flying calmly near where the visitor is looking
 *   (brief 18 §3). Decoration and brand identity: a bird is never data.
 * Syntax: ONE `THREE.InstancedMesh` (one draw call) of a small bird modelled in code from
 *   Siyu's drawing (public/brand/nestq-bird.svg: the same blues, belly, beak, eye, cheek and
 *   round proportions). `instanceMatrix` places each bird; the instanced attribute `aBird`
 *   (phase, flap strength, fold) drives the wings in the vertex shader. All per-bird state lives
 *   in flat typed arrays and module-level scratch numbers, so a frame allocates nothing.
 * Logic:
 *   - Each bird chases its own point on a slow circle around the camera target ("boids-lite":
 *     that wander point, plus separation, a little cohesion and alignment). It glides, flaps in
 *     short bursts, banks into turns and follows the roofs below (a coarse grid of the highest
 *     footprint per 30 m cell), so it never flies through a building.
 *   - Now and then one lands on the outline of a nearby footprint at that building's height,
 *     folds its wings, looks around and takes off again.
 *   - An open roof card gets a clear circle: wander points are pushed out of it, birds inside are
 *     steered out, nobody perches there, and the birds scatter for a moment when a card opens.
 *   - Night: two flying, the rest perched, everything slower. Rain or snow: all perched with
 *     wings closed, and once every bird is tucked in the layer asks for no more frames.
 *   - Size follows the zoom (about 18 px long at zoom 17, softly clamped between 1.2 m and 13 m: drawn
 *     larger than life, like the aircraft); a perched bird is drawn smaller so it does not dwarf
 *     its roof. Hidden below zoom 14 and when the camera leaves the area.
 *   - Reduced motion: nothing is built (see attach).
 * Connection: registered in three/layers/index.ts; switch `layers.birds` in nextConfig.ts;
 *   three/host.ts calls attach/world/update and switches the layer off if it throws
 *   (?fail=birds). Only the full tier has a host, so lite and simplified never load this.
 */
const COUNT = 7;
/** Model facts shared by the geometry and the shaders (bird units: the body is about 1 long). */
const HINGE = 0.3;
const FEET = 0.47;
/** Size on screen and its limits in metres. */
const PIXELS = 18;
const MIN_SIZE = 1.2;
/** Metres per screen pixel at zoom 17 in Boston, the zoom the size is tuned at. */
const Z17 = 0.4415;
const MAX_SIZE = 13;
const CELL = 30;
const FLY = 0, LANDING = 1, PERCHED = 2;

let ctx: LayerContext | null = null;
let mesh: THREE.InstancedMesh | null = null;
let material: THREE.ShaderMaterial | null = null;
let wingData: THREE.InstancedBufferAttribute | null = null;
let matrix: THREE.Matrix4 | null = null;
let quaternion: THREE.Quaternion | null = null;
let euler: THREE.Euler | null = null;
let place: THREE.Vector3 | null = null;
let scale: THREE.Vector3 | null = null;

/* Per-bird state, one slot per bird. px/py/pz is the perch; ox/oz the centre of its own circle. */
const f = () => new Float32Array(COUNT);
const X = f(), Y = f(), Z = f(), VX = f(), VY = f(), VZ = f();
const yaw = f(), bank = f(), small = f(), fold = f(), flap = f(), phase = f();
const timer = f(), burst = f(), tries = f();
const px = f(), py = f(), pz = f();
const orbit = f(), angle = f(), lift = f(), ox = f(), oz = f();
const state = new Uint8Array(COUNT);
let seeded = false;
let clock = 0;

/* The world, as the birds need it. */
let builtFor: GeoJSON.Feature[] | null = null;
let ring = new Float32Array(0); // x, z pairs of every outer ring, back to back
let ringStart = new Int32Array(0);
let ringHeight = new Float32Array(0);
let gridMax = new Float32Array(0);
let gridRing = new Int32Array(0);
let gx0 = 0, gz0 = 0, gw = 0, gh = 0;
let calm = 1; // 1 by day, lower at night: scales speed and flapping
let maxFlying = COUNT;
let tucked = false;
let focusOn = false, focusX = 0, focusZ = 0, anchorX = 0, anchorZ = 0;
let scatter = 0;

/**
 * @summary Turns the footprints into two small lookups: where a bird can perch, and how high the
 *   roofs are under it.
 * Syntax: `ring` holds every outer ring as x/z pairs in scene metres; `ringStart[i]` is where
 *   ring i begins (and `ringStart[i + 1]` where it ends). The grid is a flat array, one cell per
 *   30 m: `gridMax` the tallest footprint touching the cell, `gridRing` one ring whose first
 *   corner is in the cell (-1 for none).
 * Logic: runs once per footprint list (the list object changes only when the area's data
 *   loads), never per frame.
 * Connection: world() below calls it; heightAt() and findPerch() read the result.
 */
function survey(world: WorldState) {
  if (!ctx || world.footprints === builtFor) return;
  builtFor = world.footprints;
  const [w, s, e, n] = ctx.area.bounds;
  const v = new ctx.THREE.Vector3();
  ctx.toScene(w, n, 0, v);
  gx0 = v.x - CELL;
  gz0 = v.z - CELL;
  ctx.toScene(e, s, 0, v);
  gw = Math.max(1, Math.ceil((v.x - gx0) / CELL) + 1);
  gh = Math.max(1, Math.ceil((v.z - gz0) / CELL) + 1);
  gridMax = new Float32Array(gw * gh);
  gridRing = new Int32Array(gw * gh).fill(-1);
  const points: number[] = [], starts: number[] = [], heights: number[] = [];
  for (const feature of world.footprints) {
    const height = Math.max(3.5, Number(feature.properties?.height) || 10);
    for (const poly of featurePolygons(feature)) {
      const outer = poly[0];
      if (!outer || outer.length < 4) continue;
      let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
      const first = points.length / 2;
      for (const [lng, lat] of outer) {
        ctx.toScene(lng, lat, 0, v);
        points.push(v.x, v.z);
        minX = Math.min(minX, v.x);
        maxX = Math.max(maxX, v.x);
        minZ = Math.min(minZ, v.z);
        maxZ = Math.max(maxZ, v.z);
      }
      const c0 = Math.floor((minX - gx0) / CELL), c1 = Math.floor((maxX - gx0) / CELL);
      const r0 = Math.floor((minZ - gz0) / CELL), r1 = Math.floor((maxZ - gz0) / CELL);
      if (c1 < 0 || r1 < 0 || c0 >= gw || r0 >= gh) {
        points.length = first * 2;
        continue;
      }
      for (let r = Math.max(0, r0); r <= Math.min(gh - 1, r1); r++)
        for (let c = Math.max(0, c0); c <= Math.min(gw - 1, c1); c++) gridMax[r * gw + c] = Math.max(gridMax[r * gw + c], height);
      const home = cellOf(points[first * 2], points[first * 2 + 1]);
      if (home >= 0) gridRing[home] = starts.length;
      starts.push(first);
      heights.push(height);
    }
  }
  starts.push(points.length / 2);
  ring = new Float32Array(points);
  ringStart = new Int32Array(starts);
  ringHeight = new Float32Array(heights);
}
const cellOf = (x: number, z: number) => {
  const c = Math.floor((x - gx0) / CELL), r = Math.floor((z - gz0) / CELL);
  return c < 0 || r < 0 || c >= gw || r >= gh ? -1 : r * gw + c;
};
const heightAt = (x: number, z: number) => {
  const cell = cellOf(x, z);
  return cell < 0 ? 0 : gridMax[cell];
};

/**
 * @summary Looks for a roof edge near (cx, cz) for bird i; writes it to px/py/pz and says if it found one.
 * Syntax: a few random probes of the grid (at most 8), then a random point on one wall of the
 *   ring found there: `a + (b - a) * t` walks from corner a toward corner b.
 * Logic: a perch must be outside the open card's clear circle and at least four metres from
 *   another bird's perch. The height is the footprint's own (the parapet top in buildings.ts).
 * Connection: steer() calls it when a bird decides to land.
 */
function findPerch(i: number, cx: number, cz: number, reach: number, clear: number): boolean {
  for (let attempt = 0; attempt < 8; attempt++) {
    const a = Math.random() * 6.2832, d = Math.sqrt(Math.random()) * reach;
    const cell = cellOf(cx + Math.cos(a) * d, cz + Math.sin(a) * d);
    const r = cell < 0 ? -1 : gridRing[cell];
    if (r < 0) continue;
    const corners = ringStart[r + 1] - ringStart[r] - 1;
    const k = (ringStart[r] + Math.floor(Math.random() * corners)) * 2, t = 0.15 + Math.random() * 0.7;
    const x = ring[k] + (ring[k + 2] - ring[k]) * t, z = ring[k + 1] + (ring[k + 3] - ring[k + 1]) * t;
    if (focusOn && Math.hypot(x - focusX, z - focusZ) < clear) continue;
    let taken = false;
    for (let j = 0; j < COUNT; j++) if (j !== i && state[j] !== FLY && Math.hypot(x - px[j], z - pz[j]) < 4) taken = true;
    if (taken) continue;
    px[i] = x;
    py[i] = ringHeight[r];
    pz[i] = z;
    return true;
  }
  return false;
}

/**
 * @summary The bird itself: one merged geometry, about 700 triangles, coloured per vertex.
 * Syntax: `part()` copies a three.js shape into flat arrays with one colour and two markers:
 *   `aWing` (-1 left wing, +1 right wing, 0 anything else) and `aBody` (1 on the body, where the
 *   fragment shader paints the lighter belly). The bird faces -Z; +Y is up.
 * Logic: the proportions are read off the drawing (viewBox 64 x 46): a round body, a head about
 *   0.6 of the body's length set forward and up, a short orange beak, a big dark eye with a white
 *   glint, a pink cheek, a darker wing and tail, orange feet. Colours are the SVG's own hex
 *   values, stored raw (LinearSRGBColorSpace) so the screen shows exactly those colours.
 * Connection: attach() below; the wing markers are used by the vertex shader.
 */
function birdGeometry(T: typeof THREE): THREE.BufferGeometry {
  const position: number[] = [], normal: number[] = [], colour: number[] = [], wing: number[] = [], body: number[] = [];
  const c = new T.Color();
  const part = (shape: THREE.BufferGeometry, hex: number, wingSide = 0, isBody = 0) => {
    const g = shape.index ? shape.toNonIndexed() : shape;
    const p = g.getAttribute("position"), n = g.getAttribute("normal");
    c.setHex(hex, T.LinearSRGBColorSpace);
    for (let i = 0; i < p.count; i++) {
      position.push(p.getX(i), p.getY(i), p.getZ(i));
      normal.push(n.getX(i), n.getY(i), n.getZ(i));
      colour.push(c.r, c.g, c.b);
      wing.push(wingSide);
      body.push(isBody);
    }
    if (g !== shape) g.dispose();
    shape.dispose();
  };
  const ball = (x: number, y: number, z: number, rx: number, ry: number, rz: number, across = 12, down = 9) => {
    const g = new T.SphereGeometry(1, across, down).scale(rx, ry, rz).translate(x, y, z);
    g.computeVertexNormals();
    return g;
  };
  /** A flat sheet from a fan of x/z points at height y (wings and tail), facing up. */
  const sheet = (points: number[][], y: (x: number, z: number) => number) => {
    const g = new T.BufferGeometry();
    const p: number[] = [], n: number[] = [];
    for (let i = 1; i < points.length - 1; i++)
      for (const q of [points[0], points[i], points[i + 1]]) {
        p.push(q[0], y(q[0], q[1]), q[1]);
        n.push(0, 1, 0);
      }
    g.setAttribute("position", new T.Float32BufferAttribute(p, 3));
    g.setAttribute("normal", new T.Float32BufferAttribute(n, 3));
    return g;
  };
  const BODY = 0x5b7bc0, DARK = 0x4a68a8, BEAK = 0xe8a65a;
  part(ball(0, 0, 0, 0.42, 0.4, 0.52, 14, 10), BODY, 0, 1);
  part(ball(0, 0.34, -0.36, 0.33, 0.32, 0.33), BODY);
  const beak = new T.ConeGeometry(0.11, 0.26, 6).rotateX(-Math.PI / 2).translate(0, 0.3, -0.76);
  part(beak, BEAK);
  for (const side of [-1, 1]) {
    part(ball(side * 0.235, 0.41, -0.575, 0.075, 0.09, 0.085, 8, 6), 0x1e1e1e);
    part(ball(side * 0.275, 0.45, -0.63, 0.03, 0.033, 0.03, 6, 4), 0xffffff);
    // The cheek is drawn at 80% opacity over the body blue in the SVG: this is that mix.
    part(ball(side * 0.235, 0.25, -0.6, 0.075, 0.055, 0.06, 8, 6), 0xd49ea6);
    part(new T.BoxGeometry(0.08, 0.09, 0.2).translate(side * 0.14, -FEET + 0.045, -0.06), BEAK);
    const outline = [[0, 0], [0, -0.2], [0.32, -0.25], [0.62, -0.12], [0.76, 0.1], [0.55, 0.27], [0.22, 0.3], [0, 0.22]];
    part(sheet(outline.map(([x, z]) => [side * (HINGE + x), z + 0.02]), () => 0.1), DARK, side);
  }
  part(sheet([[0, 0.3], [-0.12, 0.36], [-0.24, 0.96], [0, 1.04], [0.24, 0.96], [0.12, 0.36]], (_x, z) => 0.02 + (z - 0.3) * 0.16), DARK);
  const geometry = new T.BufferGeometry();
  geometry.setAttribute("position", new T.Float32BufferAttribute(position, 3));
  geometry.setAttribute("normal", new T.Float32BufferAttribute(normal, 3));
  geometry.setAttribute("aColour", new T.Float32BufferAttribute(colour, 3));
  geometry.setAttribute("aWing", new T.Float32BufferAttribute(wing, 1));
  geometry.setAttribute("aBody", new T.Float32BufferAttribute(body, 1));
  return geometry;
}

/* Scratch numbers for steer(): module-level so a frame creates no objects. */
let unit = 1, size = 1, speed = 1, clear = 0, tx = 0, tz = 0, flying = 0, perched = 0, nearX = 0, nearZ = 0, slant = 0;

/**
 * @summary Moves bird i by one frame: decide, steer, land, rest, take off.
 * Syntax: plain numbers in typed arrays; `dt` is seconds since the last frame (capped by the
 *   host). `unit` is 100 screen pixels in metres at this zoom, so distances stay the same on
 *   screen at every zoom; `size` is the flying size in metres; `speed` the cruise speed.
 * Logic: see the summary at the top of the file. A flying bird wants a velocity (toward its
 *   wander point, away from neighbours and from the open card, level with the roofs ahead) and
 *   turns toward it gradually, which is what makes the flight smooth.
 * Connection: update() calls it for each bird, then writes the matrices.
 */
function steer(i: number, dt: number) {
  timer[i] -= dt;
  if (state[i] === PERCHED) {
    fold[i] = Math.min(1, fold[i] + dt * 3);
    flap[i] += (0 - flap[i]) * Math.min(1, dt * 6);
    const far = Math.hypot(X[i] - tx, Z[i] - tz) > 5.5 * unit;
    const crowded = focusOn && Math.hypot(X[i] - focusX, Z[i] - focusZ) < clear;
    // Take off when rested and there is room in the air; or because the camera left or a card opened here.
    if ((timer[i] <= 0 && flying < maxFlying) || far || crowded) {
      state[i] = FLY;
      flying++;
      perched--;
      timer[i] = far || crowded ? 1.5 : 14 + Math.random() * 22;
      burst[i] = 1.6;
      const a = yaw[i];
      VX[i] = -Math.sin(a) * speed * 0.5;
      VZ[i] = -Math.cos(a) * speed * 0.5;
      VY[i] = speed * 0.5;
    }
    return;
  }
  /* The wander point: a slow circle of this bird's own radius around the camera target. */
  angle[i] += (dt * speed) / (orbit[i] * unit);
  // A bird in the air is drawn "behind" the ground point under it on a tilted map: pull its circle
  // toward the camera by part of that, so the flock stays around the middle of the view.
  const pull = Math.min(1.2 * unit, Y[i] * slant * 0.4);
  ox[i] += (tx + nearX * pull - ox[i]) * Math.min(1, dt * 0.8);
  oz[i] += (tz + nearZ * pull - oz[i]) * Math.min(1, dt * 0.8);
  let wx = ox[i] + Math.cos(angle[i]) * orbit[i] * unit, wz = oz[i] + Math.sin(angle[i]) * orbit[i] * unit;
  if (focusOn) {
    const dx = wx - focusX, dz = wz - focusZ, d = Math.hypot(dx, dz) || 1;
    if (d < clear) {
      wx = focusX + (dx / d) * clear;
      wz = focusZ + (dz / d) * clear;
    }
  }
  let cruise = speed;
  let dx = wx - X[i], dz = wz - Z[i], dy: number;
  const away = Math.hypot(X[i] - tx, Z[i] - tz);
  if (state[i] === FLY) {
    // Far outside the view (the camera jumped): come back in from just off screen, and hurry while far.
    if (away > 12 * unit) {
      const k = (9.5 * unit) / away;
      X[i] = tx + (X[i] - tx) * k;
      Z[i] = tz + (Z[i] - tz) * k;
    }
    if (away > 3.5 * unit) cruise *= Math.min(3.5, 1 + (away - 3.5 * unit) / (2 * unit));
    const d = Math.hypot(dx, dz) || 1;
    dx /= d;
    dz /= d;
    /* Boids-lite: keep apart from neighbours, lean a little toward the flock and its heading. */
    let cx = 0, cz = 0, ax = 0, az = 0, n = 0;
    for (let j = 0; j < COUNT; j++) {
      if (j === i || state[j] === PERCHED) continue;
      const sx = X[i] - X[j], sz = Z[i] - Z[j], gap = Math.hypot(sx, sz) || 0.01;
      const near = size * 4.2;
      if (gap < near) {
        dx += (sx / gap) * (1 - gap / near) * 2.2;
        dz += (sz / gap) * (1 - gap / near) * 2.2;
      }
      cx += X[j];
      cz += Z[j];
      ax += VX[j];
      az += VZ[j];
      n++;
    }
    if (n > 0) {
      const ex = cx / n - X[i], ez = cz / n - Z[i], e = Math.hypot(ex, ez) || 1, v = Math.hypot(ax, az) || 1;
      dx += (ex / e) * 0.12 + (ax / v) * 0.18;
      dz += (ez / e) * 0.12 + (az / v) * 0.18;
    }
    if (focusOn) {
      const fx = X[i] - focusX, fz = Z[i] - focusZ, fd = Math.hypot(fx, fz) || 1;
      if (fd < clear) {
        const push = (1 - fd / clear) * 3 + scatter * 2;
        dx += (fx / fd) * push;
        dz += (fz / fd) * push;
      }
    }
    /* Follow the roofs: clear the footprint here and the one a second ahead, plus this bird's own
       margin. A tower ahead (taller than `cap`) is flown around, toward the lower side, not over. */
    const level = Math.hypot(VX[i], VZ[i]) || 1, hx = VX[i] / level, hz = VZ[i] / level;
    const reach = Math.max(CELL, level * 1.3), cap = 14 + size * 4;
    const ahead = heightAt(X[i] + hx * reach, Z[i] + hz * reach);
    if (ahead > cap) {
      const left = heightAt(X[i] + hx * reach + hz * 45, Z[i] + hz * reach - hx * 45);
      const right = heightAt(X[i] + hx * reach - hz * 45, Z[i] + hz * reach + hx * 45);
      const side = left < right ? 1 : -1;
      dx += hz * side * 2.2;
      dz -= hx * side * 2.2;
    }
    const roof = Math.max(heightAt(X[i], Z[i]), Math.min(ahead, cap));
    dy = (roof + 3 + size * (0.8 + lift[i] * 1.6) - Y[i]) * 0.9;
    small[i] = Math.max(0, small[i] - dt * 0.8);
    /* Decide to land: at once when too many are flying (night, rain, snow), otherwise now and then. */
    const wantsDown = flying > maxFlying || (timer[i] <= 0 && perched < 2 && !tucked);
    if (wantsDown && ring.length > 0 && away < 6 * unit) {
      if (findPerch(i, tx, tz, (2.6 + tries[i]) * unit, clear)) {
        state[i] = LANDING;
        timer[i] = 16;
        tries[i] = 0;
        flying--;
      } else {
        tries[i] = Math.min(6, tries[i] + 0.5);
        timer[i] = Math.max(timer[i], 0.6);
      }
    } else if (timer[i] <= 0) timer[i] = 6 + Math.random() * 10;
  } else {
    /* Landing: aim above the perch and come down a glide slope, slowing as it nears. */
    dx = px[i] - X[i];
    dz = pz[i] - Z[i];
    const flat = Math.hypot(dx, dz), feet = py[i] + FEET * perchSize();
    const goal = feet + Math.min(flat * 0.5, 10 + size);
    const left = Math.hypot(flat, feet - Y[i]);
    small[i] = Math.min(1, Math.max(small[i], 1 - left / (3 * unit)));
    cruise = Math.min(speed, left * 1.1 + size * 0.5);
    dx /= flat || 1;
    dz /= flat || 1;
    dy = (goal - Y[i]) * 2.2;
    const blocked = focusOn && Math.hypot(px[i] - focusX, pz[i] - focusZ) < clear;
    if (left < Math.max(0.6, speed * dt * 2)) {
      state[i] = PERCHED;
      perched++;
      X[i] = px[i];
      Y[i] = feet;
      Z[i] = pz[i];
      VX[i] = VY[i] = VZ[i] = 0;
      small[i] = 1;
      bank[i] = 0;
      timer[i] = (tucked ? 1e9 : 7 + Math.random() * 12) / (calm * calm);
      return;
    }
    if (timer[i] <= 0 || blocked || Math.hypot(px[i] - tx, pz[i] - tz) > 7 * unit) {
      // Too long, too far or a card opened there: give up and fly on.
      state[i] = FLY;
      flying++;
      timer[i] = 2 + Math.random() * 4;
    }
  }
  /* Turn the velocity toward the wanted one, then hold the cruise speed. */
  const want = Math.hypot(dx, dz) || 1;
  const turn = Math.min(1, dt * (state[i] === LANDING ? 2.6 : 1.5));
  VX[i] += ((dx / want) * cruise - VX[i]) * turn;
  VZ[i] += ((dz / want) * cruise - VZ[i]) * turn;
  const limit = cruise * 0.55;
  VY[i] += (Math.max(-limit, Math.min(limit, dy)) - VY[i]) * Math.min(1, dt * 2.5);
  X[i] += VX[i] * dt;
  Y[i] += VY[i] * dt;
  Z[i] += VZ[i] * dt;
  if (Math.hypot(VX[i], VZ[i]) > 0.05) {
    const heading = Math.atan2(-VX[i], -VZ[i]);
    let d = heading - yaw[i];
    d -= Math.round(d / 6.2832) * 6.2832;
    yaw[i] += d * Math.min(1, dt * 8);
    bank[i] += (Math.max(-0.6, Math.min(0.6, (d / Math.max(dt, 0.001)) * 0.05)) - bank[i]) * Math.min(1, dt * 3);
  }
  /* Wings: a burst of flapping, then a glide; always flapping while climbing or landing. */
  fold[i] = Math.max(0, fold[i] - dt * 4);
  burst[i] -= dt;
  if (burst[i] < -(1.2 + 2.2 * phase[i]) / calm) burst[i] = 0.7 + Math.random() * 0.9;
  const working = burst[i] > 0 || VY[i] > cruise * 0.18 || state[i] === LANDING || scatter > 0.2;
  flap[i] += ((working ? 0.72 : 0.07) - flap[i]) * Math.min(1, dt * 5);
}
const perchSize = () => Math.min(size, 2.6 + size * 0.3);

/**
 * @summary How many birds are flying, landing and perched right now, for check scripts.
 * Syntax: a plain exported function; nothing in the app imports it, so the build drops it.
 * Logic: a dev-server script can `import("/src/map/three/layers/birds.ts")` in the page and
 *   read numbers instead of judging pixels.
 * Connection: none in the app.
 */
export function birdCounts() {
  const counts = { built: mesh !== null, visible: mesh?.visible ?? false, flying: 0, landing: 0, perched: 0, size: Math.round(size * 10) / 10 };
  for (let i = 0; i < COUNT; i++) {
    if (state[i] === FLY) counts.flying++;
    else if (state[i] === LANDING) counts.landing++;
    else counts.perched++;
  }
  return counts;
}

export const birdsLayer: NextLayer = {
  id: "birds",
  cost: 1,
  enabledFor: () => true,
  /**
   * @summary Builds the one instanced mesh and its small toon shader.
   * Syntax: `instanceMatrix` is three.js's built-in per-instance mat4; `aBird` is our own
   *   per-instance vec3 (phase, flap strength 0..1, fold 0..1). In the vertex shader a wing
   *   vertex is swung around the hinge line (x = ±HINGE) by `sin(uClock + phase)`, with the tip
   *   a little late so the wing bends; `fold` blends it to a closed wing lying along the body.
   *   The fragment shader steps the light into three flat tones and paints the belly where the
   *   body's own coordinates fall inside a small ellipsoid (crisp at any size).
   * Logic: with reduced motion nothing is built at all. Brief 18 says the birds are off for
   *   reduced motion; still birds would have to jump to stay near the camera, which is worse
   *   than no birds, and the brand bird is still on the page in the Ask NestQ launcher.
   *   No colour-space include in the shader: the raw SVG colours reach the screen unchanged.
   * Connection: three/host.ts disposes the geometry and material with the layer's group.
   */
  attach(context) {
    if (context.reduceMotion) return;
    ctx = context;
    const { THREE, root } = context;
    const geometry = birdGeometry(THREE);
    wingData = new THREE.InstancedBufferAttribute(new Float32Array(COUNT * 3), 3);
    wingData.setUsage(THREE.DynamicDrawUsage);
    geometry.setAttribute("aBird", wingData);
    material = new THREE.ShaderMaterial({
      uniforms: { uClock: { value: 0 }, uSun: { value: new THREE.Vector3(0.4, 0.8, 0.3) }, uTint: { value: new THREE.Vector3(1, 1, 1) } },
      vertexShader: `
        attribute vec3 aColour; attribute float aWing; attribute float aBody; attribute vec3 aBird;
        uniform float uClock;
        varying vec3 vColour; varying vec3 vNormal; varying vec3 vLocal; varying float vBody;
        void main() {
          vec3 p = position; vec3 n = normal;
          if (aWing != 0.0) {
            float d = max(0.0, p.x * aWing - ${HINGE.toFixed(2)});
            float a = 0.16 + aBird.y * sin(uClock + aBird.x * 6.2832 - d * 1.1) * (0.75 + d * 0.5);
            vec3 open = vec3(aWing * (${HINGE.toFixed(2)} + d * cos(a)), p.y + d * sin(a), p.z);
            vec3 shut = vec3(aWing * (${HINGE.toFixed(2)} + 0.1 + d * 0.06), p.y - 0.04 - d * 0.3, p.z * 0.6 + 0.06 + d * 0.5);
            p = mix(open, shut, aBird.z);
            n = normalize(mix(vec3(-aWing * sin(a), cos(a), 0.0), vec3(aWing, 0.35, 0.0), aBird.z));
          }
          vColour = aColour; vLocal = position; vBody = aBody;
          vNormal = normalize(mat3(instanceMatrix) * n);
          gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(p, 1.0);
        }`,
      fragmentShader: `
        uniform vec3 uSun; uniform vec3 uTint;
        varying vec3 vColour; varying vec3 vNormal; varying vec3 vLocal; varying float vBody;
        void main() {
          vec3 c = vColour;
          vec3 q = (vLocal - vec3(0.0, -0.3, -0.14)) / vec3(0.37, 0.25, 0.4);
          if (vBody > 0.5 && dot(q, q) < 1.0) c = vec3(0.6627, 0.7529, 0.9020);
          float l = dot(normalize(vNormal), uSun);
          float tone = l > 0.1 ? 1.0 : (l > -0.4 ? 0.91 : 0.82);
          gl_FragColor = vec4(c * tone * uTint, 1.0);
        }`,
      side: THREE.DoubleSide,
    });
    mesh = new THREE.InstancedMesh(geometry, material, COUNT);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.frustumCulled = false;
    mesh.castShadow = false;
    mesh.receiveShadow = false;
    mesh.visible = false;
    root.add(mesh);
    matrix = new THREE.Matrix4();
    quaternion = new THREE.Quaternion();
    euler = new THREE.Euler(0, 0, 0, "YXZ");
    place = new THREE.Vector3();
    scale = new THREE.Vector3();
    for (let i = 0; i < COUNT; i++) {
      phase[i] = (i * 0.618) % 1;
      orbit[i] = 0.9 + ((i * 0.37) % 1) * 1.9;
      angle[i] = i * 2.4;
      lift[i] = (i * 0.29) % 1;
    }
  },
  /**
   * @summary Takes the hour, the weather, the footprints and the open card from the page.
   * Syntax: `world.focus` is null or the open building's anchor ([lng, lat]) and height.
   * Logic: sets how many may fly (all by day, two at night, none in rain or snow) and how calm
   *   they are; remembers the card's place; a card that has just opened makes the birds scatter
   *   for a moment (`scatter` fades in update). Never asks for a shadow redraw.
   * Connection: three/host.ts setWorld() ← MapNext.tsx.
   */
  world(world: WorldState) {
    if (!ctx || !material) return;
    survey(world);
    tucked = world.weather === "rain" || world.weather === "snow";
    const night = world.phase === "night";
    maxFlying = tucked ? 0 : night ? 2 : COUNT;
    calm = night ? 0.7 : world.phase === "dusk" ? 0.85 : 1;
    if (tucked) for (let i = 0; i < COUNT; i++) if (state[i] === PERCHED) timer[i] = 1e9;
    const tint = material.uniforms.uTint.value as THREE.Vector3;
    if (night) tint.set(0.5, 0.56, 0.78);
    else if (world.phase === "dusk") tint.set(0.96, 0.86, 0.84);
    else tint.set(1, 1, 1);
    if (tucked || world.weather === "fog" || world.weather === "cloudy") tint.multiplyScalar(0.92);
    const had = focusOn;
    focusOn = world.focus !== null;
    if (world.focus && place) {
      ctx.toScene(world.focus.anchor[0], world.focus.anchor[1], 0, place);
      anchorX = focusX = place.x;
      anchorZ = focusZ = place.z;
      if (!had) scatter = 1;
    }
    ctx.repaint();
  },
  /**
   * @summary One frame: size from the zoom, move seven birds, write seven matrices.
   * Syntax: `Math.tanh` and `Math.hypot` make the size clamp soft at both ends; `compose`
   *   builds a matrix from a position, a rotation and a scale without creating objects.
   * Logic: hidden (and returning false, so the map stops repainting) below zoom 14, outside the
   *   area, or once every bird is tucked in for rain or snow. Otherwise returns true.
   * Connection: called by three/host.ts every frame; the wing clock runs slower at night.
   */
  update(frame: FrameState) {
    if (!ctx || !mesh || !material || !wingData || !matrix || !quaternion || !euler || !place || !scale) return false;
    const show = Math.min(1, Math.max(0, (frame.zoom - 13.9) / 0.5));
    const edge = gw * CELL * 0.5 + 500;
    if (show <= 0 || Math.abs(frame.target.x) > edge || Math.abs(frame.target.z) > edge) {
      mesh.visible = false;
      seeded = false;
      return false;
    }
    const metresPerPixel = (78271.517 * Math.cos((ctx.area.center[1] * Math.PI) / 180)) / Math.pow(2, frame.zoom);
    unit = Math.max(12, metresPerPixel * 100);
    // About PIXELS long at zoom 17; the power makes birds a little smaller on screen when very close.
    const raw = PIXELS * Z17 * Math.pow(metresPerPixel / Z17, 1.25);
    size = MAX_SIZE * Math.tanh(Math.hypot(raw, MIN_SIZE) / MAX_SIZE);
    speed = size * 3.1 * calm;
    clear = Math.max(30, unit * 2.2);
    tx = frame.target.x;
    tz = frame.target.z;
    // The horizontal direction from the looked-at point back to the camera, and how tilted the view is.
    const back = Math.hypot(frame.camera.x - tx, frame.camera.z - tz);
    nearX = back > 1 ? (frame.camera.x - tx) / back : 0;
    nearZ = back > 1 ? (frame.camera.z - tz) / back : 0;
    slant = Math.tan((Math.min(75, frame.pitch) * Math.PI) / 180);
    // The card floats above its building, which on a tilted map is "behind" it: centre the clear circle there.
    focusX = anchorX - nearX * unit * 1.2;
    focusZ = anchorZ - nearZ * unit * 1.2;
    if (!seeded) {
      // First sight (or back in view): start every bird in the air on its own circle.
      seeded = true;
      for (let i = 0; i < COUNT; i++) {
        state[i] = FLY;
        ox[i] = tx;
        oz[i] = tz;
        X[i] = tx + Math.cos(angle[i] - 0.3) * orbit[i] * unit;
        Z[i] = tz + Math.sin(angle[i] - 0.3) * orbit[i] * unit;
        Y[i] = heightAt(X[i], Z[i]) + 3 + size * (0.8 + lift[i] * 1.6);
        VX[i] = -Math.sin(angle[i]) * speed;
        VZ[i] = Math.cos(angle[i]) * speed;
        VY[i] = 0;
        yaw[i] = Math.atan2(-VX[i], -VZ[i]);
        bank[i] = fold[i] = small[i] = tries[i] = 0;
        flap[i] = 0.4;
        burst[i] = phase[i] * 2;
        timer[i] = 8 + i * 5;
      }
    }
    flying = perched = 0;
    for (let i = 0; i < COUNT; i++) {
      if (state[i] === FLY) flying++;
      else if (state[i] === PERCHED) perched++;
    }
    const dt = frame.dt;
    scatter = Math.max(0, scatter - dt * 0.7);
    clock += dt * 13 * (0.6 + 0.4 * calm);
    const settle = perchSize();
    let moving = false;
    for (let i = 0; i < COUNT; i++) {
      steer(i, dt);
      const sitting = state[i] === PERCHED;
      if (!sitting || fold[i] < 1) moving = true;
      const s = (size + (settle - size) * small[i]) * show;
      const level = Math.hypot(VX[i], VZ[i]);
      // A perched bird looks around slowly; a flying one points its nose along its climb and banks into turns.
      euler.set(sitting ? 0 : Math.atan2(VY[i], level || 1) * 0.7, yaw[i] + (sitting ? Math.sin(frame.time * 0.35 + i * 2.1) * 0.5 : 0), sitting ? 0 : bank[i]);
      quaternion.setFromEuler(euler);
      place.set(X[i], sitting ? py[i] + FEET * s : Y[i], Z[i]);
      scale.set(s, s, s);
      matrix.compose(place, quaternion, scale);
      mesh.setMatrixAt(i, matrix);
      wingData.setXYZ(i, phase[i], flap[i], fold[i]);
    }
    mesh.instanceMatrix.needsUpdate = true;
    wingData.needsUpdate = true;
    material.uniforms.uClock.value = clock;
    (material.uniforms.uSun.value as THREE.Vector3).copy(ctx.sun.direction);
    mesh.visible = true;
    // In rain or snow, once everyone is on a roof with wings closed, there is nothing left to animate.
    return !(tucked && !moving);
  },
  detach() {
    ctx = null;
    mesh = null;
    material = null;
    wingData = null;
    matrix = quaternion = euler = place = scale = null;
    builtFor = null;
    ring = new Float32Array(0);
    ringStart = new Int32Array(0);
    ringHeight = new Float32Array(0);
    gridMax = new Float32Array(0);
    gridRing = new Int32Array(0);
    gw = gh = 0;
    seeded = false;
    focusOn = false;
    scatter = 0;
    state.fill(FLY);
  },
};
