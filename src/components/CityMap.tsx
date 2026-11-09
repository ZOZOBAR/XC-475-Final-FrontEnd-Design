import { useEffect, useMemo, useRef, useState } from "react";
import * as maplibregl from "maplibre-gl";
import type {
  LngLatBoundsLike,
  Map as MapLibreMap,
  StyleSpecification,
} from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import mapWorkerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url";
/**
 * Syntax: Vite's `?worker&url` import bundles the worker module (and the shared chunk it imports)
 *   and returns its final URL. `setWorkerUrl` tells MapLibre to spawn that file.
 * Logic: MapLibre 6 otherwise resolves the worker next to its own module with `import.meta.url`,
 *   which no longer exists once Vite has chunked and hashed the bundle, so tiles never parse.
 * Connection: without this the production build logs "Worker failed to load" and draws nothing.
 */
maplibregl.setWorkerUrl(mapWorkerUrl);
import { apiGet, areaId, type MapData } from "../data/api";
import { money, type Home } from "../data/demo";
import { areaProfile, areaProfiles } from "../data/evidence";
import { subAreas, type SubArea } from "../data/subAreas";
import { publicAsset } from "../data/assets";
import "./GeographyMap.css";
import "./CityMap.css";
import {
  headingOf,
  nameNear,
  pointOf,
  snapToRoad,
  stepAlong,
  toLines,
  turnsAt,
  type Coord,
  type NamedLine,
  type Pos,
  type RoadLine,
  type Turn,
} from "./walkMode";

/**
 * @summary Footprint GeoJSON files as hashed asset URLs.
 * Syntax: `import.meta.glob(..., { query: "?url", import: "default", eager: true })` makes Vite copy
 *   each matching file into dist/assets and hand back its URL at build time, so the 5 MB of
 *   footprints never enter the JavaScript bundle and the repo keeps a single reviewed copy.
 * Logic: key the URLs by area id taken from the file name ("fenway.geojson" → "fenway").
 * Connection: produced by scripts/download-footprints.mjs; loaded lazily per selected area below.
 */
const footprintFiles = import.meta.glob(
  "../../backend/data/footprints/*.geojson",
  { query: "?url", import: "default", eager: true },
) as Record<string, string>;
const footprintUrl = (id: string) =>
  Object.entries(footprintFiles).find(([path]) =>
    path.endsWith("/" + id + ".geojson"),
  )?.[1];
export const fenwayParkFootprintId = "233183_899571";
const palette = [
  "#B5583F",
  "#8E3B2C",
  "#C9743F",
  "#E5D1C4",
  "#F0E6DF",
  "#9A7B64",
  "#6E5546",
];
/** Deterministic string hash so the same building always gets the same colour. */
const hashIndex = (id: string) => {
  let h = 0;
  for (const ch of id) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return h % palette.length;
};
const areaCenters: Record<string, [number, number]> = {
  Allston: [-71.13, 42.355],
  Brookline: [-71.12, 42.34],
  Fenway: [-71.1, 42.345],
  Brighton: [-71.15, 42.35],
};
const samplePosition = (home: Home): [number, number] => {
  if (home.listing) return [home.listing.longitude, home.listing.latitude];
  const [lng, lat] = areaCenters[home.area] ?? [-71.12, 42.35];
  const offset = ((Number(home.id) % 3) - 1) * 0.0025;
  return [lng - offset, lat + offset];
};
/** Street token for the level-2 pin sublabel: listings carry no street, sample titles do. */
const streetToken = (home: Home) =>
  home.listing ? null : home.title.split(/[·,]/)[0].trim().split(" ")[0];
const STREET_ZOOM = 16.2;
/**
 * @summary MapLibre style built from OpenFreeMap vector tiles with NestQ's own layers.
 * Syntax: a StyleSpecification object; `["interpolate", ["linear"], ["zoom"], …]` scales road
 *   widths with zoom; `source-layer` names come from the OpenMapTiles schema.
 * Logic: cream canvas, neutral warm land, park and water fills, two-tone roads, and road names only
 *   from zoom 16. OpenFreeMap's glyph server only hosts Noto Sans, so road labels use it; the
 *   hand-curated sub-area labels are HTML markers and use DM Sans via CSS instead.
 * Connection: footprints, polygons, stations and records are added as runtime sources in effects.
 */
