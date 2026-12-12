import { useEffect, useMemo, useRef, useState, useSyncExternalStore, type RefObject } from "react";
import type { Map as MapLibreMap } from "maplibre-gl";
import type { DayPhase } from "../live/sun";
import { MBTA_ATTRIBUTION, type Vehicle } from "../live/mbta";
import { loadArea } from "./areaData";
import { installBlockPaint, type BlockPaint } from "./blockPaint";
import type { AreaBuilding, AreaIndex } from "./buildings";
import { createFocus, type Focus } from "./focus";
import { areaAt, nextFlags } from "./nextFlags";
import type { AreaConfig, Tier } from "./nextConfig";
import { RoofCard, RoofTag } from "./RoofCard";
import { SceneLayer } from "./sceneLayer";
import { DOCK_BELOW } from "./roofAnchor";
import { planesNow, subscribePlanes } from "./livePlanes";
import { createPicker, type Picker } from "./pick";
import { lookOf } from "./gameLook";
import { installGroundPaint } from "./groundPaint";
import { noDataColour, type Paint } from "./colourModes";
import { startTier, watchdogStart, watchdogStep, type WatchdogState } from "./tiers";
import type { Host, WorldState } from "./three/types";
import { ColourBy } from "./ColourBy";
import { Tour } from "./Tour";
import { Walk, type WalkKind } from "./Walk";
import { GamepadUi } from "./GamepadUi";
import { TimeWeather, type TimeChoice, type WeatherChoice } from "./TimeWeather";
import { isWalkMove, onAction } from "./actions";
import { FirstHint } from "./FirstHint";
import { savePhoto } from "./photo";
import { installAreaTints } from "./areaTints";
import { installRotateKeys } from "./rotateKeys";
import { CITY_ID, cityArea } from "./cityArea";
import { Places } from "./Places";
import { LiveLegend } from "./LiveLegend";
import { safeHttpUrl } from "../data/safe";
import "./mapNext.css";
// Last on purpose: the compact-map rules must come after every other map stylesheet to win at equal weight.
import "./compact.css";
import "./simpleTools.css";
import { Emoji } from "../components/BrandUi";

/**
 * @summary The map upgrade's single entry point: CityMap mounts this one component inside its
 *   stage when the master switch is on, and passes the live map plus what it already knows.
 * Syntax: a React component that mostly runs effects against the MapLibre map; the only React
 *   state is discrete (area, index, tier, which building is the candidate or open). Per-frame
 *   work happens in sceneLayer.ts / three/host.ts, never through setState.
 * Logic:
 *   1. Area: an enabled area is "live" when CityMap has it selected, or when the camera centre is
 *      inside its bounds. Its data loads then, not at page load.
 *   2. Scene layer + block paint are installed once; focus.ts starts when the index is ready.
 *   3. Tier: decided before three.js is requested (tiers.ts). "full" lazy-loads three/host; any
 *      failure (chunk blocked, host throws, WebGL context lost) lands on "lite" with a console
 *      note only. The watchdog measures frames per second for the whole visit and steps down:
 *      costliest layer off, next layer off, ... lite, then CityMap's simplified view. Never up.
 *   4. Features A to D render as small components over the stage; all of them work in lite.
 * Connection: CityMap.tsx (lazy import, one JSX block); nextConfig.ts decides everything shown.
 */
export type MapNextProps = {
  map: MapLibreMap;
  stage: RefObject<HTMLDivElement | null>;
  selectedAreaId: string;
  footprints: GeoJSON.FeatureCollection | null;
  phase: DayPhase;
  weather: string;
  windy: boolean;
  vehicles: Vehicle[];
  walking: boolean;
  simplified: boolean;
  /** True on pages where the map is the subject (Neighborhoods), false where it must keep every home in view (Explore). */
  arrival?: boolean;
  reduceMotion: boolean;
  onSimplify: () => void;
  onHomeOpen?: (id: string) => void;
  /** Tells CityMap that the 3D weather layer is drawing, so its flat particle canvas can rest. */
  onOwnsWeather: (owns: boolean) => void;
  /** The hour and weather choices (brief 18 §4.1): CityMap owns them, TimeWeather.tsx shows them. */
  timeMode: TimeChoice;
  weatherPreview: WeatherChoice | null;
  liveWeather: string;
  onTimeMode: (time: TimeChoice) => void;
  onWeatherPreview: (weather: WeatherChoice | null) => void;
};

const log = (...parts: unknown[]) => console.info("[NestQ map]", ...parts);

function deviceFacts(map: MapLibreMap, reducedMotion: boolean) {
  const gl = map.getCanvas().getContext("webgl2");
  const info = gl?.getExtension("WEBGL_debug_renderer_info");
  const nav = navigator as Navigator & { deviceMemory?: number };
  return {
    webgl2: Boolean(gl),
    renderer: gl && info ? String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL)) : "",
    reducedMotion,
    deviceMemoryGb: typeof nav.deviceMemory === "number" ? nav.deviceMemory : null,
    cores: typeof nav.hardwareConcurrency === "number" ? nav.hardwareConcurrency : null,
    viewportWidth: window.innerWidth,
  };
}

