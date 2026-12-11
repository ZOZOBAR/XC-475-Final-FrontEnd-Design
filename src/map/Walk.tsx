import { Emoji } from "../components/BrandUi";
import { useEffect, useRef, useState } from "react";
import type { Map as MapLibreMap } from "maplibre-gl";
import { relativeArrow } from "../components/mapGame";
import { onAction, type StreetWalkRequest } from "./actions";
import type { AreaBuilding, AreaIndex } from "./buildings";
import { padSource } from "./gamepad";
import type { AreaConfig } from "./nextConfig";
import { buildCollider } from "./walk/collide";
import { createEngine, type Engine, type Hud, type WalkInput } from "./walk/engine";
import { readRoadNet } from "./walk/roads";
import "./walk.css";

/**
 * @summary Both ways of walking the map, on one engine (brief 18 §1): "Walk freely" (anywhere,
 *   sliding along buildings) and "Walk this street" (along the street's centre line, choosing a
 *   way at each junction). The visitor can switch between the two without leaving the walk.
 * Syntax: `mode` is React state (null, "free" or "street"); the engine (walk/engine.ts) is a
 *   plain object kept in a ref and driven by its own frame loop, so nothing re-renders per frame.
 *   `onAction` (actions.ts) lets CityMap's "Walk this street" chip and the game controller start
 *   and steer a walk without holding a reference to this component. Keys are a `Set` read by the
 *   engine through `keySource`.
 * Logic:
 *   - Start: the camera eases down to the street (the engine owns that ease, so pressing a key
 *     during it cannot cut it short). MapLibre's own arrow-key panning is paused for the walk.
 *   - Keys: W / S or the up and down arrows walk forward and back; A / D or left and right step
 *     sideways in a free walk and turn the view on a street; Q / E always turn; Shift goes
 *     faster; Enter opens the building ahead; Esc leaves. Ignored while typing in a field.
 *   - Street: the engine reports the street's name and the ways out of the next junction five
 *     times a second; they are shown as buttons ("← Park Dr · in 20 m") and the one the walker
 *     will take is marked. Pressing one turns the view that way and takes it. At a junction with
 *     no way near the view, and at a dead end, the walker stops and the bar says what to do.
 *   - The street network is read from the map's own tiles and read again when new tiles arrive.
 *   - Leave: the camera goes back up, the card closes, keyboard panning returns.
 * Connection: mounted by MapNext.tsx in the tools column; CityMap.tsx reaches it with
 *   act("streetWalk"); Gamepad.tsx with "walkToggle", "walkMode", "open" and "close"; switches
 *   `features.freeWalk` and `features.streetWalk`. The older road walk in CityMap.tsx still runs
 *   when the map upgrade is off.
 */
export type WalkKind = "free" | "street";
const AHEAD = 55; // how far the heads-up card looks, in metres
const CAMERA = { free: { zoom: 18.4, pitch: 65 }, street: { zoom: 18.7, pitch: 71 } };
const KEYS: Record<string, keyof WalkInput | "back" | "left" | "turnLeft"> = {
  w: "forward", arrowup: "forward", s: "back", arrowdown: "back",
  a: "left", arrowleft: "left", d: "strafe", arrowright: "strafe",
  q: "turnLeft", e: "turn", shift: "fast",
};
const typing = (target: EventTarget | null) =>
  target instanceof HTMLElement && (target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName));
const metres = (a: [number, number], b: [number, number]) => {
  const k = Math.cos((a[1] * Math.PI) / 180) * 111320;
  return Math.hypot((b[0] - a[0]) * k, (b[1] - a[1]) * 110540);
};

type Way = { key: string; heading: number; label: string; fact: string; chosen: boolean };
type View = { street: string | null; ways: Way[]; inMetres: number | null; waiting: boolean; deadEnd: boolean };

