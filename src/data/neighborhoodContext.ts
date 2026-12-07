import { useEffect, useState } from "react";
import { areaId } from "./api";
import { isRecord } from "./safe";

/**
 * @summary On-demand loader for Dhruv's neighborhood safety panel (police-report counts and rank).
 * Syntax: TypeScript types for the part of public/evidence/neighborhoods.json this page reads; one
 *   cached `fetch` promise; a React hook that returns `undefined` while loading, `null` when the
 *   file could not be read, or the area's safety block.
 * Logic: the file (about 44 kB) holds, per planning area, counts of police-reported incidents by
 *   group for 2025-12-01 to 2026-11-30, the rate per 1,000 residents, the ratio to the Boston
 *   median and a provisional 1–10 rank between neighborhoods. Nothing is computed here: the
 *   numbers are shown as built by scripts/import-context-layers.mjs. A failed download is not
 *   cached, so a later visit retries; the card then says "Data unavailable".
 * Connection: SafetyCard in src/pages/NeighborhoodsPage.tsx. The caveats shown with it come from
 *   src/data/evidence-meta.json (evidenceMeta.sources.safety.caveats). See docs/data-review.md,
 *   "Flag for the team and Professor Villegas: the safety score".
 */
export type AreaSafety = {
  name: string;
  population: number | null;
  counts?: { violent: number; property: number; otherReports: number; shootingReports?: number; total: number };
  per1000?: { violent: number | null; property: number | null; violentPlusProperty: number | null };
  state: string;
  score?: { score: number | null; state: string; provisional?: boolean; basis?: string };
  vsCityMedian?: number | null;
};
type ContextFile = {
  safety: { source: string; window: string; cityMedianPer1000?: Record<string, number> };
  areas: Record<string, { safety?: AreaSafety }>;
};
let pending: Promise<ContextFile> | null = null;
const load = (): Promise<ContextFile> =>
  (pending ??= fetch(import.meta.env.BASE_URL + "evidence/neighborhoods.json", { signal: AbortSignal.timeout(30000) })
    .then((r) => {
      if (!r.ok) throw new Error("Neighborhood context file missing");
      return r.json() as Promise<unknown>;
    })
    .then((doc) => {
      if (!isRecord(doc) || !isRecord(doc.areas) || !isRecord(doc.safety)) throw new Error("Neighborhood context has the wrong shape");
      return doc as unknown as ContextFile;
    })
    .catch((error: unknown) => {
      pending = null;
      throw error;
    }));

/* Syntax: one object per area panel. Logic (Dec 7): `cityMedian` is the Boston median of violent +
   property reports per 1,000 residents, read from the file, so the card can draw "this area vs a
   typical Boston neighborhood". Connection: SafetyCard in src/pages/NeighborhoodsPage.tsx. */
export type SafetyPanel = { area: AreaSafety | null; window: string; source: string; cityMedian: number | null };
export function useAreaSafety(area: string): SafetyPanel | null | undefined {
  const [found, setFound] = useState<{ area: string; panel: SafetyPanel | null } | undefined>(undefined);
  useEffect(() => {
    let active = true;
    load()
      .then((doc) => {
        if (active)
          setFound({ area, panel: { area: doc.areas[areaId(area)]?.safety ?? null, window: doc.safety.window, source: doc.safety.source, cityMedian: doc.safety.cityMedianPer1000?.violentPlusProperty ?? null } });
      })
      .catch(() => {
        if (active) setFound({ area, panel: null });
      });
    return () => {
      active = false;
    };
  }, [area]);
  return found && found.area === area ? found.panel : undefined;
}
