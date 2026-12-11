import { useEffect, useId, useMemo, useState, type RefObject } from "react";
import { onAction } from "./actions";
import type { Map as MapLibreMap } from "maplibre-gl";
import type { BlockPaint } from "./blockPaint";
import type { AreaIndex } from "./buildings";
import { MODES, noDataColour, paintFor, type Paint } from "./colourModes";
import type { AreaConfig, ColourMode } from "./nextConfig";

/**
 * @summary B. "Colour by": paints every building of the area by one measure, with a legend.
 * Syntax: a labeled native `<select>` with `<optgroup>` headings: one compact control that
 *   holds fourteen modes in four groups, works with a keyboard and a screen reader as it is,
 *   and fits a 385 px map. `map.setFeatureState(..., { tint })` gives each footprint its colour;
 *   blockPaint.ts reads it as the wall colour. `onPaint` hands the same colours to the three.js
 *   buildings.
 * Logic: Off by default. Choosing a mode colours the buildings that have a number or a word
 *   for it; the rest turn the neutral "No data" colour and the legend counts them. The legend
 *   says what is measured, each colour's range and how many buildings carry it, the source and
 *   its date. Changing the mode, choosing Off or leaving the area clears every tint.
 * Connection: MapNext.tsx renders this in the tools column; modes are defined in
 *   colourModes.ts and switched on in nextConfig.colourModes.
 */
const GROUPS = ["Rent", "City records", "The building", "Getting around"] as const;

export function ColourBy({ map, index, area, paint, modes, onPaint }: { map: MapLibreMap; index: AreaIndex; area: AreaConfig; paint: RefObject<BlockPaint | null>; modes: ColourMode[]; onPaint?: (paint: Paint | null) => void }) {
  const [mode, setMode] = useState<ColourMode | null>(null);
  const picture = useMemo(() => (mode ? paintFor(index, mode) : null), [index, mode]);
  const id = useId();

  /* Syntax: effect with cleanup. Logic: paint every building of the area when a mode is chosen;
     the cleanup (mode change, Off, leaving the area) clears every tint again. */
  useEffect(() => {
    if (!picture) return;
    const ids = [...index.buildings.keys()];
    const set = (on: boolean) => {
      for (const footprint of ids) {
        try {
          map.setFeatureState({ source: "footprints", id: footprint }, { tint: on ? (picture.colours.get(footprint) ?? noDataColour) : null });
        } catch {
          return; // the source is gone (the map is closing)
        }
      }
    };
    set(true);
    paint.current?.setTinting(true);
    onPaint?.(picture);
    const painter = paint.current;
    return () => {
      set(false);
      painter?.setTinting(false);
      onPaint?.(null);
    };
  }, [map, index, picture, paint, onPaint]);

  /* Syntax: a handler on the action bus. Logic: the controller's shoulder buttons step through
     Off and every mode, wrapping round. Connection: actions.ts, gamepadConfig.ts ("colour"). */
  useEffect(
    () =>
      onAction("colour", (by) => {
        const list: (ColourMode | null)[] = [null, ...modes];
        setMode((now) => list[(list.indexOf(now) + (Number(by) || 1) + list.length) % list.length]);
        return true;
      }),
    [modes],
  );

  const info = mode ? MODES[mode] : null;
  return (
    <div className="nx-colour">
      <div className="nx-pick">
        <label htmlFor={id}>Colour by</label>
        <select id={id} value={mode ?? ""} onChange={(e) => setMode((e.target.value || null) as ColourMode | null)} data-on={mode !== null}>
          <option value="">Off</option>
          {GROUPS.map((group) => (
            <optgroup key={group} label={group}>
              {modes
                .filter((m) => MODES[m].group === group)
                .map((m) => (
                  <option key={m} value={m}>
                    {MODES[m].label}
                  </option>
                ))}
            </optgroup>
          ))}
        </select>
        {mode && (
          <button type="button" className="nx-pick-off" onClick={() => setMode(null)}>
            Clear
          </button>
        )}
      </div>
      {info && picture && (
        <div className="nx-legend" role="region" aria-label={info.label + " legend"}>
          <strong>{info.what}</strong>
          <ul>
            {picture.rows.map((row) => (
              <li key={row.label}>
                <i style={{ background: row.colour }} />
                <span>{row.label}</span>
                <b>{row.count.toLocaleString("en-US")}</b>
              </li>
            ))}
            <li>
              <i style={{ background: noDataColour }} />
              <span>No data</span>
              <b>{(picture.total - picture.withData).toLocaleString("en-US")}</b>
            </li>
          </ul>
          <p>
            Counts are {area.name} buildings: {picture.withData.toLocaleString("en-US")} of {picture.total.toLocaleString("en-US")} have data.
          </p>
          <p>{info.source()}</p>
        </div>
      )}
    </div>
  );
}
