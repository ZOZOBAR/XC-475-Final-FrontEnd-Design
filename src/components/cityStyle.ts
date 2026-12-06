import type { Map as MapLibreMap, StyleSpecification } from "maplibre-gl";
import type { DayPhase } from "../live/sun";
import type { WeatherPreset } from "../live/weather";

/**
 * @summary Map style and atmosphere for the city map: one warm look at every zoom, shifted by
 *   time of day and by Boston's current weather (brief 04 §A2, §B13, §F18–19).
 * Syntax: `baseStyle` is a MapLibre StyleSpecification; `applyAtmosphere` calls
 *   `map.setPaintProperty` / `map.setSky`, which restyle layers in place without reloading tiles.
 *   Colours are hex strings blended with `mix(a, b, amount)`.
 * Logic: the OpenFreeMap tiles only supply geometry. Every colour here is ours, the same at
 *   overview and street zoom: canvas #EFE6D9, parks #A7C98A, water #6FA8DC, roads
 *   #D9CFC2 / #C4B7A6, and no basemap labels except road names from zoom 16. A phase palette
 *   (day, dusk, night) is chosen first, then the weather preset tints it: overcast greys and
 *   softens, rain also darkens roads ("wet"), snow whitens ground and roofs, fog flattens
 *   contrast and thickens the horizon fog seen in walk mode. This is styling only; it draws no
 *   data and makes no claim about any neighbourhood.
 * Connection: CityMap.tsx creates the map with `baseStyle` and calls `applyAtmosphere` whenever
 *   phase, weather, walk mode or the simplified view changes. Building colours are precomputed
 *   per footprint (`color`, `colorDusk`, `colorNight`) when a footprint file is loaded.
 */
export type Atmosphere = { phase: DayPhase; weather: WeatherPreset; walk: boolean; simplified: boolean };
type Palette = {
  bg: string;
  landuse: string;
  park: string;
  parkLine: string;
  water: string;
  road: string;
  casing: string;
  label: string;
  halo: string;
  sky: string;
  horizon: string;
};
const palettes: Record<DayPhase, Palette> = {
  // v4.1 (Dec 6): lighter warm day palette from Figma Map v4 — land #EEE7DF, water #CFE0E6, parks #D7E7D4, white roads.
  day: { bg: "#EEE7DF", landuse: "#E9E1D8", park: "#D7E7D4", parkLine: "#BCD5B7", water: "#CFE0E6", road: "#FFFFFF", casing: "#E0D6CA", label: "#6E5546", halo: "#F0E6DF", sky: "#F0E6DF", horizon: "#E5D1C4" },
  // Dusk canvas is the brief's #D9CBB8; the rest are the day colours one step darker and warmer.
  dusk: { bg: "#D9CBB8", landuse: "#D1C2AD", park: "#93B27A", parkLine: "#779D61", water: "#5F92C2", road: "#C6B9A8", casing: "#AD9F8D", label: "#5A4438", halo: "#E5D8C6", sky: "#E8C9A8", horizon: "#D9A98A" },
  night: { bg: "#5C4F45", landuse: "#564A41", park: "#5F7A53", parkLine: "#4F6846", water: "#3F6487", road: "#786A5E", casing: "#4B4038", label: "#F0E6DF", halo: "#3A322C", sky: "#3A3440", horizon: "#5C4F5A" },
};
const channel = (hex: string, i: number) => parseInt(hex.slice(1 + i * 2, 3 + i * 2), 16);
/** Blends two hex colours; amount 0 returns `a`, 1 returns `b`. */
export function mix(a: string, b: string, amount: number): string {
  const part = (i: number) =>
    Math.round(channel(a, i) + (channel(b, i) - channel(a, i)) * amount)
      .toString(16)
      .padStart(2, "0");
  return "#" + part(0) + part(1) + part(2);
}
/** Building wall colour for a phase: day as drawn, dusk one step darker, night darker still. */
export const phaseColor = (color: string, phase: DayPhase) =>
  phase === "day" ? color : mix(color, "#2E2E2E", phase === "dusk" ? 0.16 : 0.5);
