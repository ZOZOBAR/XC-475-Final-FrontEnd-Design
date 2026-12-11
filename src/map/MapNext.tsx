import { useEffect, useMemo, useRef, useState, useSyncExternalStore, type RefObject } from "react";
import type { Map as MapLibreMap } from "maplibre-gl";
import type { DayPhase } from "../live/sun";
import { MBTA_ATTRIBUTION, type Vehicle } from "../live/mbta";
import { loadArea } from "./areaData";
import { installBlockPaint, type BlockPaint } from "./blockPaint";
import type { AreaIndex } from "./buildings";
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
import { FreeWalk } from "./FreeWalk";
import { Places } from "./Places";
import "./mapNext.css";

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
  reduceMotion: boolean;
  onSimplify: () => void;
  onHomeOpen?: (id: string) => void;
  /** Tells CityMap that the 3D weather layer is drawing, so its flat particle canvas can rest. */
  onOwnsWeather: (owns: boolean) => void;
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
  const [index, setIndex] = useState<AreaIndex | null>(null);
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
  const [freeWalking, setFreeWalking] = useState(false);
  const byVisitor = useRef(true);

  useEffect(() => {
    busy.current = { walking: props.walking || freeWalking, touring };
  }, [props.walking, freeWalking, touring]);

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

  /* Section: which enabled area is live. Logic: CityMap's selection wins; otherwise the camera centre. */
  useEffect(() => {
    const decide = () => {
      const c = map.getCenter();
      const next = flags.areas.find((a) => a.id === selectedAreaId) ?? (map.getZoom() >= 13.4 ? areaAt(flags, c.lng, c.lat) : null);
      setArea((old) => (old?.id === next?.id ? old : next));
    };
    decide();
    map.on("moveend", decide);
    return () => {
      map.off("moveend", decide);
    };
  }, [map, flags, selectedAreaId]);

  /* Section: the area's data. Logic: only once its footprints are on the map; a failed load is
     logged and retried on the next visit to the area (areaData.ts does not cache failures). */
  const hasFootprints = Boolean(area && footprints?.features.some((f) => f.properties?.area === area.id));
  useEffect(() => {
    if (!area || !hasFootprints || !footprints) return;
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

  /* Section: building focus (feature A). */
  useEffect(() => {
    if (!index || !area || !flags.features.roofCard) return;
    const controller = createFocus(map, index, {
      focusZoom: area.focusZoom,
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
  }, [map, scene, index, area, flags, reduceMotion]);
  const closeCard = () => focus.current?.open(null);
  /** Opens a building's card by City parcel id or footprint id; `visitor` false keeps keyboard focus where it is (the tour). */
  const openBuilding = (id: string, visitor = true) => {
    const footprintId = index?.byParcel.get(id) ?? id;
    byVisitor.current = visitor;
    focus.current?.open(footprintId);
    // Narrow map (Ask NestQ open): the card docks to the bottom, so bring the building into the part above it.
    const el = stage.current,
      b = index?.buildings.get(footprintId);
    if (visitor && el && b && el.clientWidth < DOCK_BELOW) map.easeTo({ center: b.anchor, offset: [0, -el.clientHeight * 0.26], duration: reduceMotion ? 0 : 500 });
  };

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
  useEffect(() => {
    if (tier !== "full" || !area) return;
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
          area,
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
  }, [tier, area, map, scene, flags, reduceMotion]);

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
  const openBuildingData = open && index ? index.buildings.get(open.id) ?? null : null;
  // footprint id → the City's building type, for the game look's choice of roof and ground floor.
  const types = useMemo(() => {
    const out = new Map<string, string>();
    if (index) for (const b of index.buildings.values()) {
      const type = b.parcels[0]?.building.buildingType.value;
      if (type) out.set(b.footprintId, type);
    }
    return out;
  }, [index]);
  const candidateData = candidate && index && candidate !== open?.id ? index.buildings.get(candidate) ?? null : null;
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
    };
    // Each layer's handler is guarded inside the host: one that throws is switched off by itself.
    h.setWorld(world);
    map.triggerRepaint();
    // `activeLayers` changes when the host arrives, so the first world state is pushed then.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeLayers.length > 0, props.phase, props.weather, props.windy, props.vehicles, footprints, openBuildingData, props.walking, freeWalking, types]);

  /* Section: the game look's small, fast-changing state (brief 17 B).
     Syntax: `host.setLook` reaches only the layer that draws the buildings. Logic: the hovered
     building and the "Colour by" colours; kept apart from the world state so a pointer move
     does not make every layer (or the shadow map) update. Connection: three/layers/buildings.ts. */
  useEffect(() => {
    host.current?.setLook({ hover: candidate, tint: tint?.colours ?? null, noData: noDataColour });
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
    if (!index || !footprints) return;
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

  /* Section: state for tests and for Ved's console, as data attributes on CityMap's stage. */
  useEffect(() => {
    const el = stage.current;
    if (!el) return;
    el.setAttribute("data-nx", "on");
    el.setAttribute("data-nx-tier", tier);
    el.setAttribute("data-nx-area", index ? index.areaId : "");
    el.setAttribute("data-nx-open", open?.id ?? "");
    el.setAttribute("data-nx-candidate", candidate ?? "");
    el.setAttribute("data-nx-layers", activeLayers.join(","));
    return () => {
      for (const name of ["data-nx", "data-nx-tier", "data-nx-area", "data-nx-open", "data-nx-candidate", "data-nx-layers", "data-nx-fps"]) el.removeAttribute(name);
    };
  }, [stage, tier, index, open, candidate, activeLayers]);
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
      {index && area && (flags.features.colourBy || flags.features.tour || flags.features.freeWalk) && !props.walking && (
        <div className="nx-tools" role="group" aria-label={area.name + " map tools"}>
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
          {flags.features.freeWalk && !touring && (
            <FreeWalk
              map={map}
              index={index}
              bounds={area.bounds}
              reduceMotion={reduceMotion}
              onRunning={setFreeWalking}
              openBuilding={(id: string) => openBuilding(id)}
              closeCard={closeCard}
            />
          )}
        </div>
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
      {openBuildingData && area && (
        <RoofCard
          key={openBuildingData.footprintId}
          building={openBuildingData}
          areaName={area.name}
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
            <a href={planes.source.url} target="_blank" rel="noreferrer">
              {planes.source.name}
            </a>
          </p>
        )}
      </div>
    </div>
  );
}
