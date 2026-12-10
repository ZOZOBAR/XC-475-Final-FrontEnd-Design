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
    if (this.map?.getLayer(this.id)) this.map.moveLayer(this.id);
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
