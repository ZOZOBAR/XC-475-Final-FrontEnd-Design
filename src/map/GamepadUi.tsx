import { useEffect, useRef, useState } from "react";
import type { Map as MapLibreMap } from "maplibre-gl";
import { act } from "./actions";
import { pad, padPresent, padSource, pollPad, rumble } from "./gamepad";
import { gamepadConfig } from "./gamepadConfig";
import { createEngine } from "./walk/engine";
import "./gamepad.css";

/**
 * @summary The game controller on the map (brief 18 §2): notices a controller, reads it once a
 *   frame, sends its buttons to the map's actions, flies the plain map with it, and shows a
 *   short notice and a help list.
 * Syntax: the browser fires "gamepadconnected" on `window` the first time a button is pressed
 *   on a controller after the page loads (a browser rule: a page cannot see a controller before
 *   that). `connected` is React state; the polling loop is a `requestAnimationFrame` loop that
 *   exists only while a controller is connected. `act(name, detail)` is the bus in actions.ts.
 * Logic:
 *   - No controller: no loop, no listeners beyond the two connection events, nothing rendered.
 *   - Connected: each frame `pollPad` refreshes the sticks and triggers (the walk engine reads
 *     them) and returns the buttons that went down, which become actions. Nothing is sent while
 *     the visitor is typing in a field. Unplugging at any time ends the loop.
 *   - Plain map (no walk, no tour): a "fly" engine moves the map: triggers forward and back at
 *     a speed that suits the zoom, left stick turns and tilts, right stick slides and zooms.
 *   - A notice with the main buttons shows for a few seconds on connect; the Options button
 *     opens the full list. Labels are plain words.
 * Connection: mounted once by MapNext.tsx (switch `features.gamepad`); gamepad.ts reads the
 *   device; gamepadConfig.ts is the mapping; Walk.tsx, ColourBy.tsx, Tour.tsx, TimeWeather.tsx
 *   and MapNext.tsx answer the actions.
 */
type Props = { map: MapLibreMap; busy: boolean };
const typing = () => {
  const el = document.activeElement;
  return el instanceof HTMLElement && (el.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(el.tagName));
};

export function GamepadUi({ map, busy }: Props) {
  const [connected, setConnected] = useState(padPresent);
  const [notice, setNotice] = useState(false);
  const [help, setHelp] = useState(false);
  const helpOpen = useRef(false);
  useEffect(() => {
    helpOpen.current = help;
  }, [help]);

  /* Section: plugging in and unplugging. Syntax: event listeners on window; the timer hides the notice. */
  useEffect(() => {
    let timer = 0;
    const on = () => {
      if (!padPresent()) return;
      setConnected(true);
      setNotice(true);
      window.clearTimeout(timer);
      timer = window.setTimeout(() => setNotice(false), 9000);
    };
    const off = () => {
      if (padPresent()) return;
      setConnected(false);
      setNotice(false);
      setHelp(false);
    };
    window.addEventListener("gamepadconnected", on);
    window.addEventListener("gamepaddisconnected", off);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("gamepadconnected", on);
      window.removeEventListener("gamepaddisconnected", off);
    };
  }, []);

  /* Section: the polling loop. Logic: see the summary. */
  useEffect(() => {
    if (!connected) return;
    let raf = 0;
    const tick = () => {
      raf = requestAnimationFrame(tick);
      const presses = pollPad(gamepadConfig);
      if (!pad.connected) return setConnected(false);
      if (typing()) return;
      for (const press of presses) {
        if (press.action === "help") setHelp((h) => !h);
        else if (press.action === "close" && helpOpen.current) setHelp(false);
        else {
          const done = act(press.action, press.detail);
          if (done && press.action === "open" && gamepadConfig.haptics) rumble();
        }
      }
    };
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      pollPad(gamepadConfig); // leaves the shared reading at zero if the controller is gone
    };
  }, [connected]);

  /* Section: flying the plain map. Syntax: the same engine the walks use, in "fly" mode, with the
     controller as its only input. Logic: only while nothing else owns the camera (a walk has its
     own engine; the tour is a scripted flight). It moves the map only when a stick or trigger is
     pressed, so the mouse and keyboard work as before. */
  useEffect(() => {
    if (!connected || busy) return;
    const c = map.getCenter();
    const engine = createEngine({ map, origin: [c.lng, c.lat], bounds: null, mode: "fly", sources: [padSource] });
    return () => engine.dispose();
  }, [connected, busy, map]);

  if (!connected) return null;
  return (
    <>
      {notice && !help && (
        <p className="nx-pad-notice" role="status">
          <strong>Controller connected.</strong> R2 forward · L2 back · Left stick to look around · Options button for all controls
        </p>
      )}
      {help && (
        <div className="nx-pad-help" role="dialog" aria-label="Controller buttons">
          <header>
            <strong>Controller</strong>
            <button type="button" className="nx-tool" onClick={() => setHelp(false)}>
              Close
            </button>
          </header>
          <dl>
            {gamepadConfig.help.map(([button, does]) => (
              <div key={button}>
                <dt>{button}</dt>
                <dd>{does}</dd>
              </div>
            ))}
          </dl>
          <p>The keyboard and mouse keep working (<kbd>Q</kbd> <kbd>E</kbd> turn the map). Nothing here is sent anywhere.</p>
        </div>
      )}
    </>
  );
}