const baseStyle: StyleSpecification = {
  version: 8,
  glyphs: "https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf",
  sources: {
    openmaptiles: {
      type: "vector",
      url: "https://tiles.openfreemap.org/planet",
      attribution:
        "© OpenFreeMap © OpenMapTiles Data from OpenStreetMap · Footprints: MassGIS",
    },
  },
  layers: [
    { id: "bg", type: "background", paint: { "background-color": "#EFE6D9" } },
    {
      id: "landuse",
      type: "fill",
      source: "openmaptiles",
      "source-layer": "landuse",
      paint: { "fill-color": "#E8DDCF", "fill-opacity": 0.7 },
    },
    {
      id: "landcover",
      type: "fill",
      source: "openmaptiles",
      "source-layer": "landcover",
      filter: ["in", ["get", "class"], ["literal", ["grass", "wood", "park", "farmland"]]],
      paint: { "fill-color": "#B9D59E", "fill-opacity": 0.75 },
    },
    {
      id: "park",
      type: "fill",
      source: "openmaptiles",
      "source-layer": "park",
      filter: ["match", ["geometry-type"], ["Polygon", "MultiPolygon"], true, false],
      paint: { "fill-color": "#A7C98A" },
    },
    {
      id: "park-outline",
      type: "line",
      source: "openmaptiles",
      "source-layer": "park",
      filter: ["match", ["geometry-type"], ["Polygon", "MultiPolygon"], true, false],
      paint: { "line-color": "#86B46B", "line-width": 1.2 },
    },
    {
      id: "water",
      type: "fill",
      source: "openmaptiles",
      "source-layer": "water",
      filter: ["!=", ["get", "brunnel"], "tunnel"],
      paint: { "fill-color": "#6FA8DC" },
    },
    {
      id: "waterway",
      type: "line",
      source: "openmaptiles",
      "source-layer": "waterway",
      paint: { "line-color": "#6FA8DC", "line-width": 2 },
    },
    {
      id: "road-casing",
      type: "line",
      source: "openmaptiles",
      "source-layer": "transportation",
      filter: ["!=", ["get", "brunnel"], "tunnel"],
      layout: { "line-cap": "round", "line-join": "round" },
      paint: {
        "line-color": "#C4B7A6",
        "line-width": ["interpolate", ["linear"], ["zoom"], 13, 1.5, 16, 8, 18, 18],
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
        "line-color": "#D9CFC2",
        "line-width": ["interpolate", ["linear"], ["zoom"], 13, 0.8, 16, 6, 18, 15],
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
      paint: {
        "text-color": "#6E5546",
        "text-halo-color": "#F0E6DF",
        "text-halo-width": 1.4,
      },
    },
  ],
};
const textNode = (text: string) => {
  const element = document.createElement("span");
  element.textContent = text;
  return element;
};
const noHomes: Home[] = [];
/**
 * @summary Walk-mode state (brief 02 §6a).
 * Syntax: `Pos` comes from walkMode.ts (line + segment + fraction + direction).
 * Logic: `steps` counts moves for the HUD and tests; `simplified` is the phone fallback (pitch 65);
 *   `ended` is true when the current street segment ran out, so the HUD suggests a turn.
 * Connection: CityMap renders the HUD from this and moves the camera on every change.
 */
type WalkState = {
  pos: Pos;
  heading: number;
  street: string | null;
  turns: Turn[];
  steps: number;
  simplified: boolean;
  ended: boolean;
};
const WALK_STEP_METRES = 8;
/**
 * @summary Frames a bounding box at the fixed isometric pitch/bearing, shrinking padding on small canvases.
 * Syntax: `cameraForBounds` returns undefined when padding leaves no room (MapLibre's own rule);
 *   the loop retries with smaller paddings, then falls back to the bounds' centre.
 * Logic: phones have a ~320 px wide canvas, so a desktop padding of 80 px would silently keep the
 *   camera where it was and leave pins off screen; this keeps every pin framed on any size.
 * Connection: used for area framing, "All areas" home framing and the Recenter button.
 */
function frameBounds(map: MapLibreMap, bounds: LngLatBoundsLike, padding: number, maxZoom: number, duration: number) {
  // The header card sits over the top-left of the canvas; extra top padding keeps pins below it.
  const card = map.getContainer().parentElement?.querySelector<HTMLElement>(".city-card");
  const top = card ? card.offsetHeight + 24 : 0;
  for (const pad of [padding, padding / 2, 16]) {
    const camera = map.cameraForBounds(bounds, {
      padding: { top: pad + top, bottom: pad, left: pad, right: pad },
      maxZoom,
      bearing: -30,
    });
    if (camera) {
      map.easeTo({ ...camera, pitch: 55, bearing: -30, duration });
      return;
    }
  }
  const b = maplibregl.LngLatBounds.convert(bounds);
  map.easeTo({ center: b.getCenter(), zoom: 12.5, pitch: 55, bearing: -30, duration });
}
/**
 * @summary Keeps HTML markers tappable when the camera squeezes them together (phones, low zoom).
 * Syntax: `map.project()` turns a lng/lat into canvas pixels; `getBoundingClientRect` measures the
 *   rendered element; the function returns a disposer that removes the listeners.
 * Logic: after every camera move, walk the markers in order and compare boxes. In "stack" mode
 *   (price pins) an overlapping marker is pushed down by one pin height so every pin stays
 *   clickable; in "hide" mode (sub-area labels) the later label is hidden and disabled, which is
 *   what a tile renderer would do with colliding symbols. The first marker is never moved/hidden.
 * Connection: used by the pins and sub-area label effects below; without it the mobile specs
 *   could not click a pin because another pin sat on top of it.
 */
function layoutMarkers(
  map: MapLibreMap,
  items: { marker: maplibregl.Marker; element: HTMLElement; fan: number }[],
  mode: "stack" | "hide",
) {
  const layout = () => {
    const placed: { x: number; y: number; w: number; h: number }[] = [];
    for (const { marker, element, fan } of items) {
      const p = map.project(marker.getLngLat());
      const w = element.offsetWidth || 84,
        h = element.offsetHeight || 34;
      let dy = 0,
        hidden = false;
      const hits = () =>
        placed.some(
          (b) => Math.abs(b.x - (p.x + fan)) < (b.w + w) / 2 && Math.abs(b.y - (p.y + dy)) < (b.h + h) / 2,
        );
      if (mode === "stack") for (let i = 0; i < 6 && hits(); i++) dy += h + 4;
      else hidden = hits();
      element.style.visibility = hidden ? "hidden" : "";
      if (element instanceof HTMLButtonElement) element.disabled = hidden;
      marker.setOffset([fan, dy]);
      if (!hidden) placed.push({ x: p.x + fan, y: p.y + dy, w, h });
    }
  };
  const frame = requestAnimationFrame(layout);
  map.on("moveend", layout);
  map.on("zoomend", layout);
  return () => {
    cancelAnimationFrame(frame);
    map.off("moveend", layout);
    map.off("zoomend", layout);
  };
}
/**
 * @summary Tilted 2.5D city map: real footprints, parks, water, roads, T stations and price pins.
 * Syntax: React effects own MapLibre's imperative API: one effect creates the map, others add or
 *   update sources, markers and the camera. `useRef` holds the map and the latest callbacks so
 *   handlers never close over stale props.
 * Logic: Level 1 frames the selected planning area at ~zoom 14.5 with sub-area labels; Level 2
 *   (zoom ≥ 16.2) shows street names and per-pin sublabels. Camera is retained on selection unless
 *   the point leaves the padded view, exactly like GeographyMap. Reduced motion disables flights.
 *   The same `/api/map` call, public-record and transit toggles, record list and alert/retry
 *   pattern as GeographyMap are kept so every screen and spec keeps working.
 * Connection: rendered through NeighborhoodMap.tsx with GeographyMap's props. Footprints come from
 *   backend/data/footprints via Vite assets; polygons/stations/records from /api/map; sub-area
 *   names from src/data/subAreas.ts.
 */
export function CityMap({
  area,
  onAreaChange,
  homes = noHomes,
  selectedHomeId,
  onHomeSelect,
  onHomeOpen,
}: {
  area: string;
  onAreaChange?: (area: string) => void;
  homes?: Home[];
  selectedHomeId?: string;
  onHomeSelect?: (id: string) => void;
  onHomeOpen?: (id: string) => void;
}) {
  const node = useRef<HTMLDivElement>(null),
    mapRef = useRef<MapLibreMap | null>(null),
    dataRef = useRef<MapData | null>(null),
    actions = useRef({ onAreaChange, onHomeSelect });
  const [data, setData] = useState<MapData | null>(null),
    [error, setError] = useState(""),
    [retry, setRetry] = useState(0),
    [ready, setReady] = useState(false),
    [zoom, setZoom] = useState(14.5),
    [selected, setSelected] = useState(""),
    [inView, setInView] = useState<string[] | null>(null),
    [records, setRecords] = useState(!onHomeSelect),
    [stations, setStations] = useState(true),
    [loaded, setLoaded] = useState<Record<string, GeoJSON.FeatureCollection>>({}),
    [walk, setWalk] = useState<WalkState | null>(null),
    [walkNotice, setWalkNotice] = useState("");
  const roads = useRef<{ lines: RoadLine[]; names: NamedLine[] }>({ lines: [], names: [] }),
    savedCamera = useRef<{ center: Coord; zoom: number; pitch: number; bearing: number } | null>(null),
    walkRef = useRef<WalkState | null>(null),
    zoomRef = useRef(14.5),
    enterWalkRef = useRef<(point: Coord) => void>(() => {});
  const reduceMotion = useMemo(
    () => window.matchMedia("(prefers-reduced-motion: reduce)").matches,
    [],
  );
  const duration = reduceMotion ? 0 : 900;
  const id = areaId(area),
    level: 1 | 2 = zoom >= STREET_ZOOM ? 2 : 1,
    feature = data?.neighborhoods.features.find((f) => f.properties.id === id),
    home = homes.find((h) => h.id === selectedHomeId),
    profile = areaProfile(area);
  useEffect(() => {
    actions.current = { onAreaChange, onHomeSelect };
  }, [onAreaChange, onHomeSelect]);
  useEffect(() => {
    dataRef.current = data;
  }, [data]);
  // Shared evidence fetch: polygons, stations and report-derived points.
  useEffect(() => {
    const controller = new AbortController();
    apiGet<MapData>("/api/map", controller.signal)
      .then((d) => {
        setData(d);
        setError("");
      })
      .catch((e) => {
        if (!controller.signal.aborted) setError(e.message);
      });
    return () => controller.abort();
  }, [retry]);
  /**
   * Footprints: the selected pilot area's file, or every pilot file for the "All areas" overview
   * (the Explore default), each downloaded once and cached by area id so switching back is free.
   * Syntax: `Object.keys(footprintFiles)` lists the bundled files; `Promise` chains per file.
   * Logic: needed ids = [id] or all pilot ids; fetch the ones not cached; merge into one
   *   FeatureCollection for the single "footprints" source. Stale areas are never drawn because
   *   the merge only includes the needed ids.
   * Connection: scripts/download-footprints.mjs writes the files; the "blocks" layer renders them.
   */
  const allIds = Object.keys(footprintFiles).map((path) => path.split("/").pop()!.replace(".geojson", ""));
  const neededIds = area === "All areas" ? allIds : footprintUrl(id) ? [id] : [];
  const neededKey = neededIds.join(",");
  // Memoised so the blocks source and marker effects only re-run when the merged set changes.
  const footprints = useMemo<GeoJSON.FeatureCollection | null>(
    () =>
      neededKey
        ? {
            type: "FeatureCollection",
            features: neededKey.split(",").flatMap((key) => loaded[key]?.features ?? []),
          }
        : null,
    [neededKey, loaded],
  );
  useEffect(() => {
    const controller = new AbortController();
    for (const key of neededIds) {
      if (loaded[key]) continue;
      const url = footprintUrl(key);
      if (!url) continue;
      fetch(url, { signal: controller.signal })
        .then((r) => (r.ok ? r.json() : Promise.reject(new Error("footprints"))))
        .then((fc: GeoJSON.FeatureCollection) => {
          for (const f of fc.features)
            f.properties = {
              ...f.properties,
              color: palette[hashIndex(String(f.properties?.id ?? f.id))],
            };
          setLoaded((prev) => (prev[key] ? prev : { ...prev, [key]: fc }));
        })
        .catch(() => {
          /* Blocks are decoration; the map still works without them. */
        });
    }
    return () => controller.abort();
    // neededIds is derived from `area`/`id`; listing them would re-run on every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [area, id, loaded]);
  /**
   * Map creation, once per mount. dragRotate off and touch rotation disabled keep the fixed
   * isometric bearing; maxPitch 65 keeps the camera above the roofs.
   */
  useEffect(() => {
    if (!node.current) return;
    const map = new maplibregl.Map({
      container: node.current,
      style: baseStyle,
      center: areaCenters[area] ?? [-71.12, 42.35],
      zoom: 14.5,
      pitch: 55,
      bearing: -30,
      maxPitch: 65,
      minZoom: 11,
      maxZoom: 19,
      dragRotate: false,
      pitchWithRotate: false,
      // MapLibre 6 moved `antialias` into the WebGL context attributes.
      canvasContextAttributes: { antialias: true },
      attributionControl: false,
    });
    map.touchZoomRotate.disableRotation();
    map.keyboard.disableRotation(); // Shift+arrows would otherwise break the fixed isometric bearing.
    // MapLibre's AttributionControl renders a <details> element, which the demo specs forbid, so
    // attribution is a plain visible line in the footer label below instead.
    mapRef.current = map;
    let active = true;
    const update = () => {
      if (!active) return;
      setZoom(map.getZoom());
      const current = dataRef.current;
      if (current) {
        const bounds = map.getBounds();
        setInView(
          current.properties
            .filter((p) => bounds.contains([p.longitude, p.latitude]))
            .map((p) => p.id),
        );
      }
    };
    map.on("load", () => {
      if (active) setReady(true);
    });
    map.on("moveend", update);
    map.on("zoom", () => {
      if (active) {
        zoomRef.current = map.getZoom();
        setZoom(map.getZoom());
      }
    });
    // Double-tap a road at street level to start walking from there (zoom buttons replace dblclick zoom).
    map.doubleClickZoom.disable();
    map.on("dblclick", (e) => {
      if (zoomRef.current >= STREET_ZOOM) enterWalkRef.current([e.lngLat.lng, e.lngLat.lat]);
    });
    const observer = new ResizeObserver(() => {
      if (active) map.resize();
    });
    observer.observe(node.current);
    return () => {
      active = false;
      observer.disconnect();
      map.remove();
      mapRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  /**
   * Planning polygons, stations and public-record points as runtime sources. Re-run when data or
   * the selection changes; MapLibre diffing keeps the camera untouched.
   */
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready || !data) return;
    const pilot = data.coverage;
    const polygons: GeoJSON.FeatureCollection = {
      type: "FeatureCollection",
      features: data.neighborhoods.features.filter((f) =>
        pilot.includes(f.properties.id) || f.properties.id === id,
      ),
    };
    const stationPoints: GeoJSON.FeatureCollection = {
      type: "FeatureCollection",
      features: data.amenities
        .filter((s) => area === "All areas" || s.neighborhoodId === id)
        .map((s) => ({
          type: "Feature",
          geometry: { type: "Point", coordinates: [s.longitude, s.latitude] },
          properties: { id: s.id, name: s.name },
        })),
    };
    const recordPoints: GeoJSON.FeatureCollection = {
      type: "FeatureCollection",
      features: data.properties
        .filter((p) => area === "All areas" || p.neighborhoodId === id)
        .map((p) => ({
          type: "Feature",
          geometry: { type: "Point", coordinates: [p.longitude, p.latitude] },
          properties: { id: p.id, address: p.address },
        })),
    };
    const upsert = (name: string, fc: GeoJSON.FeatureCollection) => {
      const existing = map.getSource(name) as maplibregl.GeoJSONSource | undefined;
      if (existing) existing.setData(fc);
      else map.addSource(name, { type: "geojson", data: fc });
    };
    upsert("neighborhoods", polygons);
    upsert("stations", stationPoints);
    upsert("records", recordPoints);
    if (!map.getLayer("nb-fill")) {
      map.addLayer({
        id: "nb-fill",
        type: "fill",
        source: "neighborhoods",
        // A faint tint keeps the selected planning area readable under the blocks; it also keeps
        // the layer "rendered", which hit-testing for the hover label and click relies on.
        paint: { "fill-color": "#6E5546", "fill-opacity": ["case", ["==", ["get", "id"], id], 0.08, 0.02] },
      });
      map.addLayer({
        id: "nb-line",
        type: "line",
        source: "neighborhoods",
        paint: {
          "line-color": ["case", ["==", ["get", "id"], id], "#6E5546", "#C9B7A7"],
          "line-width": ["case", ["==", ["get", "id"], id], 2, 1],
        },
      });
      map.addLayer({
        id: "records-circle",
        type: "circle",
        source: "records",
        paint: {
          "circle-radius": 3,
          "circle-color": "#9A7B64",
          "circle-opacity": 0.55,
          "circle-stroke-color": "#6E5546",
          "circle-stroke-width": 0.5,
        },
      });
      map.addLayer({
        id: "stations-circle",
        type: "circle",
        source: "stations",
        paint: {
          "circle-radius": 9,
          "circle-color": "#FFFFFF",
          "circle-stroke-color": "#2E2E2E",
          "circle-stroke-width": 2,
        },
      });
      map.addLayer({
        id: "stations-t",
        type: "symbol",
        source: "stations",
        layout: {
          "text-field": "T",
          "text-font": ["Noto Sans Bold"],
          "text-size": 11,
          "text-allow-overlap": true,
        },
        paint: { "text-color": "#2E2E2E" },
      });
      map.addLayer({
        id: "stations-name",
        type: "symbol",
        source: "stations",
        minzoom: 15,
        layout: {
          "text-field": ["get", "name"],
          "text-font": ["Noto Sans Bold"],
          "text-size": 10,
          "text-offset": [0, 1.4],
          "text-anchor": "top",
          "text-transform": "uppercase",
          "text-letter-spacing": 0.08,
        },
        paint: {
          "text-color": "#2E2E2E",
          "text-halo-color": "#FBF7F2",
          "text-halo-width": 1.5,
        },
      });
      const popup = new maplibregl.Popup({
        closeButton: false,
        closeOnClick: false,
        className: "map-tooltip",
        offset: 8,
      });
      // Hit-test on every move/click; names are inserted as text nodes, never as HTML.
      const hit = (point: maplibregl.PointLike, layer: string) =>
        map.queryRenderedFeatures(point, { layers: [layer] })[0]?.properties ?? null;
      map.on("mousemove", (e) => {
        const props = hit(e.point, "nb-fill");
        if (props) popup.setLngLat(e.lngLat).setDOMContent(textNode(String(props.name ?? ""))).addTo(map);
        else popup.remove();
      });
      map.on("mouseout", () => popup.remove());
      map.on("click", (e) => {
        const record = hit(e.point, "records-circle");
        if (record?.id) {
          setSelected(String(record.id));
          return;
        }
        const polygon = hit(e.point, "nb-fill");
        if (polygon?.name) actions.current.onAreaChange?.(String(polygon.name));
      });
    } else {
      map.setPaintProperty("nb-line", "line-color", [
        "case",
        ["==", ["get", "id"], id],
        "#6E5546",
        "#C9B7A7",
      ]);
      map.setPaintProperty("nb-line", "line-width", ["case", ["==", ["get", "id"], id], 2, 1]);
      map.setPaintProperty("nb-fill", "fill-opacity", ["case", ["==", ["get", "id"], id], 0.08, 0.02]);
    }
    for (const layer of ["stations-circle", "stations-t", "stations-name"])
      map.setLayoutProperty(layer, "visibility", stations ? "visible" : "none");
    map.setLayoutProperty("records-circle", "visibility", records ? "visible" : "none");
  }, [data, ready, id, area, records, stations]);
  /** Extruded blocks for the selected area, coloured by a hash of the footprint id. */
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready) return;
    const fc: GeoJSON.FeatureCollection = footprints ?? {
      type: "FeatureCollection",
      features: [],
    };
    const existing = map.getSource("footprints") as maplibregl.GeoJSONSource | undefined;
    if (existing) existing.setData(fc);
    else {
      map.addSource("footprints", { type: "geojson", data: fc });
      map.addLayer(
        {
          id: "blocks",
          type: "fill-extrusion",
          source: "footprints",
          paint: {
            "fill-extrusion-color": ["get", "color"],
            "fill-extrusion-height": ["get", "height"],
            "fill-extrusion-base": 0,
            "fill-extrusion-opacity": 0.95,
          },
        },
        map.getLayer("nb-fill") ? "nb-fill" : undefined,
      );
    }
  }, [footprints, ready]);
  /** Camera on area change: Level 1 framing of the planning polygon (or the illustrative centre). */
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready || !data) return;
    if (feature?.bbox) {
      frameBounds(map, feature.bbox as LngLatBoundsLike, 48, 14.5, duration);
    } else if (homes.length) {
      const bounds = homes.map(samplePosition).reduce(
        (b, p) => b.extend(p),
        new maplibregl.LngLatBounds(samplePosition(homes[0]), samplePosition(homes[0])),
      );
      frameBounds(map, bounds, 80, 14.5, duration);
    } else {
      const center = areaCenters[area] ?? [-71.12, 42.35];
      map.easeTo({ center, zoom: areaCenters[area] ? 14 : 12.5, pitch: 55, bearing: -30, duration });
    }
    // Homes are intentionally not a dependency: selecting a card must not move the camera.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data, ready, feature, area, duration]);
  /** Sub-area labels (Level 1 only) as DM Sans HTML markers; clicking drops to street level. */
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready || level !== 1) return;
    const markers = (subAreas[id] ?? []).map((sub: SubArea) => {
      const button = document.createElement("button");
      button.className = "sub-area-label";
      button.type = "button";
      button.textContent = sub.name;
      button.setAttribute("aria-label", "Drop to street level at " + sub.name);
      button.addEventListener("click", (event) => {
        event.stopPropagation();
        map.easeTo({ center: [sub.longitude, sub.latitude], zoom: 16.6, pitch: 55, bearing: -30, duration });
      });
      const marker = new maplibregl.Marker({ element: button, anchor: "center" })
        .setLngLat([sub.longitude, sub.latitude])
        .addTo(map);
      return { marker, element: button, fan: 0 };
    });
    const dispose = layoutMarkers(map, markers, "hide");
    return () => {
      dispose();
      markers.forEach((m) => m.marker.remove());
    };
  }, [ready, id, level, duration]);
  /** Ballpark placeholder on Fenway Park's footprint, and a few trees along park edges at Level 2. */
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready || !footprints) return;
    const markers: maplibregl.Marker[] = [];
    const park = footprints.features.find((f) => f.properties?.id === fenwayParkFootprintId);
    // The ballpark footprint is a MultiPolygon in the source; use the largest part's outer ring.
    const ring =
      park?.geometry.type === "Polygon"
        ? park.geometry.coordinates[0]
        : park?.geometry.type === "MultiPolygon"
          ? [...park.geometry.coordinates].sort((a, b) => b[0].length - a[0].length)[0][0]
          : null;
    if (ring) {
      const [lng, lat] = ring
        .reduce(([x, y], [px, py]) => [x + px, y + py], [0, 0])
        .map((v) => v / ring.length);
      const wrap = document.createElement("div");
      wrap.className = "city-icon-marker";
      const img = document.createElement("img");
      img.src = publicAsset("map/ballpark.svg");
      img.alt = "Fenway Park (ballpark placeholder)";
      wrap.append(img);
      markers.push(new maplibregl.Marker({ element: wrap }).setLngLat([lng, lat]).addTo(map));
    }
    if (level === 2) {
      const parks = map.queryRenderedFeatures({ layers: ["park"] }).slice(0, 12);
      for (const p of parks) {
        const ring =
          p.geometry.type === "Polygon"
            ? p.geometry.coordinates[0]
            : p.geometry.type === "MultiPolygon"
              ? p.geometry.coordinates[0][0]
              : null;
        if (!ring?.length) continue;
        const wrap = document.createElement("div");
        wrap.className = "city-icon-marker is-tree";
        const img = document.createElement("img");
        img.src = publicAsset("map/tree.svg");
        img.alt = "";
        wrap.append(img);
        markers.push(
          new maplibregl.Marker({ element: wrap, anchor: "bottom" })
            .setLngLat(ring[0] as [number, number])
            .addTo(map),
        );
      }
    }
    return () => markers.forEach((m) => m.remove());
  }, [ready, footprints, level]);
  /** Price pins as HTML markers so the existing button CSS, focus and aria state carry over. */
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready) return;
    const markers = homes.map((h) => {
      const peers = homes.filter((item) =>
        h.listing && item.listing
          ? item.listing.latitude === h.listing.latitude &&
            item.listing.longitude === h.listing.longitude
          : item.area === h.area,
      );
      const button = document.createElement("button");
      button.className = "home-price-pin" + (h.id === selectedHomeId ? " is-active" : "");
      button.type = "button";
      button.append(textNode(money(h.rent)));
      if (level === 2) {
        const street = streetToken(h);
        const small = document.createElement("small");
        small.textContent = h.beds + " BD" + (street ? " · " + street.toUpperCase() : "");
        button.append(small);
      }
      button.setAttribute(
        "aria-label",
        "Select " + h.title + (h.listing ? " listing snapshot on map" : " sample home on map"),
      );
      button.setAttribute("aria-pressed", String(h.id === selectedHomeId));
      button.addEventListener("click", (event) => {
        event.stopPropagation();
        actions.current.onHomeSelect?.(h.id);
      });
      const fan = (peers.findIndex((item) => item.id === h.id) - (peers.length - 1) / 2) * 92;
      const marker = new maplibregl.Marker({ element: button, anchor: "center", offset: [fan, 0] })
        .setLngLat(samplePosition(h))
        .addTo(map);
      return { marker, element: button, fan };
    });
    // Selected pin first so it is never pushed aside by its neighbours.
    markers.sort((a, b) => Number(b.element.classList.contains("is-active")) - Number(a.element.classList.contains("is-active")));
    const dispose = layoutMarkers(map, markers, "stack");
    return () => {
      dispose();
      markers.forEach((m) => m.marker.remove());
    };
  }, [homes, selectedHomeId, ready, level]);
  /** Camera retention: pan only when the selected home sits outside the padded view. */
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready || !home) return;
    const check = () => {
      const point = samplePosition(home);
      const canvas = map.getCanvas();
      const px = map.project(point);
      const padX = canvas.clientWidth * 0.15,
        padY = canvas.clientHeight * 0.15;
      if (
        px.x < padX ||
        px.y < padY ||
        px.x > canvas.clientWidth - padX ||
        px.y > canvas.clientHeight - padY
      )
        map.easeTo({ center: point, duration: reduceMotion ? 0 : 500 });
    };
    // A new easeTo cancels the one in flight, so wait for an area/homes framing animation to end,
    // then check once; otherwise check now.
    if (map.isMoving()) {
      map.once("moveend", check);
      return () => {
        map.off("moveend", check);
      };
    }
    check();
  }, [home, ready, reduceMotion]);
  /**
   * @summary Walk mode: camera on the nearest road centreline, ~8 m steps, turns at crossings.
   * Syntax: `map.querySourceFeatures("openmaptiles", { sourceLayer })` reads road and name lines
   *   out of the already-loaded vector tiles; refs hold the latest handlers for map listeners.
   * Logic: enter = snap the tapped point to a road, save the camera, raise maxPitch to 85, set a
   *   cream sky and solid shaded walls, then ease to pitch 82 / zoom 19 facing along the street.
   *   Step = move along the centreline (crossing vertices, stopping at the segment end); at every
   *   position the HUD lists other roads within 8 m as turn chips. Exit = restore paint, maxPitch
   *   and the saved camera. Phones: a large canvas (DPR × area) or under ~30 fps for two seconds
   *   drops to pitch 65 with a "Simplified view" note; the core map never depends on this mode.
   * Connection: brief 02 §6a. Roads come from OpenFreeMap tiles (OpenStreetMap data), the same
   *   source the basemap draws, so no new data is fetched and nothing is invented.
   */
  const walkDuration = reduceMotion ? 0 : 250;
  const readRoads = (map: MapLibreMap) => {
    const lineFeatures = map.querySourceFeatures("openmaptiles", {
      sourceLayer: "transportation",
      filter: [
        "all",
        ["!=", ["get", "brunnel"], "tunnel"],
        ["in", ["get", "class"], ["literal", ["motorway", "trunk", "primary", "secondary", "tertiary", "minor", "residential", "living_street", "service", "pedestrian"]]],
      ],
    });
    const nameFeatures = map.querySourceFeatures("openmaptiles", { sourceLayer: "transportation_name" });
    roads.current = {
      lines: toLines(lineFeatures),
      names: nameFeatures.flatMap((f) => {
        const name = f.properties?.name;
        if (!name) return [];
        return toLines([f]).map((l) => ({ name: String(name), coords: l.coords }));
      }),
    };
  };
  const describe = (pos: Pos, steps: number, simplified: boolean, ended: boolean): WalkState => {
    const point = pointOf(pos);
    return {
      pos,
      heading: headingOf(pos),
      street: nameNear(point, roads.current.names),
      turns: turnsAt(point, pos.line, roads.current.lines, roads.current.names),
      steps,
      simplified,
      ended,
    };
  };
  const moveCamera = (state: WalkState, duration: number) => {
    const map = mapRef.current;
    if (!map) return;
    map.easeTo({
      center: pointOf(state.pos),
      bearing: state.heading,
      pitch: state.simplified ? 65 : 82,
      zoom: state.simplified ? 18.5 : 19,
      duration,
    });
  };
  const applyWalk = (state: WalkState, duration = walkDuration) => {
    walkRef.current = state;
    setWalk(state);
    moveCamera(state, duration);
  };
  const enterWalk = (point: Coord) => {
    const map = mapRef.current;
    if (!map || walkRef.current) return;
    readRoads(map);
    const pos = snapToRoad(point, roads.current.lines);
    if (!pos) {
      setWalkNotice("No street centreline within reach here; zoom to a street and try again.");
      return;
    }
    setWalkNotice("");
    const c = map.getCenter();
    savedCamera.current = { center: [c.lng, c.lat], zoom: map.getZoom(), pitch: map.getPitch(), bearing: map.getBearing() };
    map.setMaxPitch(85);
    map.setSky({
      "sky-color": "#F0E6DF",
      "horizon-color": "#E5D1C4",
      "fog-color": "#EFE6D9",
      "sky-horizon-blend": 0.6,
      "horizon-fog-blend": 0.8,
      "fog-ground-blend": 0.9,
      "atmosphere-blend": 1,
    });
    if (map.getLayer("blocks")) {
      map.setPaintProperty("blocks", "fill-extrusion-opacity", 1);
      map.setPaintProperty("blocks", "fill-extrusion-vertical-gradient", true);
    }
    const canvas = map.getCanvas();
    const heavy = window.devicePixelRatio * canvas.clientWidth * canvas.clientHeight > 3.5e6;
    applyWalk(describe(pos, 0, heavy, false), reduceMotion ? 0 : 600);
    if (!heavy) {
      // Two-second frame-rate probe; under ~30 fps the view simplifies itself.
      let frames = 0;
      const start = performance.now();
      const tick = () => {
        frames++;
        if (performance.now() - start < 2000) requestAnimationFrame(tick);
        else if (frames / 2 < 30 && walkRef.current && !walkRef.current.simplified)
          applyWalk({ ...walkRef.current, simplified: true });
      };
      requestAnimationFrame(tick);
    }
  };
  // Keep the map's dblclick listener pointing at the latest closure (refs are written in effects).
  useEffect(() => {
    enterWalkRef.current = enterWalk;
  });
  const exitWalk = () => {
    const map = mapRef.current;
    const saved = savedCamera.current;
    walkRef.current = null;
    setWalk(null);
    if (!map) return;
    if (map.getLayer("blocks")) {
      map.setPaintProperty("blocks", "fill-extrusion-opacity", 0.95);
      map.setPaintProperty("blocks", "fill-extrusion-vertical-gradient", false);
    }
    map.easeTo({ ...(saved ?? {}), pitch: Math.min(saved?.pitch ?? 55, 65), duration: reduceMotion ? 0 : 500 });
    map.once("moveend", () => map.setMaxPitch(65));
    if (reduceMotion) map.setMaxPitch(65);
  };
  const stepWalk = (direction: 1 | -1) => {
    const state = walkRef.current;
    if (!state) return;
    const facing = state.pos.dir;
    const moved = stepAlong({ ...state.pos, dir: direction === 1 ? facing : ((-facing) as 1 | -1) }, WALK_STEP_METRES);
    const pos: Pos = { ...moved.pos, dir: facing }; // keep facing the same way when backing up
    applyWalk(describe(pos, state.steps + 1, state.simplified, moved.ended && direction === 1));
  };
  const takeTurn = (turn: Turn) => {
    const state = walkRef.current;
    if (!state) return;
    applyWalk(describe(turn.pos, state.steps + 1, state.simplified, false), reduceMotion ? 0 : 400);
  };
  useEffect(() => {
    if (!walk) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") exitWalk();
      else if (e.key === "ArrowUp") stepWalk(1);
      else if (e.key === "ArrowDown") stepWalk(-1);
      else if (e.key === "ArrowLeft" && walk.turns[0]) takeTurn(walk.turns[0]);
      else if (e.key === "ArrowRight" && walk.turns.length) takeTurn(walk.turns[walk.turns.length - 1]);
      else return;
      e.preventDefault();
    };
    let touchY: number | null = null;
    const onTouchStart = (e: TouchEvent) => {
      touchY = e.touches[0]?.clientY ?? null;
    };
    const onTouchEnd = (e: TouchEvent) => {
      const end = e.changedTouches[0]?.clientY;
      if (touchY === null || end === undefined) return;
      if (touchY - end > 30) stepWalk(1);
      else if (end - touchY > 30) stepWalk(-1);
      touchY = null;
    };
    const stage = node.current;
    window.addEventListener("keydown", onKey);
    stage?.addEventListener("touchstart", onTouchStart, { passive: true });
    stage?.addEventListener("touchend", onTouchEnd);
    return () => {
      window.removeEventListener("keydown", onKey);
      stage?.removeEventListener("touchstart", onTouchStart);
      stage?.removeEventListener("touchend", onTouchEnd);
    };
    // Handlers read the latest state through walkRef; `walk` is the re-subscription trigger.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [walk]);
  const property = data?.properties.find(
    (p) => p.id === selected && (area === "All areas" || p.neighborhoodId === id),
  );
  const properties =
    data?.properties.filter(
      (p) =>
        (area === "All areas" || p.neighborhoodId === id) &&
        (!inView || inView.includes(p.id)),
    ) ?? [];
  // No planning polygon (Brookline) means the MBTA join never ran there: unknown, not zero.
  const stationCount = data
    ? area === "All areas"
      ? data.amenities.length
      : feature
        ? data.amenities.filter((s) => s.neighborhoodId === id).length
        : null
    : null;
  const minRent = homes.length ? Math.min(...homes.map((h) => h.rent)) : null;
  const zoomTo = (direction: 1 | -1) => {
    const map = mapRef.current;
    if (!map) return;
    if (direction === 1 && level === 1) {
      const target = subAreas[id]?.[0];
      map.easeTo({
        center: target ? [target.longitude, target.latitude] : map.getCenter(),
        zoom: 16.6,
        pitch: 55,
        bearing: -30,
        duration,
      });
    } else if (direction === -1 && level === 2 && feature?.bbox) {
      frameBounds(map, feature.bbox as LngLatBoundsLike, 48, 14.5, duration);
    } else map.easeTo({ zoom: map.getZoom() + direction, duration });
  };
  const recenter = () => {
    const map = mapRef.current;
    if (!map) return;
    if (homes.length) {
      const bounds = homes.map(samplePosition).reduce(
        (b, p) => b.extend(p),
        new maplibregl.LngLatBounds(samplePosition(homes[0]), samplePosition(homes[0])),
      );
      frameBounds(map, bounds, 70, 14.5, duration);
    } else if (feature?.bbox) frameBounds(map, feature.bbox as LngLatBoundsLike, 48, 14.5, duration);
    else map.easeTo({ center: areaCenters[area] ?? [-71.12, 42.35], zoom: 12.5, pitch: 55, bearing: -30, duration });
  };
  const hintTarget = subAreas[id]?.[0]?.name;
  return (
    <section className="geography-panel city-panel" aria-label="Real Boston neighborhood map">
      <div className="map-layer-pills" aria-label="Map layers">
        {onHomeSelect && (
          <span className="home-layer-pill">
            ⌂ {homes.length} {home?.listing ? "snapshot" : "sample"} matches
          </span>
        )}
        <button aria-pressed={stations} onClick={() => setStations((v) => !v)}>
          ◎ Transit
        </button>
        <button aria-pressed={records} onClick={() => setRecords((v) => !v)}>
          ◌ Public records
        </button>
      </div>
      {error ? (
        <p role="alert">
          {error} <button onClick={() => setRetry((n) => n + 1)}>Retry map</button>
        </p>
      ) : !data ? (
        <p role="status">Loading neighborhood geography…</p>
      ) : null}
      <div className="city-stage" data-level={level}>
        <div
          ref={node}
          className="city-map"
          data-zoom={zoom}
          aria-label="Stylized 3D map of real building footprints, parks, transit and sample listings"
        />
        {/*
          Syntax: overlays are plain HTML absolutely positioned over the WebGL canvas.
          Logic: header card (eyebrow, area, one-line description, chips), zoom controls with the
            drop-to-street hint, legend and the honesty footer label.
          Connection: chips read live counts from /api/map and the current home list.
        */}
        <article className="city-card" aria-label="Selected area summary">
          <span className="mono">NESTQ · YOU PICKED</span>
          <h3>{area === "All areas" ? "Boston" : area}</h3>
          {/* Only researched profiles have a one-liner; the generic fallback text is not shown. */}
          {areaProfiles.some((item) => item.name === area) && <p>{profile.vibe}</p>}
          <div className="city-chips">
            {level === 2 && !walk && (
              <button
                className="city-chip is-brand walk-enter"
                onClick={() => {
                  const c = mapRef.current?.getCenter();
                  if (c) enterWalk([c.lng, c.lat]);
                }}
              >
                Walk this street
              </button>
            )}
            {onHomeSelect && <span className="city-chip">{homes.length} homes</span>}
            <span className="city-chip">
              {stationCount === null
                ? "T stops unknown"
                : stationCount + (area === "All areas" ? " T stops in Boston" : " T stops")}
            </span>
            {minRent !== null && (
              <span className="city-chip is-brand">From {money(minRent)}</span>
            )}
          </div>
        </article>
        <div className="city-controls">
          {level === 1 && hintTarget && (
            <span className="city-hint">
              Tap + or <strong>{hintTarget}</strong> to drop to street level
            </span>
          )}
          <div className="city-zoom" role="group" aria-label="Zoom">
            <button
              className={level === 2 ? "is-quiet" : ""}
              aria-label="Zoom in"
              onClick={() => zoomTo(1)}
            >
              +
            </button>
            <button
              className={level === 1 ? "is-quiet" : ""}
              aria-label="Zoom out"
              onClick={() => zoomTo(-1)}
            >
              −
            </button>
          </div>
        </div>
        <ul className="city-legend" aria-label="Map legend">
          <li>
            <i style={{ background: "#fff", borderRadius: "50%" }} />{" "}
            {homes.some((h) => h.listing) ? "Listing snapshot" : "Sample home"} · availability unverified
          </li>
          <li>
            <i style={{ background: "#6E5546" }} /> Selected
          </li>
          <li>
            <i style={{ background: "#A7C98A" }} /> Parks
          </li>
          <li>
            <i style={{ background: "#6FA8DC" }} /> Water
          </li>
          <li>
            <i style={{ background: "#2F6B3A" }} /> Ballpark
          </li>
        </ul>
        {walkNotice && !walk && <p className="walk-notice">{walkNotice}</p>}
        {/*
          Syntax: data-steps / data-heading expose walk state for tests without parsing text.
          Logic: street name, forward/back, named turn chips, end-of-street note, Street View link
            and an always-visible "Back to map" (Escape also exits).
          Connection: handlers above; the link reuses the §6b Street View URL at the current point.
        */}
        {walk && (
          <div
            className="walk-hud"
            role="group"
            aria-label="Walk mode"
            data-steps={walk.steps}
            data-heading={Math.round(walk.heading)}
            data-simplified={walk.simplified}
          >
            <div className="walk-hud-head">
              <span className="mono">
                {area === "All areas" ? "BOSTON" : area.toUpperCase()} › STREET VIEW ·{" "}
                {walk.street ?? "Unnamed street"}
              </span>
              {walk.simplified && <span className="walk-banner">Simplified view on this device</span>}
            </div>
            <div className="walk-controls">
              <button onClick={() => stepWalk(-1)} aria-label="Step back">
                ↓ Back
              </button>
              <button onClick={() => stepWalk(1)} aria-label="Step forward">
                ↑ Forward
              </button>
              <button className="walk-exit" onClick={exitWalk}>
                Back to map
              </button>
            </div>
            {walk.turns.length > 0 && (
              <div className="walk-turns" aria-label="Turns">
                {walk.turns.map((t) => (
                  <button key={t.pos.line.id + t.pos.dir} onClick={() => takeTurn(t)}>
                    ↳ {t.name ?? "Unnamed road"} · {Math.round(t.heading)}°
                  </button>
                ))}
              </div>
            )}
            {walk.ended && <span className="small">End of this street segment. Pick a turn or step back.</span>}
            <a
              href={`https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=${pointOf(walk.pos)[1]},${pointOf(walk.pos)[0]}`}
              target="_blank"
              rel="noopener noreferrer"
            >
              See the street ↗ <small>Opens Google Maps</small>
            </a>
          </div>
        )}
        <button className="map-recenter city-recenter" aria-label="Recenter map" onClick={recenter}>
          ↗ <span>Recenter</span>
        </button>
        <span className="city-footer-label">
          Stylized · real geometry · {homes.some((h) => h.listing) ? "dated listing records" : "sample listings"}
          <small>© OpenFreeMap © OpenMapTiles Data from OpenStreetMap · Footprints: MassGIS</small>
        </span>
      </div>
      {home && onHomeSelect && (
        <article className="map-home-preview" aria-label="Selected map home">
          <div>
            <span className="mono">
              {home.listing ? "MAPC SEPT 2026 · SOURCE POINT APPROXIMATE" : "SAMPLE HOME · APPROXIMATE AREA PIN"}
            </span>
            <h3>
              {home.title} <span>↗</span>
            </h3>
            <p>
              {home.area} · {home.beds} bed · {money(home.rent)} / month
            </p>
          </div>
          {onHomeOpen && <button onClick={() => onHomeOpen(home.id)}>View home →</button>}
        </article>
      )}
      {onHomeSelect && (
        <p className="map-disclaimer">
          {home?.listing
            ? "Price pins match dated MAPC listing records. Coordinates may be approximate; no unit address or current availability is verified. Public-record evidence stays separate."
            : "Price pins match the illustrative home cards. Locations show approximate areas, not verified rental addresses. Public records stay separate."}
        </p>
      )}
      {data && (
        <>
          <div className="map-source-strip">
            <span>Planning boundaries · captured {data.capturedAt.slice(0, 10)}</span>
            <span>Building blocks: MassGIS footprints, uniform 10 m default height (not measured).</span>
            <span>Rental availability and routed travel times unknown.</span>
          </div>
          {records && (
            <>
              <label className="record-select-label">
                Recorded addresses in this map view ({properties.length})
                <select
                  value={properties.some((p) => p.id === selected) ? selected : ""}
                  onChange={(e) => setSelected(e.target.value)}
                >
                  <option value="">Select a public-record address</option>
                  {properties.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.address}
                    </option>
                  ))}
                </select>
              </label>
              {property && (
                <article className="record-detail">
                  <h3>{property.address}</h3>
                  <p>
                    Parcel: {property.parcelId ?? "Unknown"} · Current rent: unknown · Availability: unknown
                  </p>
                  <p>
                    {property.coordinateMethod} Public-record address, not an advertised home. Unit
                    responsibility and repair status unknown.
                  </p>
                </article>
              )}
            </>
          )}
          <p className="map-source-links">
            {data.sources.map((s) => (
              <a key={s.id} href={s.url} target="_blank" rel="noreferrer">
                {s.label} ↗
              </a>
            ))}
            <a href="https://www.mass.gov/info-details/massgis-data-building-structures-2-d" target="_blank" rel="noreferrer">
              MassGIS Building Structures ↗
            </a>
            <a href="https://openfreemap.org" target="_blank" rel="noreferrer">
              OpenFreeMap ↗
            </a>
          </p>
          {area !== "All areas" && !data.coverage.includes(id) && (
            <p className="small">Housing evidence coverage for {area} is unknown.</p>
          )}
        </>
      )}
    </section>
  );
}
