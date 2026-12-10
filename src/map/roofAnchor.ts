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
export function pinToRoof(
  scene: SceneLayer,
  stage: HTMLElement,
  box: HTMLElement,
  stem: HTMLElement | null,
  anchor: [number, number],
  altitude: number,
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
    if (p.y - STEM - h >= EDGE) {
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
  const stop = scene.onFrame(place);
  const observer = new ResizeObserver(place);
  observer.observe(box);
  observer.observe(stage);
  place();
  return () => {
    stop();
    observer.disconnect();
  };
}
