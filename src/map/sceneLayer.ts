import * as maplibregl from "maplibre-gl";
import type { CustomLayerInterface, CustomRenderMethodInput, Map as MapLibreMap } from "maplibre-gl";

/**
 * @summary The one MapLibre custom layer of the map upgrade. It does two jobs:
 *   1. every frame it keeps the camera matrix, so HTML (the roof card) can be pinned to a point
 *      at a HEIGHT above the ground, which `map.project()` cannot do;
 *   2. when the three.js host has loaded (full tier only) it lets the host draw into the map's
 *      own WebGL context in the same frame.
 * Syntax: an object with `type: "custom"` and a `render(gl, args)` method is MapLibre's custom
 *   layer interface. In MapLibre 6 the matrix is `args.defaultProjectionData.mainMatrix`: it
 *   turns mercator world coordinates (0 to 1 across the planet, z in the same unit) into clip
 *   space. `renderingMode: "3d"` shares the depth buffer with the extruded buildings.
 * Logic: no three.js is imported here, so the lite tier never downloads it. `project()` does the
 *   matrix multiply by hand: mercator point -> clip space -> CSS pixels. A second, tiny "ground"
 *   layer sits under the roads so the host can draw water below them; both call the same host.
 *   If the host throws while drawing, it is dropped and the map carries on (lite picture).
 * Connection: MapNext.tsx adds and removes it; three/host.ts is the `SceneHost`; RoofCard.tsx and
 *   RoofTag use `onFrame` + `project` to follow the roof without React state per frame.
 */
export type SceneHost = {
  /** Draws one pass. `slot` is "ground" (under the roads) or "main" (with the buildings). */
  render(matrix: ArrayLike<number>, slot: "ground" | "main"): boolean;
  dispose(): void;
};
export type ScreenPoint = { x: number; y: number; visible: boolean };

export class SceneLayer {
  readonly id = "nx-scene";
  readonly groundId = "nx-ground";
  private map: MapLibreMap | null = null;
  private matrix: Float64Array | null = null;
  private frameListeners = new Set<() => void>();
  private host: SceneHost | null = null;
  private onHostError: (error: unknown) => void = () => {};
  /** Syntax: setters instead of public fields, so React code never assigns to this object directly. */
  setHost(host: SceneHost | null) {
    this.host = host;
    this.map?.triggerRepaint();
  }
  /** Removes and disposes the host, if any; safe to call twice. */
  dropHost() {
    const old = this.host;
    this.host = null;
    try {
      old?.dispose();
    } catch {
      /* already broken */
    }
  }
  /** Called when the host throws while drawing; MapNext drops to the lite tier. */
  setErrorHandler(handler: (error: unknown) => void) {
    this.onHostError = handler;
  }

  private draw(args: CustomRenderMethodInput, slot: "ground" | "main") {
    const m = args.defaultProjectionData.mainMatrix as ArrayLike<number>;
    if (slot === "main") {
      if (!this.matrix) this.matrix = new Float64Array(16);
      for (let i = 0; i < 16; i++) this.matrix[i] = m[i];
    }
    if (this.host) {
      try {
        if (this.host.render(m, slot)) this.map?.triggerRepaint();
      } catch (error) {
        const failed = this.host;
        this.host = null;
        try {
          failed.dispose();
        } catch {
          /* already broken */
        }
        this.onHostError(error);
      }
    }
    if (slot === "main") for (const listener of this.frameListeners) listener();
  }

