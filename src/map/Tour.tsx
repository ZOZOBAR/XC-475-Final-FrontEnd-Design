import { Emoji } from "../components/BrandUi";
import { useEffect, useRef, useState } from "react";
import { onAction } from "./actions";
import type { Map as MapLibreMap } from "maplibre-gl";
import type { AreaConfig } from "./nextConfig";

/**
 * @summary Feature C. A guided tour of the area: the camera flies through the stops written in
 *   nextConfig.ts, opens a roof card at the stops that name a building, and says in one line
 *   what the visitor is looking at.
 * Syntax: `map.flyTo({ ..., essential: true })` animates the camera; the "moveend" event says
 *   it arrived; a timer holds the stop before the next flight. `step` is the only React state
 *   that changes, once per stop, never per frame.
 * Logic: any input from the visitor (pointer, wheel, touch or a key) stops the tour at once and
 *   leaves the camera where it is. The whole tour runs in under 40 seconds. For visitors who
 *   prefer reduced motion there is no flight at all: the same stops become a list they step
 *   through with Next and Back, and the camera jumps.
 * Connection: stops from `area.tour` (nextConfig.ts); `openBuilding` and `onRunning` from
 *   MapNext.tsx (the roof card, and hiding the other tools while it runs); switch `features.tour`.
 */
type Props = { map: MapLibreMap; area: AreaConfig; reduceMotion: boolean; onRunning: (running: boolean) => void; openBuilding: (parcel: string | null) => void };

export function Tour({ map, area, reduceMotion, onRunning, openBuilding }: Props) {
  const [step, setStep] = useState<number | null>(null);
  const running = step !== null;
  const stops = area.tour;
  const stop = step !== null ? stops[step] : null;
  const last = useRef({ onRunning, openBuilding });
  useEffect(() => {
    last.current = { onRunning, openBuilding };
  });

  const finish = () => {
    map.stop();
    setStep(null);
  };

  /* Section: the controller's tour button. Syntax: a handler on the action bus (actions.ts).
     Logic: start when stopped, stop when running. */
  useEffect(
    () =>
      onAction("tour", () => {
        map.stop();
        setStep((s) => (s === null ? 0 : null));
        return true;
      }),
    [map],
  );

  /* Section: tell MapNext while the tour runs; close the card when it ends. */
  useEffect(() => {
    if (!running) return;
    const { onRunning: tell, openBuilding: open } = last.current;
    tell(true);
    return () => {
      tell(false);
      open(null);
    };
  }, [running]);

  /* Section: one stop. Syntax: effect keyed on `step`; its cleanup cancels the timer and listener.
     Logic: fly (or jump), open the stop's building on arrival, hold, then go to the next stop. */
  useEffect(() => {
    if (step === null) return;
    const s = stops[step];
    const camera = { center: s.center, zoom: s.zoom, pitch: s.pitch, bearing: s.bearing };
    let timer = 0;
    const arrive = () => {
      last.current.openBuilding(s.openParcel ?? null);
      if (reduceMotion) return; // the visitor steps on with the Next button
      timer = window.setTimeout(() => setStep((n) => (n === null ? null : n + 1 < stops.length ? n + 1 : null)), s.hold * 1000);
    };
    if (reduceMotion) {
      map.jumpTo(camera);
      arrive();
    } else {
      last.current.openBuilding(null);
      map.once("moveend", arrive);
      map.flyTo({ ...camera, duration: s.fly * 1000, essential: true, curve: 1.2 });
    }
    return () => {
      window.clearTimeout(timer);
      map.off("moveend", arrive);
    };
  }, [step, stops, map, reduceMotion]);

  /* Section: any input stops the tour. Syntax: capture-phase listeners, so the map's own handlers
     have not run yet. Logic: the tour's own buttons are exempt (they carry data-tour-control). */
  useEffect(() => {
    if (!running || reduceMotion) return;
    const el = map.getContainer();
    const own = (e: Event) => e.target instanceof Element && e.target.closest("[data-tour-control]") !== null;
    const stopNow = (e: Event) => {
      if (!own(e)) finish();
    };
    el.addEventListener("pointerdown", stopNow, true);
    el.addEventListener("wheel", stopNow, { capture: true, passive: true });
    el.addEventListener("touchstart", stopNow, { capture: true, passive: true });
    window.addEventListener("keydown", stopNow, true);
    return () => {
      el.removeEventListener("pointerdown", stopNow, true);
      el.removeEventListener("wheel", stopNow, true);
      el.removeEventListener("touchstart", stopNow, true);
      window.removeEventListener("keydown", stopNow, true);
    };
    // `finish` only uses the map and a stable setter.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [running, reduceMotion, map]);

  if (!stop || step === null)
    return (
      <button type="button" className="nx-tool nestq-interactive" onClick={() => setStep(0)}>
        <Emoji name="sparkles" size={20} />
        Play the {area.name} tour
      </button>
    );
  return (
    <div className="nx-tour" data-tour-control role="region" aria-label={area.name + " tour"}>
      <p className="nx-tour-count">
        Stop {step + 1} of {stops.length}
      </p>
      <div aria-live="polite">
        <strong>{stop.title}</strong>
        <p>{stop.line}</p>
      </div>
      <div className="nx-tour-actions">
        {reduceMotion && (
          <>
            <button type="button" className="nx-tool" disabled={step === 0} onClick={() => setStep(step - 1)}>
              Go back
            </button>
            <button type="button" className="nx-tool" disabled={step === stops.length - 1} onClick={() => setStep(step + 1)}>
              Show next stop
            </button>
          </>
        )}
        <button type="button" className="nx-tool" onClick={finish}>
          {reduceMotion ? "Close tour" : "Stop tour"}
        </button>
      </div>
    </div>
  );
}
