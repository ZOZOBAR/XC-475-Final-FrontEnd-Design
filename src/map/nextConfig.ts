/**
 * @summary The owner's one config file for the map upgrade ("map next", brief 16).
 * Syntax: plain typed constants; `as const` is avoided so Ved can edit values freely. Nothing
 *   here imports MapLibre, three.js or React.
 * Logic: Ved sets everything a visitor gets in this file: the master switch, the highest tier
 *   allowed, each feature and each three.js layer on or off, and one entry per area. Adding an
 *   area is one more entry in `areas` (copy the Fenway one, change the ids and the tour).
 *   Visitors have no control over any of this. For Ved's own testing the URL can override it for
 *   one visit (see nextFlags.ts): ?map=next, ?tier=full|lite, ?layers=planes,-shadows.
 * Connection: read only by src/map/nextFlags.ts; every other module receives the resolved flags.
 *   No other file names a neighbourhood.
 */
export type Tier = "full" | "lite" | "simplified";
/* Syntax: a union of string names. Logic (brief 18): "streetWalk" is the rebuilt "Walk this street",
   "gamepad" the game controller, "timeWeather" the time and weather picker, "places" the shop and
   restaurant cards, "liveLegend" the list of live layers with their sources.
   "photo" is the save-a-picture button and "firstHint" the one-time hint for a first visit.
   "allAreasAtOnce" (brief 21) draws every enabled area at once on the Neighborhoods map, with its
   data, instead of only the selected one.
   Connection: each is one switch in `features` below. */
export type FeatureId = "roofCard" | "colourBy" | "tour" | "freeWalk" | "streetWalk" | "gamepad" | "timeWeather" | "places" | "liveLegend" | "photo" | "firstHint" | "areaTints" | "arrival" | "allAreasAtOnce";
export type LayerId = "probe" | "planes" | "models" | "trains" | "weather" | "night" | "shadows" | "water" | "sky" | "focusGlow" | "gameLook" | "birds" | "buses" | "bikes" | "places" | "farAreas";
/** Every "Colour by" mode; each is defined, with its source and legend, in colourModes.ts. */
export type ColourMode = "rent" | "rentVsFair" | "violations" | "openCode" | "housing" | "tickets" | "flag" | "type" | "condition" | "year" | "tStop" | "bu" | "noise" | "owner";

/** One stop of a guided tour: where the camera goes and, optionally, which building opens. */
export type TourStop = {
  title: string;
  /** One short sentence shown while the camera is there (and in the reduced-motion list). */
  line: string;
  center: [number, number];
  zoom: number;
  pitch: number;
  bearing: number;
  /** Seconds to fly there, then seconds to stay. */
  fly: number;
  hold: number;
  /** City parcel id of the building whose roof card opens at this stop, if any. */
  openParcel?: string;
};

export type AreaConfig = {
  /** The footprint file's area id (backend/data/footprints/<id>.geojson) and /api/map id. */
  id: string;
  /** The name the site uses for the area (evidence file key, listing `area`). */
  name: string;
  enabled: boolean;
  /** Scene origin and the box in which the area's data and 3D layers are live. [west, south, east, north] */
  center: [number, number];
  bounds: [number, number, number, number];
  /** Building-index ZIP files that hold this area's parcels (public/buildings/<zip>.json). */
  zips: string[];
  /** Zoom at which the building nearest the pointer or the centre starts to react. */
  focusZoom: number;
  /** Footprint id of a landmark that gets the code-built stadium model, or null. */
  landmarkFootprint: string | null;
  tour: TourStop[];
};

export type NextConfig = {
  /** Master switch. Off = the site is exactly as before. VITE_MAP_NEXT=on turns it on at build time. */
  enabled: boolean;
  /** The highest tier any visitor may get. */
  maxTier: Tier;
  features: Record<FeatureId, boolean>;
  layers: Record<LayerId, boolean>;
  /** Which data the "Colour by" control offers, in order. */
  colourModes: ColourMode[];
  /** Aircraft: "sample" flies labelled sample paths; a URL template would be a live feed (none works keyless from a browser today). */
  /** "live" = real aircraft from /api/live/planes, hidden when the feed is down. Sample paths exist only for tests (?planes=sample). */
  planes: { source: "live" | "off"; sampleLabel: string };
  areas: AreaConfig[];
};

