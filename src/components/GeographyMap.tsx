import { safeHttpUrl } from "../data/safe";
import { useEffect, useRef, useState } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { apiGet, areaId, isMapData, type MapData } from "../data/api";
import { money, bedsLabel, type Home } from "../data/demo";
import { isPilotId } from "../data/pilotAreas";
import "./GeographyMap.css";

/**
 * @summary The v1 flat neighborhood map (Leaflet + OpenStreetMap tiles) and its side panel.
 * Syntax: `L` is the Leaflet namespace; the map lives in a `useRef` and is created once in an
 *   effect, while separate effects redraw layers when data, area, toggles or homes change.
 * Logic: fetch /api/map for the selected area, draw planning polygons, public-record points,
 *   transit stations and home price pins, and list the records in view without inventing data.
 * Connection: rendered only through NeighborhoodMap.tsx (v1, or when WebGL is missing); CityMap.tsx
 *   reuses GeographyMap.css and the same props. Data comes from src/data/api.ts apiGet().
 */
// Fictional homes have illustrative area pins, never public-record coordinates.
const areaCenters: Record<string, [number, number]> = {
  Allston: [42.355, -71.13],
  Brookline: [42.34, -71.12],
  Fenway: [42.345, -71.1],
  Brighton: [42.35, -71.15],
};
const samplePosition = (home: Home): [number, number] => {
  if (home.listing) return [home.listing.latitude, home.listing.longitude];
  const [lat, lng] = areaCenters[home.area] ?? [42.35, -71.12];
  const offset = ((Number(home.id) % 3) - 1) * 0.0025;
  return [lat + offset, lng - offset];
};
const textNode = (text: string) => {
  const element = document.createElement("span");
  element.textContent = text;
  return element;
};
const noHomes: Home[] = [];
/**
 * @summary Leaflet map of Boston planning areas with optional record, station and home-pin layers.
 * Syntax: optional props (`onHomeSelect?`) switch features on; `actions` is a ref so Leaflet click
 *   handlers always call the latest callbacks without rebuilding the map.
 * Logic: one fetch per area (with retry), camera flies to the area, pins pan into view on select;
 *   clicking a polygon calls onAreaChange, a pin calls onHomeSelect, "View home" calls onHomeOpen.
 * Connection: props come from screens.tsx / NeighborhoodBackend.tsx via NeighborhoodMap.tsx.
 */
