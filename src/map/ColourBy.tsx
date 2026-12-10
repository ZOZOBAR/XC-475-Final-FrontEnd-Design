import { useEffect, useMemo, useState, type RefObject } from "react";
import type { Map as MapLibreMap } from "maplibre-gl";
import { money } from "../data/demo";
import { evidenceMeta } from "../data/listingEvidence";
import type { BlockPaint } from "./blockPaint";
import { colourFor, colourScale, colourValue, noDataColour, type AreaIndex } from "./buildings";
import type { AreaConfig, ColourMode } from "./nextConfig";

/**
 * @summary Feature B. Colours every building in the area by one number from the site's data,
 *   with a legend that says what the colour means, where the number comes from and its date.
 * Syntax: `map.setFeatureState({ source, id }, { tint })` gives one building a colour without
 *   rebuilding the map's data (the footprint source uses `promoteId`); blockPaint.ts reads
 *   `tint` in the colour expression. The mode is ordinary React state; nothing runs per frame.
 * Logic: three modes from nextConfig.colourModes. Five colours on one light-to-dark ramp per
 *   mode, cut at the data's own fifths so every colour is used. A building with no number is
 *   drawn in a neutral grey that is in the legend as "No data": never a guessed colour. The
 *   legend counts how many buildings have a number. Choosing "Off" or leaving the area removes
 *   every tint and brings the night windows back.
 * Connection: buildings.ts (values, breaks, ramps); blockPaint.ts (`tint`, setTinting);
 *   rendered by MapNext.tsx in the tools column; switch `features.colourBy`.
 */
const period = () => {
  const d = new Date(evidenceMeta.sources.listings.period + "-15T12:00:00Z");
  return Number.isNaN(d.getTime()) ? evidenceMeta.sources.listings.period : d.toLocaleDateString("en-US", { month: "short", year: "numeric", timeZone: "UTC" });
};
const MODES: Record<ColourMode, { label: string; what: string; source: () => string; format: (n: number) => string }> = {
  rent: {
    label: "Asking rent",
    what: "Middle asking rent of the homes listed in each building",
    source: () => "MAPC rental listings, " + period() + ". An ad may no longer be available.",
    format: (n) => money(Math.round(n)),
  },
  violations: {
    label: "City reports",
    what: "City violations and complaints on record for each building",
    source: () => "Boston RentSmart, since December 2021. A report is not an open repair.",
    format: (n) => String(Math.round(n)),
  },
  year: {
    label: "Year built",
    what: "Year built from the City tax record",
    source: () => "City of Boston property assessment. Condominium placeholder years are left out.",
    format: (n) => String(Math.round(n)),
  },
};

export function ColourBy({ map, index, area, paint, modes }: { map: MapLibreMap; index: AreaIndex; area: AreaConfig; paint: RefObject<BlockPaint | null>; modes: ColourMode[] }) {
  const [mode, setMode] = useState<ColourMode | null>(null);
  const scale = useMemo(() => (mode ? colourScale(index, mode) : null), [index, mode]);

  /* Syntax: effect with cleanup. Logic: paint every building of the area when a mode is chosen;
     the cleanup (mode change, Off, leaving the area) clears every tint again. */
  useEffect(() => {
    if (!mode || !scale) return;
    const ids = [...index.buildings.keys()];
    const set = (tint: string | null) => {
      for (const id of ids) {
        try {
          map.setFeatureState({ source: "footprints", id }, { tint: tint === null ? null : colourFor(scale, colourValue(index.buildings.get(id)!, mode)) });
        } catch {
          return; // the source is gone (the map is closing)
        }
      }
    };
    set("on");
    paint.current?.setTinting(true);
    const painter = paint.current;
    return () => {
      set(null);
      painter?.setTinting(false);
    };
  }, [map, index, mode, scale, paint]);

  const info = mode ? MODES[mode] : null;
  // One legend row per colour actually in use: "up to a", "a to b", ..., "over z".
  const rows = scale && info
    ? [...scale.breaks, null].map((cut, i) => {
        const low = i === 0 ? null : scale.breaks[i - 1];
        // Values are whole numbers, so a bin starts one above the cut below it ("2 to 4", not "1 to 4").
        const from = low === null ? null : low + 1;
        const label =
          cut === null
            ? from === null ? "All buildings" : "Over " + info.format(low!)
            : from === null ? "Up to " + info.format(cut)
            : from >= cut ? info.format(cut)
            : info.format(from) + " to " + info.format(cut);
        return { label, colour: colourFor(scale, cut === null ? (low ?? 0) + 1 : cut) };
      })
    : [];
  return (
    <div className="nx-colour">
      <div className="nx-seg" role="group" aria-label={"Colour " + area.name + " buildings by"}>
        <span className="nx-seg-label">Colour by</span>
        <button type="button" aria-pressed={mode === null} onClick={() => setMode(null)}>
          Off
        </button>
        {modes.map((m) => (
          <button key={m} type="button" aria-pressed={mode === m} onClick={() => setMode(m)}>
            {MODES[m].label}
          </button>
        ))}
      </div>
      {info && scale && (
        <div className="nx-legend" role="region" aria-label={info.label + " legend"}>
          <strong>{info.what}</strong>
          <ul>
            {rows.map((row) => (
              <li key={row.label}>
                <i style={{ background: row.colour }} />
                {row.label}
              </li>
            ))}
            <li>
              <i style={{ background: noDataColour }} />
              No data
            </li>
          </ul>
          <p>
            {scale.withData.toLocaleString("en-US")} of {scale.total.toLocaleString("en-US")} {area.name} buildings have a number.
          </p>
          <p>{info.source()}</p>
        </div>
      )}
    </div>
  );
}
