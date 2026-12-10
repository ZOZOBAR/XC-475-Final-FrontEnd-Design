import { useEffect, useRef, useState } from "react";
import * as maplibregl from "maplibre-gl";
import type { Map as MapLibreMap } from "maplibre-gl";
import type { AreaBuilding, AreaIndex } from "./buildings";

/**
 * @summary Feature D. Free walk: the camera comes down to the street and the visitor moves it
 *   with the keyboard, like walking; the building ahead gets a heads-up card.
 * Syntax: one `requestAnimationFrame` loop runs only while a movement key is held; it moves the
 *   map with `map.jumpTo` (no React state per frame). `keys` is a plain Set in a ref. The
 *   heads-up card is React state that changes only when the nearest building changes (checked
 *   four times a second).
 * Logic: W or the up arrow walks forward along the camera's bearing, S or down walks back, A / D
 *   or left / right step sideways, Q / E turn. Enter opens the card of the building ahead; Esc
 *   or the Leave button ends the walk and puts the camera back where it was. Keys are ignored
 *   while the visitor is typing in any field (the Ask NestQ sidebar, a search box), and the
 *   walk stops at the edge of the area. MapLibre's own keyboard panning is paused meanwhile so
 *   the two do not fight. With reduced motion the camera jumps down instead of easing.
 * Connection: building index from buildings.ts; `openBuilding` / `closeCard` / `onRunning` from
 *   MapNext.tsx; separate from CityMap's older "Walk this street" route walk; switch
 *   `features.freeWalk`.
 */
const SPEED = 16; // metres a second: a brisk pace, so a block takes a few seconds
const TURN = 70; // degrees a second
const AHEAD = 55; // how far the heads-up card looks, in metres
const MOVE: Record<string, [number, number, number]> = {
  // [forward, right, turn]
  w: [1, 0, 0], arrowup: [1, 0, 0], s: [-1, 0, 0], arrowdown: [-1, 0, 0],
  a: [0, -1, 0], arrowleft: [0, -1, 0], d: [0, 1, 0], arrowright: [0, 1, 0],
  q: [0, 0, -1], e: [0, 0, 1],
};
const typing = (target: EventTarget | null) =>
  target instanceof HTMLElement && (target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName));
const metres = (a: [number, number], b: [number, number]) => {
  const k = Math.cos((a[1] * Math.PI) / 180) * 111320;
  return Math.hypot((b[0] - a[0]) * k, (b[1] - a[1]) * 110540);
};

type Props = {
  map: MapLibreMap;
  index: AreaIndex;
  bounds: [number, number, number, number];
  reduceMotion: boolean;
  onRunning: (running: boolean) => void;
  openBuilding: (id: string) => void;
  closeCard: () => void;
};

export function FreeWalk({ map, index, bounds, reduceMotion, onRunning, openBuilding, closeCard }: Props) {
  const [walking, setWalking] = useState(false);
  const [ahead, setAhead] = useState<AreaBuilding | null>(null);
  const aheadId = useRef<string | null>(null);
  const last = useRef({ onRunning, openBuilding, closeCard });
  useEffect(() => {
    last.current = { onRunning, openBuilding, closeCard };
  });

  useEffect(() => {
    if (!walking) return;
    const before = { center: map.getCenter(), zoom: map.getZoom(), pitch: map.getPitch(), bearing: map.getBearing() };
    const down = { zoom: 18.4, pitch: map.getMaxPitch() };
    if (reduceMotion) map.jumpTo(down);
    else map.easeTo({ ...down, duration: 900 });
    map.keyboard.disable();
    last.current.onRunning(true);

    const keys = new Set<string>();
    let raf = 0,
      then = 0;
    const [w, s, e, n] = bounds;
    const frame = (now: number) => {
      const dt = Math.min(0.05, (now - then) / 1000);
      then = now;
      let forward = 0, right = 0, turn = 0;
      for (const key of keys) {
        const m = MOVE[key];
        if (m) {
          forward += m[0];
          right += m[1];
          turn += m[2];
        }
      }
      if (forward || right || turn) {
        const bearing = map.getBearing() + turn * TURN * dt;
        const rad = (bearing * Math.PI) / 180;
        const c = map.getCenter();
        const east = (Math.sin(rad) * forward + Math.cos(rad) * right) * SPEED * dt;
        const north = (Math.cos(rad) * forward - Math.sin(rad) * right) * SPEED * dt;
        const lng = Math.min(e, Math.max(w, c.lng + east / (Math.cos((c.lat * Math.PI) / 180) * 111320)));
        const lat = Math.min(n, Math.max(s, c.lat + north / 110540));
        map.jumpTo({ center: [lng, lat], bearing });
      }
      raf = keys.size ? requestAnimationFrame(frame) : 0;
    };
    const onDown = (ev: KeyboardEvent) => {
      if (typing(ev.target) || ev.metaKey || ev.ctrlKey || ev.altKey) return;
      const key = ev.key.toLowerCase();
      if (key === "escape") return setWalking(false);
      if (key === "enter" && aheadId.current && !(ev.target instanceof HTMLButtonElement)) {
        ev.preventDefault();
        return last.current.openBuilding(aheadId.current);
      }
      if (!MOVE[key]) return;
      ev.preventDefault(); // the arrow keys would otherwise scroll the page
      keys.add(key);
      if (!raf) {
        then = performance.now();
        raf = requestAnimationFrame(frame);
      }
    };
    const onUp = (ev: KeyboardEvent) => keys.delete(ev.key.toLowerCase());
    const release = () => keys.clear();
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
      cancelAnimationFrame(raf);
      window.clearInterval(look);
      window.removeEventListener("keydown", onDown);
      window.removeEventListener("keyup", onUp);
      window.removeEventListener("blur", release);
      aheadId.current = null;
      setAhead(null);
      map.keyboard.enable();
      last.current.closeCard();
      last.current.onRunning(false);
      const back = { center: new maplibregl.LngLat(map.getCenter().lng, map.getCenter().lat), zoom: Math.min(before.zoom, 17.2), pitch: before.pitch, bearing: before.bearing };
      if (reduceMotion) map.jumpTo(back);
      else map.easeTo({ ...back, duration: 700 });
    };
  }, [walking, map, index, bounds, reduceMotion]);

  if (!walking)
    return (
      <button type="button" className="nx-tool nestq-interactive" onClick={() => setWalking(true)}>
        Walk freely
      </button>
    );
  const b = ahead?.parcels[0]?.building;
  const reports = b?.records.rentsmart.total ?? 0;
  return (
    <>
      <div className="nx-walk-bar" role="region" aria-label="Free walk">
        <p>
          <kbd>W</kbd> <kbd>A</kbd> <kbd>S</kbd> <kbd>D</kbd> or the arrow keys to move · <kbd>Q</kbd> <kbd>E</kbd> to turn · <kbd>Esc</kbd> to leave
        </p>
        <button type="button" className="nx-tool" onClick={() => setWalking(false)}>
          Leave walk
        </button>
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