function weathered(p: Palette, weather: WeatherPreset): Palette {
  if (weather === "clear") return p;
  const each = (fn: (hex: string, key: keyof Palette) => string) =>
    Object.fromEntries((Object.keys(p) as (keyof Palette)[]).map((k) => [k, fn(p[k], k)])) as Palette;
  if (weather === "snow")
    return each((hex, key) => (key === "label" || key === "halo" || key === "water" ? hex : mix(hex, "#FFFFFF", key === "road" || key === "casing" ? 0.2 : 0.45)));
  const grey = weather === "fog" ? "#D6D1CA" : "#B4AEA6";
  const amount = weather === "fog" ? 0.38 : weather === "rain" ? 0.24 : 0.18;
  const out = each((hex, key) => (key === "label" || key === "halo" ? hex : mix(hex, grey, amount)));
  // Wet streets: roads read darker than the ground when it rains.
  if (weather === "rain") {
    out.road = mix(out.road, "#6B5F55", 0.35);
    out.casing = mix(out.casing, "#5A4F46", 0.35);
  }
  return out;
}
// `property as never`: MapLibre types paint names per layer type; this helper is layer-agnostic.
const setPaint = (map: MapLibreMap, layer: string, property: string, value: unknown) => {
  if (map.getLayer(layer)) map.setPaintProperty(layer, property as never, value as never);
};
/**
 * @summary Registers the seven night-window pattern images once per map.
 * Syntax: a 16×16 offscreen canvas per palette colour, read back with `getImageData` and handed
 *   to `map.addImage`; `fill-extrusion-pattern` then tiles it over the walls.
 * Logic: dark wall colour plus two small warm dots, so lit windows appear only at dusk/night.
 *   The dots are decoration: they do not show which homes are occupied or lit.
 * Connection: `applyAtmosphere` points the "blocks" layer at "nq-win-<phase>-<index>"; the index is the
 *   footprint's `ci` property set in CityMap.tsx.
 */
export function ensureWindowImages(map: MapLibreMap, colors: string[]) {
  colors.forEach((color, i) => {
    for (const phase of ["dusk", "night"] as const) {
      const name = "nq-win-" + phase + "-" + i;
      if (map.hasImage(name)) continue;
      const canvas = document.createElement("canvas");
      canvas.width = canvas.height = 16;
      const context = canvas.getContext("2d");
      if (!context) return;
      context.fillStyle = phaseColor(color, phase);
      context.fillRect(0, 0, 16, 16);
      context.fillStyle = phase === "night" ? "rgba(246, 212, 139, 0.9)" : "rgba(246, 212, 139, 0.45)";
      context.fillRect(3, 4, 2, 3);
      context.fillRect(11, 10, 2, 3);
      map.addImage(name, context.getImageData(0, 0, 16, 16));
    }
  });
}
/**
 * @summary Restyles the live map for a day phase, weather preset, walk mode and simplified view.
 * Syntax: `setPaint` wraps `map.setPaintProperty` (skipping missing layers); arrays like
 *   `["coalesce", ["get", colorKey], ...]` are MapLibre expressions evaluated per feature.
 * Logic: pick the phase palette, tint it for weather, repaint ground/water/roads/labels, switch
 *   building colours and window patterns, toggle street lights at night, then set the sky and fog.
 * Connection: CityMap.tsx calls it whenever phase, weather, walking or simplified changes.
 */
