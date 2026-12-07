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
/**
 * @summary The five neighborhoods the interface offers, and nothing else (brief 11, decision 1).
 * Syntax: a plain array of `{ id, name, color }`; the helpers below derive names and a membership
 *   test from it, so no other file keeps its own list of "the five".
 * Logic: Allston, Brighton, Fenway, Back Bay and Mission Hill are the areas with enough reviewed
 *   listings and building records to show. Every tab, area picker, service question and the
 *   Explore list reads this array. `pilotAreas` above is a different, older fact and is kept: the
 *   four areas whose area-level RentSmart records and building footprints are in the backend
 *   snapshot. Back Bay is offered in the interface but is not in that snapshot yet, so its area
 *   records answer "Data unavailable". Brookline and the other Boston areas stay in the data files
 *   and the API; they are only left out of what the interface offers. `color` is Siyu's one colour
 *   per area (Back Bay reuses the brown she chose for Brookline; flagged for her review).
 * Connection: src/data/demo.ts (demoAreas, getInterfaceHomes), src/App.tsx (area guard),
 *   src/HomeStory.tsx (question 1), src/pages/NeighborhoodsPage.tsx (tabs and colours),
 *   src/pages/LandlordsPage.tsx (area picker). Add an area here and follow
 *   docs/frontend-ui-contract.md section 2.4.
 */
export const interfaceAreas: { id: string; name: string; color: string }[] = [
  { id: "allston", name: "Allston", color: "#3F5FA0" },
  { id: "brighton", name: "Brighton", color: "#2F6D7D" },
  { id: "fenway", name: "Fenway", color: "#1F6B45" },
  { id: "back-bay", name: "Back Bay", color: "#6B4D3E" },
  { id: "mission-hill", name: "Mission Hill", color: "#8A4B6E" },
];
export const interfaceAreaNames = interfaceAreas.map((a) => a.name);
export const isInterfaceArea = (name: string) => interfaceAreaNames.includes(name);
/**
 * @summary Turns any stored or typed area into one the interface offers.
 * Syntax: a ternary; "All areas" is the picker's own "no preference" value.
 * Logic: an old saved answer or link that names Brookline (or any area outside the five) becomes
 *   "All areas" instead of opening an empty page for a place we no longer offer.
 * Connection: App.tsx wraps every preference update with it.
 */
export const offeredArea = (name: string) =>
  name === "All areas" || isInterfaceArea(name) ? name : "All areas";
/**
 * @summary Display name for an area id ("mission-hill" → "Mission Hill"), Brookline included.
 * Syntax: `?.name ?? id` returns the id itself when no entry matches, instead of undefined.
 * Logic: searches pilotAreas plus outsideCoverage, so names are defined in one place.
 * Connection: src/data/evidence.ts builds the areaProfiles names with it.
 */
export const areaName = (id: string) =>
  [...pilotAreas, outsideCoverage].find((a) => a.id === id)?.name ?? id;
/**
 * @summary True for the four pilot planning-area ids (not Brookline, not "all-areas").
 * Syntax: `.some` returns true on the first matching id.
 * Logic: only pilot areas have a Boston polygon and imported evidence to filter by.
 * Connection: GeographyMap.tsx uses it to request `/api/map?neighborhood=<id>` vs a bbox.
 */
export const isPilotId = (id: string) => pilotAreas.some((a) => a.id === id);
