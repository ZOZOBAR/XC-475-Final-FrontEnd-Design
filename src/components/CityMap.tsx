import { safeHttpUrl, streetViewUrl } from "../data/safe";
import { lazy, Suspense, useEffect, useId, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import * as maplibregl from "maplibre-gl";
import type { LngLatBoundsLike, Map as MapLibreMap } from "maplibre-gl";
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
import { apiGet, areaId, isBlock, isEvaluation, isReportsPage, type Block, type Evaluation, type MapData, type ReportsPage } from "../data/api";
import { money, bedsLabel, type Home } from "../data/demo";
import { areaProfile, areaProfiles } from "../data/evidence";
import { subAreas, type SubArea } from "../data/subAreas";
import { publicAsset } from "../data/assets";
import { destinations, resetSharedMapData, sharedMapData, useBuildingStatus, useDestination, type Destination } from "../data/shared";
import { StatusLabel } from "./StatusLabel";
import { MiniMap } from "./MiniMap";
import { Emoji, InfoTip } from "./BrandUi";
import { areaPhoto } from "../pages/HomeCard";
import { matchedAddress } from "../data/evidenceText";
import { SaveHeart } from "./SaveHeart";
import { MapSearch } from "./MapSearch";
import { WeatherLayer } from "./WeatherLayer";
import { LiveStrip } from "./LiveStrip";
import { applyAtmosphere, baseStyle, ensureWindowImages, phaseColor } from "./cityStyle";
import { useLiveCity } from "../live/useLiveCity";
import { bostonClock, dayPhase, sunTimes, type DayPhase } from "../live/sun";
import { lineColor } from "../live/mbta";
import {
  clusterPins,
  compassWord,
  daysSince,
  directionFacts,
  footprintCentre,
  heightSourceLabel,
  heightStats,
  insideFootprint,
  kmLabel,
  metresToFootprint,
  nearestPlace,
  relativeArrow,
  turnAngle,
} from "./mapGame";
import { nextFlags } from "../map/nextFlags";
import { act, isWalkMove } from "../map/actions";
import { remoteState, startRemoteSwitch, subscribeRemote } from "../map/remoteSwitch";
import "./GeographyMap.css";
import "./CityMap.css";
/**
 * @summary The map upgrade (brief 16), loaded only when its master switch is on.
 * Syntax: `lazy(() => import(...))` puts src/map/MapNext.tsx and everything it uses in its own
 *   chunk; `nextFlags()` reads the owner config and Ved's URL overrides once.
 * Logic: with the switch off (the default) nothing is fetched and this file behaves as before.
 * Connection: src/map/nextConfig.ts (the switch), src/map/MapNext.tsx (the one mount point below).
 */
const mapNext = nextFlags();
const MapNext = lazy(() => import("../map/MapNext"));
import {
  bearing as bearingBetween,
  headingOf,
  metres,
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
 * @summary Footprint and amenity GeoJSON files as hashed asset URLs.
 * Syntax: `import.meta.glob(..., { query: "?url", import: "default", eager: true })` makes Vite copy
 *   each matching file into dist/assets and hand back its URL at build time, so the footprints
 *   never enter the JavaScript bundle and the repo keeps a single reviewed copy.
 * Logic: "fenway.geojson" is the Fenway footprint file and "fenway-amenities.geojson" its grocery
 *   and café points; `assetUrl(id, suffix)` finds either. Pilot ids are the footprint file names.
 * Connection: produced by scripts/download-footprints.mjs; loaded lazily per selected area below.
 */
const footprintFiles = import.meta.glob(
  "../../backend/data/footprints/*.geojson",
  { query: "?url", import: "default", eager: true },
) as Record<string, string>;
const assetUrl = (id: string, suffix = "") =>
  Object.entries(footprintFiles).find(([path]) => path.endsWith("/" + id + suffix + ".geojson"))?.[1];
const footprintIds = Object.keys(footprintFiles)
  .map((path) => path.split("/").pop()!.replace(".geojson", ""))
  .filter((name) => !name.endsWith("-amenities"));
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
// MapLibre hides its "click the map to zoom" hint 100 ms after a blocked gesture; see liftGuard.
const GESTURE_HINT_MS = 150;
const SCROLL_HINT = "Click the map to zoom · use two fingers on touch";
const textNode = (text: string) => {
  const element = document.createElement("span");
  element.textContent = text;
  return element;
};
const noHomes: Home[] = [];
const noVehicles: import("../live/mbta").Vehicle[] = [];
const readStored = (key: string) => {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
};
const isoDaysAgo = (days: number) => new Date(Date.now() - days * 86400000).toISOString().slice(0, 10);
/**
 * @summary Walk-mode state (brief 02 §6a, reworked by brief 04 §A5).
 * Syntax: `Pos` comes from walkMode.ts (line + segment + fraction + direction); `chips` are the
 *   turn options with a ready-made label; `ahead` lists what lies straight on.
 * Logic: `steps` counts discrete moves and turns (kept for the existing specs), `metres` the
 *   total distance walked including continuous motion; `simplified` is the low-power view;
 *   `ended` is true when the street ran out and no road continues straight.
 * Connection: CityMap renders the HUD from this and moves the camera on every change.
 */
type Chip = Turn & { label: string };
type WalkState = {
  pos: Pos;
  heading: number;
  street: string | null;
  turns: Chip[];
  ahead: string[];
  steps: number;
  metres: number;
  simplified: boolean;
  ended: boolean;
  moving: boolean;
};
const WALK_STEP_METRES = 8;
const WALK_SPEED = 1.4; // metres per second, an ordinary walking pace
type TimeMode = "auto" | DayPhase;
const timeModes: TimeMode[] = ["auto", "day", "dusk", "night"];
/* Dec 7 (emoji map, Figma 883:159 row 11): the time chip uses the same Fluent suns and moon as the
   weather card instead of text glyphs that render differently per device. Connection: time-toggle below. */
const timeIcon: Record<DayPhase, string> = { day: "sun", dusk: "sunset", night: "crescent_moon" };
type BuildingFocus = {
  id: string;
  height: number | null;
  heightSource: string;
  listings: number;
  stop: { name: string; km: string } | null;
  address: string | null;
  record: Block<{ items: unknown[] }> | "loading" | "failed" | null;
};
/**
 * @summary Frames a bounding box at the isometric pitch/bearing, shrinking padding on small canvases.
 * Syntax: `cameraForBounds` returns undefined when padding leaves no room (MapLibre's own rule);
 *   the loop retries with smaller paddings, then falls back to the bounds' centre.
 * Logic: phones have a ~320 px wide canvas, so a desktop padding of 80 px would silently keep the
 *   camera where it was and leave pins off screen; this keeps every pin framed on any size.
 * Connection: used for area framing, "All areas" home framing, clusters and the Recenter button.
 */
function frameBounds(map: MapLibreMap, bounds: LngLatBoundsLike, padding: number, maxZoom: number, duration: number, pitch = 55) {
  // The header card sits over the top-left of the canvas; extra top padding keeps pins below it.
  const card = map.getContainer().parentElement?.querySelector<HTMLElement>(".city-card");
  const top = card ? Math.min(card.offsetHeight, 150) + 24 : 0;
  for (const pad of [padding, padding / 2, 16]) {
    const camera = map.cameraForBounds(bounds, {
      padding: { top: pad + top, bottom: pad, left: pad, right: pad },
      maxZoom,
      bearing: -30,
    });
    if (camera) {
      map.easeTo({ ...camera, pitch, bearing: -30, duration });
      return;
    }
  }
  const b = maplibregl.LngLatBounds.convert(bounds);
  map.easeTo({ center: b.getCenter(), zoom: 12.5, pitch, bearing: -30, duration });
}
/**
 * @summary Keeps HTML markers tappable when the camera squeezes them together.
 * Syntax: `map.project()` turns a lng/lat into canvas pixels; `getBoundingClientRect` measures the
 *   rendered element; the function returns a disposer that removes the listeners.
 * Logic: after every camera move, walk the markers in order and compare boxes. "rows" (price
 *   pins, already sorted selected-first then by price) pushes an overlapping pin down one row at
 *   a time, up to three rows, so prices stay readable (brief 04 §A3). "hide" (sub-area pills)
 *   hides and disables the later label, like a tile renderer does with colliding symbols.
 * Connection: used by the pins and sub-area label effects below; without it the mobile specs
 *   could not click a pin because another pin sat on top of it.
 */
function layoutMarkers(
  map: MapLibreMap,
  items: { marker: maplibregl.Marker; element: HTMLElement; fan: number }[],
  mode: "rows" | "hide",
) {
  const layout = (e?: unknown) => {
    if (isWalkMove(e)) return; // skip the walk engine's per-frame moves (src/map/actions.ts)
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
      if (mode === "rows") for (let row = 0; row < 3 && hits(); row++) dy += h + 4;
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
 * @summary One HUD number with its "as of" note reachable by mouse, keyboard and touch (§C15).
 * Syntax: a real `<button>` with `aria-describedby` pointing at a `role="tooltip"` span;
 *   `aria-expanded` mirrors the click-toggled state; CSS also shows the tip on hover and focus.
 * Logic: the number and its status label are always visible; only the date/source note sits in
 *   the tooltip, and tapping the chip pins it open, so nothing essential is hover-only.
 * Connection: used in the header card for the evaluation numbers.
 */
function HudStat({ children, tip }: { children: ReactNode; tip: string }) {
  const [open, setOpen] = useState(false);
  const tipId = useId();
  return (
    <span className="hud-stat">
      <button
        type="button"
        className="city-chip nestq-interactive"
        aria-describedby={tipId}
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        onBlur={() => setOpen(false)}
      >
        {children}
      </button>
      <span role="tooltip" id={tipId} className={open ? "is-open" : ""}>
        {tip}
      </span>
    </span>
  );
}
/**
 * @summary Extra facts for the selected home's map popover (brief 04 §C16).
 * Syntax: a small component so `useBuildingStatus` (a hook) can run per selected listing.
 * Logic: nearest T stop and straight-line km, km to the chosen destination, days since the
 *   listing was observed, and the building-record status from the API. Only real listing
 *   records qualify; sample homes have illustrative pins, so they get no distances.
 * Connection: rendered inside the "Selected map home" article; the same facts appear on the
 *   listing cards in screens.tsx.
 */
function HomeFacts({ home, stations, destination }: { home: Home; stations: MapData["amenities"]; destination: Destination }) {
  const [ref, building] = useBuildingStatus(home);
  if (!home.listing) return null;
  const point: Coord = [home.listing.longitude, home.listing.latitude];
  const stop = nearestPlace(point, stations);
  const days = daysSince(home.listing.observedAt);
  return (
    /* v4.1: two plain facts and the record status; the "observed N days ago" line moved out
       (the listing date is on the home's page). */
    <p className="map-home-facts" ref={ref as React.RefObject<HTMLParagraphElement>} title={days === null ? undefined : "Listing observed " + days + " days ago"}>
      <span>{stop ? stop.place.name + " T · " + kmLabel(point, [stop.place.longitude, stop.place.latitude]) : "Nearest T not available"}</span>
      <span>{destination.name.replace(/ Charles River Campus$/, "")} · {kmLabel(point, [destination.longitude, destination.latitude])} straight line</span>
      <span>Building record: {building ? <StatusLabel status={building.status} /> : "checking…"}</span>
    </p>
  );
}
/**
 * @summary Tilted 2.5D city map: real footprints and heights, parks, water, roads, T stations,
 *   price pins, a game-like navigation layer and Boston's live weather, daylight, trains and bikes.
 * Syntax: React effects own MapLibre's imperative API: one effect creates the map, others add or
 *   update sources, markers and the camera. `useRef` holds the map and the latest callbacks so
 *   handlers never close over stale props.
 * Logic: Level 1 frames the selected planning area at ~zoom 14.5 with sub-area pills and
 *   clustered pins; Level 2 (zoom ≥ 16.2) shows street names, per-pin sublabels, building focus
 *   and walk mode. Wheel zoom only works once the map is focused, so the page keeps scrolling.
 *   The header card collapses to a pill at street level. A minimap, a compass to the chosen
 *   destination, number-key pin cycling and a commute line help orientation. The same `/api/map`
 *   call, public-record and transit toggles, record list and alert/retry pattern as GeographyMap
 *   are kept so every screen and spec keeps working. Nothing shown is invented: a value without
 *   a source renders its status label.
 * Connection: rendered through NeighborhoodMap.tsx with GeographyMap's props. Footprints come from
 *   backend/data/footprints via Vite assets; polygons/stations/records from /api/map; numbers
 *   from /api/neighborhoods/:id/evaluation; live feeds from src/live; sub-area names from
 *   src/data/subAreas.ts.
 */
export function CityMap({
  area,
  onAreaChange,
  homes = noHomes,
  selectedHomeId,
  onHomeSelect,
  onHomeOpen,
  areaClickChangesArea = true,
  livingMap = true,
  savedHomeIds,
  onToggleSave,
}: {
  area: string;
  onAreaChange?: (area: string) => void;
  homes?: Home[];
  selectedHomeId?: string;
  onHomeSelect?: (id: string) => void;
  onHomeOpen?: (id: string) => void;
  /**
   * Syntax: three optional props (brief 14 §A); `= true` keeps the old behaviour for every caller
   *   that does not pass the first one.
   * Logic: `areaClickChangesArea` false = a click on empty map never changes the area (Explore);
   *   `savedHomeIds` + `onToggleSave` let the selected-home card show the same save heart as the
   *   list card. Without them the card has no heart.
   * Connection: ExplorePage passes all three; the Neighborhoods page passes none.
   */
  areaClickChangesArea?: boolean;
  /**
   * Syntax: optional, `= true` above. Logic (Dec 11): false keeps this map classic even when the
   *   living-map switch is on: Explore's map is for picking homes, and the living map's tools,
   *   live chip and aircraft crowded it. Connection: `nxOn` below; ExplorePage passes false.
   */
  livingMap?: boolean;
  savedHomeIds?: string[];
  onToggleSave?: (id: string, heart: HTMLElement) => void;
}) {
  /** The living map is on for this map: the site-wide switch and this caller both allow it. */
  const nxOn = mapNext.on && livingMap;
  const node = useRef<HTMLDivElement>(null),
    panel = useRef<HTMLElement>(null),
    stage = useRef<HTMLDivElement>(null),
    mapRef = useRef<MapLibreMap | null>(null),
    // When MapLibre's wheel/touch guard last blocked a gesture (ms clock); see liftGuard below.
    gestureBlockedAt = useRef(0),
    dataRef = useRef<MapData | null>(null),
    actions = useRef({ onAreaChange, onHomeSelect, areaClick: areaClickChangesArea, selectedId: selectedHomeId ?? "" });
  const [data, setData] = useState<MapData | null>(null),
    [error, setError] = useState(""),
    [retry, setRetry] = useState(0),
    [ready, setReady] = useState(false),
    [zoom, setZoom] = useState(14.5),
    [selected, setSelected] = useState(""),
    [inView, setInView] = useState<string[] | null>(null),
    [records, setRecords] = useState(!onHomeSelect),
    [stations, setStations] = useState(true),
    [homesOn, setHomesOn] = useState(true),
    [placesOn, setPlacesOn] = useState(true),
    [loaded, setLoaded] = useState<Record<string, GeoJSON.FeatureCollection>>({}),
    [walk, setWalk] = useState<WalkState | null>(null),
    [walkNotice, setWalkNotice] = useState(""),
    [mapActive, setMapActive] = useState(false),
    [cardOpen, setCardOpen] = useState<{ auto: boolean; open: boolean } | null>(null),
    [legendOpen, setLegendOpen] = useState<{ auto: boolean; open: boolean } | null>(null),
    [moreOpen, setMoreOpen] = useState(false),
    [groupKey, setGroupKey] = useState(""),
    // Brief 14 §A7: the id of the home whose card was closed (Esc or a click on empty map).
    [dismissedId, setDismissedId] = useState(""),
    // Brief 14 §A2: the homes of the cluster badge that was clicked (null = no list open).
    [clusterList, setClusterList] = useState<string[] | null>(null),
    [timeMode, setTimeMode] = useState<TimeMode>(() => {
      const stored = readStored("nestq-map-time") as TimeMode | null;
      // Brief 18 §4.1 (map upgrade only): ?time= wins for one visit, and "Auto" (Boston's clock) is the default.
      if (nxOn && mapNext.time) return mapNext.time;
      // v4.1: the map is always in the light day palette unless someone picked a time before.
      return stored && timeModes.includes(stored) ? stored : nxOn && mapNext.features.timeWeather ? "auto" : "day";
    }),
    /* Syntax: null means "Live". Logic (brief 18 §4.1, map upgrade only): a weather PREVIEW picked
       in the map's Time / Weather filter, or ?wx= for one visit; it replaces the live preset for
       the map's look only, and the filter labels it as a preview.
       Connection: src/map/TimeWeather.tsx through MapNext's props. */
    [weatherPreview, setWeatherPreview] = useState<"clear" | "cloudy" | "rain" | "snow" | "fog" | null>(() => (nxOn ? mapNext.weather : null)),
    [clock, setClock] = useState(() => new Date()),
    [building, setBuilding] = useState<BuildingFocus | null>(null),
    [evaluation, setEvaluation] = useState<Evaluation | null | "failed">(null),
    [pulse, setPulse] = useState(false),
    [pulseData, setPulseData] = useState<ReportsPage | null | "failed">(null),
    [simplified, setSimplified] = useState(false),
    [view, setView] = useState<{ center: Coord; bearing: number; corners: Coord[] } | null>(null),
    // Brief 16: true while the map upgrade's 3D weather layer is drawing, so the flat canvas rests.
    [nextWeather, setNextWeather] = useState(false),
    // Brief 16: the loaded map as state (a ref may not be read while rendering), set only when the upgrade is on.
    [nextMap, setNextMap] = useState<MapLibreMap | null>(null),
    [full, setFull] = useState(false);
  /**
   * @summary Full-screen map (Dec 7 night, Siyu: "the whole screen becomes the map, nothing else").
   * Syntax: `full` drives the CSS (.is-fullscreen hides everything but the map and one exit button);
   *   the effect asks the browser for real full screen on the map card (requestFullscreen, or the
   *   webkit-prefixed one in older Safari) and listens for fullscreenchange so leaving it by Esc or
   *   the browser's own control also turns `full` off. Body scrolling is paused meanwhile.
   * Logic: where the browser cannot (iPhone Safari), the CSS alone still fills the whole page with the
   *   map. Closing returns the card to its place; the map's ResizeObserver resizes the canvas.
   * Connection: the toolbar button and the exit button below; .is-fullscreen in CityMap.css.
   */
  useEffect(() => {
    if (!full) return;
    type FsEl = HTMLElement & { webkitRequestFullscreen?: () => Promise<void> | void };
    type FsDoc = Document & { webkitFullscreenElement?: Element | null; webkitExitFullscreen?: () => Promise<void> | void };
    const doc = document as FsDoc;
    /* Brief 18 §4.4 (map upgrade only): the Ask NestQ sidebar and its launcher live outside the
       map card, and a browser shows nothing but the full-screen element. So with the upgrade on,
       the PAGE goes full screen and the card fills it by CSS (.is-fullscreen), which lets the
       sidebar open beside the map (rules in src/map/walk.css). With the upgrade off: the card, as before. */
    const el = (nxOn ? document.documentElement : panel.current) as FsEl | null;
    try {
      const go = el?.requestFullscreen?.bind(el) ?? el?.webkitRequestFullscreen?.bind(el);
      const result = go?.();
      if (result && typeof (result as Promise<void>).catch === "function") (result as Promise<void>).catch(() => undefined);
    } catch {
      /* not allowed here: the page-filling CSS still applies */
    }
    let entered = false;
    const onChange = () => {
      const now = doc.fullscreenElement ?? doc.webkitFullscreenElement ?? null;
      if (now) entered = true;
      else if (entered) setFull(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setFull(false);
    const before = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    document.addEventListener("fullscreenchange", onChange);
    document.addEventListener("webkitfullscreenchange", onChange);
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = before;
      document.removeEventListener("fullscreenchange", onChange);
      document.removeEventListener("webkitfullscreenchange", onChange);
      window.removeEventListener("keydown", onKey);
      const active = doc.fullscreenElement ?? doc.webkitFullscreenElement ?? null;
      if (active) {
        try {
          const out = doc.exitFullscreen?.bind(doc) ?? doc.webkitExitFullscreen?.bind(doc);
          const r = out?.();
          if (r && typeof (r as Promise<void>).catch === "function") (r as Promise<void>).catch(() => undefined);
        } catch {
          /* already out */
        }
      }
    };
  }, [full, nxOn]);
  const roads = useRef<{ lines: RoadLine[]; names: NamedLine[]; parks: Coord[] }>({ lines: [], names: [], parks: [] }),
    savedCamera = useRef<{ center: Coord; zoom: number; pitch: number; bearing: number } | null>(null),
    walkRef = useRef<WalkState | null>(null),
    zoomRef = useRef(14.5),
    enterWalkRef = useRef<(point: Coord) => void>(() => {}),
    focusBuildingRef = useRef<(id: string) => void>(() => {}),
    footprintsRef = useRef<GeoJSON.FeatureCollection | null>(null),
    homesRef = useRef(homes),
    motion = useRef<{ dir: 1 | -1; since: number; last: number; frame: number; hudAt: number } | null>(null),
    holdTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined),
    suppressClick = useRef(false),
    pitchRef = useRef(55);
  const [destination, setDestinationId] = useDestination();
  const cardBodyId = useId(),
    moreId = useId(),
    legendId = useId();
  const reduceMotion = useMemo(
    () => window.matchMedia("(prefers-reduced-motion: reduce)").matches,
    [],
  );
  const coarsePointer = useMemo(() => window.matchMedia("(pointer: coarse)").matches, []);
  const duration = reduceMotion ? 0 : 900;
  const id = areaId(area),
    level: 1 | 2 = zoom >= STREET_ZOOM ? 2 : 1,
    feature = data?.neighborhoods.features.find((f) => f.properties.id === id),
    home = homes.find((h) => h.id === selectedHomeId),
    profile = areaProfile(area);
  /*
   * Syntax: setting state while rendering, guarded by a condition, is React's way to reset state
   *   when a prop changes (no effect, no extra paint).
   * Logic (brief 14 §A7): a closed card stays closed only for that home. As soon as another home
   *   is selected (pin, list card, search or ‹ ›) the card shows again.
   * Connection: `dismissedId` is set by Esc and by a click on empty map; read by .map-home-preview.
   */
  if (dismissedId && dismissedId !== (selectedHomeId ?? "")) setDismissedId("");
  // Brief 14 §A2: the cluster list panel, so focus can move to its first row when it opens.
  const clusterPanel = useRef<HTMLDivElement>(null);
  // Pins in ascending price: the order used by number keys and the ‹ › buttons (§B9).
  const ordered = useMemo(() => [...homes].sort((a, b) => a.rent - b.rent), [homes]);
  useEffect(() => {
    actions.current = { onAreaChange, onHomeSelect, areaClick: areaClickChangesArea, selectedId: selectedHomeId ?? "" };
  }, [onAreaChange, onHomeSelect, areaClickChangesArea, selectedHomeId]);
  useEffect(() => {
    dataRef.current = data;
  }, [data]);
  useEffect(() => {
    homesRef.current = homes;
  }, [homes]);
  // Shared evidence fetch: polygons, stations and report-derived points (one request per page,
  // shared with the listing cards through src/data/shared.ts; Retry clears the cache first).
  useEffect(() => {
    let active = true;
    if (retry) resetSharedMapData();
    sharedMapData()
      .then((d) => {
        if (!active) return;
        setData(d);
        setError("");
      })
      .catch((e) => {
        if (active) setError(e.message);
      });
    return () => {
      active = false;
    };
  }, [retry]);
  /**
   * Footprints: the selected pilot area's file, or every pilot file for the "All areas" overview
   * (the Explore default), each downloaded once and cached by area id so switching back is free.
   * Syntax: `footprintIds` lists the bundled files; `Promise` chains per file.
   * Logic: needed ids = [id] or all pilot ids; fetch the ones not cached; merge into one
   *   FeatureCollection for the single "footprints" source. Each feature gets its wall colour for
   *   day, dusk and night plus `ci`, the palette index the night-window pattern is keyed on.
   * Connection: scripts/download-footprints.mjs writes the files; the "blocks" layer renders them.
   */
  /* Syntax: a second subscription to the remote switch's store (the first is further down; the
     order of hooks is fixed either way). Logic (brief 21): with the living map on and its
     `allAreasAtOnce` switch, the Neighborhoods map loads every enabled area's footprints: the
     selected one first, then all the others together (`allIds`, in config order, so changing tabs
     later changes nothing). Connection: src/map/nextConfig.ts; the fetch effect below. */
  const remoteNow = useSyncExternalStore(subscribeRemote, remoteState);
  const allAtOnce = nxOn && mapNext.features.allAreasAtOnce && (mapNext.forced || remoteNow === "on") && Boolean(assetUrl(id));
  const allIds = [...new Set([...mapNext.areas.map((a) => a.id).filter((key) => assetUrl(key)), id])];
  const neededIds = area === "All areas" ? footprintIds : allAtOnce ? (loaded[id] ? allIds : [id]) : assetUrl(id) ? [id] : [];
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
    footprintsRef.current = footprints;
  }, [footprints]);
  const heights = useMemo(() => heightStats(footprints?.features ?? []), [footprints]);
  // Three distinct heights from the loaded footprints, exposed for the "heights vary" spec.
  const heightSample = useMemo(() => {
    const seen = new Set<number>();
    for (const f of footprints?.features ?? []) {
      seen.add(Number(f.properties?.height));
      if (seen.size === 3) break;
    }
    return [...seen].join(",");
  }, [footprints]);
  useEffect(() => {
    const controller = new AbortController();
    /* Brief 21: the background areas arrive as ONE state change (one MapLibre setData and one
       rebuild of the merged list) instead of one per file; the selected area still arrives alone. */
    const batch = allAtOnce && Boolean(loaded[id]);
    const arrived: Record<string, GeoJSON.FeatureCollection> = {};
    const waits: Promise<void>[] = [];
    for (const key of neededIds) {
      for (const suffix of ["", "-amenities"]) {
        if (loaded[key + suffix]) continue;
        const url = assetUrl(key, suffix);
        if (!url) continue;
        // Syntax: AbortSignal.any stops on unmount or after 30 s; Array.isArray gates the shape.
        // Logic: a stalled download or a file that is not a FeatureCollection is dropped; the
        //   map then draws without those blocks instead of waiting or crashing (review F9).
        // Connection: files are hashed Vite assets from backend/data/footprints/.
        const wait = fetch(url, { signal: AbortSignal.any([controller.signal, AbortSignal.timeout(30000)]) })
          .then((r) => (r.ok ? r.json() : Promise.reject(new Error("footprints"))))
          .then((fc: GeoJSON.FeatureCollection) => {
            if (!Array.isArray(fc?.features)) throw new Error("footprints");
            if (!suffix)
              for (const f of fc.features) {
                const ci = hashIndex(String(f.properties?.id ?? f.id));
                f.properties = {
                  ...f.properties,
                  ci,
                  color: palette[ci],
                  colorDusk: phaseColor(palette[ci], "dusk"),
                  colorNight: phaseColor(palette[ci], "night"),
                };
              }
            if (batch) arrived[key + suffix] = fc;
            else setLoaded((prev) => (prev[key + suffix] ? prev : { ...prev, [key + suffix]: fc }));
          })
          .catch(() => {
            /* Blocks and sprites are decoration; the map still works without them. */
          });
        waits.push(wait);
      }
    }
    if (batch && waits.length)
      void Promise.all(waits).then(() => {
        if (!controller.signal.aborted && Object.keys(arrived).length) setLoaded((prev) => ({ ...arrived, ...prev }));
      });
    return () => controller.abort();
    // neededIds is derived from `area`/`id` (and, brief 21, `allAtOnce`); listing them would re-run on every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [area, id, loaded, allAtOnce]);
  /**
   * Map creation, once per mount. dragRotate off and touch rotation disabled keep the isometric
   * bearing; maxPitch 65 keeps the camera above the roofs.
   * Syntax: `cooperativeGestures: true` is MapLibre's built-in "Ctrl/⌘ + wheel, two fingers on
   *   touch" mode; `locale` replaces its help text with ours.
   * Logic (brief 04 §A1): the page must keep scrolling when the pointer merely passes over the
   *   map, so wheel zoom starts blocked. The focus effect below lifts the block while the map has
   *   focus on mouse devices; touch devices keep two-finger panning at all times.
   * Connection: `mapActive` state; MapLibre shows the hint briefly over the map when a wheel or
   *   one-finger gesture is blocked; tests/map-game.spec.ts asserts the page scrolls instead.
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
      cooperativeGestures: true,
      locale: {
        "CooperativeGesturesHandler.WindowsHelpText": SCROLL_HINT,
        "CooperativeGesturesHandler.MacHelpText": SCROLL_HINT,
        "CooperativeGesturesHandler.MobileHelpText": SCROLL_HINT,
      },
      // MapLibre 6 moved `antialias` into the WebGL context attributes.
      canvasContextAttributes: { antialias: true },
      attributionControl: false,
    });
    map.touchZoomRotate.disableRotation();
    map.keyboard.disableRotation(); // Shift+arrows would otherwise break the isometric bearing.
    // Syntax: MapLibre fires "cooperativegestureprevented" each time its wheel/touch guard blocks a
    //   gesture; `performance.now()` is a millisecond clock.
    // Logic: remember when the guard last blocked something, so the guard effect below knows
    //   whether MapLibre's 100 ms hint timer may still be pending.
    // Connection: read by `liftGuard` in the cooperative-gestures effect.
    map.on("cooperativegestureprevented", () => {
      gestureBlockedAt.current = performance.now();
    });
    // MapLibre's AttributionControl renders a <details> element, which the demo specs forbid, so
    // attribution is a plain visible line in the footer label below instead.
    mapRef.current = map;
    let active = true,
      viewAt = 0;
    const readView = () => {
      const canvas = map.getCanvas();
      const w = canvas.clientWidth,
        h = canvas.clientHeight;
      const c = map.getCenter();
      // The tilted camera sees a trapezoid; the top edge is sampled below the horizon.
      const corner = (x: number, y: number): Coord => {
        const p = map.unproject([x, y]);
        return [p.lng, p.lat];
      };
      setView({
        center: [c.lng, c.lat],
        bearing: map.getBearing(),
        corners: [corner(0, h * 0.12), corner(w, h * 0.12), corner(w, h), corner(0, h)],
      });
    };
    // `isWalkMove`: the walk engine's per-frame moves are skipped; it fires one plain "moveend" when the walker stops (src/map/actions.ts).
    const update = (e?: unknown) => {
      if (!active || isWalkMove(e)) return;
      setZoom(map.getZoom());
      readView();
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
      if (!active) return;
      setReady(true);
      if (nxOn) setNextMap(map);
      readView();
    });
    map.on("moveend", update);
    // Compass and minimap follow the camera while it moves, at most ten times a second.
    map.on("move", (e) => {
      const now = performance.now();
      if (active && now - viewAt > 100 && !isWalkMove(e)) {
        viewAt = now;
        readView();
      }
    });
    map.on("zoom", (e) => {
      if (active && !isWalkMove(e)) {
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
   * Syntax: `map.cooperativeGestures.enable()/disable()` toggles the wheel/touch guard at run time;
   *   a document-level `pointerdown` listener detects clicks outside the stage.
   * Logic: focus or a click inside the map lifts the wheel guard on mouse devices; focus leaving
   *   or a click elsewhere restores it. Walk mode owns the camera, so every pan/zoom gesture is
   *   switched off there and restored on exit. Touch devices keep the two-finger rule always.
   * Connection: `onFocusCapture` / `onBlurCapture` / `onPointerDown` on `.city-stage` set
   *   `mapActive`; brief 04 §A1.
   */
  const walking = Boolean(walk);
  /**
   * @summary Switches MapLibre's wheel/touch guard on and off without tripping its hint timer.
   * Syntax: `liftGuard(then)` calls itself through `setTimeout` until it is safe; `timer` is
   *   cleared in every cleanup; `GESTURE_HINT_MS` is a little longer than MapLibre's 100 ms.
   * Logic: when MapLibre blocks a gesture it shows a hint and, 100 ms later, removes a class
   *   from the hint element inside a timer. `cooperativeGestures.disable()` deletes that element,
   *   so disabling within those 100 ms made the timer throw "Cannot read properties of undefined
   *   (reading 'classList')": scroll the page over the map, then click or focus the map straight
   *   away. The guard is therefore lifted only once 150 ms have passed since the last blocked
   *   gesture. While waiting, wheel zoom is switched off so no new hint timer can start, then
   *   switched back on. With no recent blocked gesture everything happens at once, as before.
   * Connection: `gestureBlockedAt` is stamped by the "cooperativegestureprevented" listener
   *   where the map is created; tests/map-game.spec.ts reproduces the wheel-then-focus sequence.
   */
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const liftGuard = (then?: () => void) => {
      const wait = GESTURE_HINT_MS - (performance.now() - gestureBlockedAt.current);
      if (wait > 0) {
        timer = setTimeout(() => liftGuard(then), wait);
        return;
      }
      map.cooperativeGestures.disable();
      then?.();
    };
    if (walking) {
      map.dragPan.disable();
      map.scrollZoom.disable();
      map.touchZoomRotate.disable();
      liftGuard();
      return () => {
        clearTimeout(timer);
        map.dragPan.enable();
        map.scrollZoom.enable();
        map.touchZoomRotate.enable();
        map.touchZoomRotate.disableRotation();
      };
    }
    if (mapActive && !coarsePointer) {
      map.scrollZoom.disable();
      liftGuard(() => map.scrollZoom.enable());
      return () => {
        clearTimeout(timer);
        map.scrollZoom.enable();
      };
    }
    map.cooperativeGestures.enable();
  }, [mapActive, walking, ready, coarsePointer]);
  useEffect(() => {
    const outside = (event: PointerEvent) => {
      if (stage.current && !stage.current.contains(event.target as Node)) setMapActive(false);
    };
    document.addEventListener("pointerdown", outside);
    return () => document.removeEventListener("pointerdown", outside);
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
      // Brief 19: an area that has the map upgrade but is not in the data coverage list (Back Bay)
      // still needs its outline here, for its colour when zoomed out and for the click that picks it.
      features: data.neighborhoods.features.filter((f) =>
        pilot.includes(f.properties.id) || f.properties.id === id || (nxOn && mapNext.areas.some((a) => a.id === f.properties.id)),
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
        map.getLayer(layer) ? (map.queryRenderedFeatures(point, { layers: [layer] })[0]?.properties ?? null) : null;
      map.on("mousemove", (e) => {
        const props = hit(e.point, "nb-fill");
        /* Syntax: `nxOn && map.getZoom() >= 14` is true only when the upgrade draws this map close in.
           Logic: close in, the upgraded map shows buildings, places and its own cards, and the visitor already
             chose the area, so an area name trailing the pointer is noise. Zoomed out it still names each area.
           Connection: the classic map (upgrade off) is unchanged; the names when zoomed out come from
             src/map/areaTints.ts as well. */
        if (props && !(nxOn && map.getZoom() >= 14)) popup.setLngLat(e.lngLat).setDOMContent(textNode(String(props.name ?? ""))).addTo(map);
        else popup.remove();
      });
      map.on("mouseout", () => popup.remove());
      map.on("click", (e) => {
        if (walkRef.current) return;
        setClusterList(null); // any click on the map itself closes an open cluster list (§A2)
        const record = hit(e.point, "records-circle");
        if (record?.id) {
          setSelected(String(record.id));
          return;
        }
        // Street level: a click on an extruded block focuses that building (brief 04 §B10).
        // Brief 16: with the map upgrade on, a building click opens its roof card (src/map/focus.ts) instead.
        if (zoomRef.current >= STREET_ZOOM && !(nxOn && mapNext.features.roofCard)) {
          const block = hit(e.point, "blocks");
          if (block?.id) {
            focusBuildingRef.current(String(block.id));
            return;
          }
        }
        /*
         * Syntax: `actions.current` holds the latest props, so this one-time listener never goes stale.
         * Logic (brief 14 §A1, §A7): on Explore (`areaClick` false) a click on empty map only closes
         *   the open home card; the area changes from the filter, never from a stray tap. Elsewhere
         *   the click still picks the neighborhood under the pointer, as before.
         * Connection: `areaClickChangesArea` prop; `dismissedId` hides .map-home-preview below.
         */
        if (!actions.current.areaClick) {
          setDismissedId(actions.current.selectedId);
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
  }, [data, ready, id, area, records, stations, nxOn]);
  /**
   * Extruded blocks for the selected area at their real heights, coloured by a hash of the id.
   * Syntax: `["get", "height"]` reads each footprint's own height (City of Boston roofprints,
   *   OSM or the 10 m default); the "block-focus" line layer outlines one building chosen by a filter.
   * Logic: one source, the extrusion layer under the planning outline, and an outline layer
   *   (#6E5546) that stays empty until a building is focused.
   * Connection: heights come from scripts/download-footprints.mjs; `focusBuilding` sets the filter.
   */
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
      // promoteId (brief 16): each footprint's `id` property becomes its feature id, which
      // setFeatureState needs to highlight one building without rebuilding this source.
      map.addSource("footprints", { type: "geojson", data: fc, promoteId: "id" });
      ensureWindowImages(map, palette);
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
      map.addLayer({
        id: "block-focus",
        type: "line",
        source: "footprints",
        filter: ["==", ["get", "id"], ""],
        paint: { "line-color": "#6E5546", "line-width": 4 },
      });
    }
  }, [footprints, ready]);
  /**
   * @summary Atmosphere: time of day from the computed sun, weather from the live feed.
   * Syntax: `sunTimes(clock)` and `dayPhase` are pure; the clock state ticks once a minute.
   * Logic: the time toggle is "auto" by default (palette follows today's sunrise and sunset in
   *   Boston) and can be pinned to day, dusk or night; the choice persists in
   *   localStorage["nestq-map-time"]. Weather defaults to "clear" until a reading arrives and
   *   whenever the feed is off or unavailable, so the map never waits on it.
   * Connection: cityStyle.ts `applyAtmosphere`; brief 04 §B13, §F18–19.
   */
  useEffect(() => {
    const timer = setInterval(() => setClock(new Date()), 60000);
    return () => clearInterval(timer);
  }, []);
  const sun = useMemo(() => sunTimes(clock), [clock]);
  const phase: DayPhase = timeMode === "auto" ? dayPhase(clock, sun) : timeMode;
  const areaStations = useMemo(
    () => (data ? data.amenities.filter((s) => area === "All areas" || s.neighborhoodId === id) : []),
    [data, area, id],
  );
  const centreStop = useMemo(
    () => (view && data ? nearestPlace(view.center, data.amenities) : null),
    // Only the rounded centre matters; re-running on every tiny camera change would restart the feed.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [data, view && Math.round(view.center[0] * 500), view && Math.round(view.center[1] * 500)],
  );
  // The whole panel (strip + map) counts as "on screen" for pausing the feeds.
  const live = useLiveCity(
    panel,
    useMemo(() => areaStations.slice(0, 25).map((s) => s.id), [areaStations]),
    centreStop?.place.id ?? null,
  );
  /* Syntax: `useSyncExternalStore` re-renders when the small store in remoteSwitch.ts changes.
     Logic: the owner's no-rebuild off switch for the map upgrade (public/site-flags.json). The
     check starts only when the upgrade is on in this build; "off" unmounts the upgrade below.
     Connection: src/map/remoteSwitch.ts; RELEASE-KIT.md tells Ved how to flip it. */
  const remoteSwitch = useSyncExternalStore(subscribeRemote, remoteState);
  useEffect(() => {
    if (nxOn && !mapNext.forced) startRemoteSwitch();
  }, [nxOn]);
  const liveWeather = live.weather.data?.preset ?? "clear";
  const weather = weatherPreview ?? liveWeather;
  const blocksReady = Boolean(footprints);
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready) return;
    applyAtmosphere(map, { phase, weather, walk: walking, simplified });
  }, [ready, phase, weather, walking, simplified, blocksReady]);
  /**
   * @summary Live layers: MBTA trains as moving dots, Bluebikes docks with bikes available.
   * Syntax: two GeoJSON sources updated with `setData` on every poll; circle colour is read from
   *   each feature's `color` property.
   * Logic: vehicles are drawn where the feed says they are, in their line's colour; docks show
   *   the number of bikes at street zoom. When a feed is unavailable its layer is simply empty.
   * Connection: data from useLiveCity (src/live/mbta.ts, bluebikes.ts); `data-vehicles` on the
   *   stage exposes the count for tests.
   */
  const vehicleList = live.vehicles.data,
    dockList = live.docks.data?.docks;
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready) return;
    const points = (items: { longitude: number; latitude: number }[], props: (i: number) => Record<string, unknown>): GeoJSON.FeatureCollection => ({
      type: "FeatureCollection",
      features: items.map((item, i) => ({
        type: "Feature",
        geometry: { type: "Point", coordinates: [item.longitude, item.latitude] },
        properties: props(i),
      })),
    });
    const vehicles = points(vehicleList ?? [], (i) => ({ color: lineColor(vehicleList![i].route) }));
    const docks = points(dockList ?? [], (i) => ({ bikes: String(dockList![i].bikes), name: dockList![i].name }));
    const set = (name: string, fc: GeoJSON.FeatureCollection) => {
      const source = map.getSource(name) as maplibregl.GeoJSONSource | undefined;
      if (source) source.setData(fc);
      else map.addSource(name, { type: "geojson", data: fc });
    };
    set("live-docks", docks);
    set("live-vehicles", vehicles);
    if (!map.getLayer("live-vehicles")) {
      map.addLayer({
        id: "live-docks",
        type: "circle",
        source: "live-docks",
        minzoom: 14.5,
        paint: { "circle-radius": 8, "circle-color": "#577C8D", "circle-stroke-color": "#FFFFFF", "circle-stroke-width": 1.5 },
      });
      map.addLayer({
        id: "live-docks-count",
        type: "symbol",
        source: "live-docks",
        minzoom: 14.5,
        layout: { "text-field": ["get", "bikes"], "text-font": ["Noto Sans Bold"], "text-size": 9, "text-allow-overlap": true },
        paint: { "text-color": "#FFFFFF" },
      });
      map.addLayer({
        id: "live-vehicles",
        type: "circle",
        source: "live-vehicles",
        paint: {
          "circle-radius": ["interpolate", ["linear"], ["zoom"], 12, 3.5, 16, 7],
          "circle-color": ["get", "color"],
          "circle-stroke-color": "#FFFFFF",
          "circle-stroke-width": 1.5,
        },
      });
    }
  }, [ready, vehicleList, dockList]);
  /** Camera on area change: Level 1 framing of the planning polygon (or the illustrative centre). */
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready || !data) return;
    if (feature?.bbox) {
      frameBounds(map, feature.bbox as LngLatBoundsLike, 48, 14.5, duration, pitchRef.current);
    } else if (homes.length) {
      const bounds = homes.map(samplePosition).reduce(
        (b, p) => b.extend(p),
        new maplibregl.LngLatBounds(samplePosition(homes[0]), samplePosition(homes[0])),
      );
      frameBounds(map, bounds, 80, 14.5, duration, pitchRef.current);
    } else {
      const center = areaCenters[area] ?? [-71.12, 42.35];
      map.easeTo({ center, zoom: areaCenters[area] ? 14 : 12.5, pitch: pitchRef.current, bearing: -30, duration });
    }
    setBuilding(null);
    // Homes are intentionally not a dependency: selecting a card must not move the camera.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data, ready, feature, area, duration]);
  /**
   * Sub-area pills (Level 1 only) as DM Sans HTML markers (brief 04 §B11).
   * Syntax: each pill is a `<button>`; the optional character line is a `<small>` shown by CSS on
   *   hover and focus. Logic: hover/focus brightens the pill; a click drops to street level
   *   centred there. `character` is only rendered when subAreas.ts has reviewed text for it;
   *   none is invented here. Connection: src/data/subAreas.ts; legend note "informal area names".
   */
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready || level !== 1) return;
    const markers = (subAreas[id] ?? []).map((sub: SubArea) => {
      const button = document.createElement("button");
      button.className = "sub-area-label nestq-interactive is-marker";
      button.type = "button";
      button.append(textNode(sub.name));
      if (sub.character) {
        const small = document.createElement("small");
        small.textContent = sub.character;
        button.append(small);
      }
      button.setAttribute("aria-label", "Drop to street level at " + sub.name);
      button.addEventListener("click", (event) => {
        event.stopPropagation();
        map.easeTo({ center: [sub.longitude, sub.latitude], zoom: 16.6, pitch: pitchRef.current, bearing: -30, duration });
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
  /**
   * Landmark sprites (brief 04 §B12): ballpark on Fenway Park's footprint, a mortarboard on campus
   * destinations, trees along park edges at Level 2. Plain outlines drawn for NestQ, no logos.
   * Hidden in the simplified view, which keeps only the map itself.
   */
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready || simplified) return;
    const markers: maplibregl.Marker[] = [];
    // Sprites are CSS backgrounds on a labelled element (not <img>): they are map decoration,
    // and the demo specs require every content image on a page to come from the photo folder.
    const sprite = (file: string, alt: string, className: string) => {
      const wrap = document.createElement("div");
      wrap.className = "city-icon-marker " + className;
      const icon = document.createElement("span");
      icon.style.backgroundImage = `url("${publicAsset("map/" + file)}")`;
      if (alt) {
        icon.setAttribute("role", "img");
        icon.setAttribute("aria-label", alt);
      } else icon.setAttribute("aria-hidden", "true");
      wrap.append(icon);
      return wrap;
    };
    const park = footprints?.features.find((f) => f.properties?.id === fenwayParkFootprintId);
    const centre = park ? footprintCentre(park.geometry) : null;
    if (centre)
      markers.push(
        new maplibregl.Marker({ element: sprite("ballpark.svg", "Fenway Park (ballpark placeholder)", "") }).setLngLat(centre).addTo(map),
      );
    // Campus sprite only where the destination is a university campus; other destinations get none.
    for (const d of destinations)
      if (/^(bu-|northeastern|mit|harvard)/.test(d.id) && d.id !== "harvard-square")
        markers.push(
          new maplibregl.Marker({ element: sprite("campus.svg", d.name + " (campus placeholder)", "is-campus"), anchor: "bottom" })
            .setLngLat([d.longitude, d.latitude])
            .addTo(map),
        );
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
        markers.push(
          new maplibregl.Marker({ element: sprite("tree.svg", "", "is-tree"), anchor: "bottom" })
            .setLngLat(ring[0] as [number, number])
            .addTo(map),
        );
      }
    }
    return () => markers.forEach((m) => m.remove());
  }, [ready, footprints, level, simplified]);
  /**
   * Grocery and café points from OpenStreetMap as a clustered basket-outline layer (§B12).
   * Syntax: a GeoJSON source with `cluster: true`; `map.addImage` registers the SVG once.
   * Logic: clusters show the basket with a count; single points show the basket and, from zoom
   *   17, the place's name as published in OSM. Hidden in the simplified view.
   * Connection: backend/data/footprints/{area}-amenities.geojson from the footprints script.
   */
  const amenities = useMemo<GeoJSON.FeatureCollection>(
    () => ({
      type: "FeatureCollection",
      features: neededKey ? neededKey.split(",").flatMap((key) => loaded[key + "-amenities"]?.features ?? []) : [],
    }),
    [neededKey, loaded],
  );
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready) return;
    const source = map.getSource("amenities") as maplibregl.GeoJSONSource | undefined;
    if (source) source.setData(amenities);
    else {
      map.addSource("amenities", { type: "geojson", data: amenities, cluster: true, clusterRadius: 36, clusterMaxZoom: 16 });
      const image = new Image(28, 28);
      image.onload = () => {
        if (mapRef.current !== map || map.hasImage("nq-basket")) return;
        map.addImage("nq-basket", image);
        map.addLayer({
          id: "amenities",
          type: "symbol",
          source: "amenities",
          minzoom: 14,
          layout: {
            "icon-image": "nq-basket",
            "icon-size": ["case", ["has", "point_count"], 0.9, 0.7],
            "icon-allow-overlap": true,
            // `zoom` may only be the input of a top-level step: count for clusters at every zoom,
            // the OSM name for single places from zoom 17.
            "text-field": [
              "step",
              ["zoom"],
              ["case", ["has", "point_count"], ["to-string", ["get", "point_count"]], ""],
              17,
              ["case", ["has", "point_count"], ["to-string", ["get", "point_count"]], ["coalesce", ["get", "name"], ""]],
            ],
            "text-font": ["Noto Sans Bold"],
            "text-size": 10,
            "text-offset": [0, 1.3],
            "text-anchor": "top",
            "text-optional": true,
          },
          paint: { "text-color": "#2E2E2E", "text-halo-color": "#FBF7F2", "text-halo-width": 1.4 },
        });
      };
      image.src = publicAsset("map/basket.svg");
    }
    if (map.getLayer("amenities")) map.setLayoutProperty("amenities", "visibility", simplified ? "none" : "visible");
  }, [ready, amenities, simplified]);
  /**
   * @summary Pin clustering at overview zoom (brief 04 §A3).
   * Syntax: `map.project` gives each home's pixel position; `clusterPins` groups overlapping
   *   boxes; the result is stored as a string key so React only re-renders when grouping changes.
   * Logic: recomputed after every camera move at Level 1 for listing snapshots (the pins that
   *   piled into a blob on the live site). At Level 2 every home is its own pin (co-located pins
   *   fan out and stack in price rows instead). Sample homes are never clustered.
   *   Brief 14 §A3: the grouping no longer depends on which home is selected (it used to pull the
   *   selected home out of its cluster, which moved the badge and its neighbours).
   * Connection: the pins effect below reads `groupKey`.
   */
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready) return;
    const recluster = (e?: unknown) => {
      if (isWalkMove(e)) return; // skip the walk engine's per-frame moves (src/map/actions.ts)
      // Only real listing records cluster. The five illustrative sample homes keep their own
      // pins (stacked when they overlap), as before, so every sample pin stays directly clickable.
      const listed = homes.filter((h) => h.listing),
        samples = homes.filter((h) => !h.listing);
      const groups =
        zoomRef.current >= STREET_ZOOM
          ? homes.map((h) => [h.id])
          : [
              ...samples.map((h) => [h.id]),
              ...clusterPins(
                listed.map((h) => {
                  const p = map.project(samplePosition(h));
                  return { id: h.id, x: p.x, y: p.y, rent: h.rent };
                }),
                undefined,
              ),
            ];
      setGroupKey(groups.map((g) => g.join(",")).join("|"));
    };
    recluster();
    map.on("moveend", recluster);
    return () => {
      map.off("moveend", recluster);
    };
  }, [homes, ready, level]);
  /**
   * @summary "Places" layer toggle (v4.1 map).
   * Syntax: setLayoutProperty switches the MapLibre layer; the HTML landmark markers are hidden by
   *   CSS through the stage's data-places attribute.
   * Logic: off = no grocery/café clusters and no landmark icons, so homes and transit read clearly.
   * Connection: the Places pill in .map-layer-pills; "amenities" layer added above.
   */
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready || !map.getLayer("amenities")) return;
    map.setLayoutProperty("amenities", "visibility", placesOn && !simplified ? "visible" : "none");
  }, [placesOn, ready, simplified]);

  /** Price pins and cluster badges as HTML markers so button CSS, focus and aria state carry over. */
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready) return;
    const byId = new Map(homes.map((h) => [h.id, h]));
    const groups = groupKey
      .split("|")
      .map((g) => g.split(",").map((homeId) => byId.get(homeId)).filter((h): h is Home => !!h))
      .filter((g) => g.length);
    const markers: { marker: maplibregl.Marker; element: HTMLElement; fan: number; rent: number; id: string }[] = [];
    // Pins drawn on top of a cluster badge (the selected home inside it); never part of the layout.
    const overlays: maplibregl.Marker[] = [];
    /**
     * @summary Builds one price pin for a home.
     * Syntax: a `<button>` handed to a MapLibre Marker; `overlay` true = the selected home shown
     *   above the cluster badge that contains it.
     * Logic: the same pin as before. A click selects the home and re-opens its card (§A5); it never
     *   moves the camera by itself. An overlay pin sits 34 px above its point so the badge under it
     *   stays readable and clickable, and it is left out of the row layout so nothing else moves.
     * Connection: `markers` → layoutMarkers below; `overlays` are only removed on cleanup.
     */
    const addPin = (h: Home, overlay: boolean) => {
      const peers = homes.filter((item) =>
        h.listing && item.listing
          ? item.listing.latitude === h.listing.latitude &&
            item.listing.longitude === h.listing.longitude
          : item.area === h.area,
      );
      const active = h.id === selectedHomeId;
      const button = document.createElement("button");
      button.className = "home-price-pin nestq-interactive is-marker" + (active ? " is-active" : "");
      button.type = "button";
      button.dataset.homeId = h.id;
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
      button.setAttribute("aria-pressed", String(active));
      button.addEventListener("click", (event) => {
        event.stopPropagation();
        setClusterList(null);
        setDismissedId("");
        actions.current.onHomeSelect?.(h.id);
      });
      // Co-located pins fan out sideways at street level; at overview listing pins are clustered
      // instead, while sample pins keep the fan they always had.
      const fan = overlay ? 0 : level === 2 || !h.listing ? (peers.findIndex((item) => item.id === h.id) - (peers.length - 1) / 2) * 92 : 0;
      const marker = new maplibregl.Marker({ element: button, anchor: "center", offset: [fan, overlay ? -34 : 0] })
        .setLngLat(samplePosition(h))
        .addTo(map);
      if (overlay) overlays.push(marker);
      else markers.push({ marker, element: button, fan, rent: h.rent, id: h.id });
    };
    for (const group of groups) {
      if (group.length > 1) {
        // Cluster badge: "4 homes · from $2,275"; clicking zooms to the members' bounds.
        const points = group.map(samplePosition);
        const from = Math.min(...group.map((h) => h.rent));
        const button = document.createElement("button");
        button.className = "home-price-pin is-cluster nestq-interactive is-marker";
        button.type = "button";
        button.dataset.count = String(group.length);
        // v4.1: a brown circle with the count; the price range stays in the label and tooltip.
        button.append(textNode(String(group.length)));
        button.title = group.length + " homes · from " + money(from);
        button.setAttribute("aria-label", "Show " + group.length + " homes from " + money(from));
        button.setAttribute("aria-haspopup", "true");
        const bounds = points.reduce((b, p) => b.extend(p), new maplibregl.LngLatBounds(points[0], points[0]));
        /*
         * Syntax: easeTo with only `center` and `zoom`, so pitch and bearing stay as they are;
         *   `easing` is easeOutQuint, the curve cubic-bezier(0.22, 1, 0.36, 1) describes.
         * Logic (brief 14 §A2): a cluster click used to jump to street level with a tilt and a turn.
         *   Now it zooms in 1.75 levels toward the members in 320 ms (0 with reduced motion) and
         *   opens a short list of the homes in it, so the visitor chooses where to go next.
         * Connection: `clusterList` renders .map-cluster-list in the top-left corner of the map.
         */
        button.addEventListener("click", (event) => {
          event.stopPropagation();
          const centre = bounds.getCenter();
          map.easeTo({
            center: centre,
            zoom: Math.min(map.getZoom() + 1.75, 17),
            duration: reduceMotion ? 0 : 320,
            easing: (t) => 1 - Math.pow(1 - t, 5),
          });
          setClusterList(group.map((h) => h.id));
        });
        const marker = new maplibregl.Marker({ element: button, anchor: "center" }).setLngLat(bounds.getCenter()).addTo(map);
        markers.push({ marker, element: button, fan: 0, rent: from, id: group[0].id });
        // The selected home stays visible as its own pin above the badge that holds it.
        const chosen = group.find((h) => h.id === selectedHomeId);
        if (chosen) addPin(chosen, true);
        continue;
      }
      addPin(group[0], false);
    }
    // Brief 14 §A3: a stable order (price, then id) that does not depend on the selection, so
    // selecting a home never pushes its neighbours to another row. The selected pin is only drawn
    // on top (z-index on .is-active in CityMap.css).
    markers.sort((a, b) => a.rent - b.rent || a.id.localeCompare(b.id));
    const dispose = layoutMarkers(map, markers, "rows");
    return () => {
      dispose();
      markers.forEach((m) => m.marker.remove());
      overlays.forEach((m) => m.remove());
    };
  }, [homes, selectedHomeId, ready, level, groupKey, reduceMotion]);
  /**
   * @summary Moves keyboard focus into the cluster list when it opens (brief 14 §A2).
   * Syntax: an effect keyed on the list; `querySelector("button")` is its first row.
   * Logic: after a cluster click the badge is re-drawn by the zoom, so focus would be lost; putting
   *   it on the first row lets a keyboard user pick a home or press Esc straight away.
   * Connection: .map-cluster-list in the JSX below; `preventScroll` keeps the page from jumping.
   */
  useEffect(() => {
    if (clusterList) clusterPanel.current?.querySelector("button")?.focus({ preventScroll: true });
  }, [clusterList]);
  /**
   * @summary Search result chosen: select that home and ease to it (brief 14 §A6).
   * Syntax: easeTo with `center` and `zoom` only, so the tilt and bearing do not change.
   * Logic: the home is selected like a pin click; the camera moves to it in 320 ms (0 with reduced
   *   motion) and comes in to zoom 15.5 if it was further out, close enough to see the building.
   * Connection: MapSearch.tsx `onPick` in the toolbar.
   */
  const pickSearched = (homeId: string) => {
    const target = homes.find((h) => h.id === homeId),
      map = mapRef.current;
    if (!target) return;
    setClusterList(null);
    setDismissedId("");
    actions.current.onHomeSelect?.(homeId);
    map?.easeTo({
      center: samplePosition(target),
      zoom: Math.max(map.getZoom(), 15.5),
      duration: reduceMotion ? 0 : 320,
      easing: (t) => 1 - Math.pow(1 - t, 5),
    });
  };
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
   * @summary Jump between homes in ascending price (brief 04 §B9).
   * Syntax: `ordered` is the price-sorted list; `jumpHome(offset)` moves relative to the current
   *   selection, `jumpTo(index)` goes to an absolute place (number keys 1–9).
   * Logic: select through the same `onHomeSelect` the cards use, so cards, pins and the preview
   *   stay in sync. Brief 14 §A4: stepping no longer centres or orbits the camera; the "camera
   *   retention" effect above pans only when the next home is outside the padded view, and the
   *   bearing never changes.
   * Connection: the ‹ › buttons and the stage's keydown handler call these.
   */
  const jumpTo = (index: number) => {
    const target = ordered[index];
    if (!target) return;
    setDismissedId("");
    actions.current.onHomeSelect?.(target.id);
  };
  const jumpHome = (offset: 1 | -1) => {
    if (!ordered.length) return;
    const current = ordered.findIndex((h) => h.id === selectedHomeId);
    jumpTo(current < 0 ? 0 : (current + offset + ordered.length) % ordered.length);
  };
  /**
   * @summary Commute line from the selected home to the chosen destination (brief 04 §B14).
   * Syntax: one LineString plus a midpoint label feature in a GeoJSON source; a dashed line
   *   layer and a text layer draw them.
   * Logic: only real listing points get a line (sample pins are illustrative). The label gives
   *   straight-line km and says routed time is coming later; nothing is routed. Hidden in walk mode.
   * Connection: destination from src/data/shared.ts (backend/data/destinations.json).
   */
  const homePoint = useMemo<Coord | null>(
    () => (home?.listing ? [home.listing.longitude, home.listing.latitude] : null),
    [home],
  );
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready) return;
    const target: Coord = [destination.longitude, destination.latitude];
    const fc: GeoJSON.FeatureCollection = {
      type: "FeatureCollection",
      features:
        homePoint && !walking
          ? [
              { type: "Feature", geometry: { type: "LineString", coordinates: [homePoint, target] }, properties: {} },
              {
                type: "Feature",
                geometry: { type: "Point", coordinates: [(homePoint[0] + target[0]) / 2, (homePoint[1] + target[1]) / 2] },
                properties: { label: kmLabel(homePoint, target) },
              },
            ]
          : [],
    };
    const source = map.getSource("commute") as maplibregl.GeoJSONSource | undefined;
    if (source) source.setData(fc);
    else {
      map.addSource("commute", { type: "geojson", data: fc });
      map.addLayer({
        id: "commute-line",
        type: "line",
        source: "commute",
        filter: ["==", ["geometry-type"], "LineString"],
        paint: { "line-color": "#567CBD", "line-width": 2.5, "line-dasharray": [2, 2] },
      });
      map.addLayer({
        id: "commute-label",
        type: "symbol",
        source: "commute",
        filter: ["==", ["geometry-type"], "Point"],
        layout: { "text-field": ["get", "label"], "text-font": ["Noto Sans Bold"], "text-size": 11, "text-allow-overlap": true },
        paint: { "text-color": "#3F5F99", "text-halo-color": "#FBF7F2", "text-halo-width": 2 },
      });
    }
  }, [ready, homePoint, destination, walking]);
  /**
   * @summary Building focus panel (brief 04 §B10).
   * Syntax: looks the footprint up by id in the loaded GeoJSON; `apiGet` asks
   *   `/api/buildings?address=` only when an address can be joined.
   * Logic: height and its source come from the footprint. Listings "in or adjacent" are listing
   *   points within 30 m of the footprint. The only way an address reaches a footprint is a
   *   report-derived address point from /api/map that falls inside it; if one does, the City's
   *   Short-Term Rental Eligibility lookup runs and its status is shown ("records found" / "no
   *   records found"); if none does, the record is "Not verified" and no lookup is made. Nearest
   *   T stop is straight-line. Absent data shows its status label; nothing is guessed.
   * Connection: map click handler and the "Inspect building" button; outline via "block-focus".
   */
  const focusBuilding = (buildingId: string) => {
    const map = mapRef.current;
    const f = footprintsRef.current?.features.find((item) => String(item.properties?.id) === buildingId);
    if (!map || !f) return;
    const centre = footprintCentre(f.geometry);
    if (map.getLayer("block-focus")) map.setFilter("block-focus", ["==", ["get", "id"], f.properties?.id ?? ""]);
    const stop = centre && dataRef.current ? nearestPlace(centre, dataRef.current.amenities) : null;
    const address =
      dataRef.current?.properties.find((p) => insideFootprint([p.longitude, p.latitude], f.geometry))?.address ?? null;
    const height = Number(f.properties?.height);
    setBuilding({
      id: buildingId,
      height: Number.isFinite(height) ? height : null,
      heightSource: String(f.properties?.heightSource ?? "default"),
      listings: homesRef.current.filter((h) => h.listing && metresToFootprint([h.listing.longitude, h.listing.latitude], f.geometry) <= 30).length,
      stop: stop && centre ? { name: stop.place.name, km: kmLabel(centre, [stop.place.longitude, stop.place.latitude]) } : null,
      address,
      record: address ? "loading" : null,
    });
    if (address)
      apiGet<Block<{ items: unknown[] }>>("/api/buildings?address=" + encodeURIComponent(address), undefined, isBlock)
        .then((record) => setBuilding((b) => (b?.id === buildingId ? { ...b, record } : b)))
        .catch(() => setBuilding((b) => (b?.id === buildingId ? { ...b, record: "failed" } : b)));
  };
  useEffect(() => {
    focusBuildingRef.current = focusBuilding;
  });
  const closeBuilding = () => {
    setBuilding(null);
    const map = mapRef.current;
    if (map?.getLayer("block-focus")) map.setFilter("block-focus", ["==", ["get", "id"], ""]);
  };
  /** Keyboard path to the same panel: focus the footprint nearest the map centre. */
  const inspectCentre = () => {
    const map = mapRef.current;
    if (!map) return;
    const c = map.getCenter();
    let best: { id: string; d: number } | null = null;
    for (const f of footprintsRef.current?.features ?? []) {
      const centre = footprintCentre(f.geometry);
      if (!centre) continue;
      const d = metres([c.lng, c.lat], centre);
      if (!best || d < best.d) best = { id: String(f.properties?.id), d };
    }
    if (best) focusBuilding(best.id);
  };
  /**
   * @summary HUD numbers from the evaluation endpoint (brief 04 §C15).
   * Syntax: one `apiGet` per selected area with `from=` twelve months back, so the evidence
   *   block's count is "public records, last 12 months"; "failed" marks an unanswered call.
   * Logic: blocks are shown as returned: status label when the status is not records_found, the
   *   block's own `asOf` in the tooltip. "All areas" has no single evaluation, so no numbers.
   * Connection: backend/api.mjs evaluation route; hosted API first, bundled snapshot second.
   */
  const recordsFrom = useMemo(() => isoDaysAgo(365), []);
  useEffect(() => {
    if (area === "All areas") return;
    const controller = new AbortController();
    apiGet<Evaluation>("/api/neighborhoods/" + id + "/evaluation?from=" + recordsFrom, controller.signal, isEvaluation)
      .then((e) => setEvaluation(e))
      .catch(() => {
        if (!controller.signal.aborted) setEvaluation("failed");
      });
    return () => {
      controller.abort();
      setEvaluation(null);
    };
  }, [id, area, recordsFrom]);
  /**
   * @summary Recent public-records pulse (brief 04 §F22): off by default, street level only.
   * Syntax: `/api/reports?neighborhood=&from=<30 days ago>`; a circle layer whose radius and
   *   opacity are animated with `requestAnimationFrame` (static rings under reduced motion).
   * Logic: each ring marks where a report was filed in the last 30 days of our dated snapshot.
   *   It is the one "live-looking" layer that is not live, so the legend states its asOf and the
   *   fixed caveat "reports are not safety".
   * Connection: toggle in the legend; data from the same API the record explorer uses.
   */
  const pulseFrom = useMemo(() => isoDaysAgo(30), []);
  useEffect(() => {
    if (!pulse || area === "All areas") return;
    const controller = new AbortController();
    apiGet<ReportsPage>("/api/reports?neighborhood=" + id + "&from=" + pulseFrom + "&limit=50", controller.signal, isReportsPage)
      .then(setPulseData)
      .catch(() => {
        if (!controller.signal.aborted) setPulseData("failed");
      });
    return () => {
      controller.abort();
      setPulseData(null);
    };
  }, [pulse, id, area, pulseFrom]);
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready) return;
    const items = pulse && pulseData && pulseData !== "failed" ? pulseData.items : [];
    const fc: GeoJSON.FeatureCollection = {
      type: "FeatureCollection",
      features: items.flatMap((r) =>
        r.longitude === null || r.latitude === null
          ? []
          : [{ type: "Feature" as const, geometry: { type: "Point" as const, coordinates: [r.longitude, r.latitude] }, properties: {} }],
      ),
    };
    const source = map.getSource("pulse") as maplibregl.GeoJSONSource | undefined;
    if (source) source.setData(fc);
    else {
      map.addSource("pulse", { type: "geojson", data: fc });
      map.addLayer({
        id: "pulse",
        type: "circle",
        source: "pulse",
        minzoom: 15.5,
        paint: {
          "circle-radius": 14,
          "circle-color": "rgba(0,0,0,0)",
          "circle-stroke-color": "#577C8D",
          "circle-stroke-width": 2,
          "circle-stroke-opacity": 0.5,
        },
      });
    }
    if (!fc.features.length || reduceMotion) return;
    let frame = 0;
    const animate = (now: number) => {
      const t = (now % 4000) / 4000; // one slow ring every four seconds
      if (map.getLayer("pulse")) {
        map.setPaintProperty("pulse", "circle-radius", 8 + t * 18);
        map.setPaintProperty("pulse", "circle-stroke-opacity", 0.55 * (1 - t));
      }
      frame = requestAnimationFrame(animate);
    };
    frame = requestAnimationFrame(animate);
    return () => cancelAnimationFrame(frame);
  }, [ready, pulse, pulseData, reduceMotion]);
  /**
   * @summary Frame-time guard (brief 04 §D): under 30 fps for two seconds → simplified view.
   * Syntax: counts `requestAnimationFrame` callbacks for 2 s; `setPitch`/`easeTo` lower the tilt.
   * Logic: probed when the map first reaches street level and when walk mode starts. Simplified
   *   means pitch 45, no night-window pattern, no street lights, no sprites and no particles,
   *   with a visible "Simplified view on this device" note. Never re-enabled within a page view.
   * Connection: `simplified` state feeds applyAtmosphere, the sprite effects and WeatherLayer.
   */
  const probeFrames = () => {
    if (simplified) return;
    let frames = 0;
    const start = performance.now();
    const tick = () => {
      frames++;
      if (performance.now() - start < 2000) requestAnimationFrame(tick);
      else if (frames / 2 < 30) setSimplified(true);
    };
    requestAnimationFrame(tick);
  };
  const probed = useRef(false);
  useEffect(() => {
    if (level !== 2 || probed.current || document.hidden) return;
    probed.current = true;
    probeFrames();
    // probeFrames reads the latest `simplified`; it only needs to run once per page view.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [level]);
  /**
   * Night street-light pools (brief 04 §F19): a cheap circle layer at road junctions.
   * Syntax: road line end points read from the loaded tiles; a point shared by two or more lines
   *   is a junction. Logic: only computed at street level at night; decoration, not lamp data.
   * Connection: visibility is switched by applyAtmosphere (hidden by day and when simplified).
   */
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready) return;
    if (!map.getSource("street-lights")) {
      map.addSource("street-lights", { type: "geojson", data: { type: "FeatureCollection", features: [] } });
      map.addLayer(
        {
          id: "street-lights",
          type: "circle",
          source: "street-lights",
          minzoom: 15.5,
          layout: { visibility: "none" },
          paint: {
            "circle-radius": ["interpolate", ["linear"], ["zoom"], 15.5, 8, 18, 34],
            "circle-color": "#F6D48B",
            "circle-opacity": 0.32,
            "circle-blur": 1,
            "circle-pitch-alignment": "map",
          },
        },
        map.getLayer("blocks") ? "blocks" : undefined,
      );
    }
    if (phase !== "night" || level !== 2 || simplified) return;
    const compute = (e?: unknown) => {
      if (isWalkMove(e)) return; // skip the walk engine's per-frame moves (src/map/actions.ts)
      const counts = new Map<string, number>();
      for (const line of toLines(map.querySourceFeatures("openmaptiles", { sourceLayer: "transportation" })))
        for (const end of [line.coords[0], line.coords[line.coords.length - 1]]) {
          const key = end[0].toFixed(5) + "," + end[1].toFixed(5);
          counts.set(key, (counts.get(key) ?? 0) + 1);
        }
      const features = [...counts.entries()]
        .filter(([, n]) => n >= 2)
        .slice(0, 300)
        .map(([key]) => ({ type: "Feature" as const, geometry: { type: "Point" as const, coordinates: key.split(",").map(Number) }, properties: {} }));
      (map.getSource("street-lights") as maplibregl.GeoJSONSource).setData({ type: "FeatureCollection", features });
    };
    compute();
    map.on("moveend", compute);
    return () => {
      map.off("moveend", compute);
    };
  }, [ready, phase, level, simplified, blocksReady]);
  /**
   * @summary Walk mode: camera on a named street's centreline, continuous motion, direction chips.
   * Syntax: `map.querySourceFeatures("openmaptiles", { sourceLayer })` reads road, name and park
   *   geometry out of the already-loaded vector tiles; refs hold the latest state for listeners
   *   and for the `requestAnimationFrame` motion loop.
   * Logic (brief 04 §A5): a walk can only start on a named road that OpenStreetMap classes as
   *   primary, secondary, tertiary, residential/living street ("minor" in the tile schema) or a
   *   pedestrian street, never a service road or alley, and, when the map shows listing pins,
   *   only within 150 m of one. A tap of ↑/W or Forward takes one eased 8 m stride; holding it
   *   (or swipe-and-hold) walks continuously at about 1.4 m/s, easing up to a brisk pace after
   *   three seconds so long blocks are bearable. ←/A and →/D turn about 90° where a road leaves
   *   that way. At every junction each option is a chip saying what lies that way (nearest T
   *   stop, the destination, a park, homes), all straight-line from data already on the map.
   *   Reduced motion turns continuous motion into instant strides.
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
        [
          "any",
          ["in", ["get", "class"], ["literal", ["primary", "secondary", "tertiary", "minor"]]],
          ["all", ["==", ["get", "class"], "path"], ["==", ["get", "subclass"], "pedestrian"]],
        ],
      ],
    });
    const nameFeatures = map.querySourceFeatures("openmaptiles", { sourceLayer: "transportation_name" });
    const parkFeatures = map.querySourceFeatures("openmaptiles", { sourceLayer: "park" });
    roads.current = {
      lines: toLines(lineFeatures),
      names: nameFeatures.flatMap((f) => {
        const name = f.properties?.name;
        if (!name) return [];
        return toLines([f]).map((l) => ({ name: String(name), coords: l.coords }));
      }),
      // Every fourth vertex of each park outline is plenty for "a park lies that way".
      parks: parkFeatures.flatMap((f) => {
        const ring =
          f.geometry.type === "Polygon" ? f.geometry.coordinates[0] : f.geometry.type === "MultiPolygon" ? f.geometry.coordinates[0][0] : [];
        return ring.filter((_, i) => i % 4 === 0) as Coord[];
      }),
    };
  };
  const listingPoints = () =>
    homesRef.current.flatMap((h) => (h.listing ? [[h.listing.longitude, h.listing.latitude] as Coord] : []));
  const describe = (pos: Pos, steps: number, walked: number, isSimplified: boolean, ended: boolean, moving = false): WalkState => {
    const point = pointOf(pos);
    const heading = headingOf(pos);
    const context = {
      stations: dataRef.current?.amenities ?? [],
      destination,
      parks: roads.current.parks,
      homes: homesRef.current.map(samplePosition),
    };
    const street = nameNear(point, roads.current.names);
    return {
      pos,
      heading,
      street,
      // The same street carrying straight on (or straight back) is not a turn: walking forward
      // continues onto it automatically, so only real choices become chips.
      turns: turnsAt(point, pos.line, roads.current.lines, roads.current.names)
        .filter((t) => {
          const off = Math.abs(turnAngle(heading, t.heading));
          return !((off <= 30 || off >= 150) && t.name !== null && t.name === street);
        })
        .map((t) => ({
        ...t,
        label: [relativeArrow(heading, t.heading) + " " + (t.name ?? "Unnamed road"), ...directionFacts(point, t.heading, context)].join(" · "),
      })),
      ahead: directionFacts(point, heading, context),
      steps,
      metres: walked,
      simplified: isSimplified,
      ended,
      moving,
    };
  };
  const moveCamera = (state: WalkState, ms: number) => {
    const map = mapRef.current;
    if (!map) return;
    map.easeTo({
      center: pointOf(state.pos),
      bearing: state.heading,
      pitch: state.simplified ? (simplified ? 45 : 65) : 82,
      zoom: state.simplified ? 18.5 : 19,
      duration: ms,
    });
  };
  const applyWalk = (state: WalkState, ms = walkDuration) => {
    walkRef.current = state;
    setWalk(state);
    moveCamera(state, ms);
  };
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !simplified) return;
    pitchRef.current = 45;
    if (walkRef.current) {
      if (!walkRef.current.simplified) applyWalk({ ...walkRef.current, simplified: true });
    } else {
      // Never cut an animation in flight (a zoom or framing ease): lower the tilt once it ends.
      const lower = () => {
        if (map.getPitch() > 45 && !walkRef.current) map.easeTo({ pitch: 45, duration: reduceMotion ? 0 : 400 });
      };
      if (map.isMoving()) map.once("moveend", lower);
      else lower();
    }
    // applyWalk is stable in behaviour; this runs only when `simplified` flips on.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [simplified]);
  /**
   * Syntax: scans every allowed road line; `snapToRoad(point, [line], radius)` projects onto one.
   * Logic: a candidate start is a point on a named line; with listing pins on the map it must
   *   also be within 150 m of a pin, so each nearby pin is projected onto the line as well. The
   *   candidate closest to where the user tapped wins.
   * Connection: used only by enterWalk.
   */
  const findStart = (point: Coord): Pos | null => {
    const { lines, names } = roads.current;
    const pins = listingPoints().filter((p) => metres(p, point) <= 600);
    const needPin = listingPoints().length > 0;
    let best: { d: number; pos: Pos } | null = null;
    const consider = (pos: Pos | null) => {
      if (!pos) return;
      const p = pointOf(pos);
      if (!nameNear(p, names)) return;
      if (needPin && !pins.some((pin) => metres(pin, p) <= 150)) return;
      const d = metres(point, p);
      if (!best || d < best.d) best = { d, pos };
    };
    for (const line of lines) {
      consider(snapToRoad(point, [line], 400));
      if (needPin) for (const pin of pins) consider(snapToRoad(pin, [line], 150));
    }
    return (best as { d: number; pos: Pos } | null)?.pos ?? null;
  };
  const enterWalk = (point: Coord) => {
    const map = mapRef.current;
    if (!map || walkRef.current) return;
    /* Syntax: `act` returns true when a listener took the request. Logic (brief 18 §1): with the
       map upgrade on, "Walk this street" is the rebuilt walk in src/map/Walk.tsx (smooth, on the
       shared engine); it also gets this map's "what lies that way" lines. When the upgrade is
       off, or that area has no upgrade, nothing answers and the older walk below runs as before.
       Connection: src/map/actions.ts. */
    if (
      nxOn &&
      act("streetWalk", {
        point,
        facts: (at: Coord, heading: number) =>
          directionFacts(at, heading, { stations: dataRef.current?.amenities ?? [], destination, parks: roads.current.parks, homes: homesRef.current.map(samplePosition) }),
      })
    ) {
      setWalkNotice("");
      return;
    }
    readRoads(map);
    const pos = findStart(point);
    if (!pos) {
      setWalkNotice(
        listingPoints().length
          ? "No named street with a listing within 150 m here. Move nearer a price pin and try again."
          : "No named street within reach here; zoom to a street and try again.",
      );
      return;
    }
    setWalkNotice("");
    closeBuilding();
    const c = map.getCenter();
    savedCamera.current = { center: [c.lng, c.lat], zoom: map.getZoom(), pitch: map.getPitch(), bearing: map.getBearing() };
    map.setMaxPitch(85);
    const canvas = map.getCanvas();
    const heavy = simplified || window.devicePixelRatio * canvas.clientWidth * canvas.clientHeight > 3.5e6;
    applyWalk(describe(pos, 0, 0, heavy, false), reduceMotion ? 0 : 600);
    if (!heavy) probeFrames();
  };
  // Keep the map's dblclick listener pointing at the latest closure (refs are written in effects).
  useEffect(() => {
    enterWalkRef.current = enterWalk;
  });
  const stopMotion = () => {
    clearTimeout(holdTimer.current);
    const m = motion.current;
    if (!m) return;
    cancelAnimationFrame(m.frame);
    motion.current = null;
    const state = walkRef.current;
    if (state) applyWalk(describe(state.pos, state.steps, state.metres, state.simplified, state.ended, false), 0);
  };
  const exitWalk = () => {
    stopMotion();
    const map = mapRef.current;
    const saved = savedCamera.current;
    walkRef.current = null;
    setWalk(null);
    if (!map) return;
    const limit = simplified ? 45 : 65;
    map.easeTo({ ...(saved ?? {}), pitch: Math.min(saved?.pitch ?? 55, limit), duration: reduceMotion ? 0 : 500 });
    map.once("moveend", () => map.setMaxPitch(65));
    if (reduceMotion) map.setMaxPitch(65);
  };
  /** One eased 8 m stride (also the whole of "walking" under reduced motion). */
  const stepWalk = (direction: 1 | -1) => {
    const state = walkRef.current;
    if (!state || motion.current) return;
    const facing = state.pos.dir;
    const moved = stepAlong({ ...state.pos, dir: direction === 1 ? facing : ((-facing) as 1 | -1) }, WALK_STEP_METRES);
    const pos: Pos = { ...moved.pos, dir: facing }; // keep facing the same way when backing up
    applyWalk(describe(pos, state.steps + 1, state.metres + WALK_STEP_METRES, state.simplified, moved.ended && direction === 1));
  };
  /**
   * Syntax: a `requestAnimationFrame` loop; `dt` is the seconds since the last frame (capped so a
   *   stalled tab cannot teleport the walker); `map.jumpTo` moves the camera without easing.
   * Logic: speed eases in over 0.4 s to 1.4 m/s and, after 3 s of holding, up to three times
   *   that. When the line ends the walker continues onto a road that carries on within 35° of
   *   straight; otherwise it stops and the HUD says the street ended. React state (HUD, chips,
   *   minimap) is refreshed four times a second, the camera every frame.
   * Connection: started by holding ↑/W, the Forward/Back buttons or a swipe; stopped on release.
   */
  const tick = (now: number) => {
    const m = motion.current,
      state = walkRef.current,
      map = mapRef.current;
    if (!m || !state || !map) return;
    const dt = Math.min(0.1, (now - m.last) / 1000);
    m.last = now;
    const held = (now - m.since) / 1000;
    const speed = WALK_SPEED * Math.min(1, held / 0.4) * (held > 3 ? Math.min(3, 1 + (held - 3)) : 1);
    const facing = state.pos.dir;
    const moved = stepAlong({ ...state.pos, dir: m.dir === 1 ? facing : ((-facing) as 1 | -1) }, speed * dt);
    let pos: Pos = { ...moved.pos, dir: facing },
      ended = false;
    if (moved.ended) {
      const onward =
        m.dir === 1
          ? turnsAt(pointOf(pos), pos.line, roads.current.lines, roads.current.names).find(
              (t) => Math.abs(turnAngle(headingOf(pos), t.heading)) <= 35,
            )
          : undefined;
      if (onward) pos = onward.pos;
      else ended = true;
    }
    const heading = headingOf(pos);
    const next: WalkState = { ...state, pos, heading, metres: state.metres + speed * dt, ended: ended && m.dir === 1, moving: !ended };
    walkRef.current = next;
    const b = map.getBearing();
    map.jumpTo({ center: pointOf(pos), bearing: b + turnAngle(b, heading) * Math.min(1, dt * 6) });
    if (ended) {
      stopMotion();
      return;
    }
    if (now - m.hudAt > 250) {
      m.hudAt = now;
      const refreshed = describe(pos, next.steps, next.metres, next.simplified, false, true);
      walkRef.current = refreshed;
      setWalk(refreshed);
    }
    m.frame = requestAnimationFrame(tick);
  };
  const startMotion = (dir: 1 | -1) => {
    if (!walkRef.current || motion.current) return;
    if (reduceMotion) return stepWalk(dir);
    const now = performance.now();
    motion.current = { dir, since: now, last: now, hudAt: now, frame: requestAnimationFrame(tick) };
  };
  const takeTurn = (turn: Turn) => {
    const state = walkRef.current;
    if (!state) return;
    stopMotion();
    applyWalk(describe(turn.pos, state.steps + 1, state.metres, state.simplified, false), reduceMotion ? 0 : 400);
  };
  /** ←/A and →/D: the turn whose heading is closest to 90° that way (within 60°), if any. */
  const turnToward = (side: -90 | 90) => {
    const state = walkRef.current;
    if (!state) return;
    const want = state.heading + side;
    const option = [...state.turns]
      .map((t) => ({ t, off: Math.abs(turnAngle(want, t.heading)) }))
      .sort((a, b) => a.off - b.off)[0];
    if (option && option.off <= 60) takeTurn(option.t);
  };
  // Pointer hold on Forward/Back: a quick click is one stride, a hold walks until release.
  const holdStart = (dir: 1 | -1) => {
    suppressClick.current = false;
    clearTimeout(holdTimer.current);
    holdTimer.current = setTimeout(() => {
      suppressClick.current = true;
      startMotion(dir);
    }, 250);
  };
  const holdClick = (dir: 1 | -1) => {
    if (suppressClick.current) suppressClick.current = false;
    else stepWalk(dir);
  };
  useEffect(() => {
    if (!walking) return;
    const typing = (e: KeyboardEvent) =>
      e.target instanceof HTMLElement && (e.target.isContentEditable || ["INPUT", "SELECT", "TEXTAREA"].includes(e.target.tagName));
    const moveKey = (key: string): 1 | -1 | 0 =>
      key === "ArrowUp" || key === "w" || key === "W" ? 1 : key === "ArrowDown" || key === "s" || key === "S" ? -1 : 0;
    const onKey = (e: KeyboardEvent) => {
      if (typing(e) || e.ctrlKey || e.metaKey || e.altKey) return;
      const dir = moveKey(e.key);
      if (e.key === "Escape") exitWalk();
      else if (dir) {
        // First press: one stride now; still held after 250 ms: continuous walking.
        if (!e.repeat) {
          stepWalk(dir);
          clearTimeout(holdTimer.current);
          holdTimer.current = setTimeout(() => startMotion(dir), 250);
        } else if (reduceMotion) stepWalk(dir);
      } else if (e.key === "ArrowLeft" || e.key === "a" || e.key === "A") turnToward(-90);
      else if (e.key === "ArrowRight" || e.key === "d" || e.key === "D") turnToward(90);
      else return;
      e.preventDefault();
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (moveKey(e.key)) stopMotion();
    };
    // Swipe up/down and hold: walking starts once the finger has moved 30 px and lasts until release.
    let touchY: number | null = null,
      swiped = false;
    const onTouchStart = (e: TouchEvent) => {
      touchY = e.touches[0]?.clientY ?? null;
      swiped = false;
    };
    const onTouchMove = (e: TouchEvent) => {
      const y = e.touches[0]?.clientY;
      if (touchY === null || y === undefined || swiped) return;
      if (Math.abs(touchY - y) > 30) {
        swiped = true;
        const dir = touchY - y > 0 ? 1 : -1;
        stepWalk(dir);
        clearTimeout(holdTimer.current);
        holdTimer.current = setTimeout(() => startMotion(dir), 250);
      }
    };
    const onTouchEnd = () => {
      touchY = null;
      stopMotion();
    };
    const element = node.current;
    window.addEventListener("keydown", onKey);
    window.addEventListener("keyup", onKeyUp);
    window.addEventListener("blur", stopMotion);
    element?.addEventListener("touchstart", onTouchStart, { passive: true });
    element?.addEventListener("touchmove", onTouchMove, { passive: true });
    element?.addEventListener("touchend", onTouchEnd);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("blur", stopMotion);
      element?.removeEventListener("touchstart", onTouchStart);
      element?.removeEventListener("touchmove", onTouchMove);
      element?.removeEventListener("touchend", onTouchEnd);
    };
    // Handlers read the latest state through refs; `walking` is the subscription trigger.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [walking]);
  // Leaving the page mid-walk must not leave a frame loop running.
  useEffect(() => () => {
    clearTimeout(holdTimer.current);
    if (motion.current) cancelAnimationFrame(motion.current.frame);
  }, []);
  const property = data?.properties.find(
    (p) => p.id === selected && (area === "All areas" || p.neighborhoodId === id),
  );
  /*
   * Syntax: `useMemo` keeps the list (and the <option> elements made from it) between renders
   *   until the data, the area or the set of addresses in view changes; `new Set` makes the
   *   "is it in view" test one lookup instead of a scan.
   * Logic (brief 19 §2): the same result as before. Brighton has thousands of recorded addresses;
   *   filtering them with `inView.includes` and rebuilding thousands of <option>s on EVERY render
   *   of this component was the freeze when switching to Brighton (profiled Dec 10).
   * Connection: the "Recorded addresses in this map view" select below.
   */
  const properties = useMemo(() => {
    const seen = inView ? new Set(inView) : null;
    return (
      data?.properties.filter(
        (p) =>
          (area === "All areas" || p.neighborhoodId === id) &&
          (!seen || seen.has(p.id)),
      ) ?? []
    );
  }, [data, area, id, inView]);
  const propertyOptions = useMemo(
    () =>
      properties.map((p) => (
        <option key={p.id} value={p.id}>
          {p.address}
        </option>
      )),
    [properties],
  );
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
    // Syntax: act() returns true when a handler took the request. Logic (brief 21): inside the
    // living map's walk the walk engine owns the camera, so it zooms itself, smoothly, instead of
    // this easeTo (which it would ease back). Connection: src/map/Walk.tsx registers "zoom".
    if (act("zoom", direction)) return;
    if (direction === 1 && level === 1) {
      const target = subAreas[id]?.[0];
      map.easeTo({
        center: target ? [target.longitude, target.latitude] : map.getCenter(),
        zoom: 16.6,
        pitch: pitchRef.current,
        bearing: -30,
        duration,
      });
    } else if (direction === -1 && level === 2 && feature?.bbox) {
      frameBounds(map, feature.bbox as LngLatBoundsLike, 48, 14.5, duration, pitchRef.current);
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
      frameBounds(map, bounds, 70, 14.5, duration, pitchRef.current);
    } else if (feature?.bbox) frameBounds(map, feature.bbox as LngLatBoundsLike, 48, 14.5, duration, pitchRef.current);
    else map.easeTo({ center: areaCenters[area] ?? [-71.12, 42.35], zoom: 12.5, pitch: pitchRef.current, bearing: -30, duration });
  };
  const hintTarget = subAreas[id]?.[0]?.name;
  const areaLabel = area === "All areas" ? "Boston" : area;
  // Street level and walk mode collapse the card to a pill and the legend to "?" unless the user
  // has explicitly opened them; a choice is stored with the level it was made at, so changing
  // level falls back to the default again (brief 04 §A6).
  const autoOpen = level === 1 && !walk;
  const cardExpanded = cardOpen && cardOpen.auto === autoOpen ? cardOpen.open : autoOpen,
    // Clean demo 2026-11-16: the legend starts closed at every level (it covered the pins); the
    // "?" button opens it. The card keeps its own default.
    legendExpanded = legendOpen && legendOpen.auto === autoOpen ? legendOpen.open : false;
  const pillText =
    areaLabel +
    (onHomeSelect ? " · " + homes.length + " homes" : stationCount !== null ? " · " + stationCount + " T stops" : "") +
    (minRent !== null ? " · from " + money(minRent) : "");
  const cycleTime = () => {
    const next = timeModes[(timeModes.indexOf(timeMode) + 1) % timeModes.length];
    setTimeMode(next);
    try {
      localStorage.setItem("nestq-map-time", next);
    } catch {
      /* Optional storage: the choice still applies for this page view. */
    }
  };
  // Compass (§B8): bearing and straight-line distance from the map centre to the destination.
  const compass = view
    ? {
        degrees: bearingBetween(view.center, [destination.longitude, destination.latitude]),
        km: kmLabel(view.center, [destination.longitude, destination.latitude]),
      }
    : null;
  /**
   * Syntax: reads blocks off the evaluation response; every branch returns the text for one chip
   *   plus the tooltip ("as of …" and source). Logic and Connection: see the evaluation effect.
   */
  const hud = (() => {
    if (area === "All areas") return null;
    if (evaluation === "failed") return { failed: true as const };
    if (!evaluation) return { loading: true as const };
    const market = evaluation.rentalMarket,
      beds = home?.beds ?? market.data?.byBeds.find((b) => b.median !== null)?.beds ?? null,
      bucket = market.data?.byBeds.find((b) => b.beds === beds && b.median !== null) ?? null,
      benchmark = bucket && market.data?.benchmarkStatus === "records_found" ? (market.data.benchmark?.values[String(bucket.beds)] ?? null) : null,
      percent = bucket?.median && benchmark ? Math.round(((bucket.median - benchmark) / benchmark) * 100) : null,
      trip = evaluation.commute.data?.destinations.find((d) => d.id === destination.id) ?? null;
    return { market, bucket, benchmark, percent, trip, evaluation };
  })();
  const nearDock = useMemo(
    () => (view && dockList ? nearestPlace(view.center, dockList) : null),
    // Same rounding rule as centreStop above.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [dockList, view && Math.round(view.center[0] * 500), view && Math.round(view.center[1] * 500)],
  );
  const weatherLine = live.weather.data
    ? "Boston · " +
      (live.weather.data.temperatureC === null ? "temp. not reported" : live.weather.data.temperatureC + "°C") +
      " · " +
      (live.weather.data.description ?? "conditions not reported").toLowerCase() +
      " · " +
      live.weather.data.source +
      " " +
      bostonClock(new Date(live.weather.data.observedAt))
    : live.weather.status === "unavailable"
      ? "Boston weather · Data unavailable"
      : live.weather.status === "off"
        ? "Boston weather · live feed off"
        : "Boston weather · loading…";
  const miniPins = useMemo(
    () => homes.map((h) => ({ id: h.id, point: samplePosition(h) as Coord, selected: h.id === selectedHomeId })),
    [homes, selectedHomeId],
  );
  const particles = (weather === "rain" || weather === "snow") && !reduceMotion && !simplified && !nextWeather;
  return (
    <section
      ref={panel}
      className={"geography-panel city-panel" + (full ? " is-fullscreen" : "")}
      aria-label="Real Boston neighborhood map"
      /* Syntax: one keydown handler on the whole map panel. Logic (brief 14 §A7): Esc closes the
         cluster list if one is open, otherwise the selected-home card; nothing else happens (walk
         mode keeps its own Esc). Connection: `clusterList`, `dismissedId`. */
      onKeyDown={(event) => {
        if (event.key !== "Escape" || walk) return;
        if (clusterList) setClusterList(null);
        else if (selectedHomeId) setDismissedId(selectedHomeId);
      }}
    >
      {/*
        Syntax: a header row outside the canvas. Logic (v4.1, Dec 6): the area summary and the four
          layer switches sit above the map, so nothing covers it; the old floating area card is
          hidden by CSS. Connection: stationCount / minRent below; CSS §32.
      */}
      <div className="city-toolbar">
        <p className="city-toolbar-area">
          <strong>{areaLabel}</strong>
          <span>
            {stationCount === null ? "T stops unknown" : stationCount + " T stops"}
            {onHomeSelect ? " · " + homes.length + (homes.length === 1 ? " home" : " homes") : ""}
            {minRent !== null && onHomeSelect ? " · from " + money(minRent) : ""}
          </span>
        </p>
        {onHomeSelect && homes.length > 0 && <MapSearch homes={homes} onPick={pickSearched} />}
        <div className="map-layer-pills" role="group" aria-label="Map layers">
          <button aria-pressed={placesOn} onClick={() => setPlacesOn((v) => !v)}>
            <Emoji name="deciduous_tree" size={18} /> Places
          </button>
          <button aria-pressed={stations} onClick={() => setStations((v) => !v)}>
            <Emoji name="station" size={18} /> Transit
          </button>
          {onHomeSelect && (
            <button aria-pressed={homesOn} onClick={() => setHomesOn((v) => !v)}>
              <Emoji name="house" size={18} /> Homes
            </button>
          )}
          <button aria-pressed={records} onClick={() => setRecords((v) => !v)}>
            <Emoji name="clipboard" size={18} /> Records
          </button>
        </div>
        {/* Syntax: a toggle with aria-pressed; two drawn arrows (inline SVG, no text glyph).
            Logic: opens the map over the whole window; the same button (now "Exit full screen")
            or Esc closes it. Connection: `full` state above. */}
        <button type="button" className="map-full-toggle" aria-pressed={full} onClick={() => setFull((v) => !v)}>
          <svg viewBox="0 0 20 20" width="16" height="16" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
            <path d="M3 8V3h5M17 8V3h-5M3 12v5h5M17 12v5h-5" />
          </svg>
          <span className="map-full-label">Full screen</span>
        </button>
      </div>
      {error ? (
        <p role="alert">
          {error} <button onClick={() => setRetry((n) => n + 1)}>Retry map</button>
        </p>
      ) : !data ? (
        <p role="status">Loading neighborhood geography…</p>
      ) : null}
      {/*
        Syntax: data-* attributes expose map state to tests without parsing text; the capture-phase
          focus/blur handlers and onPointerDown track whether the map is "active".
        Logic: an active map zooms on wheel; an inactive one lets the page scroll (§A1). Number
          keys 1–9 pick the nth cheapest home while the map is active and not in walk mode (§B9).
        Connection: `mapActive` drives the cooperative-gestures effect above.
      */}
      <div
        ref={stage}
        className="city-stage"
        // Syntax: a data attribute that is "true" once the map style has loaded and /api/map
        //   has answered. Logic: the opening framing animation starts at that moment, not
        //   before, so anything that must wait for the camera to settle waits for this.
        //   Connection: read by the Playwright helpers (tests/map-game.spec.ts `mapSettled`).
        data-ready={ready && data !== null}
        data-level={level}
        data-active={mapActive}
        data-phase={phase}
        data-weather={weather}
        data-windy={live.weather.data?.windy ?? false}
        data-vehicles={vehicleList?.length ?? 0}
        data-simplified={simplified}
        data-homes={homesOn}
        data-places={placesOn}
        data-heights={heightSample}
        onFocusCapture={() => setMapActive(true)}
        onBlurCapture={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setMapActive(false);
        }}
        onPointerDown={() => setMapActive(true)}
        onKeyDown={(event) => {
          if (walk || event.ctrlKey || event.metaKey || event.altKey) return;
          if (event.target instanceof HTMLElement && ["INPUT", "SELECT", "TEXTAREA"].includes(event.target.tagName)) return;
          if (/^[1-9]$/.test(event.key) && ordered[Number(event.key) - 1]) {
            event.preventDefault();
            jumpTo(Number(event.key) - 1);
          }
        }}
      >
        {full && (
          <button type="button" className="map-full-exit" onClick={() => setFull(false)}>
            <svg viewBox="0 0 20 20" width="16" height="16" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M8 3v5H3M12 3v5h5M8 17v-5H3M12 17v-5h5" /></svg>
            Exit full screen
          </button>
        )}
        <div
          ref={node}
          className="city-map"
          data-zoom={zoom}
          data-center={view ? view.center[0].toFixed(5) + "," + view.center[1].toFixed(5) : ""}
          data-bearing={view ? Math.round(view.bearing) : ""}
          aria-label="Stylized 3D map of real building footprints, parks, transit and sample listings"
        />
        {particles && <WeatherLayer preset={weather as "rain" | "snow"} windy={live.weather.data?.windy ?? false} />}
        {/*
          Syntax: rendered only when the master switch is on and the map has loaded; Suspense shows
            nothing while the lazy chunk arrives. Logic: the whole map upgrade (roof card, colour by
            data, tour, free walk, the three.js layers and their fallback) lives behind this one
            component; CityMap only hands it the map and what it already knows.
          Connection: src/map/MapNext.tsx; switch in src/map/nextConfig.ts (VITE_MAP_NEXT, ?map=next).
        */}
        {nxOn && ready && nextMap && (mapNext.forced || remoteSwitch === "on") && (
          <Suspense fallback={null}>
            <MapNext
              map={nextMap}
              stage={stage}
              selectedAreaId={id}
              arrival={areaClickChangesArea}
              footprints={footprints}
              phase={phase}
              weather={weather}
              windy={live.weather.data?.windy ?? false}
              vehicles={vehicleList ?? noVehicles}
              walking={walking}
              simplified={simplified}
              reduceMotion={reduceMotion}
              onSimplify={() => setSimplified(true)}
              onHomeOpen={onHomeOpen}
              onOwnsWeather={setNextWeather}
              timeMode={timeMode}
              weatherPreview={weatherPreview}
              liveWeather={liveWeather}
              onTimeMode={(next) => {
                setTimeMode(next);
                try {
                  localStorage.setItem("nestq-map-time", next);
                } catch {
                  /* Optional storage: the choice still applies for this page view. */
                }
              }}
              onWeatherPreview={setWeatherPreview}
            />
          </Suspense>
        )}
        {/* Soft horizon haze in walk mode when the weather is not clear (§F18); decoration only. */}
        {walk && weather !== "clear" && <div className="walk-horizon" data-weather={weather} aria-hidden="true" />}
        {/*
          Syntax: overlays are plain HTML absolutely positioned over the WebGL canvas; the pill is a
            button with aria-expanded + aria-controls pointing at the card body.
          Logic: at overview the card is open (eyebrow, area, one-line description, chips, HUD
            numbers, destination and time controls). At street level and in walk mode it collapses
            to one pill ("Fenway · 11 homes · from $2,275 ▸") and opens on click (§A6). The weather
            line with its source and time is always visible (§F18).
          Connection: chips read live counts from /api/map and the current home list; HUD numbers
            from the evaluation endpoint; destination and time choices persist in localStorage.
        */}
        <article className={"city-card" + (cardExpanded ? "" : " is-pill")} aria-label="Selected area summary">
          {!autoOpen && (
            <button
              type="button"
              className="city-pill nestq-interactive"
              aria-expanded={cardExpanded}
              aria-controls={cardBodyId}
              onClick={() => setCardOpen({ auto: autoOpen, open: !cardExpanded })}
            >
              {pillText} <span aria-hidden="true">{cardExpanded ? "▾" : "▸"}</span>
            </button>
          )}
          <div id={cardBodyId} className="city-card-body" hidden={!cardExpanded}>
            {/* v4.1 (Figma Map v4): one compact chip — area, T stops, homes, lowest rent. The
                profile line and the separate chips were removed; numbers come from the same data. */}
            <h3 className="city-area-chip" title={areaProfiles.some((item) => item.name === area) ? profile.vibe : undefined}>
              <strong>{areaLabel}</strong>
              <span>
                {stationCount === null ? "T stops unknown" : stationCount + " T stops"}
                {onHomeSelect ? " · " + homes.length + (homes.length === 1 ? " home" : " homes") : ""}
                {minRent !== null && onHomeSelect ? " · from " + money(minRent) : ""}
              </span>
            </h3>
            {/*
              Syntax: a disclosure button with aria-expanded + aria-controls; the panel stays in the
                DOM and is hidden with the `hidden` attribute.
              Logic: numbers, the destination picker and the time toggle sit one click away so the
                open card never covers the map; the fixed caveat is inside the panel with them.
              Connection: `moreOpen` state; Handoff V2 §3 expand/collapse contract.
            */}
            <button
              type="button"
              className="city-chip nestq-interactive city-more-toggle"
              aria-expanded={moreOpen}
              aria-controls={moreId}
              onClick={() => setMoreOpen((v) => !v)}
            >
              Numbers and settings <span aria-hidden="true">{moreOpen ? "▾" : "▸"}</span>
            </button>
            <div id={moreId} className="city-more" hidden={!moreOpen}>
            {/*
              Syntax: `hud` is null for "All areas"; each HudStat is a chip with an "as of" tooltip.
              Logic (§C15): homes in the current filters against the snapshot's examples; median
                asking rent for one bedroom count against the HUD SAFMR benchmark; T stops inside
                the planning area; straight-line km to the destination; public records in the last
                12 months with the fixed caveat. A block that is not records_found shows its status.
              Connection: /api/neighborhoods/:id/evaluation; StatusLabel phrases match the API enum.
            */}
            {hud && (
              <div className="city-hud" aria-label="Neighborhood numbers">
                {"loading" in hud ? (
                  <span className="city-chip">Numbers loading…</span>
                ) : "failed" in hud ? (
                  <span className="city-chip">
                    Numbers: <StatusLabel status="data_unavailable" />
                  </span>
                ) : (
                  <>
                    {onHomeSelect && (
                      <HudStat tip={"As of " + (hud.market.asOf ?? "unknown") + " · " + (hud.market.source?.label ?? "listing snapshot") + ". Examples, not an inventory; availability unverified."}>
                        {homes.length} in your filters / {hud.market.data ? hud.market.data.examples + " examples" : <StatusLabel status={hud.market.status} />}
                      </HudStat>
                    )}
                    <HudStat
                      tip={
                        "As of " + (hud.market.asOf ?? "unknown") + " · " + (hud.market.source?.label ?? "listing snapshot") +
                        (hud.bucket ? " · n=" + hud.bucket.n : "") +
                        ". Benchmark: HUD Small Area Fair Market Rent, a voucher standard, not an asking rent."
                      }
                    >
                      {hud.bucket ? (
                        <>
                          {hud.bucket.beds === 0 ? "Studio" : hud.bucket.beds + " BR"} median {money(hud.bucket.median!)} ·{" "}
                          {hud.percent === null
                            ? "benchmark: data unavailable"
                            : hud.percent === 0
                              ? "at benchmark"
                              : Math.abs(hud.percent) + "% " + (hud.percent > 0 ? "above" : "below") + " benchmark"}{" "}
                          <StatusLabel status={hud.market.status} />
                        </>
                      ) : (
                        <>
                          Median rent: <StatusLabel status={hud.market.status === "records_found" ? "no_records_found" : hud.market.status} />
                        </>
                      )}
                    </HudStat>
                    <HudStat tip={"As of " + (hud.evaluation.transit.asOf?.slice(0, 10) ?? "unknown") + " · " + (hud.evaluation.transit.source?.label ?? "MBTA") + ". Stations inside the planning area."}>
                      {hud.evaluation.transit.data ? hud.evaluation.transit.data.count + " T stops in area" : <>T stops: <StatusLabel status={hud.evaluation.transit.status} /></>}
                    </HudStat>
                    <HudStat tip={"As of " + (hud.evaluation.commute.asOf?.slice(0, 10) ?? "unknown") + " · " + (hud.evaluation.commute.source?.label ?? "OpenStreetMap") + ". Straight line from the planning-area centre; routed time not connected."}>
                      {hud.trip ? hud.trip.km.toFixed(1) + " km to " + destination.name : <>Distance: <StatusLabel status={hud.evaluation.commute.status} /></>}
                    </HudStat>
                    <HudStat tip={"As of " + (hud.evaluation.evidence.asOf?.slice(0, 10) ?? "unknown") + " · " + (hud.evaluation.evidence.source?.label ?? "public records") + " · since " + recordsFrom + "."}>
                      {hud.evaluation.evidence.data?.count != null ? (
                        hud.evaluation.evidence.data.count.toLocaleString() + " public records, last 12 months"
                      ) : (
                        <>Public records: <StatusLabel status={hud.evaluation.evidence.status} /></>
                      )}
                    </HudStat>
                    <span className="city-caveat">Records are reports, not safety.</span>
                  </>
                )}
              </div>
            )}
            <div className="city-settings">
              <label>
                <span>Destination</span>
                <select aria-label="Destination" value={destination.id} onChange={(e) => setDestinationId(e.target.value)}>
                  {destinations.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name}
                    </option>
                  ))}
                </select>
              </label>
              <button
                type="button"
                className="city-chip nestq-interactive time-toggle"
                aria-label={"Time of day: " + (timeMode === "auto" ? "automatic, now " + phase : phase) + ". Change"}
                data-mode={timeMode}
                onClick={cycleTime}
              >
                <Emoji name={timeIcon[phase]} size={18} /> {timeMode === "auto" ? "Auto · " + phase : phase[0].toUpperCase() + phase.slice(1)}
              </button>
            </div>
                      </div>
          </div>
          <span className="city-weather" data-status={live.weather.status}>
            {weatherLine}
            {live.weather.data?.windy ? " · windy" : ""}
          </span>
        </article>
        <div className="city-controls">
          {level === 1 && hintTarget && (
            <span className="city-hint">
              Tap + or <strong>{hintTarget}</strong> to drop to street level
            </span>
          )}
          {level === 2 && !walk && (
            <div className="city-street-actions">
              <button
                className="city-chip is-brand walk-enter nestq-interactive"
                onClick={() => {
                  const c = mapRef.current?.getCenter();
                  if (c) enterWalk([c.lng, c.lat]);
                }}
              >
                Walk this street
              </button>
              {!(nxOn && mapNext.features.roofCard) && (
                <button className="city-chip nestq-interactive" onClick={inspectCentre}>
                  Inspect building
                </button>
              )}
            </div>
          )}
          <div className="city-zoom" role="group" aria-label="Zoom">
            <button
              className={"nestq-interactive" + (level === 2 ? " is-quiet" : "")}
              aria-label="Zoom in"
              onClick={() => zoomTo(1)}
            >
              +
            </button>
            <button
              className={"nestq-interactive" + (level === 1 ? " is-quiet" : "")}
              aria-label="Zoom out"
              onClick={() => zoomTo(-1)}
            >
              −
            </button>
          </div>
        </div>
        {/*
          Syntax: `role="img"` with a full-sentence aria-label; the arrow is rotated by CSS transform.
          Logic (§B8): the arrow points from the map centre toward the chosen destination, relative
            to the camera's bearing; the label gives straight-line km and says routed time is not
            connected. Hidden in walk mode, where the direction chips do this job.
          Connection: destination from the picker in the card; position from `view`.
        */}
        {compass && !walk && (
          <div
            className="city-compass"
            role="img"
            aria-label={
              "Compass: " + destination.name + " is " + compass.km + " to the " + compassWord(compass.degrees) +
              " of the map centre, straight line. Routed time: not connected."
            }
          >
            <span className="city-compass-arrow" style={{ transform: `rotate(${compass.degrees - (view?.bearing ?? 0)}deg)` }} aria-hidden="true">
              ↑
            </span>
            <span className="city-compass-label">
              <strong>{destination.name.replace(/ Charles River Campus$/, "")}</strong> · {compass.km}
            </span>
          </div>
        )}
        {onHomeSelect && ordered.length > 1 && !walk && (
          <div className="city-jump" role="group" aria-label="Jump between homes by price">
            <button type="button" className="nestq-interactive" aria-label="Previous home by price" onClick={() => jumpHome(-1)}>
              ‹
            </button>
            <span>
              {ordered.findIndex((h) => h.id === selectedHomeId) + 1 || "–"} / {ordered.length}
            </span>
            <button type="button" className="nestq-interactive" aria-label="Next home by price" onClick={() => jumpHome(1)}>
              ›
            </button>
          </div>
        )}
        {/*
          Syntax: the "?" button owns aria-expanded/aria-controls for the legend list.
          Logic (§A6): the legend is open at overview and collapses to "?" at street level and in
            walk mode; it can be toggled at any time. It also carries the informal-names note
            (§B11) and the records-pulse switch with its caveat and asOf (§F22).
          Connection: `legendOpen` state; pulse data from /api/reports.
        */}
        {!walk && (
          <div className="city-legend-wrap">
            <button
              type="button"
              className="city-legend-toggle nestq-interactive"
              aria-label="Map legend"
              aria-expanded={legendExpanded}
              aria-controls={legendId}
              onClick={() => setLegendOpen({ auto: autoOpen, open: !legendExpanded })}
            >
              Legend
            </button>
            <ul id={legendId} className="city-legend" aria-label="Map legend" hidden={!legendExpanded}>
              <li>
                <i style={{ background: "#fff", borderRadius: "50%" }} />{" "}
                {homes.some((h) => h.listing) ? "Listing snapshot" : "Sample home"} · availability unverified
              </li>
              <li>
                <i style={{ background: "#6E5546" }} /> Selected
              </li>
              <li>
                <i style={{ background: "#D7E7D4" }} /> Parks
              </li>
              <li>
                <i style={{ background: "#CFE0E6" }} /> Water
              </li>
              <li>
                <i style={{ background: "#2F6B3A" }} /> Ballpark
              </li>
              {live.enabled && (
                <>
                  <li>
                    <i style={{ background: "#577C8D", borderRadius: "50%" }} /> Bike-share dock · bikes now
                  </li>
                  <li>
                    <i style={{ background: "#00843D", borderRadius: "50%" }} /> Train, in its line colour
                  </li>
                </>
              )}
              <li className="city-legend-note">Area pills are informal area names, not official boundaries.</li>
              {area !== "All areas" && (
                <li className="city-legend-note">
                  <button
                    type="button"
                    role="switch"
                    aria-checked={pulse}
                    className="city-switch nestq-interactive"
                    onClick={() => setPulse((v) => !v)}
                  >
                    Recent records pulse: {pulse ? "on" : "off"}
                  </button>
                  {pulse && (
                    <span role="status">
                      {pulseData === "failed" ? (
                        <StatusLabel status="data_unavailable" />
                      ) : !pulseData ? (
                        "loading…"
                      ) : (
                        <>
                          {pulseData.total ?? 0} reports since {pulseFrom} · as of {pulseData.asOf.slice(0, 10)} · rings at street level
                        </>
                      )}{" "}
                      Reports are not safety.
                    </span>
                  )}
                </li>
              )}
            </ul>
          </div>
        )}
        {simplified && !walk && <span className="walk-banner city-simplified">Simplified view on this device</span>}
        {walkNotice && !walk && <p className="walk-notice">{walkNotice}</p>}
        {/*
          Syntax: a small dialog-like panel (`role="group"`) with a Close button; StatusLabel renders
            the API status. Logic and Connection: see focusBuilding above (§B10).
        */}
        {building && !walk && (
          <aside className="building-panel" role="group" aria-label="Building details">
            <div className="building-panel-head">
              <strong>Building {building.id}</strong>
              <button type="button" className="nestq-interactive" aria-label="Close building details" onClick={closeBuilding}>
                ×
              </button>
            </div>
            <dl>
              <dt>Height</dt>
              <dd>
                {building.height === null ? "unknown" : building.height + " m"} · source: {heightSourceLabel(building.heightSource)}
              </dd>
              <dt>Listings in or within 30 m</dt>
              <dd>{onHomeSelect ? building.listings + (homes.some((h) => h.listing) ? " listing snapshots" : " (sample pins are not counted)") : "no listings on this map"}</dd>
              <dt>Building record</dt>
              <dd>
                {building.record === null ? (
                  <>
                    <StatusLabel status="not_verified" note="no address is joined to this footprint" />
                  </>
                ) : building.record === "loading" ? (
                  "checking…"
                ) : building.record === "failed" ? (
                  <StatusLabel status="data_unavailable" />
                ) : building.record.status === "records_found" ? (
                  <>
                    found · {building.record.data?.items.length ?? 0} City Short-Term Rental Eligibility rows for {building.address}
                    <small> A flag is not a repair status.</small>
                  </>
                ) : (
                  <>
                    <StatusLabel status={building.record.status} /> for {building.address}
                  </>
                )}
              </dd>
              <dt>Nearest T stop</dt>
              <dd>{building.stop ? building.stop.name + " · " + building.stop.km + " straight line" : <StatusLabel status="data_unavailable" />}</dd>
            </dl>
          </aside>
        )}
        {/*
          Syntax: data-steps / data-heading / data-metres expose walk state for tests without parsing
            text; Forward and Back use holdStart/holdClick so a click strides and a hold walks.
          Logic: street name, what lies ahead, forward/back, direction chips at junctions (each a
            button that turns that way), end-of-street note, Street View link and an always-visible
            "Back to map" (Escape also exits).
          Connection: handlers above; the link reuses the §6b Street View URL at the current point.
        */}
        {walk && (
          <div
            className="walk-hud"
            role="group"
            aria-label="Walk mode"
            data-steps={walk.steps}
            data-heading={Math.round(walk.heading)}
            data-metres={Math.round(walk.metres)}
            data-moving={walk.moving}
            data-simplified={walk.simplified}
          >
            <div className="walk-hud-head">
              <span className="mono">
                {area === "All areas" ? "BOSTON" : area.toUpperCase()} › STREET VIEW ·{" "}
                {walk.street ?? "Unnamed street"}
              </span>
              {walk.simplified && <span className="walk-banner">Simplified view on this device</span>}
            </div>
            {walk.ahead.length > 0 && <span className="walk-ahead">↑ Ahead: {walk.ahead.join(" · ")}</span>}
            <div className="walk-controls">
              <button
                className="nestq-interactive"
                onPointerDown={() => holdStart(-1)}
                onPointerUp={stopMotion}
                onPointerLeave={stopMotion}
                onPointerCancel={stopMotion}
                onClick={() => holdClick(-1)}
                aria-label="Step back"
              >
                ↓ Back
              </button>
              <button
                className="nestq-interactive"
                onPointerDown={() => holdStart(1)}
                onPointerUp={stopMotion}
                onPointerLeave={stopMotion}
                onPointerCancel={stopMotion}
                onClick={() => holdClick(1)}
                aria-label="Step forward"
              >
                ↑ Forward
              </button>
              <button className="walk-exit nestq-interactive" onClick={exitWalk}>
                Back to map
              </button>
            </div>
            {walk.turns.length > 0 && (
              <div className="walk-turns" role="group" aria-label="Turns">
                {walk.turns.map((t) => (
                  <button className="nestq-interactive" key={t.pos.line.id + t.pos.dir} onClick={() => takeTurn(t)}>
                    {t.label}
                  </button>
                ))}
              </div>
            )}
            {walk.ended && <span className="small">End of this street segment. Pick a turn or step back.</span>}
            <span className="small walk-help">Hold ↑ or W to walk · ← → or A D to turn · Esc to leave</span>
            <a
              href={streetViewUrl(pointOf(walk.pos)[1], pointOf(walk.pos)[0])}
              target="_blank"
              rel="noopener noreferrer"
            >
              See the street ↗ <small>Opens Google Maps</small>
            </a>
          </div>
        )}
        {/* Syntax: a small panel fixed to the map's top-left corner; `clusterList` holds home ids.
            Logic (brief 14 §A2): the homes of the clicked cluster, cheapest first: price · beds ·
            street (the area when no verified address exists, never a guess). Six rows at most,
            then "+N more". Picking a row selects that home exactly like a pin click. It sits in a
            corner, not on the cluster, so it is never cut off by the map edge.
            Connection: cluster badge click in the pins effect; .map-cluster-list in CityMap.css. */}
        {clusterList && !walk && (
          <div ref={clusterPanel} className="map-cluster-list" role="group" aria-label={clusterList.length + " homes here"}>
            <p className="map-cluster-title">{clusterList.length} homes here</p>
            {clusterList
              .map((homeId) => homes.find((h) => h.id === homeId))
              .filter((h): h is Home => !!h)
              .sort((a, b) => a.rent - b.rent || a.id.localeCompare(b.id))
              .slice(0, 6)
              .map((h) => (
                <button
                  key={h.id}
                  type="button"
                  onClick={() => {
                    setClusterList(null);
                    setDismissedId("");
                    onHomeSelect?.(h.id);
                  }}
                >
                  <strong>{money(h.rent)}</strong> · {bedsLabel(h.beds)} · {matchedAddress(h.evidence) ?? h.area}
                </button>
              ))}
            {clusterList.length > 6 && <p>+{clusterList.length - 6} more. Zoom in to see them.</p>}
          </div>
        )}
        <MiniMap
          outline={feature?.geometry ?? null}
          viewport={view?.corners ?? null}
          pins={miniPins}
          walker={walk ? { point: pointOf(walk.pos), heading: walk.heading } : null}
          onJump={(point) => {
            if (walkRef.current) return;
            mapRef.current?.easeTo({ center: point, duration: reduceMotion ? 0 : 500 });
          }}
          label={"Minimap of " + areaLabel + ": click to move the map there"}
        />
        {!walk && (
          <button className="map-recenter city-recenter nestq-interactive" aria-label="Recenter map" onClick={recenter}>
            {/* v4.1: icon-only crosshair under the zoom buttons; the word stays for screen readers. */}
            <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="6" fill="none" stroke="currentColor" strokeWidth="2" /><path d="M12 2v4M12 18v4M2 12h4M18 12h4" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></svg>
            <span className="sr-only">Recenter</span>
          </button>
        )}
        {/* Syntax: InfoTip (BrandUi.tsx), a native <details>. Logic (v4.1): the caption and the map
            data credit move from a line under the canvas into a compact ⓘ in the map's bottom-right
            corner, like MapLibre's compact attribution; the OpenStreetMap credit stays one tap away.
            Connection: .city-credit in CSS §27; full sources stay in "Map sources and limits". */}
        <div className="city-credit">
          <InfoTip label="Map credits" align="end">
            Stylized · real geometry · {homes.some((h) => h.listing) ? "dated listing records" : "sample listings"}.{" "}
            © <a href="https://openfreemap.org" target="_blank" rel="noopener noreferrer">OpenFreeMap</a> © OpenMapTiles ·
            Data © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap</a> contributors ·
            Footprints: MassGIS.
          </InfoTip>
        </div>
      </div>
      {/* Syntax: one row card. Logic (v4.1): photo, price and size, two facts, one button; the
          old mono source line and "observed" text are gone. Connection: HomeFacts above, areaPhoto. */}
      {home && onHomeSelect && onHomeOpen && home.id !== dismissedId && (
        <article className="map-home-preview" aria-label="Selected map home">
          <img src={areaPhoto(home.area)} alt={"Area photo of " + home.area} />
          <div>
            <h3>
              {money(home.rent)} / mo · {bedsLabel(home.beds)}
            </h3>
            {/* Syntax: `??` falls back to the area name. Logic (brief 14 §A5): the street address only
                when the building match is verified; otherwise the area, never a guessed street.
                Connection: matchedAddress() in src/data/evidenceText.ts, the same rule as HomeCard. */}
            <p className="map-home-address">{matchedAddress(home.evidence) ?? home.area}</p>
            {data && <HomeFacts key={home.id} home={home} stations={data.amenities} destination={destination} />}
            {home.listing && (
              <a
                className="link-button"
                href={streetViewUrl(home.listing.latitude, home.listing.longitude)}
                target="_blank"
                rel="noopener noreferrer"
              >
                See the street ↗
              </a>
            )}
          </div>
          {/* Syntax: SaveHeart only when the page passed the save props. Logic (brief 14 §A5): the
              same heart and tooltip as the list card, so a home can be saved from the map.
              Connection: ExplorePage `savedHomeIds` / `onToggleSave`; SaveHeart.tsx. */}
          <div className="map-home-actions">
            {onToggleSave && (
              <SaveHeart
                saved={!!savedHomeIds?.includes(home.id)}
                title={home.title}
                onToggle={(heart) => onToggleSave(home.id, heart)}
              />
            )}
            <button className="btn btn-primary" onClick={() => onHomeOpen(home.id)}>View home</button>
          </div>
        </article>
      )}
      {/*
        Syntax: the recorded-address picker keeps its own `data && records` condition; everything
          that is a credit, a caveat or a source link sits in one native <details>.
        Logic (clean demo, 2026-11-16): the map used to be followed by a disclaimer paragraph, a
          three-part source strip and seven source links on every screen that shows it. They are
          all still here, folded under "Map sources and limits"; the data credit directly under
          the canvas (.city-footer-label) stays visible.
        Connection: .map-sources in src/styles/layout.css; the picker appears when the
          "Public records" layer is on.
      */}
      {data && (
        <>
          {/* Syntax: a second condition beside the picker's own. Logic (brief 11): Back Bay is offered
              in the interface but its area records are not in the backend snapshot, so the picker
              would read "Recorded addresses (0)" with an empty list, which looks like "no records".
              For an area outside the snapshot's coverage the map says "Data unavailable" instead.
              Connection: data.coverage from /api/map; pilotAreas vs interfaceAreas in
              src/data/pilotAreas.ts; follow-up for Dhruv and Ved to import Back Bay. */}
          {records && properties.length === 0 && area !== "All areas" && !data.coverage.includes(id) && (
            <p className="record-note">
              {/* Dec 7: one quiet line instead of a full-width field; the status stays visible. */}
              <StatusLabel status="data_unavailable" /> Building records for {area} aren't on this map yet.
            </p>
          )}
          {records && !(properties.length === 0 && area !== "All areas" && !data.coverage.includes(id)) && (
            <>
              <label className="record-select-label">
                Recorded addresses in this map view ({properties.length})
                <select
                  value={properties.some((p) => p.id === selected) ? selected : ""}
                  onChange={(e) => setSelected(e.target.value)}
                >
                  <option value="">Select a public-record address</option>
                  {propertyOptions}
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
        </>
      )}
      {/*
        Syntax: the live strip in a native <details>, placed after the map instead of before it.
        Logic (clean demo, 2026-11-16): weather, sunrise, T arrivals, bike docks, any MBTA alert
          and their credits took four lines above the map on every screen. The map's own card
          already shows the temperature; the rest is one click away here. The match count pill
          that sat beside the layer toggles repeated the "N homes match" heading and is gone.
        Connection: LiveStrip.tsx; .map-live in src/styles/layout.css.
      */}
      <details className="map-live">
        <summary>Boston right now</summary>
        <LiveStrip live={live} sun={sun} now={clock.getTime()} stopName={centreStop?.place.name ?? null} dock={nearDock?.place ?? null} />
      </details>
      <details className="map-sources">
        <summary>Map sources and limits</summary>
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
            <span data-default-percent={heights.defaultPercent ?? ""}>
              Heights: City of Boston roofprints / OSM levels / default
              {heights.defaultPercent === null ? "" : " (" + heights.defaultPercent + "% default)"}. Footprints: MassGIS.
            </span>
            <span>Rental availability and routed travel times unknown.</span>
          </div>
          <p className="map-source-links">
            {data.sources.map((s) => (
              <a key={s.id} href={safeHttpUrl(s.url)} target="_blank" rel="noopener noreferrer">
                {s.label} ↗
              </a>
            ))}
            <a href="https://www.mass.gov/info-details/massgis-data-building-structures-2-d" target="_blank" rel="noopener noreferrer">
              MassGIS Building Structures ↗
            </a>
            <a href="https://data.boston.gov/dataset/boston-buildings-with-roof-breaks" target="_blank" rel="noopener noreferrer">
              City of Boston roof heights ↗
            </a>
            <a href="https://openfreemap.org" target="_blank" rel="noopener noreferrer">
              OpenFreeMap ↗
            </a>
            <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">
              © OpenStreetMap contributors ↗
            </a>
          </p>
          {area !== "All areas" && !data.coverage.includes(id) && (
            <p className="small">Housing evidence coverage for {area} is unknown.</p>
          )}
        </>
      )}
      </details>
    </section>
  );
}
