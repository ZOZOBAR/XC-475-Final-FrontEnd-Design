import { existsSync, readFileSync } from "node:fs";
/**
 * @summary Loads every optional dataset file next to the main snapshot.
 * Syntax: `new URL(path, root)` resolves a repo-relative path from this module's location, so the
 *   loader works from any working directory. `existsSync` makes each file optional.
 * Logic: returns an object with only the datasets that exist on disk: listings (MAPC),
 *   destinations (OSM), safmr + zipAreas (HUD), buildings (City STR eligibility), acs (Census),
 *   listingEvidence (per-listing join built offline by scripts/refresh-listing-evidence.mjs),
 *   listingQuality (which listings are shown and why not, scripts/mark-listing-quality.mjs).
 *   A missing file simply leaves its key undefined, and backend/api.mjs then answers that block
 *   with status coming_later instead of failing the whole API.
 * Connection: used by backend/server.mjs on start and reload, by scripts/build-api-worker.mjs to
 *   embed the same files in the Worker bundle, and by the backend tests. Add a new dataset here
 *   once and every runtime picks it up.
 */
const root = new URL("../", import.meta.url);
export const datasetFiles = {
  listings: "src/data/listings-snapshot.json",
  destinations: "backend/data/destinations.json",
  safmr: "backend/data/safmr.json",
  zipAreas: "backend/data/zip-areas.json",
  buildings: "backend/data/buildings.json",
  acs: "backend/data/acs-context.json",
  listingEvidence: "src/data/listings-evidence.json",
  listingQuality: "src/data/listing-quality.json",
};
export function loadDatasets() {
  const loaded = {};
  for (const [key, path] of Object.entries(datasetFiles)) {
    const url = new URL(path, root);
    if (existsSync(url)) loaded[key] = JSON.parse(readFileSync(url, "utf8"));
  }
  return loaded;
}