export const nextConfig: NextConfig = {
  enabled: import.meta.env.VITE_MAP_NEXT === "on",
  maxTier: "full",
  // allAreasAtOnce (brief 21): every enabled area drawn, with its data, wherever the camera is. Off = one area at a time, as before.
  features: { roofCard: true, colourBy: true, tour: true, freeWalk: true, streetWalk: true, gamepad: true, timeWeather: true, places: true, liveLegend: true, photo: true, firstHint: true, areaTints: true, arrival: true, allAreasAtOnce: true },
  layers: {
    probe: false, // T0 test beacon: on only with ?layers=probe
    focusGlow: true,
    planes: true,
    models: true,
    trains: true,
    weather: true,
    night: true,
    shadows: true,
    water: true,
    sky: true,
    gameLook: true, // the stylised game-map buildings (brief 17 B); off = the plain blocks of brief 16
    birds: true, // NestQ's own bird, five to ten near the camera (brief 18 §3); decoration only
    buses: true, // live MBTA buses (brief 18 §4b)
    bikes: true, // Bluebikes docks with live counts (brief 18 §4b)
    places: true, // shop, restaurant and hotel markers (brief 18 §4c)
    farAreas: true, // with allAreasAtOnce: the game look of the areas the camera is not in; the watchdog drops it first (brief 21)
  },
  colourModes: ["rent", "rentVsFair", "violations", "openCode", "housing", "tickets", "flag", "type", "condition", "year", "owner", "tStop", "bu", "noise"],
  planes: { source: "live", sampleLabel: "Sample flight paths near Logan, not live aircraft" },
  areas: [
    {
      id: "fenway",
      name: "Fenway",
      enabled: true,
      center: [-71.0975, 42.3445],
      bounds: [-71.1125, 42.3355, -71.0835, 42.3525],
      zips: ["02215", "02115"],
      focusZoom: 16.6,
      landmarkFootprint: "233183_899571",
      tour: [
        { title: "Boston", line: "The whole city first: every block is a real footprint.", center: [-71.0935, 42.3475], zoom: 13.6, pitch: 50, bearing: -30, fly: 0.1, hold: 2.5 },
        { title: "Into Fenway", line: "Down into Fenway, between the ballpark and the Fens.", center: [-71.0972, 42.3455], zoom: 15.6, pitch: 60, bearing: -52, fly: 5, hold: 1.5 },
        { title: "58 Queensberry St", line: "Close to a building, its roof card opens: many City reports on record here.", center: [-71.097529, 42.342362], zoom: 17.5, pitch: 62, bearing: -18, fly: 5, hold: 5.5, openParcel: "0504285000" },
        { title: "231 Park Dr", line: "A second building for contrast: one report on record. Same sources, same dates.", center: [-71.101542, 42.34246], zoom: 17.5, pitch: 62, bearing: -62, fly: 5, hold: 5.5, openParcel: "2100029000" },
        { title: "BU Computing & Data Sciences", line: "665 Commonwealth Ave, where we're presenting today: 19 storeys of stacked, terraced floors. A drawn model; the City footprints predate it.", center: [-71.10335, 42.35021], zoom: 16.9, pitch: 64, bearing: -40, fly: 5, hold: 5 },
        { title: "Back out", line: "Back out over the Fens. Zoom into any building to open its card.", center: [-71.0965, 42.3438], zoom: 14.9, pitch: 55, bearing: -30, fly: 4.5, hold: 0.5 },
      ],
    },
    // To add an area: copy the entry above, set enabled: true, and write its tour stops.
    { id: "allston", name: "Allston", enabled: true, center: [-71.131, 42.3539], bounds: [-71.148, 42.343, -71.11, 42.368], zips: ["02134"], focusZoom: 16.6, landmarkFootprint: null, tour: [
        { title: "Boston", line: "The whole city first: every block is a real footprint.", center: [-71.131, 42.3539], zoom: 13.2, pitch: 50, bearing: -30, fly: 0.1, hold: 2.5 },
        { title: "Into Allston", line: "Down into Allston, between Comm Ave and the rail yard.", center: [-71.1325, 42.3512], zoom: 15.5, pitch: 60, bearing: -48, fly: 5, hold: 1.5 },
        { title: "10 Glenville Av", line: "Close to a building, its roof card opens: many City reports on record here.", center: [-71.132309, 42.350469], zoom: 17.5, pitch: 62, bearing: -18, fly: 5, hold: 5.5, openParcel: "2100873000" },
        { title: "8-4 Adella Pl", line: "A second building for contrast: no City reports on record. Same sources, same dates.", center: [-71.136249, 42.352553], zoom: 17.5, pitch: 62, bearing: -58, fly: 5, hold: 5.5, openParcel: "2101156000" },
        { title: "Back out", line: "Back out over Allston. Zoom into any building to open its card.", center: [-71.1325, 42.3512], zoom: 14.7, pitch: 55, bearing: -30, fly: 4.5, hold: 0.5 },
      ],
    },
    { id: "brighton", name: "Brighton", enabled: true, center: [-71.1562, 42.3464], bounds: [-71.175, 42.33, -71.135, 42.362], zips: ["02135"], focusZoom: 16.6, landmarkFootprint: null, tour: [
        { title: "Boston", line: "The whole city first: every block is a real footprint.", center: [-71.1562, 42.3464], zoom: 13.2, pitch: 50, bearing: -30, fly: 0.1, hold: 2.5 },
        { title: "Into Brighton", line: "Down into Brighton, from Comm Ave up toward Oak Square.", center: [-71.153, 42.342], zoom: 15.5, pitch: 60, bearing: -48, fly: 5, hold: 1.5 },
        { title: "26-22 Chiswick Rd", line: "Close to a building, its roof card opens: many City reports on record here.", center: [-71.150749, 42.338398], zoom: 17.5, pitch: 62, bearing: -18, fly: 5, hold: 5.5, openParcel: "2102320000" },
        { title: "27 Turner St", line: "A second building for contrast: no City reports on record. Same sources, same dates.", center: [-71.16178, 42.349962], zoom: 17.5, pitch: 62, bearing: -58, fly: 5, hold: 5.5, openParcel: "2204152000" },
        { title: "Back out", line: "Back out over Brighton. Zoom into any building to open its card.", center: [-71.153, 42.342], zoom: 14.7, pitch: 55, bearing: -30, fly: 4.5, hold: 0.5 },
      ],
    },
    { id: "mission-hill", name: "Mission Hill", enabled: true, center: [-71.1035, 42.3318], bounds: [-71.116, 42.324, -71.092, 42.339], zips: ["02120", "02115"], focusZoom: 16.6, landmarkFootprint: null, tour: [
        { title: "Boston", line: "The whole city first: every block is a real footprint.", center: [-71.1035, 42.3318], zoom: 13.2, pitch: 50, bearing: -30, fly: 0.1, hold: 2.5 },
        { title: "Into Mission Hill", line: "Down into Mission Hill, up the slope from Huntington Ave.", center: [-71.1035, 42.3318], zoom: 15.5, pitch: 60, bearing: -48, fly: 5, hold: 1.5 },
        { title: "36 Cherokee St", line: "Close to a building, its roof card opens: many City reports on record here.", center: [-71.101335, 42.330567], zoom: 17.5, pitch: 62, bearing: -18, fly: 5, hold: 5.5, openParcel: "1000748000" },
        { title: "6 Eldora St", line: "A second building for contrast: only a few reports on record. Same sources, same dates.", center: [-71.107476, 42.331075], zoom: 17.5, pitch: 62, bearing: -58, fly: 5, hold: 5.5, openParcel: "1000995000" },
        { title: "Back out", line: "Back out over the hill. Zoom into any building to open its card.", center: [-71.1035, 42.3318], zoom: 14.7, pitch: 55, bearing: -30, fly: 4.5, hold: 0.5 },
      ],
    },
    // Back Bay (brief 19): footprints from the --only run of scripts/download-footprints.mjs. It has no
    // area statistics (not in the data coverage list), which the map does not need: the roof card
    // reads parcels, listings and City records only.
    { id: "back-bay", name: "Back Bay", enabled: true, center: [-71.081, 42.3503], bounds: [-71.0917, 42.3415, -71.0699, 42.357], zips: ["02116", "02115", "02215"], focusZoom: 16.6, landmarkFootprint: null, tour: [
        { title: "Boston", line: "The whole city first: every block is a real footprint.", center: [-71.081, 42.3503], zoom: 13.2, pitch: 50, bearing: -30, fly: 0.1, hold: 2.5 },
        { title: "Into Back Bay", line: "Down into Back Bay, between the river and Boylston St.", center: [-71.0805, 42.3515], zoom: 15.5, pitch: 60, bearing: -48, fly: 5, hold: 1.5 },
        { title: "265-275 Dartmouth St", line: "Close to a building, its roof card opens: many City reports on record here.", center: [-71.07722, 42.350748], zoom: 17.5, pitch: 62, bearing: -18, fly: 5, hold: 5.5, openParcel: "0501312000" },
        { title: "400 Marlborough St", line: "A second building for contrast: only a few reports on record. Same sources, same dates.", center: [-71.088148, 42.350025], zoom: 17.5, pitch: 62, bearing: -58, fly: 5, hold: 5.5, openParcel: "0503600000" },
        { title: "Back out", line: "Back out over Back Bay. Zoom into any building to open its card.", center: [-71.0805, 42.3515], zoom: 14.7, pitch: 55, bearing: -30, fly: 4.5, hold: 0.5 },
      ],
    },
  ],
};
