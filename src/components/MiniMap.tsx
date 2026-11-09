import { useEffect, useMemo, useRef } from "react";
import type { Coord } from "./walkMode";

/**
 * @summary Minimap inset for the city map: area outline, current viewport, pins and the walker
 *   (brief 04 §B7).
 * Syntax: a 2D `<canvas>` drawn in an effect (no second MapLibre instance); the wrapper is a real
 *   `<button>` so it is focusable and labelled; `devicePixelRatio` scaling keeps lines sharp.
 * Logic: fit the outline's bounding box into the canvas with a flat projection (longitude scaled
 *   by cos(latitude), fine at neighbourhood scale). Draw the planning polygon, a dot per home
 *   (the selected one in brand brown), the camera's viewport as a four-corner outline (it is a
 *   trapezoid because the main map is tilted) and, in walk mode, an arrow at the walker's point
 *   and heading. A pointer click converts the pixel back to a coordinate and asks the map to jump
 *   there; keyboard activation (no pointer position) jumps to the outline's centre.
 * Connection: CityMap.tsx passes geometry from /api/map, pin points from the current home list
 *   and the camera corners after every move. Everything drawn is data the main map already has.
 */
export type MiniMapProps = {
  outline: GeoJSON.Geometry | null;
  viewport: Coord[] | null;
  pins: { id: string; point: Coord; selected: boolean }[];
  walker: { point: Coord; heading: number } | null;
  onJump: (point: Coord) => void;
  label: string;
};
const WIDTH = 160,
  HEIGHT = 120,
  PAD = 10;
const rings = (g: GeoJSON.Geometry | null): number[][][] =>
  !g ? [] : g.type === "Polygon" ? g.coordinates : g.type === "MultiPolygon" ? g.coordinates.flat() : [];
export function MiniMap({ outline, viewport, pins, walker, onJump, label }: MiniMapProps) {
  const canvas = useRef<HTMLCanvasElement>(null);
  /**
   * Syntax: `useMemo` recomputes the projection only when the outline changes.
   * Logic: bounding box of the outline (or of the viewport when there is no polygon, e.g.
   *   Brookline), then one scale for both axes so shapes are not stretched.
   * Connection: `toPixel` is used by the drawing effect, `toCoord` by the click handler.
   */
  const projection = useMemo(() => {
    const points = rings(outline).flat();
    const source = points.length ? points : (viewport ?? []);
    if (!source.length) return null;
    let west = Infinity,
      south = Infinity,
      east = -Infinity,
      north = -Infinity;
    for (const [x, y] of source) {
      west = Math.min(west, x);
      east = Math.max(east, x);
      south = Math.min(south, y);
      north = Math.max(north, y);
    }
    const k = Math.cos((((south + north) / 2) * Math.PI) / 180);
    const scale = Math.min((WIDTH - 2 * PAD) / Math.max((east - west) * k, 1e-9), (HEIGHT - 2 * PAD) / Math.max(north - south, 1e-9));
    const offsetX = (WIDTH - (east - west) * k * scale) / 2,
      offsetY = (HEIGHT - (north - south) * scale) / 2;
    return {
      centre: [(west + east) / 2, (south + north) / 2] as Coord,
      toPixel: ([x, y]: number[]): [number, number] => [offsetX + (x - west) * k * scale, HEIGHT - offsetY - (y - south) * scale],
      toCoord: (px: number, py: number): Coord => [west + (px - offsetX) / (k * scale), south + (HEIGHT - offsetY - py) / scale],
    };
    // The viewport is only a fallback extent; re-projecting on every camera move would make the
    // minimap itself slide around, so it is deliberately left out of the dependencies.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [outline]);
  useEffect(() => {
    const element = canvas.current;
    const context = element?.getContext("2d");
    if (!element || !context) return;
    const ratio = window.devicePixelRatio || 1;
    element.width = WIDTH * ratio;
    element.height = HEIGHT * ratio;
    context.setTransform(ratio, 0, 0, ratio, 0, 0);
    context.clearRect(0, 0, WIDTH, HEIGHT);
    if (!projection) return;
    const path = (ring: number[][]) => {
      context.beginPath();
      ring.forEach((point, i) => {
        const [x, y] = projection.toPixel(point);
        if (i) context.lineTo(x, y);
        else context.moveTo(x, y);
      });
      context.closePath();
    };
    for (const ring of rings(outline)) {
      path(ring);
      context.fillStyle = "#E5D1C4";
      context.fill();
      context.strokeStyle = "#6E5546";
      context.lineWidth = 1.5;
      context.stroke();
    }
    for (const pin of pins) {
      const [x, y] = projection.toPixel(pin.point);
      context.beginPath();
      context.arc(x, y, pin.selected ? 4 : 2.5, 0, Math.PI * 2);
      context.fillStyle = pin.selected ? "#6E5546" : "#FFFFFF";
      context.fill();
      context.strokeStyle = "#2E2E2E";
      context.lineWidth = 1;
      context.stroke();
    }
    if (viewport?.length) {
      path(viewport);
      context.strokeStyle = "#567CBD";
      context.lineWidth = 2;
      context.stroke();
    }
    if (walker) {
      const [x, y] = projection.toPixel(walker.point);
      context.save();
      context.translate(x, y);
      context.rotate((walker.heading * Math.PI) / 180);
      context.beginPath();
      context.moveTo(0, -7);
      context.lineTo(5, 5);
      context.lineTo(-5, 5);
      context.closePath();
      context.fillStyle = "#2E2E2E";
      context.fill();
      context.restore();
    }
  }, [projection, outline, viewport, pins, walker]);
  return (
    <button
      type="button"
      className="city-minimap nestq-interactive"
      aria-label={label}
      data-ready={projection ? "true" : "false"}
      onClick={(event) => {
        if (!projection) return;
        // `detail === 0` means keyboard activation: there is no pointer position to convert.
        if (event.detail === 0) return onJump(projection.centre);
        const box = event.currentTarget.getBoundingClientRect();
        onJump(projection.toCoord(((event.clientX - box.left) / box.width) * WIDTH, ((event.clientY - box.top) / box.height) * HEIGHT));
      }}
    >
      <canvas ref={canvas} style={{ width: "100%", height: "100%" }} aria-hidden="true" />
    </button>
  );
}
