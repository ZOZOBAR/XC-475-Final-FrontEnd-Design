import type { Map as MapLibreMap, MapMouseEvent } from "maplibre-gl";
import type { AreaIndex } from "./buildings";

/**
 * @summary Decides which building reacts and which has its roof card open (brief 16 part A).
 * Syntax: a small controller object around MapLibre events; state lives in feature state on the
 *   "footprints" source, and React hears only about discrete changes through two callbacks.
 * Logic:
 *   - Close up (zoom >= focusZoom) the building under the pointer becomes the "candidate"; with
 *     no pointer over the map (keyboard, touch, the tour) it is the building nearest the centre.
 *     The candidate gets the hover colour and a small roof tag.
 *   - A click on any building of an enabled area, at any zoom, opens its roof card: the building
 *     takes the focus colour and rises LIFT_M metres over LIFT_MS (a few feature-state updates,
 *     not one per frame for ever). One card at a time.
 *   - Nothing here moves the camera.
 * Connection: created by MapNext.tsx once the area index has loaded; blockPaint.ts turns the
 *   feature state into colour and height; RoofCard / RoofTag draw at the building's anchor.
 */
const SOURCE = "footprints";
const LIFT_M = 4;
const LIFT_MS = 180;

export type FocusOptions = {
  focusZoom: number;
  reducedMotion: boolean;
  /** False while walk mode or the tour owns the map, so hovering does nothing. */
  enabled: () => boolean;
  onCandidate: (footprintId: string | null) => void;
  onOpen: (footprintId: string | null) => void;
  /** Geometry picking for when three.js draws the buildings (pick.ts). Returns undefined when it is not in charge. */
  pick?: (point: { x: number; y: number }) => string | null | undefined;
};

export function createFocus(map: MapLibreMap, index: AreaIndex, options: FocusOptions) {
  let candidate: string | null = null;
  let open: string | null = null;
  let pointerInside = false;
  let pending = 0;
  let liftFrame = 0;
  let lastPoint: { x: number; y: number } | null = null;

  const setState = (id: string, value: Record<string, unknown>) => {
    if (map.getSource(SOURCE)) map.setFeatureState({ source: SOURCE, id }, value);
  };
  const setCandidate = (id: string | null) => {
    if (id === candidate) return;
    if (candidate) setState(candidate, { hover: false });
    candidate = id;
    if (id) setState(id, { hover: true });
    options.onCandidate(id);
  };
  const hit = (point: { x: number; y: number }): string | null => {
    // With the game look on, MapLibre's blocks are flattened, so the building is found by geometry.
    const picked = options.pick?.(point);
    if (picked !== undefined) return picked;
    if (!map.getLayer("blocks")) return null;
    const f = map.queryRenderedFeatures([point.x, point.y], { layers: ["blocks"] })[0];
    const id = f ? String(f.properties?.id) : null;
    return id && index.buildings.has(id) ? id : null;
  };
  const nearestToCentre = (): string | null => {
    const c = map.getCenter();
    let best: string | null = null,
      bestD = Infinity;
    for (const b of index.buildings.values()) {
      const dx = (b.anchor[0] - c.lng) * 0.74, // a degree of longitude is about 0.74 of a degree of latitude in Boston
        dy = b.anchor[1] - c.lat;
      const d = dx * dx + dy * dy;
      if (d < bestD) {
        bestD = d;
        best = b.footprintId;
      }
    }
    // Only when the centre is on or beside a building (about 60 m), not across a park.
    return bestD < 0.00055 * 0.00055 ? best : null;
  };
  const refresh = () => {
    pending = 0;
    if (!options.enabled() || map.getZoom() < options.focusZoom) return setCandidate(null);
    setCandidate(pointerInside && lastPoint ? hit(lastPoint) : nearestToCentre());
  };
  const schedule = () => {
    if (!pending) pending = requestAnimationFrame(refresh);
  };
  const onMove = (e: MapMouseEvent) => {
    pointerInside = true;
    lastPoint = e.point;
    schedule();
  };
  const onOut = () => {
    pointerInside = false;
    schedule();
  };
  const lift = (id: string, to: number) => {
    cancelAnimationFrame(liftFrame);
    if (options.reducedMotion) return setState(id, { lift: to });
    const start = performance.now();
    const from = 0;
    const step = () => {
      const t = Math.min(1, (performance.now() - start) / LIFT_MS);
      const eased = 1 - (1 - t) * (1 - t);
      setState(id, { lift: from + (to - from) * eased });
      if (t < 1) liftFrame = requestAnimationFrame(step);
    };
    step();
  };
  const openBuilding = (id: string | null) => {
    if (id === open) return;
    if (open) {
      cancelAnimationFrame(liftFrame);
      setState(open, { focus: false, lift: 0 });
    }
    open = id && index.buildings.has(id) ? id : null;
    if (open) {
      setState(open, { focus: true });
      lift(open, LIFT_M);
    }
    options.onOpen(open);
  };
  const onClick = (e: MapMouseEvent) => {
    if (!options.enabled()) return;
    const id = hit(e.point);
    if (id) openBuilding(id);
  };
  map.on("mousemove", onMove);
  map.on("mouseout", onOut);
  map.on("moveend", schedule);
  map.on("click", onClick);
  schedule();

  return {
    open: openBuilding,
    /** The candidate's id, for the keyboard shortcut that opens it. */
    candidate: () => candidate,
    refresh: schedule,
    dispose() {
      cancelAnimationFrame(pending);
      cancelAnimationFrame(liftFrame);
      map.off("mousemove", onMove);
      map.off("mouseout", onOut);
      map.off("moveend", schedule);
      map.off("click", onClick);
      try {
        if (candidate) setState(candidate, { hover: false });
        if (open) setState(open, { focus: false, lift: 0 });
      } catch {
        /* the map is being removed */
      }
    },
  };
}
export type Focus = ReturnType<typeof createFocus>;
