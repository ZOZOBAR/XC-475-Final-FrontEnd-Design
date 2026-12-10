import type { SceneLayer } from "./sceneLayer";

/**
 * @summary Pins an HTML element to a point on a building's roof, every map frame, without React.
 * Syntax: a plain function that returns its own cleanup; `scene.onFrame` calls back after each
 *   map draw; styles are written straight to the element (`style.transform`), so no React state
 *   changes per frame. `ResizeObserver` re-places the element when it or the map changes size.
 * Logic: project the roof point (anchor + building height) to pixels. The element sits above it
 *   with a short stem; when there is no room above, it moves beside the roof; and it is always
 *   kept inside the map, which shrinks when the Ask NestQ sidebar opens. The stem is a thin line
 *   from the roof point to the nearest edge of the element, hidden when the point is under it.
 * Connection: SceneLayer.project (the camera matrix); called by useRoofAnchor in RoofCard.tsx for
 *   the roof tag, the roof card and the walk heads-up card.
 */
const STEM = 26;
const EDGE = 8;
/** Below this map width (the Ask NestQ sidebar open at 1440 px leaves about 385 px) a card docks to the bottom of the map. */
export const DOCK_BELOW = 560;
/**
 * Syntax: a small mutable object shared between the card's drag handlers and this module.
 * Logic (brief 17 A2): `free` is where the visitor left the card after dragging or resizing it
 *   (top-left corner, in map pixels); null means "follow the roof". `place` is filled in here so
 *   a handler can ask for the card to be placed again at once.
 */
export type CardFrame = { free: { left: number; top: number } | null; place?: () => void };
export function pinToRoof(
  scene: SceneLayer,
  stage: HTMLElement,
  box: HTMLElement,
  stem: HTMLElement | null,
  anchor: [number, number],
  altitude: number,
  frame?: CardFrame,
): () => void {
  const place = () => {
    const p = scene.project(anchor[0], anchor[1], altitude);
    if (!p || !p.visible) {
      box.style.visibility = "hidden";
      if (stem) stem.style.visibility = "hidden";
      return;
    }
    const W = stage.clientWidth,
      H = stage.clientHeight,
      w = box.offsetWidth,
      h = box.offsetHeight;
    let left: number, top: number;
    // Three placements: docked to the bottom of a narrow map, where the visitor left it, or above the roof.
    const docked = frame !== undefined && W < DOCK_BELOW;
    if (frame && box.dataset.docked !== String(docked)) box.dataset.docked = String(docked);
    if (docked) {
      left = EDGE;
      top = H - h - EDGE;
    } else if (frame?.free) {
      left = frame.free.left;
      top = frame.free.top;
    } else if (p.y - STEM - h >= EDGE) {
      left = p.x - w / 2;
      top = p.y - STEM - h;
    } else {
      left = p.x + STEM + w <= W - EDGE || p.x < W / 2 ? p.x + STEM : p.x - STEM - w;
      top = p.y - h / 2;
    }
    left = Math.max(EDGE, Math.min(W - w - EDGE, left));
    top = Math.max(EDGE, Math.min(H - h - EDGE, top));
    box.style.visibility = "visible";
    box.style.transform = `translate3d(${Math.round(left)}px, ${Math.round(top)}px, 0)`;
    box.style.setProperty("--nx-origin-x", Math.round(p.x - left) + "px");
    box.style.setProperty("--nx-origin-y", Math.round(p.y - top) + "px");
    if (stem) {
      const tx = Math.max(left, Math.min(left + w, p.x)),
        ty = Math.max(top, Math.min(top + h, p.y));
      const dx = tx - p.x,
        dy = ty - p.y;
      const inside = p.x > left && p.x < left + w && p.y > top && p.y < top + h;
      stem.style.visibility = inside ? "hidden" : "visible";
      stem.style.width = Math.hypot(dx, dy) + "px";
      stem.style.transform = `translate3d(${p.x}px, ${p.y}px, 0) rotate(${Math.atan2(dy, dx)}rad)`;
    }
  };
  if (frame) frame.place = place;
  const stop = scene.onFrame(place);
  const observer = new ResizeObserver(place);
  observer.observe(box);
  observer.observe(stage);
  place();
  return () => {
    if (frame) frame.place = undefined;
    stop();
    observer.disconnect();
  };
}
