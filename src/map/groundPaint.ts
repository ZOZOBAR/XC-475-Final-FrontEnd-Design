import type { Map as MapLibreMap } from "maplibre-gl";

/**
 * @summary The game look's ground: greener parks and a warmer, sandier land, by day (brief 17 B).
 * Syntax: `map.setPaintProperty` restyles a basemap layer in place. CityMap (cityStyle.ts
 *   applyAtmosphere) owns these colours and sets them again whenever the hour or the weather
 *   changes, which fires "styledata"; this module listens and lays its own colours back on.
 *   It remembers what CityMap last asked for, so switching off puts exactly that back.
 * Logic: a small, deliberate step away from the Figma day palette, only while the stylised
 *   buildings are drawing, only by day and in clear weather (dusk, night, rain and snow keep
 *   CityMap's own palettes, which are already moody). Water and roads are not touched: the
 *   animated water layer matches CityMap's water colour, and white roads already read well.
 *   The handler changes a property only when it differs, so it cannot loop on its own event.
 * Connection: MapNext.tsx switches it with the game-look layer and the hour; restores on dispose.
 */
const GAME_GROUND: [layer: string, property: "background-color" | "fill-color" | "line-color", colour: string][] = [
  ["bg", "background-color", "#F3EAD9"],
  ["landuse", "fill-color", "#EFE3CE"],
  ["landcover", "fill-color", "#BFE0A8"],
  ["park", "fill-color", "#BFE0A8"],
  ["park-outline", "line-color", "#96C783"],
  ["road-casing", "line-color", "#DCCDB6"],
];

export function installGroundPaint(map: MapLibreMap) {
  const theirs = new Map<string, unknown>();
  let on = false;
  let disposed = false;
  const apply = () => {
    if (disposed) return;
    for (const [layer, property, colour] of GAME_GROUND) {
      if (!map.getLayer(layer)) continue;
      const current = map.getPaintProperty(layer, property) as unknown;
      if (current !== colour) theirs.set(layer, current);
      if (on && current !== colour) map.setPaintProperty(layer, property, colour as never);
      else if (!on && current === colour && theirs.has(layer)) map.setPaintProperty(layer, property, theirs.get(layer) as never);
    }
  };
  map.on("styledata", apply);
  return {
    set(next: boolean) {
      if (next === on) return;
      on = next;
      try {
        apply();
      } catch {
        /* the map is being removed */
      }
    },
    dispose() {
      this.set(false);
      disposed = true;
      map.off("styledata", apply);
    },
  };
}
export type GroundPaint = ReturnType<typeof installGroundPaint>;
