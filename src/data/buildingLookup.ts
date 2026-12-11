import { findBuildings, findOtherParcels, parseAddress, zipsForStreet, type Building, type BuildingIndex, type OtherParcel, type OtherParcelFile, type ZipFile } from "../../backend/address.mjs";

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
// Exported for src/map/areaData.ts (brief 16), which loads an area's parcels by ZIP for the roof card.
export const loadZip = (zip: string): Promise<ZipFile> => {
  let p = zipFiles.get(zip);
  if (!p) zipFiles.set(zip, (p = getJson<ZipFile>(zip + ".json")));
  return p;
};
/* Syntax: one cached Promise for the non-residential address file (about 1 MB).
   Logic: it is fetched only when the residential index has no building at the typed address.
   Connection: public/buildings/other.json from scripts/build-other-parcels.mjs. */
let otherPromise: Promise<OtherParcelFile> | null = null;
const loadOther = (): Promise<OtherParcelFile> => (otherPromise ??= getJson<OtherParcelFile>("other.json"));

export type { Building, OtherParcel };
export type LookupResult =
  | { status: "need_address"; message: string }
  | { status: "street_not_found"; suggestions: string[] }
  | { status: "found"; matches: Building[] }
  | { status: "other"; matches: OtherParcel[] }
  | { status: "street_only"; sameStreet: { id: string; address: string; zip: string }[] };
/**
 * @summary Looks a typed Boston address up in the building index.
 * Syntax: async; returns a tagged union so the screen can switch on `status`.
 * Logic: 1) parse the text; 2) find the ZIP files that hold that street and look for a
 *   residential building at that number ("found"); 3) if there is none, look in the
 *   non-residential file ("other": a college, dorm, shop or office, shown with its land use and
 *   owner only); 4) otherwise return other addresses on the same street ("street_only") or
 *   close street names ("street_not_found"). Nothing is guessed: a number that is not on record
 *   never borrows a neighbour's building.
 * Connection: backend/address.mjs; called by src/components/BuildingCheck.tsx on the Landlords
 *   page.
 */
export async function lookupAddress(text: string): Promise<LookupResult> {
  const parsed = parseAddress(text);
  if (!parsed) return { status: "need_address", message: "Type a street address, for example 19 Cumberland St." };
  if (parsed.number === null) return { status: "need_address", message: "Add the house number, for example 19 Cumberland St." };
  const index = await loadBuildingIndex();
  const { zips, suggestions, street } = zipsForStreet(index, parsed);
  // Logic: search with the index's own spelling of the street; a long street can span many ZIP
  // codes, so up to eight files are read (a typed ZIP narrows it to one).
  const files = await Promise.all(zips.slice(0, 8).map(loadZip));
  const found = files.length ? findBuildings(index, files, { ...parsed, street }) : null;
  const matches: Building[] = found?.matches ?? [];
  const sameStreet: { id: string; address: string; zip: string }[] = found?.sameStreet ?? [];
  if (matches.length) return { status: "found", matches };
  const otherFile = await loadOther().catch(() => null);
  const other = findOtherParcels(otherFile, parsed);
  if (other.length) return { status: "other", matches: other };
  /* Syntax: column positions are read from the file's own `columns` list.
     Logic: a street that only has non-residential buildings (a campus street) is still a real
     street, so its addresses are offered instead of "street not found".
     Connection: public/buildings/other.json; the "street_only" list in BuildingCheck.tsx. */
  if (otherFile) {
    const c = (name: string) => otherFile.columns.indexOf(name);
    for (const row of otherFile.rows)
      if (row[c("street")] === parsed.street && sameStreet.length < 50)
        sameStreet.push({ id: String(row[c("id")]), address: String(row[c("address")]), zip: String(row[c("zip")] ?? "") });
  }
  return sameStreet.length ? { status: "street_only", sameStreet } : { status: "street_not_found", suggestions };
}
