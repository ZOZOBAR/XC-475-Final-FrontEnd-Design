import { findBuildings, parseAddress, zipsForStreet, type Building, type BuildingIndex, type ZipFile } from "../../backend/address.mjs";

/**
 * @summary "Paste any Boston address" lookup over the static building index.
 * Syntax: `fetch` of JSON files under `${BASE_URL}buildings/`; `Map` caches each file's promise
 *   so a ZIP is downloaded once per visit; `AbortSignal.timeout` stops a stalled download.
 * Logic: 1) load index.json (street → ZIP list, ~0.3 MB); 2) parse the typed address; 3) load
 *   only the ZIP files that street appears in (about 1 MB each, usually one); 4) return exact
 *   matches, or the other buildings on that street, or street-name suggestions. Nothing is
 *   guessed: a miss is reported as a miss.
 * Connection: data from scripts/build-building-index.mjs (79,812 residential parcels); matching
 *   rules in backend/address.mjs. No screen uses this yet: it is ready for the lookup UI.
 */
const base = import.meta.env.BASE_URL + "buildings/";
let indexPromise: Promise<BuildingIndex> | null = null;
const zipFiles = new Map<string, Promise<ZipFile>>();
async function getJson<T>(file: string): Promise<T> {
  const response = await fetch(base + file, { signal: AbortSignal.timeout(30000) });
  if (!response.ok) throw new Error("Building index file missing: " + file);
  return (await response.json()) as T;
}
export const loadBuildingIndex = (): Promise<BuildingIndex> => (indexPromise ??= getJson<BuildingIndex>("index.json"));
const loadZip = (zip: string): Promise<ZipFile> => {
  let p = zipFiles.get(zip);
  if (!p) zipFiles.set(zip, (p = getJson<ZipFile>(zip + ".json")));
  return p;
};
export type LookupResult =
  | { status: "need_address"; message: string }
  | { status: "street_not_found"; suggestions: string[] }
  | { status: "found"; matches: Building[] }
  | { status: "street_only"; sameStreet: { id: string; address: string; zip: string }[] };
/**
 * @summary Looks up one typed address.
 * Syntax: async; resolves to a tagged union the UI can switch on.
 * Logic: see the file summary; a street spanning several ZIPs loads at most 4 files (the typed
 *   ZIP, when given, narrows it to one).
 * Connection: the result's `Building` objects carry a state on every value; pass one to
 *   buildingAsEvidence() (backend/address.mjs) to run the persona review on it.
 */
export async function lookupAddress(text: string): Promise<LookupResult> {
  const parsed = parseAddress(text);
  if (!parsed) return { status: "need_address", message: "Type a street address, for example 19 Cumberland St." };
  const index = await loadBuildingIndex();
  const { zips, suggestions } = zipsForStreet(index, parsed);
  if (!zips.length) return { status: "street_not_found", suggestions };
  const files = await Promise.all(zips.slice(0, 4).map(loadZip));
  const { matches, sameStreet } = findBuildings(index, files, parsed);
  return matches.length ? { status: "found", matches } : { status: "street_only", sameStreet };
}
