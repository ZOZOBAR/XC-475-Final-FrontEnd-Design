import { useState } from "react";
import type { Home } from "../data/demo";
import { publicAsset } from "../data/assets";

// Syntax: tuples store x/y coordinates. Logic: these are Figma diagram strokes.
// Connection: no geography, street routing or housing availability is implied.
const horizontal = [
  [4, 16, 70],
  [16, 26, 70],
  [8, 46, 76],
  [21, 65, 70],
  [6.4, 85, 83],
  [9.2, 14.4, 79],
  [5.8, 42.2, 82.6],
  [10.8, 82.5, 76],
];
const vertical = [
  [25, 3.5, 89],
  [47, 3.5, 89],
  [71, 3.5, 89],
  [87, 3.5, 89],
  [12.8, 8.5, 74],
  [61.8, 9.8, 75],
];
const areas = [
  { name: "Allston", code: "A01", x: 12, y: 21 },
  { name: "Brookline", code: "B02", x: 51, y: 57.4 },
  { name: "Fenway", code: "F03", x: 76.5, y: 24.8 },
  { name: "Cambridge", code: "C04", x: 33, y: 77.4 },
];

/** Syntax: props are typed inputs; useState stores only zoom for this view.
 * Logic: data controls dots; selecting one sends its ID back to App.
 * Connection: original local Figma SVGs preserve marker geometry; CSS positions
 * the editable schematic. A future MapLibre view can keep this prop contract. */
export function HousingMap({
  homes,
  selected,
  onSelect,
}: {
  homes: Home[];
  selected: Home;
  onSelect: (id: string) => void;
}) {
  const [zoom, setZoom] = useState(1);
  return (
    <section className="housing-map" aria-label="Schematic Boston housing map">
      <div className="map-scene" style={{ transform: `scale(${zoom})` }}>
        {horizontal.map(([x, y, width], i) => (
          <i
            key={`h${i}`}
            className="street horizontal"
            style={{ left: `${x}%`, top: `${y}%`, width: `${width}%` }}
          />
        ))}
        {vertical.map(([x, y, height], i) => (
          <i
            key={`v${i}`}
            className="street vertical"
            style={{ left: `${x}%`, top: `${y}%`, height: `${height}%` }}
          />
        ))}
        <div className="transit-line" />
        <div className="comm-ave" />
        {[26.2, 55.1, 77].map((x) => (
          <i key={x} className="station" style={{ left: `${x}%` }} />
        ))}
        {areas.map((area) => (
          <div
            key={area.name}
            className="map-area"
            style={{ left: `${area.x}%`, top: `${area.y}%` }}
          >
            <strong>{area.name.toUpperCase()}</strong>
            <span className="mono">BOS / {area.code}</span>
          </div>
        ))}
        <span className="mono street-label comm">COMMONWEALTH AVE</span>
        <span className="mono street-label beacon">BEACON ST</span>
        <span className="mono street-label pike">MASS PIKE</span>
        <span className="mono green-label">GREEN LINE</span>
        <div className="bu-anchor">
          <img src={publicAsset("design/bu-marker.svg")} alt="" />
          <span className="mono bu-initials">BU</span>
          <span>BOSTON UNIVERSITY</span>
        </div>
        {homes.map((home) => (
          <button
            key={home.id}
            aria-label={`Select ${home.title}, ${home.rent} dollars per month`}
            aria-pressed={selected.id === home.id}
            className={`map-marker ${selected.id === home.id ? "selected" : ""}`}
            style={{ left: `${home.x}%`, top: `${home.y}%` }}
            onClick={() => onSelect(home.id)}
          >
            <img
              src={
                selected.id === home.id
                  ? publicAsset("design/selected-marker.svg")
                  : publicAsset("design/marker.svg")
              }
              alt=""
            />
            <span>
              {selected.id === home.id
                ? `$${(home.rent / 1000).toFixed(1)}K`
                : home.id}
            </span>
            {selected.id === home.id && (
              <span className="marker-caption">PROPERTY / {home.id}</span>
            )}
          </button>
        ))}
      </div>
      <div className="map-title">
        <p className="mono">42.35° N &nbsp; 71.10° W</p>
        <p className="mono">BOSTON HOUSING MAP</p>
        <small className="mono muted">ALLSTON · BROOKLINE · FENWAY</small>
      </div>
      <span className="map-index mono">BOSTON / MAP 01</span>
      <div className="map-controls">
        <button
          aria-label="Zoom out"
          disabled={zoom === 1}
          onClick={() => setZoom((z) => Math.max(1, z - 0.15))}
        >
          −
        </button>
        <button
          aria-label="Zoom in"
          disabled={zoom >= 1.6}
          onClick={() => setZoom((z) => Math.min(1.6, z + 0.15))}
        >
          +
        </button>
        <button onClick={() => setZoom(1)} aria-label="Reset map zoom">
          ↺
        </button>
      </div>
      <div className="map-scale mono">
        <i />
        <span>SCHEMATIC / NOT DIRECTIONS</span>
      </div>
    </section>
  );
}
