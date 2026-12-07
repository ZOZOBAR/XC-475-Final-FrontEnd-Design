import type { DataStatus } from "./api";
import type { EvidenceFlag, ListingEvidence, Rating } from "./listingEvidence";

/**
 * @summary Plain-text wording for per-listing evidence, shared by the old and the v4 screens.
 * Syntax: small pure functions and lookup objects; no React, so any page or test can import them.
 * Logic: one place decides how a fair-rent gap, a 1–10 score, a flag or a RentSmart report type is
 *   worded, so the v4 pages (src/pages) and the earlier evidence section
 *   (src/components/ListingEvidence.tsx) cannot drift apart. Nothing here computes a number: every
 *   value comes from scripts/refresh-listing-evidence.mjs.
 * Connection: moved out of ListingEvidence.tsx (brief 11) and imported back there; used by
 *   HomeCard, PropertyPage and ComparePage.
 */
export const fairRentText = (d: number) =>
  d === 0 ? "At HUD fair rent" : Math.abs(d) + "% " + (d < 0 ? "below" : "above") + " HUD fair rent";
export const rentVsFair = (d: number) =>
  d === 0 ? "at that level" : Math.abs(d) + "% " + (d < 0 ? "below" : "above");
export const flagTitle: Record<string, string> = {
  high_violation_rate: "Violation records above 9 in 10 similar buildings",
  problem_property: "City problem-property flag",
};
export const flagLabel = (f: EvidenceFlag) => flagTitle[f.type] ?? f.type.replaceAll("_", " ");
export const bedLabel = (beds: number) => (beds === 0 ? "studio" : beds + "BR");
/** "0BR" in a basis sentence written by the data build reads as "studio". */
export const plainBasis = (basis: string | undefined) => (basis ?? "").replace(/\b0BR\b/g, "studio");
/** Friendly names for RentSmart's six report types (keys from scripts/build-building-index.mjs). */
export const reportLabel: Record<string, string> = {
  housingViolations: "housing violations",
  buildingViolations: "building violations",
  enforcementViolations: "enforcement tickets (mostly trash)",
  housingComplaints: "housing complaints",
  sanitationRequests: "sanitation requests",
  civicMaintenanceRequests: "civic maintenance requests",
};
export const scoreText = (r: Rating | undefined) => (!r || r.score === null ? null : r.score + "/10");

/**
 * @summary The matched building's address for a listing, or null when the match is not verified.
 * Syntax: optional chaining; a strict `=== "verified"` test.
 * Logic: a match is "verified" only when the data says so (MAPC parcel id, map point and ZIP
 *   agree). An approximate or missing match never yields an address, so no page can print one.
 * Connection: HomeCard building line, PropertyPage status row, ComparePage "Building" row.
 */
export const matchedAddress = (ev: ListingEvidence | undefined): string | null =>
  ev?.parcel.match === "verified" ? (ev.nearestParcel.address?.value ?? null) : null;

/**
 * @summary The one of the five shared status phrases for a missing evidence value, as text.
 * Syntax: a lookup keyed by DataStatus, with "not_enough_data" folded into "Data unavailable".
 * Logic: table cells (Compare) need a string, not a component; the words are exactly those
 *   StatusLabel prints, so the interface still has only five empty-state phrases.
 * Connection: src/components/StatusLabel.tsx (same phrases); ComparePage rows.
 */
const phrase: Record<DataStatus, string> = {
  records_found: "Data unavailable", // a found row whose value is still null
  no_records_found: "No records found",
  data_unavailable: "Data unavailable",
  not_verified: "Not verified",
  coming_later: "Coming later",
};
export const statusPhraseFor = (state: string | undefined): string =>
  state === "not_enough_data" || !state ? "Data unavailable" : (phrase[state as DataStatus] ?? "Data unavailable");
