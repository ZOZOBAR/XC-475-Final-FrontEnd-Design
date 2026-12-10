import { useEffect, useRef, useState } from "react";
import { Emoji } from "./BrandUi";

/**
 * @summary The save heart with a tooltip that says what it does (brief 14 §B1, Jack's note).
 * Syntax: a `<button aria-pressed>` whose `aria-label` carries the action and the home's name; the
 *   tooltip is an `aria-hidden` span inside the button (the label already says the same words).
 *   `useRef` keeps the timer id between renders; the effect clears it when the heart unmounts.
 * Logic: the tip reads "Add to Shortlist", or "Saved to Shortlist" once saved. CSS shows it on
 *   hover and keyboard focus; a tap also shows it for 1.6 s, so it works on touch where there is
 *   no hover. The heart itself (white = not saved, red = saved) is unchanged.
 * Connection: HomeCard.tsx (list card) and the selected-home card in CityMap.tsx. Styles:
 *   .save-heart / .save-heart-tip in src/styles/redesign-pages.css. `data-bird` tells
 *   ClickSpark to skip this button (the bird flight is started by the caller in `onToggle`).
 */
export function SaveHeart({
  saved,
  title,
  onToggle,
  size = 26,
}: {
  saved: boolean;
  title: string;
  onToggle: (heart: HTMLButtonElement) => void;
  size?: number;
}) {
  const [shown, setShown] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  const text = saved ? "Saved to Shortlist" : "Add to Shortlist";
  return (
    <button
      type="button"
      className={"save-heart" + (saved ? " is-saved" : "")}
      aria-pressed={saved}
      aria-label={text + ": " + title}
      data-bird=""
      onClick={(e) => {
        onToggle(e.currentTarget);
        setShown(true);
        clearTimeout(timer.current);
        timer.current = setTimeout(() => setShown(false), 1600);
      }}
    >
      {/* Syntax: Fluent 3D hearts. Logic: white = not saved, red = saved (v4.1 icon rule). */}
      <Emoji name={saved ? "red_heart" : "white_heart"} size={size} />
      <span className={"save-heart-tip" + (shown ? " is-open" : "")} aria-hidden="true">
        {text}
      </span>
    </button>
  );
}
