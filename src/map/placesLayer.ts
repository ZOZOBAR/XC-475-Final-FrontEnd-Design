import type { Map as MapLibreMap } from "maplibre-gl";
import { KINDS, type Place, type PlaceKind } from "./placesData";

/**
 * @summary Draws the place markers over the map: one friendly round marker per place when zoomed
 *   in, count bubbles when zoomed out. Plain DOM, no React, no three.js (brief 18 §4c).
 * Syntax: `installPlaces(map, options)` returns setters and `dispose()`, like blockPaint.ts.
 *   Markers are `<button>`s inside one `<div>` placed in MapLibre's canvas container right after
 *   the canvas; `map.project([lng, lat])` gives a marker's pixel position; `map.on("move")`
 *   keeps them in place.
 * Logic: why DOM and not a MapLibre symbol layer: the three.js scene layer is always kept as
 *   the top map layer, so its buildings would paint over any symbol sitting inside a footprint
 *   (where shops are). DOM markers stay visible in every tier (full, lite, simplified), are real
 *   buttons (keyboard and screen reader reachable), and need no sprite or font. Grouping: places
 *   are binned on a grid fixed to the ground (web-mercator pixels at the zoom rounded to a
 *   half), so bubbles do not jump while panning; the grid gets finer as the visitor zooms in and
 *   stops at zoom 17.5. A bin with one place is a marker. Only places near the viewport get DOM
 *   nodes, and nodes are reused by key. The container sits BELOW CityMap's own home pins (they
 *   are later siblings), so a home pin always wins where the two overlap; a marker click stops
 *   there, so the building under it does not open as well.
 * Connection: Places.tsx owns the instance; styles in places.css (.nxp-*). Removing this file
 *   removes the markers only; the card still opens from the list in the legend.
 */
// Lead's decision (Dec 10, after seeing the whole area at once): below street level the count
// bubbles covered the painted buildings, so places start at 15.6, where a visitor is looking at
// streets and asking "what is here". The "Places N" chip still says they exist.
export const PLACES_MIN_ZOOM = 15.6;
const NO_GROUP_ZOOM = 17.5;
const LABEL_ZOOM = 16.9;
const PAD = 120; // px around the viewport in which markers are kept ready

// Syntax: SVG path data on a 16×16 grid, drawn by hand for this project (no icon set copied).
// Logic: one simple white line glyph per kind so kind is never shown by colour alone.
const GLYPH: Record<PlaceKind, string> = {
  food: "M5 2v4.6a1.5 1.5 0 0 0 3 0V2M6.5 8.2V14M11.2 14V2c-1.4 1.2-1.9 3.2-1.9 5.4h1.9",
  coffee: "M3 6.2h8v3.6a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3zM11 7.2h1.1a1.5 1.5 0 0 1 0 3H11M5.2 2.2v1.8M8.2 2.2v1.8",
  bar: "M3 3h10L8 8.6zM8 8.6V13M5.4 13.4h5.2",
  shop: "M3.4 5.6h9.2l-.7 7.9H4.1zM6 5.6V4.6a2 2 0 0 1 4 0v1",
  groceries: "M2.4 7h11.2l-1.3 6.2H3.7zM5.2 7l1.9-4M10.8 7L8.9 3",
  pharmacy: "M8 3.2v9.6M3.2 8h9.6",
  hotel: "M2.6 12.8V3.8M2.6 10.2h10.8v2.6M2.6 8.6h7a2.6 2.6 0 0 1 2.6 1.6M5.6 6.9a.9.9 0 1 0 0-.01",
  culture: "M6 11.2V3.7l6-1.3v7.4M6 11.2a1.5 1.5 0 1 1-3 0 1.5 1.5 0 0 1 3 0zM12 9.8a1.5 1.5 0 1 1-3 0 1.5 1.5 0 0 1 3 0z",
};
const KIND_BY_ID = new Map(KINDS.map((k) => [k.id, k]));

type Item = { key: string; el: HTMLButtonElement; lng: number; lat: number };
export type PlacesLayerOptions = { onOpen: (id: string) => void; reduceMotion: boolean };

