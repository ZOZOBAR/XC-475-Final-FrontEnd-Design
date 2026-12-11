import type * as THREE from "three";
import type { Map as MapLibreMap } from "maplibre-gl";
import type { Vehicle } from "../../live/mbta";
import type { DayPhase } from "../../live/sun";
import type { AreaConfig, LayerId } from "../nextConfig";
import type { NextFlags } from "../nextFlags";
import type { SceneHost } from "../sceneLayer";

/**
 * @summary The shapes every three.js layer of the map shares. Types only: importing this file
 *   never loads three.js (`import type` is erased at build time).
 * Syntax: `NextLayer` is the one interface a layer implements; `LayerContext` is what the host
 *   hands it on attach; `FrameState` arrives every frame; `WorldState` arrives when the city
 *   changes (hour, weather, trains, focused building).
 * Logic: one renderer, one scene, many layers. A layer adds its objects to `ctx.root` (its own
 *   group, removed and disposed for it on detach), declares a `cost` (1 cheap to 5 expensive) the
 *   watchdog uses to pick what to switch off first, and says whether it is still animating by
 *   returning true from `update`, so the map repaints only while something moves.
 *   Scene space: metres, origin at the area centre, +X east, +Y up, +Z south.
 * Connection: three/host.ts drives the layers; three/layers/*.ts implement them; nextConfig.ts
 *   switches each one on or off by its `id`.
 */
export type WorldState = {
  phase: DayPhase;
  /** Boston's real weather preset from src/live/weather.ts ("clear", "rain", "snow", "fog", "cloudy" ...). */
  weather: string;
  windy: boolean;
  vehicles: Vehicle[];
  footprints: GeoJSON.Feature[];
  focus: { anchor: [number, number]; height: number; footprintId: string } | null;
  walking: boolean;
  /** footprint id → the City's building type, for the game look's choice of roof and ground floor. */
  types: Map<string, string>;
  /** Brief 21, whole-city scene: the areas whose building types are in `types` (their data has loaded). */
  typedAreas?: string[];
};
/** What the pointer and "Colour by" are doing to the buildings; pushed often, so it is kept apart from WorldState.
 *  `tintArea` (brief 21): the area the "Colour by" colours belong to; the other areas keep their own walls. */
export type LookState = { hover: string | null; tint: Map<string, string> | null; noData: string; tintArea?: string | null };
export type FrameState = {
  /** Seconds since the host started, and since the previous frame (capped). */
  time: number;
  dt: number;
  zoom: number;
  pitch: number;
  bearing: number;
  /** Camera position and the point the camera looks at, in scene space. */
  camera: THREE.Vector3;
  target: THREE.Vector3;
};
export type LayerContext = {
  THREE: typeof THREE;
  /** This layer's own group in the shared scene. */
  root: THREE.Group;
  map: MapLibreMap;
  area: AreaConfig;
  flags: NextFlags;
  reduceMotion: boolean;
  /** [lng, lat, metres above ground] to scene space. */
  toScene(lng: number, lat: number, altitude?: number, into?: THREE.Vector3): THREE.Vector3;
  /** The shared sun: a unit vector pointing from the ground toward the sun, and whether it is up. */
  sun: { direction: THREE.Vector3; up: boolean; light: THREE.DirectionalLight; ambient: THREE.HemisphereLight };
  /** Ask for one more frame (after new data arrived). */
  repaint(): void;
  /** Ask the shared shadow map to be drawn again (casters or the sun moved). */
  shadowsDirty(): void;
  log(...parts: unknown[]): void;
};
export type NextLayer = {
  id: LayerId;
  cost: number;
  enabledFor(area: AreaConfig, flags: NextFlags): boolean;
  attach(ctx: LayerContext): void | Promise<void>;
  /** Called every frame while attached. Return true while something is still moving. */
  update(frame: FrameState): boolean;
  /** Called when the city state changes. */
  world?(world: WorldState): void;
  /** Called when the hovered building or the "Colour by" colours change. */
  look?(look: LookState): void;
  /** Free anything the group disposal would miss (timers, listeners, render targets). */
  detach(): void;
};
export type Host = SceneHost & {
  /** Live layers with their cost, for the watchdog. */
  layers(): { id: string; cost: number }[];
  /** Ids of the layers drawing now. */
  active(): string[];
  /** Switch one layer off for the rest of the visit. */
  disable(id: string): void;
  setWorld(world: WorldState): void;
  setLook(look: LookState): void;
  /** Brief 21: build numbers of the whole-city buildings (empty for one area). */
  stats?(): Record<string, unknown>;
};
export type HostOptions = {
  map: MapLibreMap;
  scene: { id: string };
  area: AreaConfig;
  flags: NextFlags;
  reduceMotion: boolean;
  log(...parts: unknown[]): void;
  /** Called with the ids still drawing whenever a layer is switched off or fails. */
  onLayersChange?(ids: string[]): void;
};
