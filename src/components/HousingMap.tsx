import { useState } from "react";
import type { Home } from "../data/demo";
import { MapArtwork } from "./MapArtwork";
/** Syntax: local state stores zoom and drag offset; props supply selections.
 * Logic: original Figma layers are a schematic, never a directions service.
 * Connection: shared home IDs keep map, list and detail in sync. */
export function HousingMap({
  homes,
  selected,
  onSelect,
  nearby = false,
}: {
  homes: Home[];
  selected: Home;
  onSelect: (id: string) => void;
  nearby?: boolean;
}) {
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  return (
    <section
      className={"housing-map " + (nearby ? "nearby" : "")}
      aria-label="Schematic Boston housing map"
    >
      <div
        className="map-scene"
        style={{
          transform:
            "translate(" + pan.x + "px," + pan.y + "px) scale(" + zoom + ")",
        }}
        onPointerDown={(e) => {
          if ((e.target as HTMLElement).closest("button")) return;
          e.currentTarget.setPointerCapture(e.pointerId);
        }}
        onPointerMove={(e) => {
          if (e.currentTarget.hasPointerCapture(e.pointerId) && e.buttons === 1)
            setPan((p) => ({
              x: Math.max(-160, Math.min(160, p.x + e.movementX)),
              y: Math.max(-100, Math.min(100, p.y + e.movementY)),
            }));
        }}
      >
        <MapArtwork nearby={nearby} />
        {!nearby &&
          homes.map((home) => (
            <button
              key={home.id}
              aria-label={
                "Select " + home.title + ", " + home.rent + " dollars per month"
              }
              aria-pressed={selected.id === home.id}
              className={
                "map-marker " + (selected.id === home.id ? "selected" : "")
              }
              style={{ left: home.x + "%", top: home.y + "%" }}
              onClick={() => onSelect(home.id)}
            >
              ${(home.rent / 1000).toFixed(1)}k
              {selected.id === home.id && (
                <span className="marker-caption">Selected · sample home</span>
              )}
            </button>
          ))}
      </div>
      <div className="map-controls glass">
        <span className="mono">Map tools</span>
        <button
          aria-label="Zoom in"
          disabled={zoom >= 1.75}
          onClick={() => setZoom((z) => Math.min(1.75, z + 0.15))}
        >
          ＋<span>Zoom in</span>
        </button>
        <button
          aria-label="Zoom out"
          disabled={zoom <= 1}
          onClick={() => setZoom((z) => Math.max(1, z - 0.15))}
        >
          −<span>Zoom out</span>
        </button>
        <button
          aria-label="Reset map zoom"
          onClick={() => {
            setZoom(1);
            setPan({ x: 0, y: 0 });
          }}
        >
          ↗<span>Recenter</span>
        </button>
      </div>
      <span className="map-disclosure mono">
        Figma map study · schematic, not directions
      </span>
    </section>
  );
}