export function installPlaces(map: MapLibreMap, options: PlacesLayerOptions) {
  const root = document.createElement("div");
  root.className = "nxp-layer";
  map.getCanvas().after(root);
  let places: Place[] = [];
  let selected: string | null = null;
  let hidden = false;
  let disposed = false;
  let timer = 0;
  let lastBuild = 0;
  const items = new Map<string, Item>();

  /** Syntax: longitude/latitude to web-mercator pixels at zoom `z` (512 px tiles, like MapLibre). */
  const world = (lng: number, lat: number, z: number): [number, number] => {
    const scale = 512 * 2 ** z;
    const s = Math.sin((lat * Math.PI) / 180);
    return [((lng + 180) / 360) * scale, (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * scale];
  };

  const makeMarker = (place: Place): HTMLButtonElement => {
    const kind = KIND_BY_ID.get(place.kind);
    const el = document.createElement("button");
    el.type = "button";
    el.className = "nxp-marker";
    el.dataset.kind = place.kind;
    el.dataset.status = place.status;
    el.dataset.place = place.id;
    el.style.setProperty("--nxp-c", kind?.colour ?? "#555");
    el.title = place.name;
    el.setAttribute("aria-label", `${place.name}, ${(kind?.label ?? "place").toLowerCase()}. Open place card`);
    // The glyph is a constant from this file; the name is data and goes in as text, never as HTML.
    el.innerHTML = `<span class="nxp-dot"><svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="${place.kind === "pharmacy" ? 2.4 : 1.5}" stroke-linecap="round" stroke-linejoin="round"><path d="${GLYPH[place.kind]}"/></svg></span>`;
    const name = document.createElement("span");
    name.className = "nxp-name";
    name.textContent = place.name;
    el.append(name);
    el.addEventListener("click", (e) => {
      e.stopPropagation();
      options.onOpen(place.id);
    });
    el.addEventListener("dblclick", (e) => e.stopPropagation());
    return el;
  };
  const makeCluster = (count: number, lng: number, lat: number): HTMLButtonElement => {
    const el = document.createElement("button");
    el.type = "button";
    el.className = "nxp-cluster";
    el.textContent = String(count);
    el.dataset.size = count >= 25 ? "l" : count >= 8 ? "m" : "s";
    el.setAttribute("aria-label", `${count} places here. Zoom in`);
    el.addEventListener("click", (e) => {
      e.stopPropagation();
      map.easeTo({ center: [lng, lat], zoom: Math.min(map.getZoom() + 1.5, 18), duration: options.reduceMotion ? 0 : 500 });
    });
    el.addEventListener("dblclick", (e) => e.stopPropagation());
    return el;
  };

  const position = () => {
    for (const item of items.values()) {
      const p = map.project([item.lng, item.lat]);
      item.el.style.transform = `translate(${Math.round(p.x)}px, ${Math.round(p.y)}px) translate(-50%, -50%)`;
    }
  };
  /**
   * @summary Chooses which markers may show their name, so names never pile on each other.
   * Syntax: greedy pass over the markers from the top of the screen down; boxes are plain
   *   [left, top, right, bottom] numbers in pixels. Logic: a name sits to the right of its dot;
   *   it is shown only when that space (estimated from the name's length, at most 150 px) is
   *   free of every other dot and of every name already placed. The rest keep the dot, and
   *   show the name on hover, focus or when open. Connection: build(); `.nxp-marker[data-label]`
   *   in places.css.
   */
  const declutter = (labels: boolean) => {
    const dots: { item: Item; x: number; y: number }[] = [];
    for (const item of items.values()) {
      const p = map.project([item.lng, item.lat]);
      dots.push({ item, x: p.x, y: p.y });
    }
    dots.sort((a, b) => a.y - b.y || a.x - b.x);
    const taken: [number, number, number, number][] = [];
    const hits = (box: [number, number, number, number], other: [number, number, number, number]) => box[0] < other[2] && box[2] > other[0] && box[1] < other[3] && box[3] > other[1];
    for (const d of dots) {
      const isPlace = d.item.key.startsWith("p:");
      const width = isPlace ? Math.min(150, 18 + (d.item.el.title.length || 8) * 6.6) : 0;
      const box: [number, number, number, number] = [d.x + 14, d.y - 11, d.x + 20 + width, d.y + 11];
      const free = labels && isPlace && !taken.some((t) => hits(box, t)) && !dots.some((o) => o !== d && hits(box, [o.x - 14, o.y - 14, o.x + 14, o.y + 14]));
      d.item.el.toggleAttribute("data-label", free);
      if (free) taken.push(box);
    }
  };

  /**
   * @summary Decides which markers and bubbles exist for the current view, and reuses DOM nodes.
   * Logic: see the file header. The open place is always its own marker so its ring shows.
   */
  const build = () => {
    lastBuild = performance.now();
    const zoom = map.getZoom();
    const wanted = new Map<string, { lng: number; lat: number; place?: Place; count?: number }>();
    if (!hidden && !disposed && zoom >= PLACES_MIN_ZOOM) {
      const canvas = map.getCanvas();
      const w = canvas.clientWidth, h = canvas.clientHeight;
      const zr = Math.round(zoom * 2) / 2;
      const cell = zoom >= NO_GROUP_ZOOM ? 0 : zoom < 14.5 ? 96 : zoom < 15.5 ? 72 : zoom < 16.5 ? 50 : 36;
      const bins = new Map<string, Place[]>();
      for (const place of places) {
        const p = map.project([place.lng, place.lat]);
        if (p.x < -PAD || p.y < -PAD || p.x > w + PAD || p.y > h + PAD) continue;
        if (!cell || place.id === selected) {
          wanted.set("p:" + place.id, { lng: place.lng, lat: place.lat, place });
          continue;
        }
        const [wx, wy] = world(place.lng, place.lat, zr);
        const key = `c:${zr}:${Math.floor(wx / cell)}:${Math.floor(wy / cell)}`;
        const bin = bins.get(key);
        if (bin) bin.push(place);
        else bins.set(key, [place]);
      }
      for (const [key, bin] of bins) {
        if (bin.length === 1) wanted.set("p:" + bin[0].id, { lng: bin[0].lng, lat: bin[0].lat, place: bin[0] });
        else wanted.set(`${key}:${bin.length}`, { lng: bin.reduce((s, p) => s + p.lng, 0) / bin.length, lat: bin.reduce((s, p) => s + p.lat, 0) / bin.length, count: bin.length });
      }
    }
    for (const [key, item] of items) {
      if (wanted.has(key)) continue;
      item.el.remove();
      items.delete(key);
    }
    for (const [key, want] of wanted) {
      if (items.has(key)) continue;
      const el = want.place ? makeMarker(want.place) : makeCluster(want.count ?? 0, want.lng, want.lat);
      root.append(el);
      items.set(key, { key, el, lng: want.lng, lat: want.lat });
    }
    for (const item of items.values()) item.el.toggleAttribute("data-selected", item.key === "p:" + selected);
    root.dataset.markers = String([...items.keys()].filter((k) => k.startsWith("p:")).length);
    root.dataset.clusters = String([...items.keys()].filter((k) => k.startsWith("c:")).length);
    position();
    declutter(!hidden && zoom >= LABEL_ZOOM);
  };
  /* Syntax: "move" fires every frame of a pan or zoom. Logic: positions follow every frame (a
     few dozen style writes); the grouping is redone at most every 160 ms and once at the end. */
  const onMove = () => {
    position();
    if (performance.now() - lastBuild > 160) build();
  };
  const onEnd = () => {
    window.clearTimeout(timer);
    timer = window.setTimeout(build, 0);
  };
  map.on("move", onMove);
  map.on("moveend", onEnd);
  map.on("resize", onEnd);

  return {
    setPlaces(next: Place[]) {
      places = next;
      // A filter change replaces markers whose place is gone; reused nodes keep their listeners.
      build();
    },
    setSelected(id: string | null) {
      selected = id;
      build();
    },
    setHidden(next: boolean) {
      hidden = next;
      build();
    },
    /** Puts keyboard focus back on a place's marker (after its card closes), when it is on screen. */
    focus(id: string) {
      items.get("p:" + id)?.el.focus({ preventScroll: true });
    },
    dispose() {
      disposed = true;
      window.clearTimeout(timer);
      map.off("move", onMove);
      map.off("moveend", onEnd);
      map.off("resize", onEnd);
      root.remove();
      items.clear();
    },
  };
}
export type PlacesLayer = ReturnType<typeof installPlaces>;
