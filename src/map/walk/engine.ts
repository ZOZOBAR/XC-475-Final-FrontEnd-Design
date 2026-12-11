import type { Map as MapLibreMap } from "maplibre-gl";
import { WALK_MOVE } from "../actions";
import type { Collider } from "./collide";
import { localFrame, type Out, type RoadNet, type Seg } from "./roads";

/**
 * @summary One movement engine for the whole map upgrade: "Walk freely", "Walk this street" and
 *   flying the plain map with a game controller all run on it, so they feel the same.
 * Syntax: `createEngine(options)` starts one `requestAnimationFrame` loop and returns a handle.
 *   Input is analogue: every source (keyboard, controller, on-screen buttons) writes numbers
 *   between -1 and 1 into one `WalkInput` each frame. Positions are metres east (x) and north (y)
 *   of `origin`. Angles are compass degrees (0 north, 90 east), as MapLibre's bearing.
 *   `1 - Math.exp(-dt / tau)` is the share of a gap closed in `dt` seconds by a smooth follower
 *   with time constant `tau`: the same on a 60 Hz and a 120 Hz screen.
 * Logic, each frame:
 *   1. Read the input. Speed and turning ease toward what is asked (no instant starts or stops),
 *      and distance is speed × the real time since the last frame, so pace does not depend on the
 *      frame rate. A stalled tab counts as at most 50 ms, so nobody teleports.
 *   2. Move. "free": along the camera's bearing, sliding along a building's wall instead of
 *      entering it, and never past the area's edge. "street": along the street's centre line.
 *      Forward means "the way I am looking": the walker goes whichever way along the street is
 *      closer to the view, so turning around is just looking back. At a corner where the street
 *      simply bends, the walker follows it. At a junction the walker takes the branch closest to
 *      the view (or the one picked with `steer`); if no branch is within about 70° of the view it
 *      stops there and waits for a choice, so a dead end or a T-junction never traps or surprises.
 *      "fly": the plain map; speed scales with zoom, the left stick turns and tilts.
 *   3. Camera. In "street" the camera follows the walker through a short smooth lag, which rounds
 *      every corner, and when the visitor is not turning it eases to face the direction of
 *      travel (backing up keeps facing the same way). One `map.jumpTo` per frame, and only when
 *      something changed: an idle walk costs nothing.
 *   4. Five times a second `onHud` receives a small description (street name, junction choices,
 *      speed) so the React HUD re-renders only when its text changes, never per frame.
 * Connection: Walk.tsx owns one engine per walk; Gamepad.tsx owns one in "fly" mode while a
 *   controller is connected; walk/roads.ts and walk/collide.ts are the two movement rules.
 */
export type WalkInput = { forward: number; strafe: number; turn: number; tilt: number; zoom: number; fast: number };
export type EngineMode = "free" | "street" | "fly";
export type JunctionChoice = { heading: number; name: string | null; chosen: boolean };
export type Hud = {
  mode: EngineMode;
  lngLat: [number, number];
  bearing: number;
  /** Compass heading of travel along the street (street mode), else the bearing. */
  heading: number;
  speed: number;
  street: string | null;
  /** Metres to the junction the choices belong to (0 = standing on it). */
  junctionIn: number | null;
  choices: JunctionChoice[];
  /** True when the walker stopped because no branch matches the view. */
  waiting: boolean;
  deadEnd: boolean;
};
export type EngineOptions = {
  map: MapLibreMap;
  origin: [number, number];
  /** [west, south, east, north] the walker may not leave; null = no limit (fly). */
  bounds: [number, number, number, number] | null;
  mode: EngineMode;
  /** Each source ADDS its part to the input object it is given. */
  sources: ((into: WalkInput) => void)[];
  onHud?: (hud: Hud) => void;
  /** Called when a frame took longer than 25 ms (for the smoothness checks). */
  onSlowFrame?: (ms: number) => void;
};
export type Engine = {
  setMode(mode: EngineMode): void;
  setRoads(net: RoadNet | null): void;
  setCollider(collider: Collider | null): void;
  /** Street mode: turn toward a compass heading and take that branch at the next junction. */
  steer(heading: number): void;
  /** Ease the camera to this zoom and tilt (the descent into a walk); the right stick adjusts it afterwards. */
  aim(zoom: number, pitch: number, instant?: boolean): void;
  /** Zoom in (+) or out (-) by this many levels, eased, within the walk's range (wheel, pinch, the + and - buttons). */
  zoomBy(levels: number): void;
  hud(): Hud;
  /** Frame-time numbers since the engine started: for tests and the report. */
  stats(): { frames: number; worstMs: number; over25: number };
  dispose(): void;
};

