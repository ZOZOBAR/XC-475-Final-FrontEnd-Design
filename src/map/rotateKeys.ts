import type { Map as MapLibreMap } from "maplibre-gl";
import { WALK_MOVE } from "./actions";
import { WALK } from "./walk/engine";

/**
 * @summary Q and E turn the plain map left and right, smoothly while held (brief 21), the way
 *   they turn the view in "Walk freely".
 * Syntax: window "keydown" / "keyup" fill a Set of held keys; one requestAnimationFrame loop
 *   runs only while a key is held or the turn is still slowing down. `map.jumpTo(camera,
 *   WALK_MOVE)` marks each frame's move (actions.ts), so the map's "camera stopped" listeners
 *   skip those frames; one plain "moveend" is fired when the turn has stopped.
 * Logic:
 *   - The turn speed eases toward 85 degrees a second (WALK.turnRate) with the walk's own time
 *     constant (WALK.turnEase), so starting and stopping feel the same as in the walk.
 *   - Nothing happens while typing in a field (Ask NestQ, search, any select), with Ctrl / Cmd /
 *     Alt held, while `active()` says no (a walk has its own Q / E; the tour flies the camera),
 *     or when the map is scrolled off screen.
 *   - MapLibre's keyboard handler knows no Q or E, so nothing is fought there; the keys are
 *     not prevented, so a field that does take them is untouched.
 * Connection: installed by MapNext.tsx (Neighborhoods' living map); the hint line in
 *   FirstHint.tsx and the controller help in GamepadUi.tsx mention the keys. The returned
 *   function removes everything.
 */
const typing = (target: EventTarget | null) =>
  target instanceof HTMLElement && (target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName));

export function installRotateKeys(map: MapLibreMap, stage: HTMLElement | null, active: () => boolean): () => void {
  const held = new Set<"q" | "e">();
  let speed = 0; // degrees a second, signed (+ turns right)
  let raf = 0;
  let last = 0;
  let turned = false;
  const onScreen = () => {
    if (!stage) return true;
    const r = stage.getBoundingClientRect();
    return r.bottom > 0 && r.top < window.innerHeight && r.width > 0;
  };
  const frame = (now: number) => {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (!active()) held.clear();
    const want = ((held.has("e") ? 1 : 0) - (held.has("q") ? 1 : 0)) * WALK.turnRate;
    speed += (want - speed) * (1 - Math.exp(-dt / WALK.turnEase));
    if (want === 0 && Math.abs(speed) < 0.5) {
      speed = 0;
      raf = 0;
      if (turned) {
        turned = false;
        map.fire("moveend");
      }
      return;
    }
    map.jumpTo({ bearing: map.getBearing() + speed * dt }, WALK_MOVE);
    turned = true;
    raf = requestAnimationFrame(frame);
  };
  const onDown = (ev: KeyboardEvent) => {
    const key = ev.key.toLowerCase();
    if ((key !== "q" && key !== "e") || ev.ctrlKey || ev.metaKey || ev.altKey || typing(ev.target) || !active() || !onScreen()) return;
    held.add(key);
    if (!raf) {
      last = performance.now();
      raf = requestAnimationFrame(frame);
    }
  };
  const onUp = (ev: KeyboardEvent) => {
    const key = ev.key.toLowerCase();
    if (key === "q" || key === "e") held.delete(key);
  };
  const release = () => held.clear();
  window.addEventListener("keydown", onDown);
  window.addEventListener("keyup", onUp);
  window.addEventListener("blur", release);
  return () => {
    window.removeEventListener("keydown", onDown);
    window.removeEventListener("keyup", onUp);
    window.removeEventListener("blur", release);
    cancelAnimationFrame(raf);
    if (turned) map.fire("moveend");
  };
}
