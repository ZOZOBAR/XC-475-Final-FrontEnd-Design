import { useEffect, useMemo, useRef, useState, type RefObject } from "react";
import type { Map as MapLibreMap } from "maplibre-gl";
import type { AreaConfig } from "./nextConfig";
import { KINDS, dayText, loadPlaces, type AreaPlaces, type PlaceKind } from "./placesData";
import { installPlaces, type PlacesLayer } from "./placesLayer";
import { PlaceCard, type FromHere } from "./PlaceCard";
import "./places.css";

/**
 * @summary Places on the living map: loads an area's shops, restaurants, bars and hotels on
 *   demand, shows their markers, the kind filter, and the card of the chosen place (brief 18 §4c).
 * Syntax: a React component mounted once by MapNext.tsx. The markers are plain DOM managed by
 *   placesLayer.ts (kept in a ref and driven from effects); React state holds only the loaded
 *   data, the chosen place, the kinds switched off and whether the legend is open.
 * Logic: 1) the area's file is fetched when this component mounts (MapNext mounts it only when
 *   the area is live and the feature is on); a failed fetch leaves the map exactly as it was.
 *   2) Markers hide while `hidden` is true (walking, the tour). 3) One card at a time: opening a
 *   place closes the roof card (`onPlaceOpen`), and when a building opens the place card closes.
 *   The last opened building is remembered so the card can say how far the place is from it.
 *   4) Esc closes the card from the card or from the map; focus returns to the marker.
 * Connection: MapNext.tsx (one import, one JSX block); placesData.ts, placesLayer.ts,
 *   PlaceCard.tsx, places.css. Switches: `features.places` and `layers.places` in nextConfig.ts.
 */
type Props = {
  map: MapLibreMap;
  stage: RefObject<HTMLDivElement | null>;
  area: AreaConfig;
  hidden: boolean;
  reduceMotion: boolean;
  /** The building whose roof card is open now, if any: its id, a short label and its point. */
  building: (FromHere & { id: string }) | null;
  /** Called when a place card opens, so MapNext can close the roof card. */
  onPlaceOpen: () => void;
};

