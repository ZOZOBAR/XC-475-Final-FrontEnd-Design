import type * as maplibregl from "maplibre-gl";
import { interfaceAreas } from "../data/pilotAreas";
import type { AreaConfig } from "./nextConfig";

/**
 * @summary Zoomed out, each area that has the upgrade wears its own colour and name (brief 19 §3), so a
 *   visitor sees at a glance where there is something to fly into; a click flies there.
 * Syntax: three MapLibre style layers (fill, outline, name) on CityMap's existing "neighborhoods" source; `match` picks
 *   the colour by area id; `interpolate` over zoom fades the tint out as the camera comes down,
 *   so close up the buildings carry the picture and the ground is not coloured.
 * Logic: colours are Siyu's five area colours from src/data/pilotAreas.ts (one place, not
 *   copied). The tint is strongest at zoom 12 and gone by 14.4, where the buildings read by
 *   themselves. A click on a tinted area, while zoomed out, flies to its centre; it waits a
 *   moment first, because on the Neighborhoods page the same click already changes the area and
 *   CityMap moves the camera itself: then this does nothing.
 * Connection: installed by MapNext.tsx behind `features.areaTints`; removed with the upgrade
 *   (`?map=classic` never loads this file). The layers sit under "nb-line", above "nb-fill".
 */
const FILL = "nx-area-tint";
const LINE = "nx-area-tint-line";
const NAME = "nx-area-tint-name";

export function installAreaTints(map: maplibregl.Map, areas: AreaConfig[], reduceMotion: boolean): () => void {
  const colourOf = (id: string) => interfaceAreas.find((a) => a.id === id)?.color ?? "#6E5546";
  const ids = areas.map((a) => a.id);
  const colour = ["match", ["get", "id"], ...ids.flatMap((id) => [id, colourOf(id)]), "#6E5546"] as unknown as maplibregl.ExpressionSpecification;
  const only = ["in", ["get", "id"], ["literal", ids]] as unknown as maplibregl.FilterSpecification;
  let timer: ReturnType<typeof setTimeout> | null = null;

  const add = () => {
    if (map.getLayer(FILL) || !map.getSource("neighborhoods") || !ids.length) return;
    const before = map.getLayer("nb-line") ? "nb-line" : undefined;
    map.addLayer({ id: FILL, type: "fill", source: "neighborhoods", filter: only, paint: { "fill-color": colour, "fill-opacity": ["interpolate", ["linear"], ["zoom"], 12, 0.3, 13.4, 0.16, 14.4, 0] } }, before);
    map.addLayer({ id: LINE, type: "line", source: "neighborhoods", filter: only, paint: { "line-color": colour, "line-width": 2, "line-opacity": ["interpolate", ["linear"], ["zoom"], 12, 0.9, 14.4, 0.35, 15.5, 0] } }, before);
    // The area's name on its colour, only while zoomed out (close up, CityMap's own labels take over).
    // Its own point source (the area centres from nextConfig.ts): a name placed on the polygon
    // itself is cut by map tiles and went missing for Brighton.
    if (!map.getSource(NAME)) {
      map.addSource(NAME, { type: "geojson", data: { type: "FeatureCollection", features: areas.map((a) => ({ type: "Feature", geometry: { type: "Point", coordinates: a.center }, properties: { id: a.id, name: a.name } })) } });
    }
    map.addLayer({
      id: NAME,
      type: "symbol",
      source: NAME,
      maxzoom: 13.4,
      layout: { "text-field": ["get", "name"], "text-font": ["Noto Sans Bold"], "text-size": 13, "text-letter-spacing": 0.04, "text-allow-overlap": true },
      paint: { "text-color": colour, "text-halo-color": "#FFFDF8", "text-halo-width": 2 },
    });
  };
  const click = (e: maplibregl.MapMouseEvent) => {
    if (map.getZoom() >= 13.4 || !map.getLayer(FILL)) return;
    const id = String(map.queryRenderedFeatures(e.point, { layers: [FILL] })[0]?.properties?.id ?? "");
    const area = areas.find((a) => a.id === id);
    if (!area) return;
    /* Syntax: a CustomEvent on `window` carries the picked area's name in `detail`; any page may
       listen, none has to. Logic: on the Neighborhoods page the map's own click handler gets a
       do-nothing `onAreaChange`, so the camera flew to the other area while the tab, the tools and
       the 3D layers stayed on the old one: a flat map under "Play the Fenway tour" (Dec 11 walk).
       The page now hears this event and opens that area's tab; CityMap then moves the camera and
       the timer below finds the map already moving. Explore does not listen: there the area
       changes only from its filter (brief 14 A1).
       Connection: the listener is in src/pages/NeighborhoodsPage.tsx; the same pattern as
       "nestq:open-persona" (src/App.tsx). */
    window.dispatchEvent(new CustomEvent("nestq:area-pick", { detail: { name: area.name } }));
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => {
      if (map.isMoving()) return; // CityMap is already taking the camera there
      const to = { center: area.center, zoom: 15.2, pitch: 58 };
      if (reduceMotion) map.jumpTo(to);
      else map.flyTo({ ...to, duration: 2200, essential: true });
    }, 350);
  };
  add();
  map.on("styledata", add);
  map.on("click", click);
  return () => {
    if (timer) clearTimeout(timer);
    map.off("styledata", add);
    map.off("click", click);
    try {
      if (map.getLayer(FILL)) map.removeLayer(FILL);
      if (map.getLayer(LINE)) map.removeLayer(LINE);
      if (map.getLayer(NAME)) map.removeLayer(NAME);
      if (map.getSource(NAME)) map.removeSource(NAME);
    } catch {
      /* the map is closing */
    }
  };
}