type Props = {
  map: MapLibreMap;
  index: AreaIndex;
  area: AreaConfig;
  footprints: GeoJSON.Feature[];
  reduceMotion: boolean;
  /** Which of the two walks the owner config allows. */
  allow: { free: boolean; street: boolean };
  cardOpen: boolean;
  onRunning: (kind: WalkKind | null) => void;
  openBuilding: (id: string) => void;
  closeCard: () => void;
};

export function Walk({ map, index, area, footprints, reduceMotion, allow, cardOpen, onRunning, openBuilding, closeCard }: Props) {
  const [mode, setMode] = useState<WalkKind | null>(null);
  const [ahead, setAhead] = useState<AreaBuilding | null>(null);
  const [view, setView] = useState<View>({ street: null, ways: [], inMetres: null, waiting: false, deadEnd: false });
  const engine = useRef<Engine | null>(null);
  const north = useRef<HTMLElement | null>(null);
  const keys = useRef(new Set<string>());
  const aheadId = useRef<string | null>(null);
  const request = useRef<StreetWalkRequest | null>(null);
  const last = useRef({ onRunning, openBuilding, closeCard, cardOpen, mode });
  useEffect(() => {
    last.current = { onRunning, openBuilding, closeCard, cardOpen, mode };
  });
  const walking = mode !== null;

  /* Section: requests from outside (CityMap's chip, the controller).
     Syntax: each onAction returns its own "remove" function; the effect's cleanup calls them all.
     Logic: a handler returns true when it took the request, so CityMap knows not to start its
     older walk. Connection: actions.ts. */
  useEffect(() => {
    const off = [
      onAction("streetWalk", (detail) => {
        if (!allow.street) return false;
        request.current = (detail as StreetWalkRequest) ?? null;
        setMode("street");
        return true;
      }),
      onAction("walkToggle", () => {
        setMode((m) => (m ? null : allow.free ? "free" : allow.street ? "street" : null));
        return true;
      }),
      onAction("walkMode", () => {
        setMode((m) => (m === "free" && allow.street ? "street" : m === "street" && allow.free ? "free" : m));
        return true;
      }),
      onAction("open", () => {
        if (!last.current.mode || !aheadId.current) return false;
        last.current.openBuilding(aheadId.current);
        return true;
      }),
      onAction("close", () => {
        if (!last.current.mode || last.current.cardOpen) return false;
        setMode(null);
        return true;
      }),
    ];
    return () => off.forEach((remove) => remove());
  }, [allow.free, allow.street]);

  /* Section: one engine per walk. Logic: see the summary. The cleanup is the "leave". */
  useEffect(() => {
    if (!walking) return;
    const before = { zoom: map.getZoom(), pitch: map.getPitch(), bearing: map.getBearing(), maxPitch: map.getMaxPitch() };
    map.setMaxPitch(Math.max(before.maxPitch, CAMERA.street.pitch + 3));
    map.keyboard.disable();
    const held = keys.current;
    held.clear();
    const keySource = (into: WalkInput) => {
      for (const key of held) {
        const what = KEYS[key];
        if (what === "forward") into.forward += 1;
        else if (what === "back") into.forward -= 1;
        else if (what === "strafe") into.strafe += 1;
        else if (what === "left") into.strafe -= 1;
        else if (what === "turn") into.turn += 1;
        else if (what === "turnLeft") into.turn -= 1;
        else if (what === "fast") into.fast += 1;
      }
    };
    let signature = "";
    const onHud = (hud: Hud) => {
      /* Syntax: called five times a second with one reused object. Logic: build the few strings
         the bar shows and set React state only when they differ from the last ones. */
      // The north needle: turned by hand here (a ref, no React state), five times a second; CSS smooths it.
      if (north.current) north.current.style.rotate = -hud.bearing + "deg";
      const facts = request.current?.facts;
      const ways: Way[] = hud.choices.map((c) => {
        const extra = facts ? facts(hud.lngLat, (c.heading + 360) % 360).slice(0, 1) : [];
        return {
          key: Math.round(c.heading / 10) + (c.name ?? ""),
          heading: c.heading,
          label: relativeArrow((hud.bearing + 360) % 360, (c.heading + 360) % 360) + " " + (c.name ?? "Unnamed road"),
          fact: extra[0] ?? "",
          chosen: c.chosen,
        };
      });
      const inMetres = hud.junctionIn === null ? null : hud.junctionIn < 6 ? 0 : Math.round(hud.junctionIn / 10) * 10;
      const next: View = { street: hud.street, ways, inMetres, waiting: hud.waiting, deadEnd: hud.deadEnd };
      const sig = JSON.stringify([hud.mode, next.street, inMetres, next.waiting, next.deadEnd, ways.map((w) => w.label + w.fact + w.chosen)]);
      if (sig !== signature) {
        signature = sig;
        setView(next);
      }
    };
    const made = createEngine({ map, origin: area.center, bounds: area.bounds, mode: last.current.mode ?? "free", sources: [keySource, padSource], onHud });
    engine.current = made;
    made.setCollider(buildCollider(area.center, footprints));
    (window as unknown as { __nestqWalk?: Engine }).__nestqWalk = made;

    /**
     * @summary Zoom inside a walk (brief 21): the wheel, a trackpad pinch, the + and - buttons.
     * Syntax: a "wheel" listener in the capture phase on the map's outer element runs before
     *   MapLibre's own (on an inner element); `stopPropagation` keeps MapLibre's scroll zoom out
     *   of it and `preventDefault` keeps the page still (`passive: false` allows that). A
     *   trackpad pinch arrives as a wheel event with `ctrlKey` set. `deltaMode` 1 is lines, 2 pages.
     * Logic: the walk engine eases the camera to its own zoom every frame, so MapLibre's zoom was
     *   eased straight back ("zooming out does not work"). Each wheel step now moves the engine's
     *   aim instead (MapLibre's own rates: 450 px a level for a wheel, 100 for a pinch), and the
     *   engine eases there and stays. Like the keys, the wheel belongs to the walk while it runs,
     *   even when MapLibre's "use Ctrl + scroll" guard is on: the walk's start button unmounts and
     *   takes the map's focus with it, which switched that guard back on in the middle of a walk.
     * Connection: engine.zoomBy() in walk/engine.ts; "zoom" comes from CityMap's zoomTo through
     *   actions.ts. Removed in this effect's cleanup.
     */
    const onWheel = (ev: WheelEvent) => {
      ev.preventDefault();
      ev.stopPropagation();
      const px = ev.deltaMode === 1 ? ev.deltaY * 40 : ev.deltaMode === 2 ? ev.deltaY * 800 : ev.deltaY;
      made.zoomBy(Math.max(-1, Math.min(1, -px / (ev.ctrlKey ? 100 : 450))));
    };
    const box = map.getContainer();
    box.addEventListener("wheel", onWheel, { capture: true, passive: false });
    const offZoom = onAction("zoom", (direction) => {
      made.zoomBy(Number(direction) > 0 ? 0.8 : -0.8);
      return true;
    });

    /* The street network. Syntax: "sourcedata" fires when tiles of a source arrive. Logic: read
       once now; read again (at most every 1.5 s) when the road tiles change, so a long walk
       never runs off the end of what was loaded at the start. */
    let roadTimer = 0;
    const readRoads = () => {
      roadTimer = 0;
      const net = readRoadNet(map, area.center);
      if (net) made.setRoads(net);
    };
    const onSource = (e: { sourceId?: string; tile?: unknown }) => {
      if (e.sourceId === "openmaptiles" && e.tile && !roadTimer) roadTimer = window.setTimeout(readRoads, 1500);
    };
    readRoads();
    map.on("sourcedata", onSource);

    const onDown = (ev: KeyboardEvent) => {
      if (typing(ev.target) || ev.metaKey || ev.ctrlKey || ev.altKey) return;
      const key = ev.key.toLowerCase();
      if (key === "escape") {
        // Esc closes an open card first; with none open it leaves the walk.
        if (last.current.cardOpen) last.current.closeCard();
        else setMode(null);
        return;
      }
      if (key === "enter" && aheadId.current && !(ev.target instanceof HTMLButtonElement)) {
        ev.preventDefault();
        return last.current.openBuilding(aheadId.current);
      }
      if (!KEYS[key]) return;
      if (key !== "shift") ev.preventDefault(); // the arrow keys would otherwise scroll the page
      held.add(key);
    };
    const onUp = (ev: KeyboardEvent) => held.delete(ev.key.toLowerCase());
    const release = () => held.clear();
    window.addEventListener("keydown", onDown);
    window.addEventListener("keyup", onUp);
    window.addEventListener("blur", release);

    /* The building ahead: the nearest roof anchor within AHEAD metres of a point a little in
       front of the camera centre. Checked four times a second; state changes only when it differs. */
    const look = window.setInterval(() => {
      const c = map.getCenter();
      const rad = (map.getBearing() * Math.PI) / 180;
      const probe: [number, number] = [c.lng + (Math.sin(rad) * 18) / (Math.cos((c.lat * Math.PI) / 180) * 111320), c.lat + (Math.cos(rad) * 18) / 110540];
      let best: AreaBuilding | null = null,
        bestD = AHEAD;
      for (const b of index.buildings.values()) {
        if (!b.parcels.length && !b.homes.length) continue;
        const d = metres(probe, b.anchor);
        if (d < bestD) {
          best = b;
          bestD = d;
        }
      }
      if ((best?.footprintId ?? null) !== aheadId.current) {
        aheadId.current = best?.footprintId ?? null;
        setAhead(best);
      }
    }, 250);

    return () => {
      made.dispose();
      box.removeEventListener("wheel", onWheel, { capture: true });
      offZoom();
      engine.current = null;
      delete (window as unknown as { __nestqWalk?: Engine }).__nestqWalk;
      window.clearTimeout(roadTimer);
      window.clearInterval(look);
      map.off("sourcedata", onSource);
      window.removeEventListener("keydown", onDown);
      window.removeEventListener("keyup", onUp);
      window.removeEventListener("blur", release);
      held.clear();
      aheadId.current = null;
      setAhead(null);
      request.current = null;
      map.keyboard.enable();
      last.current.closeCard();
      last.current.onRunning(null);
      const back = { zoom: Math.min(before.zoom, 17.2), pitch: Math.min(before.pitch, before.maxPitch), bearing: map.getBearing() };
      const restore = () => map.setMaxPitch(before.maxPitch);
      if (reduceMotion) {
        map.jumpTo(back);
        restore();
      } else {
        map.easeTo({ ...back, duration: 700 });
        map.once("moveend", restore);
      }
    };
  }, [walking, map, index, area, footprints, reduceMotion]);

  /* Section: the mode. Logic: tell the engine which rule applies and where the camera should
     settle; tell MapNext which walk is running. Runs after the engine effect above. */
  useEffect(() => {
    if (!mode) return;
    engine.current?.setMode(mode);
    engine.current?.aim(CAMERA[mode].zoom, CAMERA[mode].pitch, reduceMotion);
    last.current.onRunning(mode);
  }, [mode, reduceMotion]);

  /** Syntax: pointer handlers for the on-screen arrows; the key is in each button's data-key.
   *  Logic: holding a button is holding its key. */
  const press = (e: React.PointerEvent<HTMLButtonElement>) => {
    e.preventDefault();
    keys.current.add(e.currentTarget.dataset.key ?? "");
  };
  const lift = (e: React.PointerEvent<HTMLButtonElement>) => {
    keys.current.delete(e.currentTarget.dataset.key ?? "");
  };
  const hold = { onPointerDown: press, onPointerUp: lift, onPointerLeave: lift, onPointerCancel: lift };

  if (!walking)
    return allow.free ? (
      <button type="button" className="nx-tool nestq-interactive" onClick={() => setMode("free")}>
        <Emoji name="person_walking" size={20} />
        Walk freely
      </button>
    ) : null;
  const b = ahead?.parcels[0]?.building;
  const reports = b?.records.rentsmart.total ?? 0;
  const street = mode === "street";
  return (
    <>
      <div
        className="nx-walk-bar"
        role="region"
        aria-label={street ? "Street walk" : "Free walk"}
        data-mode={mode}
        data-street={view.street ?? ""}
        data-ways={view.ways.length}
        data-waiting={view.waiting}
        data-dead-end={view.deadEnd}
      >
        <span className="nx-walk-north" role="img" aria-label="North">
          <i ref={north} />
        </span>
        <strong className="nx-walk-where">{street ? view.street ?? "Unnamed street" : "Walking freely"}</strong>
        <p className="nx-walk-keys">
          {street ? (
            <>
              <kbd>W</kbd> <kbd>S</kbd> walk · <kbd>A</kbd> <kbd>D</kbd> look and turn · scroll to zoom · <kbd>Esc</kbd> leave
            </>
          ) : (
            <>
              <kbd>W</kbd> <kbd>A</kbd> <kbd>S</kbd> <kbd>D</kbd> move · <kbd>Q</kbd> <kbd>E</kbd> turn · scroll to zoom · <kbd>Shift</kbd> faster · <kbd>Esc</kbd> leave
            </>
          )}
        </p>
        {/* Syntax: buttons with aria-pressed act as a two-way switch. Logic: change the rule
            without leaving the walk; shown only when the owner allows both.
            Connection: the engine's setMode keeps the camera where it is. */}
        {allow.free && allow.street && (
          <div className="nx-walk-switch" role="group" aria-label="How to walk">
            <button type="button" aria-pressed={street} onClick={() => setMode("street")}>
              On the street
            </button>
            <button type="button" aria-pressed={!street} onClick={() => setMode("free")}>
              Freely
            </button>
          </div>
        )}
        <button type="button" className="nx-tool" onClick={() => setMode(null)}>
          Leave walk
        </button>
      </div>
      {/* Syntax: rendered only on a street. Logic: the ways out of the next junction as buttons;
          the marked one is where "forward" goes now. Pressing one turns the view that way and
          takes it. `aria-live` announces a stop. Connection: engine.steer(). */}
      {street && (view.ways.length > 0 || view.waiting || view.deadEnd) && (
        <div className="nx-walk-ways" role="group" aria-label="Ways from the next junction">
          <span aria-live="polite">
            {view.deadEnd
              ? "This street ends here. Look back and walk on, or switch to Freely."
              : view.waiting
                ? "Which way? Pick one, or turn to face it and walk."
                : view.inMetres
                  ? "Junction in " + view.inMetres + " m"
                  : "At the junction"}
          </span>
          {view.ways.map((way) => (
            <button key={way.key} type="button" className="nx-tool" data-chosen={way.chosen} onClick={() => engine.current?.steer(way.heading)}>
              {way.label}
              {way.fact && <small>{way.fact}</small>}
            </button>
          ))}
        </div>
      )}
      {/* Syntax: shown by CSS only on touch screens. Logic: four hold buttons stand in for the keys. */}
      <div className="nx-walk-pad" role="group" aria-label="Move">
        <button type="button" aria-label="Turn left" data-key="q" {...hold}>←</button>
        <button type="button" aria-label="Walk forward" data-key="w" {...hold}>↑</button>
        <button type="button" aria-label="Walk back" data-key="s" {...hold}>↓</button>
        <button type="button" aria-label="Turn right" data-key="e" {...hold}>→</button>
      </div>
      {ahead && (
        <div className="nx-headsup" aria-live="polite">
          <span>Ahead</span>
          <strong>{b?.address ?? "Building"}</strong>
          <p>
            {ahead.homes.length > 0 ? ahead.homes.length + (ahead.homes.length === 1 ? " home listed" : " homes listed") + " · " : ""}
            {b ? reports + (reports === 1 ? " city report" : " city reports") : "no City housing record"}
          </p>
          <button type="button" className="nx-tool" onClick={() => openBuilding(ahead.footprintId)}>
            Open its card <kbd>Enter</kbd>
          </button>
        </div>
      )}
    </>
  );
}
