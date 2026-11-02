import { useEffect, useRef, useState } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { apiGet, areaId, type MapData } from "../data/api";
import "./GeographyMap.css";
export function GeographyMap({
  area,
  onAreaChange,
}: {
  area: string;
  onAreaChange?: (area: string) => void;
}) {
  const node = useRef<HTMLDivElement>(null);
  const [data, setData] = useState<MapData | null>(null),
    [error, setError] = useState(""),
    [retry, setRetry] = useState(0),
    [selected, setSelected] = useState("");
  const [inView, setInView] = useState<string[] | null>(null);
  const change = useRef(onAreaChange);
  useEffect(() => {
    change.current = onAreaChange;
  }, [onAreaChange]);
  useEffect(() => {
    const controller = new AbortController();
    apiGet<MapData>("/api/map", controller.signal)
      .then((d) => {
        setData(d);
        setError("");
      })
      .catch((e) => {
        if (!controller.signal.aborted) setError(e.message);
      });
    return () => controller.abort();
  }, [retry]);
  const id = areaId(area);
  const property = data?.properties.find((p) => p.id === selected);
  useEffect(() => {
    if (!node.current || !data) return;
    const map = L.map(node.current, {
      scrollWheelZoom: false,
      preferCanvas: true,
    }).setView([42.35, -71.1], 12);
    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxZoom: 19,
      attribution:
        '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
    }).addTo(map);
    const feature = data.neighborhoods.features.find(
      (f) => f.properties.id === id,
    );
    // Upstream source fields are text, never trusted HTML.
    const tooltip = (text: string) => {
      const element = document.createElement("span");
      element.textContent = text;
      return element;
    };
    const polygons = L.geoJSON(data.neighborhoods, {
      style: (f) => ({
        color: f?.properties.id === id ? "#a25431" : "#467568",
        weight: 2,
        fillOpacity: f?.properties.id === id ? 0.24 : 0.04,
      }),
      onEachFeature: (f, layer) => {
        layer.bindTooltip(tooltip(f.properties.name));
        layer.on("click", () => change.current?.(f.properties.name));
      },
    }).addTo(map);
    if (feature) {
      const layer = L.geoJSON(feature);
      map.fitBounds(layer.getBounds(), { padding: [15, 15] });
    } else map.fitBounds(polygons.getBounds());
    const points = data.properties.filter(
      (p) => !feature || p.neighborhoodId === id,
    );
    for (const p of points)
      L.circleMarker([p.latitude, p.longitude], {
        radius: 4,
        color: "#294d43",
        fillOpacity: 0.8,
      })
        .addTo(map)
        .bindTooltip(tooltip(p.address))
        .on("click", () => setSelected(p.id));
    for (const s of data.amenities.filter(
      (s) => !feature || s.neighborhoodId === id,
    ))
      L.circleMarker([s.latitude, s.longitude], {
        radius: 5,
        color: "#315f97",
        fillOpacity: 0.8,
      })
        .addTo(map)
        .bindTooltip(tooltip(s.name + " · transit station"));
    let active = true;
    const update = () => {
      if (!active) return;
      setInView(
        points
          .filter((p) => map.getBounds().contains([p.latitude, p.longitude]))
          .map((p) => p.id),
      );
    };
    map.on("moveend", update);
    update();
    const observer = new ResizeObserver(() => {
      if (active) map.invalidateSize();
    });
    observer.observe(node.current);
    return () => {
      active = false;
      observer.disconnect();
      map.off("moveend", update);
      map.remove();
    };
  }, [data, id]);
  const properties =
    data?.properties.filter(
      (p) =>
        (area === "All areas" || p.neighborhoodId === id) &&
        (!inView || inView.includes(p.id)),
    ) ?? [];
  return (
    <section
      className="geography-panel"
      aria-label="Real Boston neighborhood map"
    >
      <h2>Explore Boston geography</h2>
      {error ? (
        <p role="alert">
          {error}{" "}
          <button onClick={() => setRetry((n) => n + 1)}>Retry map</button>
        </p>
      ) : !data ? (
        <p role="status">Loading neighborhood geography…</p>
      ) : null}
      <div
        ref={node}
        className="geography-map"
        aria-label="Interactive planning boundaries and recorded addresses"
      />
      {data && (
        <>
          <p className="small">
            Approximate planning boundaries. Dark points: report-derived
            addresses; blue: transit stations. Rental availability unknown.
            Distances and travel times are not routed.
          </p>
          <label>
            Recorded addresses in this map view ({properties.length})
            <select
              value={properties.some((p) => p.id === selected) ? selected : ""}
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
                Parcel: {property.parcelId ?? "Unknown"} · Current rent: unknown
                · Availability: unknown
              </p>
              <p>
                {property.coordinateMethod} These are public-record addresses,
                not advertised homes. Unit responsibility and repair status are
                unknown.
              </p>
            </article>
          )}
          <p className="small">
            Captured {data.capturedAt.slice(0, 10)}.{" "}
            {data.sources.map((s) => (
              <span key={s.id}>
                <a href={s.url} target="_blank" rel="noreferrer">
                  {s.label}
                </a>{" "}
                ·{" "}
              </span>
            ))}
          </p>
          {area !== "All areas" && !data.coverage.includes(id) && (
            <p>Housing evidence coverage for {area} is unknown.</p>
          )}
        </>
      )}
    </section>
  );
}
