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
  /* Syntax: a timer effect, cleared on unmount. Logic (Dec 11, Figma 967:159): the hint is one
     line now and fades by itself after 8 s, counted as seen, so it never sits on the map.
     Connection: .nx-hint in simpleTools.css. */
  useEffect(() => {
    if (hidden || done) return;
    const t = window.setTimeout(dismiss, 8000);
    return () => window.clearTimeout(t);
  }, [hidden, done]);
  if (hidden || done) return null;
  const touch = touchScreen();
  return (
    <aside className="nx-hint nx-hint-line" aria-label="How to use this map">
      <p>
        <strong>{touch ? "Tap" : "Click"} a building</strong> for its card
        {(canWalk || canTour) && <span className="nx-hint-more"> · Map tools for the tour and walks</span>}
        {/* Syntax: a span shown only without a touch screen. Logic (brief 21): Q and E turn the
            map. Connection: rotateKeys.ts; .nx-hint-more is hidden on a compact map. */}
        {!touch && <span className="nx-hint-more"> · <kbd>Q</kbd> <kbd>E</kbd> turn</span>}
      </p>
      <button type="button" className="nx-tool nx-hint-close" aria-label="Got it" onClick={dismiss}>
        ✕
      </button>
    </aside>
  );
}
