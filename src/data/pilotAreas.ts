/**
 * @summary One list of the neighborhoods the app talks about, with their coverage.
 * Syntax: `as const`-free plain objects so the array can be mapped in JSX; `coverage` is a small
 *   string union that TypeScript checks at compile time.
 * Logic: the four pilot planning areas have imported RentSmart/MBTA/MAPC evidence. Brookline is
 *   kept as an explicit "outside Boston coverage" entry: it is a real place people compare, and the
 *   API answers data_unavailable for it (unknown is not zero). Ids match the planning-boundary slugs
 *   the backend uses.
 * Connection: NeighborhoodBackend's compare list and the area profiles in src/data/evidence.ts read
 *   names from here; GeographyMap uses the ids to decide whether to request `neighborhood=`. The
 *   landlord lab keeps its own `lab.areas`, which is derived from its snapshot (it includes
 *   Dorchester and lacks Fenway) and is documented as such in changes/.
 */
export type PilotArea = {
  id: string;
  name: string;
  coverage: "pilot" | "outside-boston";
};
export const pilotAreas: PilotArea[] = [
  { id: "allston", name: "Allston", coverage: "pilot" },
  { id: "brighton", name: "Brighton", coverage: "pilot" },
  { id: "fenway", name: "Fenway", coverage: "pilot" },
  { id: "mission-hill", name: "Mission Hill", coverage: "pilot" },
];
export const outsideCoverage: PilotArea = {
  id: "brookline",
  name: "Brookline",
  coverage: "outside-boston",
};
export const areaName = (id: string) =>
  [...pilotAreas, outsideCoverage].find((a) => a.id === id)?.name ?? id;
export const isPilotId = (id: string) => pilotAreas.some((a) => a.id === id);
