import { lab, scopedRows, type Scope } from "./landlordLab";
/** Syntax: a pure function returns an explicit source scope and totals.
 * Logic: unsupported coverage returns null, never a false zero.
 * Connection: all renter screens share this adapter. */
export function neighborhoodEvidence(area: string, year = 2026) {
  if (!lab.areas.includes(area)) return null;
  const scope: Scope = { area, year, type: "All types", month: "" };
  return {
    scope,
    total: scopedRows(scope).reduce((sum, row) => sum + row.count, 0),
    captured: lab.capturedAt.slice(0, 10),
    latest: lab.rentSmart.latest.slice(0, 10),
  };
}