export function GeographyMap({
  area,
  onAreaChange,
  homes = noHomes,
  selectedHomeId,
  onHomeSelect,
  onHomeOpen,
}: {
  area: string;
  onAreaChange?: (area: string) => void;
  homes?: Home[];
  selectedHomeId?: string;
  onHomeSelect?: (id: string) => void;
  onHomeOpen?: (id: string) => void;
  /** Syntax: optional props the 3D map (CityMap) uses. Logic: accepted here so both maps share one
   * prop type; the flat v1 map ignores them and behaves as before. Connection: NeighborhoodMap.tsx. */
  areaClickChangesArea?: boolean;
  livingMap?: boolean;
  savedHomeIds?: string[];
  onToggleSave?: (id: string, heart: HTMLElement) => void;
}) {
  const node = useRef<HTMLDivElement>(null),
    mapRef = useRef<L.Map | null>(null);
  const [data, setData] = useState<MapData | null>(null),
    [error, setError] = useState(""),
    [retry, setRetry] = useState(0),
    [selected, setSelected] = useState("");
  const [inView, setInView] = useState<string[] | null>(null);
  const [records, setRecords] = useState(!onHomeSelect),
    [stations, setStations] = useState(true);
  const [zoom, setZoom] = useState(12);
  const actions = useRef({ onAreaChange, onHomeSelect });
  useEffect(() => {
    actions.current = { onAreaChange, onHomeSelect };
  }, [onAreaChange, onHomeSelect]);
  const id = areaId(area);
  /**
   * @summary Fetches only the map data the current view needs.
   * Syntax: a template string builds the query; the effect re-runs when `id`/`area` change.
   * Logic: a pilot area asks for `neighborhood=<id>` (its points only); an area without a Boston
   *   polygon (Brookline) asks for a `bbox=` around its illustrative centre; "All areas", the
   *   Neighborhoods overview, keeps the full unfiltered fetch. Polygons always come back in full.
   * Connection: /api/map in backend/api.mjs filters properties and stations by these params.
   *   Before this, every mount downloaded all 6k points regardless of the selected area.
   */
  useEffect(() => {
    const controller = new AbortController();
    const center = areaCenters[area];
    const query =
      area === "All areas"
        ? ""
        : isPilotId(id)
          ? "?neighborhood=" + id
          : center
            ? `?bbox=${center[1] - 0.03},${center[0] - 0.02},${center[1] + 0.03},${center[0] + 0.02}`
            : "";
    apiGet<MapData>("/api/map" + query, controller.signal, isMapData)
      .then((d) => {
        setData(d);
        setError("");
      })
      .catch((e) => {
        if (!controller.signal.aborted) setError(e.message);
      });
    return () => controller.abort();
  }, [retry, id, area]);
  const dataRef = useRef<MapData | null>(null);
  useEffect(() => {
    dataRef.current = data;
  }, [data]);
  const property = data?.properties.find(
      (p) =>
        p.id === selected && (area === "All areas" || p.neighborhoodId === id),
    );
  const home = homes.find((h) => h.id === selectedHomeId);
  // Syntax: an empty dependency list creates the Leaflet map once per mount; `dataRef` lets the
  //   move handler read the latest data without re-creating the map.
  // Logic: refetching for a new area must not destroy the map or reset the camera, so creation
  //   no longer depends on `data`. Layers below still re-render when data changes.
  // Connection: the flyTo effect handles the camera on area change, as before.
  useEffect(() => {
    if (!node.current) return;
    const map = L.map(node.current, {
      scrollWheelZoom: true,
      zoomSnap: 0.25,
      zoomDelta: 0.5,
      wheelDebounceTime: 20,
      wheelPxPerZoomLevel: 160,
      inertia: true,
      inertiaDeceleration: 2400,
      zoomAnimation: true,
      zoomControl: false,
      preferCanvas: true,
    }).setView([42.35, -71.12], 12);
    mapRef.current = map;
    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxZoom: 19,
      attribution:
        '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
    }).addTo(map);
    let active = true;
    const update = () => {
      if (!active) return;
      setZoom(map.getZoom());
      const current = dataRef.current;
      if (current)
        setInView(
          current.properties
            .filter((p) =>
              map.getBounds().contains([p.latitude, p.longitude]),
            )
            .map((p) => p.id),
        );
    };
    map.on("moveend zoomend", update);
    const observer = new ResizeObserver(() => {
      if (active) map.invalidateSize();
    });
    observer.observe(node.current);
    return () => {
      active = false;
      observer.disconnect();
      map.off("moveend zoomend", update);
      map.remove();
      mapRef.current = null;
    };
  }, []);
  // Layers update independently; selecting a card never destroys the map or camera.
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !data) return;
    const layer = L.layerGroup().addTo(map);
    L.geoJSON(data.neighborhoods, {
      style: (f) => ({
        color: f?.properties.id === id ? "#315a43" : "#526c62",
        weight: f?.properties.id === id ? 2 : 1,
        fillOpacity: f?.properties.id === id ? 0.1 : 0.015,
      }),
      onEachFeature: (f, l) => {
        l.bindTooltip(textNode(f.properties.name));
        l.on("click", () => actions.current.onAreaChange?.(f.properties.name));
      },
    }).addTo(layer);
    if (records)
      for (const p of data.properties.filter(
        (p) => area === "All areas" || p.neighborhoodId === id,
      ))
        L.circleMarker([p.latitude, p.longitude], {
          radius: 3,
          color: "#5b6c62",
          weight: 1,
          fillOpacity: 0.32,
        })
          .addTo(layer)
          .bindTooltip(textNode(p.address))
          .on("click", () => setSelected(p.id));
    if (stations)
      for (const s of data.amenities.filter(
        (s) => area === "All areas" || s.neighborhoodId === id,
      ))
        L.circleMarker([s.latitude, s.longitude], {
          radius: 5,
          color: "#6151a6",
          weight: 2,
          fillColor: "#e4ddff",
          fillOpacity: 1,
        })
          .addTo(layer)
          .bindTooltip(textNode(s.name + " · transit station"));
    return () => {
      layer.remove();
    };
  }, [data, id, area, records, stations]);
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !data) return;
    const feature = data.neighborhoods.features.find(
      (f) => f.properties.id === id,
    );
    if (feature)
      map.flyToBounds(L.geoJSON(feature).getBounds(), {
        padding: [35, 35],
        maxZoom: 14,
        duration: 0.7,
      });
    else if (areaCenters[area])
      map.flyTo(areaCenters[area], 14, { duration: 0.7 });
    else map.flyTo([42.35, -71.12], 13.25, { duration: 0.7 });
  }, [data, id, area]);
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !data) return;
    const layer = L.layerGroup().addTo(map);
    for (const h of homes) {
      const peers = homes.filter((item) =>
        h.listing && item.listing
          ? item.listing.latitude === h.listing.latitude &&
            item.listing.longitude === h.listing.longitude
          : item.area === h.area,
      );
      const button = document.createElement("button");
      button.className =
        "home-price-pin" + (h.id === selectedHomeId ? " is-active" : "");
      button.textContent = money(h.rent);
      button.setAttribute(
        "aria-label",
        "Select " +
          h.title +
          (h.listing ? " listing snapshot on map" : " sample home on map"),
      );
      button.setAttribute("aria-pressed", String(h.id === selectedHomeId));
      button.addEventListener("click", (event) => {
        event.stopPropagation();
        actions.current.onHomeSelect?.(h.id);
      });
      L.marker(samplePosition(h), {
        icon: L.divIcon({
          html: button,
          className: "home-pin-wrapper",
          iconSize: [84, 34],
          iconAnchor: [
            42 -
              (peers.findIndex((item) => item.id === h.id) -
                (peers.length - 1) / 2) *
                92,
            17,
          ],
        }),
        keyboard: false,
        zIndexOffset: h.id === selectedHomeId ? 1000 : 500,
      }).addTo(layer);
    }
    return () => {
      layer.remove();
    };
  }, [data, homes, selectedHomeId]);
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !home) return;
    // Pan only when needed so manual zoom and drag are retained.
    const point = L.latLng(samplePosition(home));
    if (!map.getBounds().pad(-0.15).contains(point))
      map.panTo(point, { animate: true, duration: 0.5 });
  }, [home, data]);
  const properties =
    data?.properties.filter(
      (p) =>
        (area === "All areas" || p.neighborhoodId === id) &&
        (!inView || inView.includes(p.id)),
    ) ?? [];
  const recenter = () => {
    const map = mapRef.current;
    if (!map) return;
    if (homes.length)
      map.flyToBounds(L.latLngBounds(homes.map(samplePosition)), {
        padding: [70, 70],
        maxZoom: 14,
        duration: 0.6,
      });
    else if (areaCenters[area])
      map.flyTo(areaCenters[area], 14, { duration: 0.6 });
    else map.flyTo([42.35, -71.12], 13.25, { duration: 0.6 });
  };
  return (
    <section
      className="geography-panel"
      aria-label="Real Boston neighborhood map"
    >
      <div className="map-editorial-heading">
        <div>
          <span className="mono">YOUR CITY, YOUR CALL</span>
          <h2>Find your little corner.</h2>
        </div>
        <span className="map-live-badge">Boston ✳</span>
      </div>
      <div className="map-layer-pills" aria-label="Map layers">
        {onHomeSelect && (
          <span className="home-layer-pill">
            ⌂ {homes.length} {home?.listing ? "snapshot" : "sample"} matches
          </span>
        )}
        <button aria-pressed={stations} onClick={() => setStations((v) => !v)}>
          ◎ Transit
        </button>
        <button aria-pressed={records} onClick={() => setRecords((v) => !v)}>
          ◌ Public records
        </button>
      </div>
      {error ? (
        <p role="alert">
          {error}{" "}
          <button onClick={() => setRetry((n) => n + 1)}>Retry map</button>
        </p>
      ) : !data ? (
        <p role="status">Loading neighborhood geography…</p>
      ) : null}
      <div className="map-stage">
        <div
          ref={node}
          className="geography-map"
          data-zoom={zoom}
          aria-label="Interactive planning boundaries and recorded addresses"
        />
        <span className="map-gesture-hint">
          Scroll to zoom · drag to explore
        </span>
        <button
          className="map-recenter"
          aria-label="Recenter map"
          onClick={recenter}
        >
          ↗ <span>Recenter</span>
        </button>
      </div>
      {home && onHomeSelect && (
        <article className="map-home-preview" aria-label="Selected map home">
          <div>
            <span className="mono">
              {home.listing
                ? "MAPC Sept 2026 · source point approximate"
                : "Sample home · approximate area pin"}
            </span>
            <h3>
              {home.title} <span>↗</span>
            </h3>
            <p>
              {home.area} · {bedsLabel(home.beds)} · {money(home.rent)} / month
            </p>
          </div>
          {onHomeOpen && (
            <button onClick={() => onHomeOpen(home.id)}>View home</button>
          )}
        </article>
      )}
      {onHomeSelect && (
        <p className="map-disclaimer">
          {home?.listing
            ? "Price pins match dated MAPC listing records. Coordinates may be approximate; no unit address or current availability is verified. Public-record evidence stays separate."
            : "Price pins match the illustrative home cards. Locations show approximate areas, not verified rental addresses. Public records stay separate."}
        </p>
      )}
      {data && (
        <>
          <div className="map-source-strip">
            <span>
              Planning boundaries · captured {data.capturedAt.slice(0, 10)}
            </span>
            <span>Rental availability and routed travel times unknown.</span>
          </div>
          {records && (
            <>
              <label className="record-select-label">
                Recorded addresses in this map view ({properties.length})
                <select
                  value={
                    properties.some((p) => p.id === selected) ? selected : ""
                  }
                  onChange={(e) => setSelected(e.target.value)}
                >
                  <option value="">Select a public-record address</option>
                  {properties.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.address}
                    </option>
                  ))}
                </select>
              </label>
              {property && (
                <article className="record-detail">
                  <h3>{property.address}</h3>
                  <p>
                    Parcel: {property.parcelId ?? "Unknown"} · Current rent:
                    unknown · Availability: unknown
                  </p>
                  <p>
                    {property.coordinateMethod} Public-record address, not an
                    advertised home. Unit responsibility and repair status
                    unknown.
                  </p>
                </article>
              )}
            </>
          )}
          <p className="map-source-links">
            {data.sources.map((s) => (
              <a key={s.id} href={safeHttpUrl(s.url)} target="_blank" rel="noopener noreferrer">
                {s.label} ↗
              </a>
            ))}
          </p>
          {area !== "All areas" && !data.coverage.includes(id) && (
            <p className="small">
              Housing evidence coverage for {area} is unknown.
            </p>
          )}
        </>
      )}
    </section>
  );
}