export default function MapNext(props: MapNextProps) {
  const { map, stage, selectedAreaId, footprints, reduceMotion } = props;
  const flags = useMemo(() => nextFlags(), []);
  const scene = useMemo(() => new SceneLayer(), []);
  const paint = useRef<BlockPaint | null>(null);
  const focus = useRef<Focus | null>(null);
  const host = useRef<Host | null>(null);
  const busy = useRef({ walking: props.walking, touring: false });
  const [area, setArea] = useState<AreaConfig | null>(null);
  const [oneIndex, setIndex] = useState<AreaIndex | null>(null);
  /* Section: every area at once (brief 21). Syntax: `allAtOnce` is the owner's switch
     (features.allAreasAtOnce, ?areas=one turns it off for a visit); `indexes` holds each area's
     loaded data by area id; `city` is one box around all areas for the 3D scene (cityArea.ts).
     Logic: with the switch on, every area's data loads in the background (the live one first)
     and `index` is the live area's entry, so the tools work wherever the camera is; with it off,
     `oneIndex` is loaded for the live area exactly as before. Connection: the effects below. */
  const allAtOnce = flags.features.allAreasAtOnce;
  const city = useMemo(() => cityArea(flags.areas), [flags]);
  const [indexes, setIndexes] = useState<Record<string, AreaIndex>>({});
  const index: AreaIndex | null = allAtOnce ? (area ? indexes[area.id] ?? null : null) : oneIndex;
  const [candidate, setCandidate] = useState<string | null>(null);
  const [open, setOpen] = useState<{ id: string; byVisitor: boolean } | null>(null);
  const [ownTier, setTier] = useState<Tier>(() => startTier(deviceFacts(map, reduceMotion), flags.tierCap));
  // CityMap's own low-power view always wins: derived, not copied into state.
  const tier: Tier = props.simplified ? "simplified" : ownTier;
  // Ids of the 3D layers drawing now, as state so the UI and CityMap can react to a layer going away.
  const [activeLayers, setActiveLayers] = useState<string[]>([]);
  const planes = useSyncExternalStore(subscribePlanes, planesNow);
  const picker = useRef<Picker | null>(null);
  // The "Colour by" picture in force, so the three.js buildings take the same colours.
  const [tint, setTint] = useState<Paint | null>(null);
  const [touring, setTouring] = useState(false);
  /* Syntax: one boolean of React state. Logic: on a small map (a phone, or Explore's map beside
     the list) the six tools would cover most of it, so they start folded behind one "Map tools"
     button; a large map never reads this (the button is hidden there and the fold rule needs
     the stage's `data-nx-compact` attribute, set by the effect below).
     Connection: the button and `data-open` on .nx-tools below; the rules in compact.css. */
  const [toolsOpen, setToolsOpen] = useState(false);
  /**
   * @summary Marks CityMap's stage as "compact" while it is small, for compact.css.
   * Syntax: a ResizeObserver calls back whenever the stage's box changes (window resize, the Ask
   *   NestQ sidebar opening, full screen); `contentRect` is its inner size in CSS pixels.
   *   Attributes are written straight to the element, so React does not re-render on resize.
   * Logic: under 700 px wide or under 420 px tall the map is compact ("narrow" under 420 px
   *   wide, otherwise "wide"); under 420 px tall it is also "short". A large stage carries
   *   neither attribute. The sizes: a phone's map is about 290 x 460, Explore's map at desktop
   *   width about 550 x 280, the Neighborhoods map at 1280 px about 1150 x 520 (never compact).
   * Connection: compact.css is the only reader. Without this effect every map gets the full
   *   layout, which buries a small map under its own controls.
   */
  useEffect(() => {
    const el = stage.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const mark = (w: number, h: number) => {
      const compact = w < 700 || h < 420;
      if (compact) el.setAttribute("data-nx-compact", w < 420 ? "narrow" : "wide");
      else el.removeAttribute("data-nx-compact");
      if (h < 420) el.setAttribute("data-nx-short", "true");
      else el.removeAttribute("data-nx-short");
    };
    mark(el.clientWidth, el.clientHeight);
    const watch = new ResizeObserver((entries) => mark(entries[0].contentRect.width, entries[0].contentRect.height));
    watch.observe(el);
    return () => {
      watch.disconnect();
      el.removeAttribute("data-nx-compact");
      el.removeAttribute("data-nx-short");
    };
  }, [stage]);
  // Which walk is running: "free", "street" or none. `freeWalking` keeps its old meaning: a walk of this component is on.
  const [walkKind, setWalkKind] = useState<WalkKind | null>(null);
  const freeWalking = walkKind !== null;
  const byVisitor = useRef(true);
  // True once a building card has been opened in this visit: the first-visit hint is then done.
  const [usedCard, setUsedCard] = useState(false);
  const walkAllow = useMemo(() => ({ free: flags.features.freeWalk, street: flags.features.streetWalk }), [flags]);

  useEffect(() => {
    busy.current = { walking: props.walking || freeWalking, touring };
  }, [props.walking, freeWalking, touring]);

  /* Section: Q and E turn the plain map (brief 21). Syntax: an effect whose cleanup is the
     remover installRotateKeys returns. Logic: only while no walk (it has its own Q / E) and no
     tour (a scripted flight) owns the camera; `busy` is a ref, read when a key goes down.
     Connection: rotateKeys.ts. */
  useEffect(() => installRotateKeys(map, stage.current, () => !busy.current.walking && !busy.current.touring), [map, stage]);

  /* Section: scene layer and block paint, once per map.
     Syntax: effect with cleanup. Logic: the blocks layer appears after the first footprints load,
     so paint and layer order are re-checked on every "styledata". Connection: sceneLayer.ts, blockPaint.ts. */
  useEffect(() => {
    scene.attach(map);
    const raise = () => {
      if (!paint.current && map.getLayer("blocks")) paint.current = installBlockPaint(map);
      const order = map.getLayersOrder();
      if (order[order.length - 1] !== scene.id) scene.raise();
    };
    map.on("styledata", raise);
    raise();
    /* Syntax: the canvas fires "webglcontextrestored" after the browser gives the GPU context
       back. Logic: MapLibre rebuilds its own layers but drops custom ones, and without ours the
       roof card loses its camera matrix. Put it back once the map has settled.
       Connection: sceneLayer.ts attach() is safe to call twice. */
    const canvas = map.getCanvas();
    const restore = () =>
      window.setTimeout(() => {
        try {
          scene.attach(map);
          raise();
        } catch {
          map.once("idle", () => scene.attach(map));
        }
      }, 0);
    canvas.addEventListener("webglcontextrestored", restore);
    return () => {
      canvas.removeEventListener("webglcontextrestored", restore);
      map.off("styledata", raise);
      paint.current?.dispose();
      paint.current = null;
      scene.detach();
    };
  }, [map, scene]);

  /* Section: area colours when zoomed out (brief 19 §3). Syntax: an effect whose cleanup removes
     the two style layers. Logic: only areas that are switched on are tinted, so the colour means
     "the 3D map is here". Connection: areaTints.ts; switch `features.areaTints`. */
  useEffect(() => {
    if (!flags.features.areaTints) return;
    return installAreaTints(map, flags.areas, reduceMotion);
  }, [map, flags, reduceMotion]);

  /* Section: which enabled area is live. Logic: CityMap's selection wins; otherwise the camera centre. */
  useEffect(() => {
    const decide = (e?: unknown) => {
      if (isWalkMove(e)) return; // the walk engine's per-frame moves; one plain "moveend" follows when it stops
      const c = map.getCenter();
      const selected = flags.areas.find((a) => a.id === selectedAreaId) ?? null;
      const under = map.getZoom() >= 13.4 ? areaAt(flags, c.lng, c.lat) : null;
      // Brief 21: with every area drawn, the area under the camera is live (its tab need not be
      // pressed); zoomed out or between areas, the selected one. A walk or the tour keeps its area.
      if (allAtOnce && (busy.current.walking || busy.current.touring)) return;
      const next = allAtOnce ? (under ?? selected) : (selected ?? under);
      setArea((old) => (old?.id === next?.id ? old : next));
    };
    decide();
    map.on("moveend", decide);
    return () => {
      map.off("moveend", decide);
    };
    // allAtOnce is part of flags; busy is a ref.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map, flags, selectedAreaId]);

  /* Section: the area's data. Logic: only once its footprints are on the map; a failed load is
     logged and retried on the next visit to the area (areaData.ts does not cache failures). */
  const hasFootprints = Boolean(area && footprints?.features.some((f) => f.properties?.area === area.id));
  useEffect(() => {
    if (allAtOnce || !area || !hasFootprints || !footprints) return;
    let active = true;
    loadArea(area, footprints.features)
      .then((loaded) => {
        if (!active) return;
        setIndex(loaded);
        log("area ready:", area.id, loaded.counts);
      })
      .catch((error) => log("area data unavailable:", area.id, String(error)));
    return () => {
      active = false;
      setIndex(null);
    };
    // footprints identity changes when another area's file arrives; the area id is what matters.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [area, hasFootprints]);

  /**
   * @summary Every area's data, in the background (brief 21).
   * Syntax: an async loop inside an effect; `active` stops it when the effect re-runs. `loadArea`
   *   caches one promise per area (areaData.ts), so asking again is free.
   * Logic: the live area first, then the others in config order, one at a time: each join is
   *   itself sliced into ~6 ms pieces (buildings.ts), so the frames stay smooth while it runs. An
   *   area is asked for only once its footprints are on the map. A failed area is logged and
   *   asked again the next time this effect runs.
   * Connection: `indexes` feeds `index`, the merged index for focus and roof cards, the building
   *   types for the game look and the pickers below.
   */
  const asked = useRef(new Set<string>());
  useEffect(() => {
    if (!allAtOnce || !footprints) return;
    let active = true;
    const order = [...flags.areas].sort((a, b) => Number(b.id === area?.id) - Number(a.id === area?.id));
    void (async () => {
      for (const a of order) {
        if (!active) return;
        if (asked.current.has(a.id) || !footprints.features.some((f) => f.properties?.area === a.id)) continue;
        try {
          const loaded = await loadArea(a, footprints.features);
          if (!active) return;
          asked.current.add(a.id);
          setIndexes((old) => ({ ...old, [a.id]: loaded }));
          log("area ready:", a.id, loaded.counts);
        } catch (error) {
          log("area data unavailable:", a.id, String(error));
        }
      }
    })();
    return () => {
      active = false;
    };
  }, [allAtOnce, footprints, flags, area]);
  /* Syntax: useMemo over the loaded indexes. Logic: one index of every loaded area (buildings and
     parcels by id), so a roof card opens in any area, and which area each building is in.
     Connection: focus, openBuilding, the roof card and the game look's building types. */
  const cityIndex = useMemo<AreaIndex | null>(() => {
    const list = Object.values(indexes);
    if (!list.length) return null;
    const buildings = new Map<string, AreaBuilding>(), byParcel = new Map<string, string>();
    const counts = { footprints: 0, withParcel: 0, withHomes: 0, homes: 0, nonHousingHomes: 0 };
    for (const one of list) {
      for (const [id, b] of one.buildings) buildings.set(id, b);
      for (const [id, f] of one.byParcel) byParcel.set(id, f);
      for (const k of Object.keys(counts) as (keyof typeof counts)[]) counts[k] += one.counts[k];
    }
    return { areaId: CITY_ID, buildings, byParcel, counts };
  }, [indexes]);
  const areaOf = useMemo(() => {
    const out = new Map<string, AreaConfig>();
    for (const [id, one] of Object.entries(indexes)) {
      const a = flags.areas.find((x) => x.id === id);
      if (a) for (const b of one.buildings.keys()) out.set(b, a);
    }
    return out;
  }, [indexes, flags]);
  // The index that focus, cards and the roof tag read: every loaded area, or the live one.
  const anyIndex = allAtOnce ? cityIndex : index;
  const cityRef = useRef<AreaIndex | null>(null);
  useEffect(() => {
    cityRef.current = cityIndex;
  }, [cityIndex]);

  /* Section: the arrival. Syntax: `arrived` remembers the areas already flown into on this
     page view; `easeTo` is MapLibre's interruptible camera move (any drag or wheel stops it).
     Logic: CityMap opens an area fitted whole, at city zoom, where the painted buildings are a
     small patch. On the Neighborhoods page the map is the subject, so once the area's data is
     in, the camera comes down to where the buildings read, one time per area. Not on Explore
     (every home must stay in view), not while a walk or tour runs, and not if the visitor has
     already zoomed in. With reduced motion the camera is placed, not flown.
     Connection: `arrival` prop from CityMap.tsx; switch `features.arrival` in nextConfig.ts. */
  const arrived = useRef(new Set<string>());
  useEffect(() => {
    // `index.areaId` must match: for a moment after a switch the old area's data is still here.
    if (!flags.features.arrival || !props.arrival || !area || !index || index.areaId !== area.id || arrived.current.has(area.id)) return;
    // Brief 21: only the tab the visitor picked flies in; panning into another area never takes the camera.
    if (allAtOnce && area.id !== selectedAreaId) return;
    arrived.current.add(area.id);
    /* CityMap fits the camera to the whole area when it is picked, and that move can still be
       running (or about to start) when the data arrives. So: wait a moment, then wait for the
       map to rest, then fly. A drag or a wheel in between cancels nothing: easeTo yields to it. */
    let timer: ReturnType<typeof setTimeout> | null = null;
    const go = () => {
      timer = null;
      if (map.isMoving()) {
        map.once("moveend", wait);
        return;
      }
      if (busy.current.walking || busy.current.touring || map.getZoom() >= 14.2) return;
      const to = { center: area.center, zoom: 14.9, pitch: 58 };
      if (reduceMotion) map.jumpTo(to);
      else map.easeTo({ ...to, duration: 2200, essential: true });
    };
    const wait = () => {
      timer = setTimeout(go, 300);
    };
    wait();
    return () => {
      if (timer) clearTimeout(timer);
      map.off("moveend", wait);
    };
    // `props.arrival` is fixed for a page; busy is a ref.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [area, index, map, flags, reduceMotion, selectedAreaId]);

  /* Section: building focus (feature A). Brief 21: with every area drawn, focus reads the merged
     index through a ref (so an area finishing its data in the background does not close an open
     card) and the city's focus zoom; otherwise the live area's index, as before. */
  const focusZoom = allAtOnce ? city.focusZoom : area?.focusZoom;
  const hasCity = cityIndex !== null;
  useEffect(() => {
    const focusIndex: AreaIndex | null = allAtOnce
      ? hasCity
        ? { areaId: CITY_ID, get buildings() { return cityRef.current?.buildings ?? new Map(); }, get byParcel() { return cityRef.current?.byParcel ?? new Map(); }, counts: { footprints: 0, withParcel: 0, withHomes: 0, homes: 0, nonHousingHomes: 0 } }
        : null
      : index;
    if (!focusIndex || focusZoom === undefined || !flags.features.roofCard) return;
    const controller = createFocus(map, focusIndex, {
      focusZoom,
      reducedMotion: reduceMotion,
      enabled: () => !busy.current.walking && !busy.current.touring,
      onCandidate: setCandidate,
      pick: (point) => {
        // Only while three.js draws the buildings; otherwise MapLibre's own query answers.
        if (!picker.current) return undefined;
        const ray = scene.ray(point.x, point.y);
        return ray ? picker.current.pick(ray) : null;
      },
      onOpen: (id) => {
        if (id) setUsedCard(true);
        setOpen(id ? { id, byVisitor: byVisitor.current } : null);
        byVisitor.current = true;
      },
    });
    focus.current = controller;
    return () => {
      controller.dispose();
      focus.current = null;
      setCandidate(null);
      setOpen(null);
    };
    // allAtOnce is part of flags.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map, scene, allAtOnce ? hasCity : index, focusZoom, flags, reduceMotion]);
  const closeCard = () => focus.current?.open(null);
  const areaFootprints = useMemo(() => (area && footprints ? footprints.features.filter((f) => f.properties?.area === area.id) : []), [area, footprints]);
  /** Opens a building's card by City parcel id or footprint id; `visitor` false keeps keyboard focus where it is (the tour). */
  const openBuilding = (id: string, visitor = true) => {
    const footprintId = anyIndex?.byParcel.get(id) ?? id;
    byVisitor.current = visitor;
    focus.current?.open(footprintId);
    // Narrow map (Ask NestQ open): the card docks to the bottom, so bring the building into the part above it.
    const el = stage.current,
      b = anyIndex?.buildings.get(footprintId);
    if (visitor && el && b && el.clientWidth < DOCK_BELOW) map.easeTo({ center: b.anchor, offset: [0, -el.clientHeight * 0.26], duration: reduceMotion ? 0 : 500 });
  };

  /* Section: requests from the game controller (actions.ts).
     Syntax: each onAction returns its remover. Logic: "open" opens the building the map is
     pointing at (the centre one when there is no pointer); "close" closes the open card;
     "resetView" flies back to the area's first tour view. A walk answers "open" and "close"
     itself (Walk.tsx), so these stand down while one runs. */
  useEffect(() => {
    const off = [
      onAction("open", () => {
        if (busy.current.walking || !candidate) return false;
        openBuilding(candidate);
        return true;
      }),
      onAction("close", () => {
        if (!open) return false;
        focus.current?.open(null);
        return true;
      }),
      onAction("resetView", () => {
        if (!area || busy.current.walking || busy.current.touring) return false;
        const first = area.tour[1] ?? area.tour[0];
        map.flyTo({ center: first?.center ?? area.center, zoom: first?.zoom ?? 15.4, pitch: first?.pitch ?? 55, bearing: first?.bearing ?? -20, duration: reduceMotion ? 0 : 1600 });
        return true;
      }),
    ];
    return () => off.forEach((remove) => remove());
    // openBuilding reads refs and the current index; candidate, open and area are the triggers.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map, area, candidate, open, anyIndex, reduceMotion]);

  /* Section: Esc closes the card while focus is on the map. Syntax: capture phase, so this runs
     before CityMap's own Esc (which closes the selected-home card). */
  useEffect(() => {
    const el = stage.current;
    if (!el || !open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.stopPropagation();
      focus.current?.open(null);
    };
    el.addEventListener("keydown", onKey, true);
    return () => el.removeEventListener("keydown", onKey, true);
  }, [stage, open]);

  /* Section: tier and the three.js host (T0). */
  const watchdog = useRef<WatchdogState | null>(null);
  const dropToLite = (why: string) => {
    log("3D layers off for this visit (" + why + "); the map continues in the lite picture.");
    host.current = null;
    scene.dropHost();
    setActiveLayers([]);
    props.onOwnsWeather(false);
    setTier((t) => (t === "full" ? "lite" : t));
  };
  /* Brief 21: with every area drawn the scene is the whole city, made once; otherwise the live area's, as before. */
  const hostArea = allAtOnce ? city : area;
  useEffect(() => {
    if (tier !== "full" || !hostArea) return;
    let active = true;
    scene.setErrorHandler((error) => dropToLite("a 3D layer failed while drawing: " + String(error)));
    const lost = () => dropToLite("the WebGL context was lost");
    const canvas = map.getCanvas();
    canvas.addEventListener("webglcontextlost", lost);
    (flags.fail === "chunk" ? Promise.reject(new Error("forced chunk failure")) : import("./three/host"))
      .then((module) =>
        module.createHost({
          map,
          scene,
          area: hostArea,
          flags,
          reduceMotion,
          log,
          // A layer that fails by itself tells React here, from the map's draw call (never during a React render).
          onLayersChange: (ids) => {
            setActiveLayers(ids);
            props.onOwnsWeather(ids.includes("weather"));
          },
        }),
      )
      .then((created) => {
        if (!active) return created.dispose();
        host.current = created;
        scene.setHost(created);
        watchdog.current = watchdogStart("full", created.layers());
        setActiveLayers(created.active());
        props.onOwnsWeather(created.active().includes("weather"));
        map.triggerRepaint();
        if (flags.fail === "context") setTimeout(() => canvas.dispatchEvent(new Event("webglcontextlost")), 2500);
      })
      .catch((error) => active && dropToLite("three.js could not start: " + String(error)));
    return () => {
      active = false;
      canvas.removeEventListener("webglcontextlost", lost);
      scene.dropHost();
      host.current = null;
    };
    // dropToLite reads only refs and stable setters.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tier, hostArea, map, scene, flags, reduceMotion]);

  /* Section: the watchdog. Syntax: one requestAnimationFrame loop counts frames; once a second the
     count goes through the pure reducer in tiers.ts. Logic: paused while the tab is hidden; an
     action is carried out here and never undone. Connection: tiers.ts; host.disable(). */
  useEffect(() => {
    if (tier === "simplified") return;
    if (!watchdog.current || watchdog.current.tier !== tier) watchdog.current = watchdogStart(tier, host.current?.layers() ?? []);
    let frames = 0,
      last = performance.now(),
      raf = 0;
    const tick = (now: number) => {
      // The tour is a scripted flight that opens on the whole city, where MapLibre itself draws
      // slowly for a few seconds. Those seconds are not counted: they used to switch the sun
      // shadows off (or drop the lite picture to the simplified one) for the rest of the visit.
      if (busy.current.touring) {
        frames = 0;
        last = now;
        raf = requestAnimationFrame(tick);
        return;
      }
      frames++;
      if (flags.fail === "slow") {
        // Test hook (?fail=slow): burn 45 ms every frame, in every tier, so the whole step-down chain can be watched.
        const until = performance.now() + 45;
        while (performance.now() < until) void 0;
      }
      if (now - last >= 1000) {
        const fps = (frames * 1000) / (now - last);
        frames = 0;
        last = now;
        if (!document.hidden && watchdog.current) {
          const result = watchdogStep(watchdog.current, fps);
          watchdog.current = result.state;
          stage.current?.setAttribute("data-nx-fps", String(Math.round(fps)));
          if (result.action?.type === "disable-layer") {
            log("slow frames (" + Math.round(fps) + " fps): switching off the “" + result.action.id + "” layer");
            host.current?.disable(result.action.id);
          } else if (result.action?.type === "drop" && result.action.to === "lite") dropToLite("frames stayed slow");
          else if (result.action?.type === "drop") {
            log("slow frames in the lite picture: switching to the simplified view");
            setTier("simplified");
            props.onSimplify();
          }
        }
      }
      raf = requestAnimationFrame(tick);
    };
    const onVisibility = () => {
      frames = 0;
      last = performance.now();
    };
    document.addEventListener("visibilitychange", onVisibility);
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      document.removeEventListener("visibilitychange", onVisibility);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tier]);

  /* Section: world state for the 3D layers. Logic: plain values pushed to the host when they
     change (the hour, the weather, the trains, the focused building); the host never reads React. */
  const openBuildingData = open && anyIndex ? anyIndex.buildings.get(open.id) ?? null : null;
  // footprint id → the City's building type, for the game look's choice of roof and ground floor.
  const types = useMemo(() => {
    const out = new Map<string, string>();
    if (anyIndex) for (const b of anyIndex.buildings.values()) {
      const type = b.parcels[0]?.building.buildingType.value;
      if (type) out.set(b.footprintId, type);
    }
    return out;
  }, [anyIndex]);
  const typedAreas = useMemo(() => Object.keys(indexes), [indexes]);
  const candidateData = candidate && anyIndex && candidate !== open?.id ? anyIndex.buildings.get(candidate) ?? null : null;
  useEffect(() => {
    const h = host.current;
    if (!h) return;
    const world: WorldState = {
      phase: props.phase,
      weather: flags.weather ?? props.weather,
      windy: props.windy,
      vehicles: props.vehicles,
      footprints: footprints?.features ?? [],
      focus: openBuildingData ? { anchor: openBuildingData.anchor, height: openBuildingData.height, footprintId: openBuildingData.footprintId } : null,
      walking: props.walking || freeWalking,
      types,
      typedAreas,
    };
    // Each layer's handler is guarded inside the host: one that throws is switched off by itself.
    h.setWorld(world);
    map.triggerRepaint();
    // `activeLayers` changes when the host arrives, so the first world state is pushed then.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeLayers.length > 0, props.phase, props.weather, props.windy, props.vehicles, footprints, openBuildingData, props.walking, freeWalking, types, typedAreas]);

  /* Section: the game look's small, fast-changing state (brief 17 B).
     Syntax: `host.setLook` reaches only the layer that draws the buildings. Logic: the hovered
     building and the "Colour by" colours; kept apart from the world state so a pointer move
     does not make every layer (or the shadow map) update. Connection: three/layers/buildings.ts. */
  useEffect(() => {
    // tintArea (brief 21): "Colour by" colours the live area; the other areas keep their own walls.
    host.current?.setLook({ hover: candidate, tint: tint?.colours ?? null, noData: noDataColour, tintArea: tint ? area?.id ?? null : null });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeLayers.length > 0, candidate, tint]);

  /* Section: finding the building under the pointer while three.js draws them, and the same
     wall colours in the lite picture.
     Syntax: `picker` is a ref read by focus.ts on every pointer move; `skin` is a feature state
     blockPaint.ts reads as the wall colour. Logic: the picker exists only while the game-look
     layer is drawing; when it stops (switched off, failed, lite) MapLibre's own query takes
     over again. Connection: pick.ts, gameLook.ts, blockPaint.ts. */
  const gameLookOn = activeLayers.includes("gameLook");
  /* Section: the game look's ground. Logic: greener parks and sandier land while the stylised
     buildings draw, by day in clear weather only; anything else keeps CityMap's own palette.
     Connection: groundPaint.ts. */
  const weatherNow = flags.weather ?? props.weather;
  const gameGround = gameLookOn && props.phase === "day" && (weatherNow === "clear" || weatherNow === "cloudy") && !props.simplified;
  useEffect(() => {
    const ground = installGroundPaint(map);
    ground.set(gameGround);
    return () => ground.dispose();
  }, [map, gameGround]);
  useEffect(() => {
    if (allAtOnce || !index || !footprints) return;
    const mine = footprints.features.filter((f) => index.buildings.has(String(f.properties?.id)));
    picker.current = gameLookOn ? createPicker(mine, index.buildings) : null;
    if (!flags.layers.gameLook) return;
    for (const f of mine) {
      const id = String(f.properties?.id);
      map.setFeatureState({ source: "footprints", id }, { skin: lookOf(f, types.get(id)).colour });
    }
    return () => {
      picker.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [index, gameLookOn, types]);
  /**
   * @summary The same for every loaded area at once (brief 21): one picker per area, asked together.
   * Syntax: refs hold what is already done, so each area is worked on once, when its data arrives.
   *   `hit` (pick.ts) gives the distance along the pointer's ray, so the nearest of all areas wins.
   * Logic: a click or hover finds the building in whichever area it is; the lite picture's wall
   *   colours (`skin`) are set per area as it arrives, never all 14,000 again.
   * Connection: focus.ts asks `picker.current`; blockPaint.ts reads `skin`.
   */
  const pickers = useRef(new Map<string, Picker>());
  useEffect(() => {
    if (!allAtOnce || !footprints) return;
    for (const [id, one] of Object.entries(indexes)) {
      if (pickers.current.has(id)) continue;
      const mine = footprints.features.filter((f) => one.buildings.has(String(f.properties?.id)));
      pickers.current.set(id, createPicker(mine, one.buildings));
      if (flags.layers.gameLook)
        for (const f of mine) {
          const fid = String(f.properties?.id);
          map.setFeatureState({ source: "footprints", id: fid }, { skin: lookOf(f, types.get(fid)).colour });
        }
    }
    const all = [...pickers.current.values()];
    const combined: Picker = {
      count: all.reduce((n, p) => n + p.count, 0),
      hit(ray) {
        let best: { id: string; t: number } | null = null;
        for (const p of all) {
          const h = p.hit(ray);
          if (h && (!best || h.t < best.t)) best = h;
        }
        return best;
      },
      pick(ray) {
        return this.hit(ray)?.id ?? null;
      },
    };
    picker.current = gameLookOn ? combined : null;
    return () => {
      picker.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [indexes, gameLookOn, footprints]);

  /* Section: state for tests and for Ved's console, as data attributes on CityMap's stage. */
  useEffect(() => {
    const el = stage.current;
    if (!el) return;
    el.setAttribute("data-nx", "on");
    el.setAttribute("data-nx-tier", tier);
    el.setAttribute("data-nx-area", index ? index.areaId : "");
    // Brief 21: which areas' data has loaded (all of them, a few seconds after the first).
    if (allAtOnce) el.setAttribute("data-nx-areas", typedAreas.join(","));
    el.setAttribute("data-nx-open", open?.id ?? "");
    el.setAttribute("data-nx-candidate", candidate ?? "");
    el.setAttribute("data-nx-layers", activeLayers.join(","));
    // Present only while one of this component's walks runs: walk.css hides CityMap's street chips then.
    if (walkKind) el.setAttribute("data-nx-walking", walkKind);
    else el.removeAttribute("data-nx-walking");
    return () => {
      for (const name of ["data-nx", "data-nx-tier", "data-nx-area", "data-nx-areas", "data-nx-open", "data-nx-candidate", "data-nx-layers", "data-nx-fps", "data-nx-walking"]) el.removeAttribute(name);
    };
    // allAtOnce is part of flags, fixed for the visit.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stage, tier, index, open, candidate, activeLayers, walkKind, typedAreas]);
  useEffect(() => {
    // Syntax: a handle on `window` for Ved's console and the screenshot scripts; no UI uses it.
    const w = window as unknown as { __nestqMap?: unknown };
    w.__nestqMap = { map, scene, open: openBuildingData ? open?.id : null, openBuilding, host: () => host.current, watchdog: () => watchdog.current };
    return () => {
      delete w.__nestqMap;
    };
  });

  return (
    <div className="nx-overlay" data-tier={tier}>
      {/* Syntax: renders nothing until a controller is connected. Logic: the game controller
          (brief 18 §2). Connection: GamepadUi.tsx, gamepadConfig.ts; switch `features.gamepad`. */}
      {flags.features.gamepad && <GamepadUi map={map} busy={props.walking || freeWalking || touring} />}
      {index && area && (flags.features.colourBy || flags.features.tour || flags.features.freeWalk) && !props.walking && (
        <div className="nx-tools" role="group" aria-label={area.name + " map tools"} data-open={toolsOpen || touring || freeWalking}>
          {/* Syntax: a button with aria-expanded; CSS shows it only on a compact map (compact.css).
              Logic: folds and unfolds the tools on a small map. Hidden while the tour or a walk runs:
              their own bars must stay on screen, so `data-open` above is forced true then.
              Connection: `toolsOpen`; .nx-tools-toggle and .nx-tools[data-open] in compact.css. */}
          {!touring && !freeWalking && (
            <button type="button" className="nx-tool nx-tools-toggle nestq-interactive" aria-expanded={toolsOpen} onClick={() => setToolsOpen((v) => !v)}>
              {/* Syntax: a Fluent 3D emoji (Emoji, BrandUi.tsx) then the word and a chevron.
                  Logic (Dec 11, Figma 967:159): one button folds every tool on every map size;
                  folded is the default so the map shows first. Connection: simpleTools.css. */}
              <Emoji name="world_map" size={20} />
              Map tools
              <span className="nx-chevron" aria-hidden="true">{toolsOpen ? "▴" : "▾"}</span>
            </button>
          )}
          {flags.features.tour && area.tour.length > 0 && !freeWalking && (
            <Tour
              map={map}
              area={area}
              reduceMotion={reduceMotion}
              onRunning={setTouring}
              openBuilding={(parcel: string | null) => (parcel ? openBuilding(parcel, false) : closeCard())}
            />
          )}
          {flags.features.colourBy && !touring && !freeWalking && <ColourBy map={map} index={index} area={area} paint={paint} modes={flags.config.colourModes} onPaint={setTint} />}
          {/* Syntax: one small component, two selects. Logic: time of day and weather as their own
              filter beside "Colour by"; anything but Auto and Live is labelled a preview.
              Connection: TimeWeather.tsx; CityMap.tsx owns the two values. */}
          {flags.features.timeWeather && !touring && !freeWalking && (
            <TimeWeather
              time={props.timeMode}
              phase={props.phase}
              weather={props.weatherPreview}
              liveWeather={props.liveWeather}
              onTime={props.onTimeMode}
              onWeather={props.onWeatherPreview}
            />
          )}
          {/* Syntax: a plain button; savePhoto returns a promise. Logic: photo mode, a clean picture
              of the map with a caption strip (where, when, "preview" if the hour or weather is
              not the real one, and the sources). Connection: photo.ts; switch `features.photo`. */}
          {flags.features.photo && !touring && !freeWalking && (
            <button
              type="button"
              className="nx-tool nestq-interactive"
              onClick={() =>
                void savePhoto(map, {
                  area: area.name,
                  preview: props.weatherPreview || props.timeMode !== "auto" ? "preview: " + [props.timeMode !== "auto" ? props.timeMode : "", props.weatherPreview ?? ""].filter(Boolean).join(", ") : null,
                  sources: "Buildings and records: City of Boston · Map: OpenStreetMap, OpenFreeMap · Transit: MBTA · Listings: MAPC snapshot",
                })
              }
            >
              <Emoji name="camera" size={20} />
              Save a photo
            </button>
          )}
          {/* Syntax: one component for both walks. Logic: "Walk freely" starts here; "Walk this
              street" arrives from CityMap's chip through actions.ts. Connection: Walk.tsx. */}
          {(flags.features.freeWalk || flags.features.streetWalk) && !touring && (
            <Walk
              map={map}
              index={index}
              area={area}
              footprints={areaFootprints}
              reduceMotion={reduceMotion}
              allow={walkAllow}
              cardOpen={Boolean(open)}
              onRunning={setWalkKind}
              openBuilding={(id: string) => openBuilding(id)}
              closeCard={closeCard}
            />
          )}
        </div>
      )}
      {/* Syntax: renders once per browser. Logic: the first-visit hint; gone as soon as the visitor
          opens a building, walks or starts the tour. Connection: FirstHint.tsx. */}
      {flags.features.firstHint && index && area && !props.walking && !open && (
        <FirstHint done={touring || freeWalking || usedCard} canWalk={flags.features.freeWalk} canTour={flags.features.tour && area.tour.length > 0} />
      )}
      {/* Section: places (brief 18 §4c). Syntax: one component, mounted only when the area is
          live and both switches are on. Logic: shop, restaurant and hotel markers and their card;
          hidden while walking or touring; opening a place closes the roof card and the other
          way round. Connection: Places.tsx; `features.places` and `layers.places` in nextConfig.ts. */}
      {area && flags.features.places && flags.layers.places && (
        <Places
          map={map}
          stage={stage}
          area={area}
          hidden={touring || freeWalking || props.walking}
          reduceMotion={reduceMotion}
          building={openBuildingData ? { id: openBuildingData.footprintId, label: openBuildingData.parcels[0]?.building.address ?? "the building you opened", anchor: openBuildingData.anchor } : null}
          onPlaceOpen={closeCard}
        />
      )}
      {candidateData && !touring && !freeWalking && !props.walking && <RoofTag building={candidateData} scene={scene} stage={stage} />}
      {candidateData && !open && !touring && !freeWalking && !props.walking && (
        <button type="button" className="nx-open-candidate city-chip nestq-interactive" onClick={() => openBuilding(candidateData.footprintId)}>
          Open this building
        </button>
      )}
      {openBuildingData && (area || allAtOnce) && (
        <RoofCard
          key={openBuildingData.footprintId}
          building={openBuildingData}
          areaName={(allAtOnce ? areaOf.get(openBuildingData.footprintId)?.name : area?.name) ?? area?.name ?? ""}
          scene={scene}
          stage={stage}
          takeFocus={open?.byVisitor ?? false}
          onClose={closeCard}
          onHomeOpen={props.onHomeOpen}
        />
      )}
      {/* Section: the aircraft credit. Syntax: `planes` comes from the small store in
          livePlanes.ts through useSyncExternalStore. Logic: shown only while real aircraft are
          being drawn; it names the feed (its terms ask for a credit with a link) and says what
          is a drawing choice. Feed down or empty answer: no line, and no aircraft. The sample
          paths (tests only) keep their own plain label. */}
      {/* Syntax: a second class while walking. Logic: the credits move to the top right corner's
          free space so they never cover the walk bar's "Leave walk" button; they stay visible
          because the MBTA credit is required. Connection: .nx-credits-walk in mapNext.css. */}
      {/* Section: the "Live" legend (brief 18 §4b). Syntax: one component, mounted behind its owner
          switch. Logic: lists each live 3D layer that is drawing with its source and age; steps
          aside (keeping any required credit) while a walk or the tour runs.
          Connection: src/map/LiveLegend.tsx; stores in src/live/mbtaBuses.ts and bikeDocks.ts. */}
      {flags.features.liveLegend && area && tier === "full" && (
        <LiveLegend stage={stage} flags={flags} activeLayers={activeLayers} trains={props.vehicles} areaName={area.name} weather={props.weather} phase={props.phase} preview={props.weatherPreview !== null || props.timeMode !== "auto"} quiet={freeWalking || props.walking || touring} />
      )}
      <div className={freeWalking ? "nx-credits nx-credits-walk" : "nx-credits"}>
        {/* The MBTA's licence asks for this exact credit wherever its data is shown. Logic: on
            while the 3D trains are drawing and the feed has answered with at least one train. */}
        {tier === "full" && activeLayers.includes("trains") && props.vehicles.length > 0 && (
          <p className="nx-note">
            <span className="nx-wide">Live trains, faint where the line runs in a tunnel · </span>
            {MBTA_ATTRIBUTION}
          </p>
        )}
        {tier === "full" && activeLayers.includes("planes") && flags.planes === "sample" && <p className="nx-note">{flags.config.planes.sampleLabel}</p>}
        {tier === "full" && activeLayers.includes("planes") && flags.planes === "live" && planes.status === "live" && planes.source && planes.planes.length > 0 && (
          <p className="nx-note nx-note-live">
            {planes.planes.length} aircraft<span className="nx-wide"> over Boston now, drawn large and lower than they fly</span> ·{" "}
            {/* Syntax: safeHttpUrl() returns the address only when it is http(s). Logic: the feed's name and
                address arrive from the Worker at run time, so the link gets the same guard as every other
                data link. Connection: src/data/safe.ts; backend/live-planes.mjs PLANE_FEEDS. */}
            <a href={safeHttpUrl(planes.source.url)} target="_blank" rel="noopener noreferrer">
              {planes.source.name}
            </a>
          </p>
        )}
      </div>
    </div>
  );
}