  attach(map: MapLibreMap) {
    this.map = map;
    const main: CustomLayerInterface = { id: this.id, type: "custom", renderingMode: "3d", render: (_gl, args) => this.draw(args, "main") };
    const ground: CustomLayerInterface = { id: this.groundId, type: "custom", renderingMode: "2d", render: (_gl, args) => this.draw(args, "ground") };
    if (!map.getLayer(this.groundId)) map.addLayer(ground, map.getLayer("road-casing") ? "road-casing" : undefined);
    if (!map.getLayer(this.id)) map.addLayer(main);
    map.triggerRepaint();
  }
  detach() {
    const map = this.map;
    this.host?.dispose();
    this.host = null;
    this.frameListeners.clear();
    this.map = null;
    try {
      if (map?.getLayer(this.id)) map.removeLayer(this.id);
      if (map?.getLayer(this.groundId)) map.removeLayer(this.groundId);
    } catch {
      /* the map was already removed */
    }
  }
  /** Keeps the scene on top of layers CityMap adds later (the blocks arrive after the first load). */
  raise() {
    /* Syntax: `moveLayer(id, beforeId)` puts the layer just under `beforeId`. Logic (brief 21):
       the zoomed-out area names ("nx-area-tint-name", areaTints.ts, shown below zoom 13.4 only)
       stay above the scene; with every area's buildings drawn in 3D they were hidden under them.
       Connection: everything else stays under the scene, as before. */
    const names = this.map?.getLayer("nx-area-tint-name") ? "nx-area-tint-name" : undefined;
    if (this.map?.getLayer(this.id)) this.map.moveLayer(this.id, names);
  }
  onFrame(listener: () => void): () => void {
    this.frameListeners.add(listener);
    this.map?.triggerRepaint();
    return () => this.frameListeners.delete(listener);
  }
  /**
   * Syntax: a 4×4 column-major matrix times [x, y, z, 1]; divide by w; map -1..1 to pixels.
   * Logic: where a point `altitude` metres above [lng, lat] is on screen, in CSS pixels of the
   *   map container. `visible` is false behind the camera. Connection: roof card anchoring.
   */
  /**
   * @summary The line of sight through a screen point, in mercator units (near end, far end).
   * Syntax: the stored matrix takes mercator to clip space; its inverse takes the pointer's two
   *   clip-space ends (z = -1 near, z = 1 far) back. The inverse is worked out here by cofactors.
   * Logic: used to find the building under the pointer when three.js draws the buildings.
   * Connection: pick.ts; MapNext.tsx.
   */
  ray(x: number, y: number): { from: [number, number, number]; to: [number, number, number] } | null {
    const map = this.map,
      m = this.matrix;
    if (!map || !m) return null;
    const inv = invert4(m);
    if (!inv) return null;
    const canvas = map.getCanvas();
    const cx = (x / canvas.clientWidth) * 2 - 1,
      cy = 1 - (y / canvas.clientHeight) * 2;
    const un = (z: number): [number, number, number] => {
      const w = inv[3] * cx + inv[7] * cy + inv[11] * z + inv[15];
      return [(inv[0] * cx + inv[4] * cy + inv[8] * z + inv[12]) / w, (inv[1] * cx + inv[5] * cy + inv[9] * z + inv[13]) / w, (inv[2] * cx + inv[6] * cy + inv[10] * z + inv[14]) / w];
    };
    return { from: un(-1), to: un(1) };
  }
  project(lng: number, lat: number, altitude: number): ScreenPoint | null {
    const map = this.map,
      m = this.matrix;
    if (!map || !m) return null;
    const p = maplibregl.MercatorCoordinate.fromLngLat([lng, lat], altitude);
    const x = m[0] * p.x + m[4] * p.y + m[8] * p.z + m[12];
    const y = m[1] * p.x + m[5] * p.y + m[9] * p.z + m[13];
    const w = m[3] * p.x + m[7] * p.y + m[11] * p.z + m[15];
    if (w <= 0) return { x: 0, y: 0, visible: false };
    const canvas = map.getCanvas();
    return { x: ((x / w + 1) / 2) * canvas.clientWidth, y: ((1 - y / w) / 2) * canvas.clientHeight, visible: true };
  }
}

/** Syntax: the inverse of a column-major 4 by 4 matrix by cofactors, or null when it has none. Connection: SceneLayer.ray(). */
function invert4(m: ArrayLike<number>): Float64Array | null {
  const a00 = m[0], a01 = m[1], a02 = m[2], a03 = m[3], a10 = m[4], a11 = m[5], a12 = m[6], a13 = m[7];
  const a20 = m[8], a21 = m[9], a22 = m[10], a23 = m[11], a30 = m[12], a31 = m[13], a32 = m[14], a33 = m[15];
  const b00 = a00 * a11 - a01 * a10, b01 = a00 * a12 - a02 * a10, b02 = a00 * a13 - a03 * a10, b03 = a01 * a12 - a02 * a11;
  const b04 = a01 * a13 - a03 * a11, b05 = a02 * a13 - a03 * a12, b06 = a20 * a31 - a21 * a30, b07 = a20 * a32 - a22 * a30;
  const b08 = a20 * a33 - a23 * a30, b09 = a21 * a32 - a22 * a31, b10 = a21 * a33 - a23 * a31, b11 = a22 * a33 - a23 * a32;
  const det = b00 * b11 - b01 * b10 + b02 * b09 + b03 * b08 - b04 * b07 + b05 * b06;
  if (!det) return null;
  const d = 1 / det;
  return new Float64Array([
    (a11 * b11 - a12 * b10 + a13 * b09) * d, (a02 * b10 - a01 * b11 - a03 * b09) * d, (a31 * b05 - a32 * b04 + a33 * b03) * d, (a22 * b04 - a21 * b05 - a23 * b03) * d,
    (a12 * b08 - a10 * b11 - a13 * b07) * d, (a00 * b11 - a02 * b08 + a03 * b07) * d, (a32 * b02 - a30 * b05 - a33 * b01) * d, (a20 * b05 - a22 * b02 + a23 * b01) * d,
    (a10 * b10 - a11 * b08 + a13 * b06) * d, (a01 * b08 - a00 * b10 - a03 * b06) * d, (a30 * b04 - a31 * b02 + a33 * b00) * d, (a21 * b02 - a20 * b04 - a23 * b00) * d,
    (a11 * b07 - a10 * b09 - a12 * b06) * d, (a00 * b09 - a01 * b07 + a02 * b06) * d, (a31 * b01 - a30 * b03 - a32 * b00) * d, (a20 * b03 - a21 * b01 + a22 * b00) * d,
  ]);
}