export const WALK = {
  freeSpeed: 16, // metres a second: the pace Ved liked in "Walk freely"
  streetSpeed: 12,
  fastFactor: 1.8, // Shift, or a fully pressed trigger with the sprint button
  turnRate: 85, // degrees a second at full input
  tiltRate: 40,
  zoomRate: 1.2, // zoom levels a second
  accel: 0.11, // seconds: time constants of the speed follower
  brake: 0.15,
  turnEase: 0.07,
  cameraLag: 0.1, // street mode: seconds the camera trails the walker by, which rounds corners
  alignAfter: 0.9, // seconds without turning before the camera eases to the direction of travel
  alignRate: 2.2,
  takeBranchDot: 0.3, // a branch must be within about 72° of the view to be taken without asking
  flyPixels: 460, // fly mode: screen pixels a second at full trigger
  /* Dec 11 (brief 21): a walker may zoom out from the street to a view of the surrounding
     blocks (16) and back in. Before, 17.4 was the floor and every outside zoom was eased back. */
  walkZoomOut: 16,
  walkZoomIn: 19.6,
};
/** Syntax: a tuple. Logic: the zoom range of each engine mode. Connection: frame() and zoomBy(). */
const zoomRange = (mode: EngineMode): [number, number] => (mode === "fly" ? [11.5, 19.5] : [WALK.walkZoomOut, WALK.walkZoomIn]);

const wrap = (deg: number) => ((((deg + 180) % 360) + 360) % 360) - 180;
const typing = () => {
  const el = document.activeElement;
  return el instanceof HTMLElement && (el.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(el.tagName));
};

