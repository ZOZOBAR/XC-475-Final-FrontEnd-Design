/**
 * @summary Open and closed City building-code violations for one building, loaded on demand.
 * Syntax: one cached Promise fetches a static JSON file; `isdFor(id)` reads it synchronously
 *   afterwards and returns undefined before it has loaded.
 * Logic: the file lists, per building id (the City parcel id), how many Inspectional Services
 *   violation records are open and closed, their first and latest dates and up to five open
 *   items. A building absent from a loaded file has none on record. A failed download leaves
 *   the row out instead of guessing.
 * Connection: public/buildings/violations.json from scripts/import-isd-violations.mjs; used by
 *   src/components/ListingEvidence.tsx with the listing's matched parcel id.
 */
export type IsdViolations = {
  open: number;
  closed: number;
  firstDate: string | null;
  latestDate: string | null;
  openItems: [string | null, string, string][];
};
type IsdFile = {
  window: { from: string; to: string };
  byBuilding: Record<string, [number, number, string | null, string | null]>;
  openItems: Record<string, [string | null, string, string][]>;
};
let file: IsdFile | null = null;
let pending: Promise<void> | null = null;
export function loadIsdViolations(): Promise<void> {
  pending ??= fetch(import.meta.env.BASE_URL + "buildings/violations.json", { signal: AbortSignal.timeout(30000) })
    .then((r) => {
      if (!r.ok) throw new Error("Violations file missing");
      return r.json() as Promise<IsdFile>;
    })
    .then((doc) => {
      file = doc;
    })
    .catch((error: unknown) => {
      pending = null;
      throw error;
    });
  return pending;
}
/** Syntax: returns undefined until loaded, then a record (zeros when the building has none).
 * Logic/Connection: see the summary above. */
export function isdFor(buildingId: string): IsdViolations | undefined {
  if (!file) return undefined;
  const row = file.byBuilding[buildingId];
  return row
    ? { open: row[0], closed: row[1], firstDate: row[2], latestDate: row[3], openItems: file.openItems[buildingId] ?? [] }
    : { open: 0, closed: 0, firstDate: null, latestDate: null, openItems: [] };
}
export const isdWindow = () => file?.window ?? null;
