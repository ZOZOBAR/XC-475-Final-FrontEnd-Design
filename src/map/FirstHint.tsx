import { useEffect, useState } from "react";
import { touchScreen } from "./touch";

/**
 * @summary A one-time hint for someone seeing the map upgrade for the first time (brief 18 §5):
 *   what to click, how to walk, how to get the tour.
 * Syntax: `useState(() => ...)` reads localStorage once; storage can be blocked, hence try/catch.
 * Logic: shown once per browser, at the bottom of the map, until "Got it" is pressed or the
 *   visitor does any of the three things (MapNext passes `done` then). Three short lines, no
 *   illustration. It never covers a card: MapNext does not render it while one is open.
 * Connection: MapNext.tsx; switch `features.firstHint`.
 */
const KEY = "nestq-map-hint-seen";
const seen = () => {
  try {
    return localStorage.getItem(KEY) === "1";
  } catch {
    return false;
  }
};

export function FirstHint({ done, canWalk, canTour }: { done: boolean; canWalk: boolean; canTour: boolean }) {
  const [hidden, setHidden] = useState(seen);
  const dismiss = () => {
    setHidden(true);
    try {
      localStorage.setItem(KEY, "1");
    } catch {
      /* Optional storage: the hint simply shows again next time. */
    }
  };
  /* Syntax: an effect, because writing to storage is a side effect and may not happen while
     rendering. Logic: the visitor found a feature by themselves, so the hint is done for good. */
  useEffect(() => {
    if (!done) return;
    try {
      localStorage.setItem(KEY, "1");
    } catch {
      /* optional */
    }
  }, [done]);
  if (hidden || done) return null;
  const touch = touchScreen();
  return (
    <aside className="nx-hint" aria-label="How to use this map">
      <ul>
        <li>
          <strong>{touch ? "Tap" : "Click"} any building</strong> to open its card: rent, city records, the sources.
        </li>
        {canWalk && (
          <li>
            <strong>Walk freely</strong> drops you to street level. {touch ? "Leave walk" : "Esc"} brings you back.
          </li>
        )}
        {canTour && (
          <li>
            <strong>Play the tour</strong> for a half-minute flight over the area.
          </li>
        )}
      </ul>
      <button type="button" className="nx-tool" onClick={dismiss}>
        Got it
      </button>
    </aside>
  );
}