export function createEngine(options: EngineOptions): Engine {
  const { map, sources } = options;
  const frameOf = localFrame(options.origin);
  let mode = options.mode;
  let net: RoadNet | null = null;
  let collider: Collider | null = null;
  let stall = 0;
  const stallAt: [number, number] = [0, 0];
  let ghost = false;
  const start = map.getCenter();
  // Walker position (metres) and, in street mode, where on which street piece it is.
  let [x, y] = frameOf.toLocal(start.lng, start.lat);
  let camX = x, camY = y;
  let seg: Seg | null = null, u = 0, sign: 1 | -1 = 1;
  let bearing = map.getBearing();
  let vF = 0, vS = 0, vT = 0; // forward and sideways speed (m/s), turn rate (deg/s)
  let sinceTurn = 10;
  let pending: number | null = null; // a heading picked with steer()
  let aim: { zoom: number; pitch: number } | null = null; // where the camera's zoom and tilt are easing to
  let setBearing = bearing; // the bearing this engine last gave the map, to notice a mouse drag
  let setZoom = map.getZoom(); // the zoom this engine last gave the map, to notice a pinch or wheel it did not make
  let waiting = false, deadEnd = false;
  const input: WalkInput = { forward: 0, strafe: 0, turn: 0, tilt: 0, zoom: 0, fast: 0 };
  const slid: [number, number] = [0, 0];
  const stats = { frames: 0, worstMs: 0, over25: 0 };
  let last = performance.now(), hudAt = 0, raf = 0, disposed = false;
  let movedAt = 0, unsettled = false; // for the one plain "moveend" after the walker stops

  const hud: Hud = { mode, lngLat: [start.lng, start.lat], bearing, heading: bearing, speed: 0, street: null, junctionIn: null, choices: [], waiting: false, deadEnd: false };

  const snapToStreet = () => {
    if (!net) return (seg = null);
    const hit = net.snap(x, y, 400);
    if (!hit) return (seg = null);
    seg = hit.seg;
    u = hit.u;
    const rad = (bearing * Math.PI) / 180;
    sign = Math.sin(rad) * seg.hx + Math.cos(rad) * seg.hy >= 0 ? 1 : -1;
    x = seg.ax + seg.hx * u;
    y = seg.ay + seg.hy * u;
  };

  /** The branches at a point that do not lead straight back along (tx, ty). */
  const branches = (px: number, py: number, tx: number, ty: number): Out[] =>
    net ? net.outgoing(px, py).filter((o) => o.dx * tx + o.dy * ty > -0.9) : [];

  /** Moves `dist` metres along the street toward the unit direction (dx, dy). */
  const walkStreet = (dist: number, dx: number, dy: number) => {
    if (!seg || !net) return;
    waiting = false;
    deadEnd = false;
    // Which way along this piece: the way closer to where the visitor wants to go, with a margin
    // so a view at right angles to the street does not flip the walker back and forth.
    const along = dx * seg.hx + dy * seg.hy;
    if (sign * along < -0.2) sign = sign === 1 ? -1 : 1;
    for (let hop = 0; hop < 8 && dist > 0; hop++) {
      const room = sign === 1 ? seg.len - u : u;
      if (dist <= room) {
        u += sign * dist;
        break;
      }
      dist -= room;
      u = sign === 1 ? seg.len : 0;
      const px = seg.ax + seg.hx * u, py = seg.ay + seg.hy * u;
      const outs = branches(px, py, seg.hx * sign, seg.hy * sign);
      if (!outs.length) {
        deadEnd = true;
        vF = 0;
        break;
      }
      // The wanted direction at this corner: a steered heading wins over the view.
      let wx = dx, wy = dy;
      if (pending !== null) {
        wx = Math.sin((pending * Math.PI) / 180);
        wy = Math.cos((pending * Math.PI) / 180);
      }
      let best = outs[0], bestDot = -2;
      for (const o of outs) {
        const d = o.dx * wx + o.dy * wy;
        if (d > bestDot) {
          bestDot = d;
          best = o;
        }
      }
      // One way on = the same street bending: follow it. Several ways = a junction: take the one
      // the visitor is looking toward, or stop and let them choose.
      if (outs.length > 1 && bestDot < WALK.takeBranchDot) {
        waiting = true;
        vF = 0;
        break;
      }
      if (outs.length > 1) pending = null;
      seg = best.seg;
      u = best.u;
      sign = best.sign;
    }
    x = seg.ax + seg.hx * u;
    y = seg.ay + seg.hy * u;
  };

  /** Looks up to 45 m ahead for the next junction and lists its branches for the HUD. */
  const lookAhead = (dx: number, dy: number) => {
    hud.choices = [];
    hud.junctionIn = null;
    if (!seg || !net) return;
    let s = seg, at = u, dir: 1 | -1 = sign, gone = 0;
    for (let hop = 0; hop < 10 && gone <= 45; hop++) {
      gone += dir === 1 ? s.len - at : at;
      if (gone > 60) return; // too far to matter yet
      const px = dir === 1 ? s.bx : s.ax, py = dir === 1 ? s.by : s.ay;
      const outs = branches(px, py, s.hx * dir, s.hy * dir);
      if (outs.length === 0) {
        hud.junctionIn = gone;
        return; // a dead end: no choices, the HUD says so when the walker arrives
      }
      if (outs.length > 1) {
        let wx = dx, wy = dy;
        if (pending !== null) {
          wx = Math.sin((pending * Math.PI) / 180);
          wy = Math.cos((pending * Math.PI) / 180);
        }
        let bestDot = -2, bestI = -1;
        outs.forEach((o, i) => {
          const d = o.dx * wx + o.dy * wy;
          if (d > bestDot) {
            bestDot = d;
            bestI = i;
          }
        });
        hud.junctionIn = gone;
        hud.choices = outs.map((o, i) => ({
          heading: (Math.atan2(o.dx, o.dy) * 180) / Math.PI,
          name: o.seg.name,
          chosen: i === bestI && bestDot >= WALK.takeBranchDot,
        }));
        return;
      }
      s = outs[0].seg;
      at = outs[0].u;
      dir = outs[0].sign;
    }
  };

  const frame = (now: number) => {
    if (disposed) return;
    raf = requestAnimationFrame(frame);
    const elapsed = now - last;
    last = now;
    stats.frames++;
    if (stats.frames > 2) {
      if (elapsed > stats.worstMs) stats.worstMs = elapsed;
      if (elapsed > 25) {
        stats.over25++;
        options.onSlowFrame?.(elapsed);
      }
    }
    const dt = Math.min(0.05, elapsed / 1000);
    if (dt <= 0) return;

    input.forward = input.strafe = input.turn = input.tilt = input.zoom = input.fast = 0;
    if (!typing()) for (const source of sources) source(input);
    const clamp = (v: number) => Math.max(-1, Math.min(1, v));
    const forward = clamp(input.forward), strafe = mode === "street" ? 0 : clamp(input.strafe);
    // In street mode the sideways keys turn the view, since there is no sideways on a centre line.
    const turn = clamp(input.turn + (mode === "street" ? input.strafe : 0));

    let top: number;
    if (mode === "fly") {
      const mpp = (78271.5 * Math.cos((map.getCenter().lat * Math.PI) / 180)) / 2 ** map.getZoom();
      top = WALK.flyPixels * mpp;
    } else top = (mode === "street" ? WALK.streetSpeed : WALK.freeSpeed) * (1 + (WALK.fastFactor - 1) * Math.min(1, input.fast));
    const ease = (value: number, target: number, tau: number) => value + (target - value) * (1 - Math.exp(-dt / tau));
    vF = ease(vF, forward * top, Math.abs(forward) > 0.01 ? WALK.accel : WALK.brake);
    vS = ease(vS, strafe * top * 0.8, Math.abs(strafe) > 0.01 ? WALK.accel : WALK.brake);
    vT = ease(vT, turn * WALK.turnRate, WALK.turnEase);
    if (Math.abs(vF) < 0.02 && forward === 0) vF = 0;
    if (Math.abs(vS) < 0.02 && strafe === 0) vS = 0;
    if (Math.abs(vT) < 0.05 && turn === 0) vT = 0;

    let moved = false;
    /* Syntax: the map is the truth for what the visitor did with the mouse since the last frame.
       Logic: a drag on the map may turn the view (and, outside street mode, move it); the engine
       picks that up instead of overwriting it. A turn by mouse counts as turning. */
    const mapBearing = map.getBearing();
    if (Math.abs(wrap(mapBearing - setBearing)) > 0.01) sinceTurn = 0;
    bearing = mapBearing;
    /* Syntax: same idea as the bearing above, for the zoom. Logic (brief 21): a zoom the engine
       did not make (a touch pinch, MapLibre's own wheel zoom) becomes the new aim, so the engine
       never eases it back. Connection: Walk.tsx sends the wheel and the + and - buttons through
       zoomBy(), which moves the aim directly. */
    const mapZoom = map.getZoom();
    if (aim && Math.abs(mapZoom - setZoom) > 0.001) {
      const [lo, hi] = zoomRange(mode);
      aim.zoom = Math.max(lo, Math.min(hi, mapZoom));
    }
    if (mode !== "street") {
      const c = map.getCenter();
      [x, y] = frameOf.toLocal(c.lng, c.lat);
    }
    if (vT !== 0) {
      bearing += vT * dt;
      sinceTurn = 0;
      if (Math.abs(turn) > 0.2) pending = null; // turning by hand cancels a steered choice
      moved = true;
    } else sinceTurn += dt;
    const rad = (bearing * Math.PI) / 180;
    const vx = Math.sin(rad), vy = Math.cos(rad);

    if (mode === "street") {
      if (!seg) snapToStreet();
      if (seg && vF !== 0) {
        const back = vF < 0 ? -1 : 1;
        walkStreet(Math.abs(vF) * dt, vx * back, vy * back);
        moved = true;
      }
      // The camera trails the walker a little: this rounds corners and hides the metre between two streets' lines.
      const k = 1 - Math.exp(-dt / WALK.cameraLag);
      if (Math.abs(x - camX) + Math.abs(y - camY) > 0.005) {
        camX += (x - camX) * k;
        camY += (y - camY) * k;
        moved = true;
      }
      // Ease the view toward the direction of travel (or a steered heading) when the visitor is not turning.
      if (seg) {
        const travel = (Math.atan2(seg.hx * sign, seg.hy * sign) * 180) / Math.PI;
        hud.heading = travel;
        let target: number | null = null;
        if (pending !== null) target = pending;
        else if (sinceTurn > WALK.alignAfter && Math.abs(vF) > 0.6) target = vF > 0 ? travel : travel + 180;
        if (target !== null) {
          const off = wrap(target - bearing);
          if (Math.abs(off) > 0.05) {
            bearing += off * (1 - Math.exp(-dt * (pending !== null ? WALK.alignRate * 2 : WALK.alignRate)));
            moved = true;
          }
        }
      }
    } else {
      if (vF !== 0 || vS !== 0) {
        let nx = x + (vx * vF + vy * vS) * dt, ny = y + (vy * vF - vx * vS) * dt;
        if (mode === "free" && collider) {
          collider.resolve(x, y, nx, ny, slid);
          /* Syntax: the step is turned by 40, then 80 degrees to each side and tried again.
             Logic: walking straight at a wall, or into an inside corner, left the walker
             standing still with the key held, which reads as "broken" (found by
             tests/map-walk-pad.spec.ts at 58 Queensberry St). The first turned step that is free
             is taken, so the walker slips round the corner the way the visitor was heading. */
          // "Held" = less than a fifth of the wanted step was made (a wall met head-on slides almost nothing).
          const want = Math.hypot(nx - x, ny - y);
          const held = () => Math.hypot(slid[0] - x, slid[1] - y) < want * 0.2;
          if (held()) {
            const dx = nx - x, dy = ny - y;
            for (const turn of [0.7, -0.7, 1.4, -1.4]) {
              const c = Math.cos(turn), sn = Math.sin(turn);
              collider.resolve(x, y, x + dx * c - dy * sn, y + dx * sn + dy * c, slid);
              if (!held()) break;
            }
          }
          /* Never trapped. Syntax: `stallAt` is where the walker last made real progress and
             `stall` the seconds pushed since without getting 1.5 m from it. Logic: a sliver
             between two footprints, a courtyard with no way out or a tight inside corner can
             hold the walker even with the turned steps above. After 0.6 s of pushing without
             progress the walls are ignored (`ghost`) until the walker stands on open ground
             again: the same rule as a walk that starts inside a building. */
          if (Math.hypot(slid[0] - stallAt[0], slid[1] - stallAt[1]) > 1.5) {
            stallAt[0] = slid[0];
            stallAt[1] = slid[1];
            stall = 0;
          } else stall += dt;
          if (stall > 0.6) ghost = true;
          if (ghost) {
            slid[0] = nx;
            slid[1] = ny;
            if (collider.open(nx, ny, 1.5)) {
              ghost = false;
              stall = 0;
            }
          }
          nx = slid[0];
          ny = slid[1];
        }
        x = nx;
        y = ny;
        moved = true;
      }
      camX = x;
      camY = y;
      hud.heading = bearing;
    }

    let [lng, lat] = frameOf.toLngLat(camX, camY);
    if (options.bounds) {
      const [w, s, e, n] = options.bounds;
      const cl = Math.min(e, Math.max(w, lng)), ct = Math.min(n, Math.max(s, lat));
      if (cl !== lng || ct !== lat) {
        // At the area's edge: put the walker back inside too, so it does not run on unseen.
        [x, y] = frameOf.toLocal(cl, ct);
        camX = x;
        camY = y;
        lng = cl;
        lat = ct;
        if (mode === "street") seg = null;
      }
    }
    const camera: { center: [number, number]; bearing: number; pitch?: number; zoom?: number } = { center: [lng, lat], bearing };
    const [zLo, zHi] = zoomRange(mode);
    const pLo = mode === "fly" ? 0 : 35;
    if (aim) {
      // The descent into a walk, and stick adjustments afterwards, ease toward `aim`.
      if (input.tilt !== 0) aim.pitch = Math.max(pLo, Math.min(map.getMaxPitch(), aim.pitch - clamp(input.tilt) * WALK.tiltRate * dt));
      if (input.zoom !== 0) aim.zoom = Math.max(zLo, Math.min(zHi, aim.zoom + clamp(input.zoom) * WALK.zoomRate * dt));
      const z = map.getZoom(), p = map.getPitch(), k = 1 - Math.exp(-dt / 0.22);
      if (Math.abs(aim.zoom - z) > 0.002 || Math.abs(aim.pitch - p) > 0.02) {
        camera.zoom = z + (aim.zoom - z) * k;
        camera.pitch = p + (aim.pitch - p) * k;
        moved = true;
      }
    } else {
      if (input.tilt !== 0) {
        camera.pitch = Math.max(pLo, Math.min(map.getMaxPitch(), map.getPitch() - clamp(input.tilt) * WALK.tiltRate * dt));
        moved = true;
      }
      if (input.zoom !== 0) {
        camera.zoom = Math.max(zLo, Math.min(zHi, map.getZoom() + clamp(input.zoom) * WALK.zoomRate * dt));
        moved = true;
      }
    }
    if (moved) {
      // Marked as a walk move (actions.ts): the map's "camera stopped" work waits until the walker stops.
      map.jumpTo(camera, WALK_MOVE);
      setBearing = map.getBearing();
      setZoom = map.getZoom();
      movedAt = now;
      unsettled = true;
    } else if (unsettled && now - movedAt > 160) {
      unsettled = false;
      map.fire("moveend");
    }

    if (options.onHud && now - hudAt > 200) {
      hudAt = now;
      hud.mode = mode;
      hud.lngLat = frameOf.toLngLat(x, y);
      hud.bearing = bearing;
      hud.speed = Math.hypot(vF, vS);
      hud.waiting = waiting;
      hud.deadEnd = deadEnd;
      if (mode === "street") {
        hud.street = seg?.name ?? null;
        const back = vF < 0 ? -1 : 1;
        lookAhead(vx * back, vy * back);
      } else {
        hud.street = null;
        hud.choices = [];
        hud.junctionIn = null;
      }
      options.onHud(hud);
    }
  };
  raf = requestAnimationFrame(frame);

  return {
    setMode(next) {
      if (next === mode) return;
      mode = next;
      pending = null;
      waiting = deadEnd = false;
      // Take the position the camera has now, so switching rule never jumps.
      const c = map.getCenter();
      [x, y] = frameOf.toLocal(c.lng, c.lat);
      camX = x;
      camY = y;
      bearing = map.getBearing();
      seg = null;
      if (mode === "street") snapToStreet();
    },
    setRoads(next) {
      net = next;
      if (mode === "street") snapToStreet();
    },
    setCollider(next) {
      collider = next;
    },
    steer(heading) {
      pending = heading;
      waiting = false;
    },
    aim(zoom, pitch, instant) {
      aim = { zoom, pitch };
      if (instant) map.jumpTo({ zoom, pitch });
      setZoom = map.getZoom();
    },
    /**
     * @summary Zoom the walk's view in or out, smoothly, without leaving the walk.
     * Syntax: `??=` assigns only when `aim` is still null; Math.max/min clamp to the range.
     * Logic: moves the target the frame loop already eases toward (about 0.2 s), so the wheel,
     *   a trackpad pinch, the + and - buttons and the controller all share one smooth zoom, and
     *   nothing snaps back. W A S D, the turn keys, the heads-up card and Enter do not depend on
     *   the zoom, so they keep working anywhere in the range.
     * Connection: Walk.tsx (wheel listener and the "zoom" action from CityMap's buttons).
     */
    zoomBy(levels) {
      const [lo, hi] = zoomRange(mode);
      aim ??= { zoom: map.getZoom(), pitch: map.getPitch() };
      aim.zoom = Math.max(lo, Math.min(hi, aim.zoom + levels));
    },
    hud: () => hud,
    stats: () => ({ ...stats }),
    dispose() {
      disposed = true;
      cancelAnimationFrame(raf);
      if (unsettled) map.fire("moveend");
    },
  };
}