export function Places({ map, stage, area, hidden, reduceMotion, building, onPlaceOpen }: Props) {
  const layer = useRef<PlacesLayer | null>(null);
  const [data, setData] = useState<AreaPlaces | null>(null);
  const [chosen, setChosen] = useState<string | null>(null);
  const [off, setOff] = useState<PlaceKind[]>([]);
  const [legend, setLegend] = useState(false);
  const [lastBuilding, setLastBuilding] = useState<FromHere | null>(null);
  const [seenBuilding, setSeenBuilding] = useState<string | null>(null);

  /* Section: one card at a time. Syntax: state adjusted while rendering (React's documented
     pattern for "reset state when a prop changes"; no effect, so no extra paint).
     Logic: when another building opens, remember it for the "from here" line and close the place card. */
  const buildingId = building?.id ?? null;
  if (buildingId !== seenBuilding) {
    setSeenBuilding(buildingId);
    if (building) {
      setLastBuilding({ label: building.label, anchor: building.anchor });
      setChosen(null);
    }
  }

  /* Section: the area's places. Logic: fetched once per area; another area's data is never shown. */
  useEffect(() => {
    let active = true;
    loadPlaces(area.id)
      .then((loaded) => active && setData(loaded))
      .catch((error) => console.info("[NestQ map]", "places unavailable:", area.id, String(error)));
    return () => {
      active = false;
    };
  }, [area.id]);
  const places = data && data.area === area.id ? data.places : null;
  const visible = useMemo(() => (places ?? []).filter((p) => !off.includes(p.kind)), [places, off]);
  const place = chosen && places ? places.find((p) => p.id === chosen) ?? null : null;

  /* Section: the marker layer. Syntax: the callback is kept in a ref that an effect refreshes, so
     the layer (installed once per map) always calls the newest one.
     Logic: opening a place tells MapNext to close the roof card; on a narrow map (Ask NestQ
     open) the card docks to the bottom, so the marker is brought into the part above it. */
  const open = useRef<(id: string) => void>(() => {});
  useEffect(() => {
    open.current = (id: string) => {
      setChosen(id);
      onPlaceOpen();
      const el = stage.current;
      const p = places?.find((x) => x.id === id);
      if (el && p && el.clientWidth < 620) map.easeTo({ center: [p.lng, p.lat], offset: [0, -el.clientHeight * 0.24], duration: reduceMotion ? 0 : 400 });
    };
  });
  useEffect(() => {
    const created = installPlaces(map, { onOpen: (id) => open.current(id), reduceMotion });
    layer.current = created;
    return () => {
      created.dispose();
      layer.current = null;
    };
  }, [map, reduceMotion]);
  useEffect(() => layer.current?.setPlaces(visible), [visible, map, reduceMotion]);
  useEffect(() => layer.current?.setSelected(place?.id ?? null), [place, map, reduceMotion]);
  useEffect(() => layer.current?.setHidden(hidden), [hidden, map, reduceMotion]);

  const close = () => {
    if (chosen) layer.current?.focus(chosen);
    setChosen(null);
  };

  /* Section: Esc from the map. Syntax: capture phase on CityMap's stage, like the roof card's
     own handler in MapNext. Logic: only while a place card is open. */
  useEffect(() => {
    const el = stage.current;
    if (!el || !chosen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.stopPropagation();
      layer.current?.focus(chosen);
      setChosen(null);
    };
    el.addEventListener("keydown", onKey, true);
    return () => el.removeEventListener("keydown", onKey, true);
  }, [stage, chosen]);

  /* Section: state for the test scripts, as data attributes on the stage (like MapNext's own). */
  useEffect(() => {
    const el = stage.current;
    if (!el) return;
    el.setAttribute("data-nx-places", places ? String(places.length) : "");
    el.setAttribute("data-nx-place", place?.id ?? "");
    return () => {
      el.removeAttribute("data-nx-places");
      el.removeAttribute("data-nx-place");
    };
  }, [stage, places, place]);

  if (!places || places.length === 0) return null;
  const counts = new Map<PlaceKind, number>();
  for (const p of places) counts.set(p.kind, (counts.get(p.kind) ?? 0) + 1);
  return (
    <>
      {/* Syntax: a toggle button plus a small panel; `aria-pressed` marks a kind that is shown.
          Logic: the legend names each marker's kind in words (never colour alone), lets the
          visitor hide kinds, and says where places come from. Hidden with the markers. */}
      {!hidden && !place && (
        <div className="nxp-legend" data-open={legend}>
          <button type="button" className="city-chip nestq-interactive nxp-legend-toggle" aria-expanded={legend} onClick={() => setLegend((v) => !v)}>
            Places <span className="nxp-count">{visible.length}</span>
          </button>
          {legend && (
            <div className="nxp-legend-panel" role="group" aria-label="Kinds of places shown">
              <ul>
                {KINDS.filter((k) => counts.has(k.id)).map((k) => (
                  <li key={k.id}>
                    <button type="button" className="nxp-kind nestq-interactive" aria-pressed={!off.includes(k.id)} onClick={() => setOff((old) => (old.includes(k.id) ? old.filter((x) => x !== k.id) : [...old, k.id]))}>
                      <span className="nxp-swatch" style={{ background: k.colour }} aria-hidden="true" />
                      {k.label} <span className="nxp-count">{counts.get(k.id)}</span>
                    </button>
                  </li>
                ))}
              </ul>
              <p className="nxp-legend-note">
                Places from OpenStreetMap, {dayText(data?.osmRetrievedAt)}. Card text written by AI from web sources. A dashed marker is a place reported closed or not confirmed. Zoom in to see each place.
              </p>
            </div>
          )}
        </div>
      )}
      {place && data && <PlaceCard key={place.id} place={place} osmRetrievedAt={data.osmRetrievedAt} fromHere={lastBuilding} onClose={close} />}
    </>
  );
}
