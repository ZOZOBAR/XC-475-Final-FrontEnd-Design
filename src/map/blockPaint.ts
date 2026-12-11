import type { Map as MapLibreMap } from "maplibre-gl";

/**
 * @summary Lets single buildings change colour and height without touching CityMap's own styling.
 * Syntax: MapLibre "feature state" is a small per-feature object set with `map.setFeatureState`;
 *   a paint expression reads it with `["feature-state", "key"]`. The footprint source has
 *   `promoteId: "id"`, so the state key is the footprint id. `styledata` fires after any paint
 *   property changed.
 * Logic: CityMap (through cityStyle.applyAtmosphere) owns the "blocks" colour and resets it when
 *   the hour or the weather changes. Instead of editing that code, this module wraps whatever
 *   colour expression is currently set:
 *     focus -> warm light colour · tint (a colour string from "colour by data") -> that colour ·
 *     hover -> a lighter wall · otherwise CityMap's expression, untouched.
 *   Height gets `+ lift` so a focused building rises a little. When a data tint is on, the night
 *   window pattern is taken off (a pattern hides the colour) and put back afterwards. Every time
 *   CityMap restyles, `styledata` fires and the wrap is applied again; a JSON comparison stops
 *   the loop. `dispose()` restores the plain expressions.
 * Connection: focus.ts sets `hover`, `focus` and `lift`; colourBy.ts sets `tint` and calls
 *   `setTinting`. No GeoJSON source is rebuilt to highlight a building.
 */
export const FOCUS_COLOUR = "#F6D48B";
export const HOVER_COLOUR = "#EBCFB4";
const LAYER = "blocks";
const state = (key: string) => ["feature-state", key];

export function installBlockPaint(map: MapLibreMap) {
  let wrappedJson = "";
  let baseColour: unknown = null;
  let tinting = false;
  let savedPattern: unknown = undefined;
  let heightSet = false;
  let disposed = false;

  const apply = () => {
    if (disposed || !map.getLayer(LAYER)) return;
    const current = map.getPaintProperty(LAYER, "fill-extrusion-color") as unknown;
    if (JSON.stringify(current) !== wrappedJson) {
      baseColour = current;
      const wrapped = [
        "case",
        ["boolean", state("focus"), false], FOCUS_COLOUR,
        ["==", ["typeof", state("tint")], "string"], ["to-color", state("tint")],
        ["boolean", state("hover"), false], HOVER_COLOUR,
        // `skin` is the game look's wall colour (gameLook.ts), so the lite picture shares the 3D picture's palette.
        ["==", ["typeof", state("skin")], "string"], ["to-color", state("skin")],
        current,
      ];
      wrappedJson = JSON.stringify(wrapped);
      map.setPaintProperty(LAYER, "fill-extrusion-color", wrapped as never);
    }
    if (!heightSet) {
      heightSet = true;
      // `sunk` flattens a block that a 3D model replaces (the ballpark, three/layers/models.ts).
      map.setPaintProperty(LAYER, "fill-extrusion-height", ["case", ["boolean", state("sunk"), false], 0.1, ["+", ["get", "height"], ["coalesce", state("lift"), 0]]] as never);
    }
    const pattern = map.getPaintProperty(LAYER, "fill-extrusion-pattern") as unknown;
    if (tinting && pattern !== undefined) {
      savedPattern = pattern;
      map.setPaintProperty(LAYER, "fill-extrusion-pattern", undefined as never);
    }
  };
  map.on("styledata", apply);
  apply();

  return {
    /** Syntax: boolean switch. Logic: while a data tint is on, the night window pattern is off. */
    setTinting(on: boolean) {
      if (tinting === on) return;
      tinting = on;
      if (!map.getLayer(LAYER)) return;
      if (on) apply();
      else if (savedPattern !== undefined) {
        map.setPaintProperty(LAYER, "fill-extrusion-pattern", savedPattern as never);
        savedPattern = undefined;
      }
    },
    dispose() {
      disposed = true;
      map.off("styledata", apply);
      try {
        if (!map.getLayer(LAYER)) return;
        if (baseColour !== null) map.setPaintProperty(LAYER, "fill-extrusion-color", baseColour as never);
        map.setPaintProperty(LAYER, "fill-extrusion-height", ["get", "height"] as never);
        if (savedPattern !== undefined) map.setPaintProperty(LAYER, "fill-extrusion-pattern", savedPattern as never);
        map.removeFeatureState({ source: "footprints" });
      } catch {
        /* the map is being removed */
      }
    },
  };
}
export type BlockPaint = ReturnType<typeof installBlockPaint>;
