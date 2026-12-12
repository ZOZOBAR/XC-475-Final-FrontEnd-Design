import * as THREE from "three";
import * as maplibregl from "maplibre-gl";
import { sunPosition } from "../sunPosition";
import { allLayers } from "./layers";
import { CITY_ID } from "../cityArea";
import { cityBuildingStats } from "./layers/cityBuildings";
import type { FrameState, Host, HostOptions, LayerContext, LookState, NextLayer, WorldState } from "./types";

/**
 * @summary The one three.js renderer and scene of the map, drawn inside MapLibre's own WebGL
 *   context (brief 16 T0). This file and everything under three/ is a lazy chunk: it is fetched
 *   only when the map is on screen and the tier is "full".
 * Syntax: `new THREE.WebGLRenderer({ canvas, context })` reuses MapLibre's context instead of
 *   opening a second one; `autoClear = false` keeps the map already drawn this frame. The camera
 *   has no position: its projection matrix is set every frame to MapLibre's matrix times a fixed
 *   "model" matrix that places the scene (metres, +Y up) at the area centre on the mercator plane.
 * Logic:
 *   - One scene, many layers (three/layers). Each gets its own group and is wrapped in try/catch:
 *     an exception in a layer's attach, update or world handler switches off THAT layer for the
 *     visit and nothing else. An error in the shared draw itself is thrown to sceneLayer.ts,
 *     which drops the whole host (lite tier).
 *   - Two passes per frame from the same scene: "ground" (three.js layer 1, under the roads, used
 *     by water) and "main" (layer 0, sharing depth with the extruded buildings).
 *   - `renderer.resetState()` before each pass: MapLibre changed GL state since our last draw.
 *     MapLibre marks its own state dirty after a custom layer, so its drawing is not corrupted.
 *   - The viewport is set from the canvas every frame, so the Ask NestQ sidebar resizing the
 *     map needs no special handling.
 *   - `render` returns true only while some layer is animating; then MapLibre is asked for
 *     another frame. A still scene costs nothing.
 *   - The sun: one directional light and one hemisphere light shared by all layers, aimed from
 *     Boston's real sun position, refreshed once a minute. The shadow map redraws only on request.
 * Connection: MapNext.tsx calls createHost(); sceneLayer.ts calls render(); nextConfig.ts and
 *   the ?layers= override decide which layers attach; tiers.ts decides which get switched off.
 */