export function applyAtmosphere(map: MapLibreMap, a: Atmosphere) {
  const p = weathered(palettes[a.phase], a.weather);
  setPaint(map, "bg", "background-color", p.bg);
  setPaint(map, "landuse", "fill-color", p.landuse);
  setPaint(map, "landcover", "fill-color", p.park);
  setPaint(map, "park", "fill-color", p.park);
  setPaint(map, "park-outline", "line-color", p.parkLine);
  setPaint(map, "water", "fill-color", p.water);
  setPaint(map, "waterway", "line-color", p.water);
  setPaint(map, "road", "line-color", p.road);
  setPaint(map, "road-casing", "line-color", p.casing);
  setPaint(map, "road-label", "text-color", p.label);
  setPaint(map, "road-label", "text-halo-color", p.halo);
  // Buildings: per-footprint colour for the phase; window dots only when not simplified.
  const colorKey = a.phase === "day" ? "color" : a.phase === "dusk" ? "colorDusk" : "colorNight";
  const overcast = a.weather !== "clear";
  setPaint(map, "blocks", "fill-extrusion-color", ["coalesce", ["get", colorKey], ["get", "color"]]);
  setPaint(
    map,
    "blocks",
    "fill-extrusion-pattern",
    a.phase !== "day" && !a.simplified ? ["concat", "nq-win-" + a.phase + "-", ["to-string", ["get", "ci"]]] : undefined,
  );
  setPaint(map, "blocks", "fill-extrusion-opacity", a.walk ? 1 : overcast ? 0.88 : 0.95);
  setPaint(map, "blocks", "fill-extrusion-vertical-gradient", a.walk || overcast);
  const lights = a.phase === "night" && !a.simplified;
  if (map.getLayer("street-lights")) map.setLayoutProperty("street-lights", "visibility", lights ? "visible" : "none");
  // Sky is visible only at walk-mode pitch; fog and overcast thicken the horizon band.
  const foggy = a.weather === "fog" ? 1 : a.weather === "clear" ? 0.6 : 0.85;
  map.setSky({
    "sky-color": p.sky,
    "horizon-color": p.horizon,
    "fog-color": p.bg,
    "sky-horizon-blend": foggy,
    "horizon-fog-blend": a.weather === "fog" ? 1 : 0.8,
    "fog-ground-blend": a.weather === "fog" ? 0.55 : 0.9,
    "atmosphere-blend": 1,
  });
}
export const baseStyle: StyleSpecification = {
  version: 8,
  glyphs: "https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf",
  sources: {
    openmaptiles: {
      type: "vector",
      url: "https://tiles.openfreemap.org/planet",
      attribution: "© OpenFreeMap © OpenMapTiles Data from OpenStreetMap · Footprints: MassGIS",
    },
  },
  layers: [
    { id: "bg", type: "background", paint: { "background-color": palettes.day.bg } },
    {
      id: "landuse",
      type: "fill",
      source: "openmaptiles",
      "source-layer": "landuse",
      paint: { "fill-color": palettes.day.landuse, "fill-opacity": 0.7 },
    },
    {
      // Grass, woods and pitches use the same park green so overview and street level match.
      id: "landcover",
      type: "fill",
      source: "openmaptiles",
      "source-layer": "landcover",
      filter: ["in", ["get", "class"], ["literal", ["grass", "wood", "park", "farmland"]]],
      paint: { "fill-color": palettes.day.park, "fill-opacity": 0.75 },
    },
    {
      id: "park",
      type: "fill",
      source: "openmaptiles",
      "source-layer": "park",
      filter: ["match", ["geometry-type"], ["Polygon", "MultiPolygon"], true, false],
      paint: { "fill-color": palettes.day.park },
    },
    {
      id: "park-outline",
      type: "line",
      source: "openmaptiles",
      "source-layer": "park",
      filter: ["match", ["geometry-type"], ["Polygon", "MultiPolygon"], true, false],
      paint: { "line-color": palettes.day.parkLine, "line-width": 1.2 },
    },
    {
      id: "water",
      type: "fill",
      source: "openmaptiles",
      "source-layer": "water",
      filter: ["!=", ["get", "brunnel"], "tunnel"],
      paint: { "fill-color": palettes.day.water },
    },
    {
      id: "waterway",
      type: "line",
      source: "openmaptiles",
      "source-layer": "waterway",
      paint: { "line-color": palettes.day.water, "line-width": 2 },
    },
    {
      id: "road-casing",
      type: "line",
      source: "openmaptiles",
      "source-layer": "transportation",
      filter: ["!=", ["get", "brunnel"], "tunnel"],
      layout: { "line-cap": "round", "line-join": "round" },
      paint: {
        "line-color": palettes.day.casing,
        "line-width": ["interpolate", ["linear"], ["zoom"], 11, 0.6, 13, 1.5, 16, 8, 18, 18],
      },
    },
    {
      id: "road",
      type: "line",
      source: "openmaptiles",
      "source-layer": "transportation",
      filter: ["!=", ["get", "brunnel"], "tunnel"],
      layout: { "line-cap": "round", "line-join": "round" },
      paint: {
        "line-color": palettes.day.road,
        "line-width": ["interpolate", ["linear"], ["zoom"], 11, 0.3, 13, 0.8, 16, 6, 18, 15],
      },
    },
    {
      id: "road-label",
      type: "symbol",
      source: "openmaptiles",
      "source-layer": "transportation_name",
      minzoom: 16,
      layout: {
        "symbol-placement": "line",
        "text-field": ["get", "name"],
        "text-font": ["Noto Sans Regular"],
        "text-size": 11,
        "text-letter-spacing": 0.05,
        "text-transform": "uppercase",
      },
      paint: { "text-color": palettes.day.label, "text-halo-color": palettes.day.halo, "text-halo-width": 1.4 },
    },
  ],
};
