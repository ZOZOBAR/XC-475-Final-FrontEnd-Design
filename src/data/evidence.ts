import snapshot from "./evidence-snapshot.json";
import { areaName } from "./pilotAreas";

/** Syntax: JSON import gives TypeScript the snapshot's inferred shape.
 * Logic: public observations are separate from the fictional listing adapter.
 * Connection: charts and report cards all read this one repeatable import. */
export const evidence = snapshot;
export type PublicReport = (typeof evidence.rentSmart.reports)[number];
export const sourceDate = (date: string) =>
  date ? date.slice(0, 10) : "Not provided";
export const countLabel = (count: number) => count.toLocaleString("en-US");
/**
 * @summary Finds an area's row in the historic (Spring 2023) case snapshot.
 * Syntax: `.find` returns the first match or undefined; the ternary maps "Fenway" to the source's
 *   "Fenway / Kenmore" label.
 * Logic: returns undefined for areas the snapshot does not cover; callers fall back to 0 / [].
 * Connection: the Neighborhoods screen (src/evidenceScreens.tsx) charts its `status` counts.
 */
export const historicalArea = (area: string) =>
  evidence.historical.areas.find(
    (row) => row.area === (area === "Fenway" ? "Fenway / Kenmore" : area),
  );

// Syntax: areaName(id) resolves the display name from the shared pilot list.
// Logic: profiles stay lifestyle copy; the list of places lives once in pilotAreas.ts.
// Connection: Brookline is the documented outside-coverage entry; Mission Hill has no
//   lifestyle profile yet, so it is not a tab here (areaProfile() gives a generic fallback).
export const areaProfiles = [
  {
    name: areaName("allston"),
    theme: "allston",
    title: "Shared tables. Late study.",
    vibe: "Social, casual, student energy.",
    routine: "Home → a café study stop → the T → campus.",
    tags: ["Shared living", "Study spots", "Green Line"],
    caution: "Ask about evening noise and what is included in the rent.",
  },
  {
    name: areaName("brookline"),
    theme: "brookline",
    title: "Coffee mornings. Room to exhale.",
    vibe: "Calm, warm, café-oriented.",
    routine: "Home → morning coffee → the T → class.",
    tags: ["Calmer evenings", "Coffee stops", "Commute balance"],
    caution:
      "Brookline is outside Boston. This Boston snapshot does not cover it; missing records do not mean no problems.",
  },
  {
    name: areaName("fenway"),
    theme: "fenway",
    title: "Campus days. City breaks.",
    vibe: "Active, connected, a little more colorful.",
    routine: "Home → a park break → study → the T.",
    tags: ["Campus rhythm", "Green-space breaks", "City access"],
    caution: "Street noise and your actual route still need checking.",
  },
  {
    name: areaName("brighton"),
    theme: "brighton",
    title: "A slower start. A longer walk.",
    vibe: "Neighborhood routines and everyday comfort.",
    routine: "Home → errands → the T → campus.",
    tags: ["Daily routines", "Shared homes", "Commute planning"],
    caution: "Compare your real door-to-campus time, not just distance.",
  },
];
/**
 * @summary Lifestyle profile (theme, copy, tags, caution) for an area, with a generic fallback.
 * Syntax: `.find(...) ?? { ... }` returns the matching entry or a neutral default object.
 * Logic: unknown areas get honest "not researched here" copy instead of invented traits.
 * Connection: App.tsx (theme), screens.tsx, evidenceScreens.tsx, NeighborhoodForYou,
 *   AreaPersonality and CityMap.
 */
export const areaProfile = (area: string) =>
  areaProfiles.find((profile) => profile.name === area) ?? {
    name: area,
    theme: "allston",
    title: "Get to know " + area + ".",
    vibe: "Build your own picture, one visit and source at a time.",
    routine: "Your home → your everyday stops → your destination.",
    tags: ["Your routine", "Local questions", "Check the sources"],
    caution:
      "An area-specific lifestyle profile has not been researched here. Keep local conditions and housing availability unknown until checked.",
  };

// Syntax: filter/map create chart-ready values without changing the snapshot.
// Logic: no city-quality score, population adjustment or combined-feed total.
// Connection: the same functions power the area and landlord evidence pages.
export const rentSmartMix = (area: string) =>
  evidence.rentSmart.counts
    .filter((row) => row.area === area)
    .map((row) => ({ label: row.label, value: row.value }));
/**
 * @summary Top five 311 request topics for an area, largest first, as chart rows.
 * Syntax: filter → sort descending → `slice(0, 5)` → map to `{ label, value }`.
 * Logic: raw counts only; no population adjustment and no merge with other feeds.
 * Connection: the "311 topics" EvidenceChart on the Neighborhoods screen (src/evidenceScreens.tsx).
 */
export const requestMix = (area: string) =>
  evidence.requests311.counts
    .filter((row) => row.area === area)
    .sort((a, b) => b.value - a.value)
    .slice(0, 5)
    .map((row) => ({ label: row.label, value: row.value }));