export async function createHost(options: HostOptions): Promise<Host> {
  const { map, area, flags, reduceMotion, log } = options;
  const canvas = map.getCanvas();
  const gl = canvas.getContext("webgl2");
  if (!gl) throw new Error("no WebGL2 context");
  const renderer = new THREE.WebGLRenderer({ canvas, context: gl, antialias: true });
  renderer.autoClear = false;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.shadowMap.autoUpdate = false;
  let shaderBroken: string | null = null;
  renderer.debug.onShaderError = (_gl, _program, vertex, fragment) => {
    shaderBroken = (gl.getShaderInfoLog(vertex) || gl.getShaderInfoLog(fragment) || "shader error").slice(0, 200);
  };

  const scene = new THREE.Scene();
  const camera = new THREE.Camera();
  // Scene placement: mercator origin at the area centre, one scene unit = one metre.
  const origin = maplibregl.MercatorCoordinate.fromLngLat(area.center, 0);
  const metre = origin.meterInMercatorCoordinateUnits();
  const model = new THREE.Matrix4()
    .makeTranslation(origin.x, origin.y, origin.z)
    .scale(new THREE.Vector3(metre, -metre, metre))
    .multiply(new THREE.Matrix4().makeRotationX(Math.PI / 2));
  const toScene = (lng: number, lat: number, altitude = 0, into = new THREE.Vector3()) => {
    const m = maplibregl.MercatorCoordinate.fromLngLat([lng, lat], 0);
    return into.set((m.x - origin.x) / metre, altitude, (m.y - origin.y) / metre);
  };

  // Shared lights. Both are visible to both passes (three.js only lights what the camera's layers see).
  const ambient = new THREE.HemisphereLight(0xfff4e6, 0x8a7a6c, 1.15);
  const light = new THREE.DirectionalLight(0xfff1dc, 2.2);
  light.castShadow = true;
  light.shadow.mapSize.set(4096, 4096);
  light.shadow.bias = -0.0004;
  light.shadow.normalBias = 0.6;
  const [w, s, e, n] = area.bounds;
  const sw = toScene(w, s),
    ne = toScene(e, n);
  const half = Math.max(ne.x - sw.x, sw.z - ne.z) / 2 + 60;
  Object.assign(light.shadow.camera, { left: -half, right: half, top: half, bottom: -half, near: 10, far: 6000 });
  ambient.layers.enableAll();
  light.layers.enableAll();
  scene.add(ambient, light, light.target);
  const sun = { direction: new THREE.Vector3(0.4, 0.8, 0.3).normalize(), up: true, light, ambient };
  let shadowsDirty = true;
  /* Syntax: a point in scene metres and a half-width. Logic (brief 21): for one area the sun's
     shadow box covers the whole area from its centre. For the whole city (cityArea.ts) that box
     would be 9 km wide and every shadow a blur, so the box follows the camera instead: centred on
     the point the camera looks at, sized from the zoom (a power of two, so it changes in steps),
     moved when the camera has gone a quarter of the box away, at most five times a second.
     Connection: followShadow() in render(); aimSun() aims at `shadowAt`. */
  const follow = area.id === CITY_ID;
  const shadowAt = new THREE.Vector3();
  let shadowHalf = half, shadowMovedAt = 0;
  /* Syntax: `phase` is the hour the map is showing (real, or the visitor's Day / Dusk / Night choice).
     Logic: when the real sun agrees with that hour, the light uses the real sun, to the minute.
     When the visitor has chosen an hour the real sky does not have (Day after sunset, say), the
     sun is placed for THAT hour on today's date: 10:30 for day, low in the south-west for dusk.
     At night there is no sun; the light keeps a low angle for shading only and casts nothing. */
  let phase: WorldState["phase"] = "day";
  const aimSun = () => {
    const now = new Date();
    let p = sunPosition(now, area.center[1], area.center[0]);
    const realDay = p.altitude > 0.14, realDusk = p.altitude > -0.07 && !realDay;
    if (phase === "day" && !realDay) {
      // 15:30 UTC is 10:30 in Boston in winter and 11:30 in summer: mid-morning either way.
      const morning = new Date(now);
      morning.setUTCHours(15, 30, 0, 0);
      p = sunPosition(morning, area.center[1], area.center[0]);
    } else if (phase === "dusk" && !realDusk) p = { azimuth: (238 * Math.PI) / 180, altitude: 0.12 };
    sun.up = phase !== "night" && p.altitude > 0.035;
    const altitude = Math.max(p.altitude, phase === "night" ? 0.5 : 0.1);
    sun.direction.set(Math.sin(p.azimuth) * Math.cos(altitude), Math.sin(altitude), -Math.cos(p.azimuth) * Math.cos(altitude)).normalize();
    // Dimmer, warmer light late in the day; a cool low light at night.
    light.intensity = phase === "night" ? 0.5 : phase === "dusk" ? 1.5 : 2.2;
    light.color.set(phase === "night" ? 0xaab4d8 : phase === "dusk" ? 0xffc9a0 : 0xfff1dc);
    ambient.intensity = phase === "night" ? 0.55 : phase === "dusk" ? 0.9 : 1.15;
    light.position.copy(sun.direction).multiplyScalar(2500).add(shadowAt);
    light.target.position.copy(shadowAt);
    light.target.updateMatrixWorld();
    light.shadow.camera.updateProjectionMatrix();
    shadowsDirty = true;
  };
  aimSun();
  const sunTimer = window.setInterval(() => {
    aimSun();
    map.triggerRepaint();
  }, 60000);

  type Live = { layer: NextLayer; root: THREE.Group; frames: number };
  const live = new Map<string, Live>();
  const failed = new Set<string>();
  let world: WorldState | null = null;
  let disposed = false;

  const disposeGroup = (root: THREE.Object3D) => {
    root.traverse((object) => {
      const mesh = object as THREE.Mesh;
      mesh.geometry?.dispose?.();
      const materials = Array.isArray(mesh.material) ? mesh.material : mesh.material ? [mesh.material] : [];
      for (const material of materials) {
        for (const value of Object.values(material)) if (value instanceof THREE.Texture) value.dispose();
        const uniforms = (material as THREE.ShaderMaterial).uniforms;
        if (uniforms) for (const u of Object.values(uniforms)) if (u?.value instanceof THREE.Texture) u.value.dispose();
        material.dispose();
      }
    });
    root.removeFromParent();
  };
  const drop = (id: string, why: string) => {
    const entry = live.get(id);
    if (!entry) return;
    live.delete(id);
    try {
      entry.layer.detach();
    } catch {
      /* a broken layer may also fail to clean up; its group is still disposed below */
    }
    disposeGroup(entry.root);
    shadowsDirty = true;
    log("layer “" + id + "” off: " + why);
    if (!disposed) options.onLayersChange?.([...live.keys()]);
    map.triggerRepaint();
  };
  const guard = (id: string, what: string, run: () => void) => {
    try {
      run();
    } catch (error) {
      failed.add(id);
      drop(id, what + " failed (" + String(error) + ")");
    }
  };
  const contextFor = (root: THREE.Group): LayerContext => ({
    THREE,
    root,
    map,
    area,
    flags,
    reduceMotion,
    toScene,
    sun,
    repaint: () => map.triggerRepaint(),
    shadowsDirty: () => {
      shadowsDirty = true;
    },
    log,
  });
  for (const layer of allLayers) {
    if (!flags.layers[layer.id] || !layer.enabledFor(area, flags)) continue;
    const root = new THREE.Group();
    root.name = layer.id;
    scene.add(root);
    try {
      await layer.attach(contextFor(root));
      live.set(layer.id, { layer, root, frames: 0 });
    } catch (error) {
      failed.add(layer.id);
      disposeGroup(root);
      log("layer “" + layer.id + "” off: setup failed (" + String(error) + ")");
    }
  }
  log("3D layers on:", [...live.keys()].join(", ") || "none");

  const matrix = new THREE.Matrix4();
  const inverse = new THREE.Matrix4();
  const frame: FrameState = { time: 0, dt: 0, zoom: 0, pitch: 0, bearing: 0, camera: new THREE.Vector3(), target: new THREE.Vector3() };
  const started = performance.now();
  let lastTime = started;
  const eye = new THREE.Vector4();
  const followShadow = (now: number) => {
    const mpp = (78271.517 * Math.cos((area.center[1] * Math.PI) / 180)) / Math.pow(2, frame.zoom);
    const wanted = Math.pow(2, Math.round(Math.log2(Math.min(4096, Math.max(256, mpp * 1100)))));
    const away = Math.hypot(frame.target.x - shadowAt.x, frame.target.z - shadowAt.z);
    if ((wanted === shadowHalf && away < shadowHalf * 0.25) || now - shadowMovedAt < 200) return;
    shadowMovedAt = now;
    shadowHalf = wanted;
    shadowAt.set(frame.target.x, 0, frame.target.z);
    Object.assign(light.shadow.camera, { left: -wanted - 60, right: wanted + 60, top: wanted + 60, bottom: -wanted - 60 });
    light.position.copy(sun.direction).multiplyScalar(2500).add(shadowAt);
    light.target.position.copy(shadowAt);
    light.target.updateMatrixWorld();
    light.shadow.camera.updateProjectionMatrix();
    shadowsDirty = true;
  };

  return {
    render(mapMatrix, slot) {
      if (disposed) return false;
      if (shaderBroken) throw new Error(shaderBroken);
      matrix.fromArray(mapMatrix as number[]).multiply(model);
      camera.projectionMatrix.copy(matrix);
      inverse.copy(matrix).invert();
      camera.projectionMatrixInverse.copy(inverse);
      let animating = false;
      if (slot === "ground") {
        // The frame's clock and camera facts are worked out once, in the first pass.
        const now = performance.now();
        frame.dt = Math.min(0.1, (now - lastTime) / 1000);
        frame.time = (now - started) / 1000;
        lastTime = now;
        frame.zoom = map.getZoom();
        frame.pitch = map.getPitch();
        frame.bearing = map.getBearing();
        // The camera centre is the point the matrix sends to "infinitely near": M⁻¹ · (0, 0, 1, 0) up to scale.
        eye.set(0, 0, 1, 0).applyMatrix4(inverse);
        if (Math.abs(eye.w) > 1e-12) frame.camera.set(eye.x / eye.w, eye.y / eye.w, eye.z / eye.w);
        const c = map.getCenter();
        toScene(c.lng, c.lat, 0, frame.target);
        if (follow) followShadow(now);
        for (const [id, entry] of [...live]) {
          guard(id, "drawing", () => {
            entry.frames++;
            if (flags.fail === id && entry.frames > 90) throw new Error("forced failure (?fail=" + id + ")");
            if (entry.layer.update(frame)) animating = true;
          });
        }
      }
      // Far from the area (the citywide view panned away) nothing of the scene is in sight: draw nothing.
      if (canvas.width === 0 || canvas.height === 0 || frame.target.length() > 9000) return false;
      renderer.resetState();
      renderer.setViewport(0, 0, canvas.width, canvas.height);
      camera.layers.set(slot === "ground" ? 1 : 0);
      if (slot === "main" && shadowsDirty && live.has("shadows")) {
        renderer.shadowMap.needsUpdate = true;
        shadowsDirty = false;
      }
      renderer.render(scene, camera);
      renderer.resetState();
      return animating;
    },
    layers: () => [...live.values()].map((entry) => ({ id: entry.layer.id, cost: entry.layer.cost })),
    // Brief 21: numbers for the report and Ved's console (window.__nestqMap.host().stats()).
    stats: () => (follow ? { ...cityBuildingStats(), shadowHalfMetres: shadowHalf } : {}),
    active: () => [...live.keys()],
    disable(id) {
      drop(id, "switched off to keep the map smooth");
    },
    setWorld(next) {
      world = next;
      if (next.phase !== phase) {
        phase = next.phase;
        aimSun();
      }
      for (const [id, entry] of [...live]) if (entry.layer.world) guard(id, "an update", () => entry.layer.world!(next));
      shadowsDirty = true;
    },
    /* Syntax: like setWorld, for the small state that changes with every pointer move.
       Logic: only layers that draw buildings listen; the shadow map is not redrawn for a hover. */
    setLook(next: LookState) {
      for (const [id, entry] of [...live]) if (entry.layer.look) guard(id, "a colour update", () => entry.layer.look!(next));
      map.triggerRepaint();
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      window.clearInterval(sunTimer);
      for (const id of [...live.keys()]) drop(id, "the 3D scene closed");
      void world;
      // The context belongs to MapLibre: free three.js's own GPU objects but never the context.
      renderer.renderLists.dispose();
      renderer.shadowMap.enabled = false;
      light.shadow.map?.dispose();
      try {
        renderer.resetState();
      } catch {
        /* context already lost */
      }
      map.triggerRepaint();
    },
  };
}
