import file from "./listings-evidence.json" with { type: "json" };
import type { DataStatus } from "./api";

/**
 * @summary Types and lookup for the per-listing evidence file (src/data/listings-evidence.json).
 * Syntax: `type` aliases describe the JSON shape; `EvidenceState` widens the API's DataStatus with
 *   "not_enough_data", which the rating code uses when there are too few comparables.
 * Logic: every value travels with its `state`. A null value is never shown as 0; the UI renders
 *   the state instead. A nearby parcel is approximate, never this listing's verified building.
 * Connection: built by scripts/refresh-listing-evidence.mjs; attached to homes in demo.ts
 *   (attachEvidence) and rendered by src/components/ListingEvidence.tsx. backend/api.mjs reads the
 *   same file for /api/listings/:id priceAssessment and nearbyParcel.
 */
export type EvidenceState = DataStatus | "not_enough_data";
export type Valued<T> = {
  value: T | null;
  state: EvidenceState;
  note?: string;
  source?: string;
};
export type Rating = {
  score: number | null;
  state: EvidenceState;
  basis?: string;
  note?: string;
  have?: number;
  need?: number;
};
export type NearbyPlace = {
  name?: string | null;
  kind?: string;
  distM?: number;
  walkMin?: number | null;
  state: EvidenceState;
  note?: string;
};
export type EvidenceFlag = {
  type: string;
  severity: string;
  evidence: string;
  source: string;
  note: string;
};
export type ListingEvidence = {
  listingId: string;
  neighborhood: string;
  observedDate: string;
  parcel: { parcelId: string | null; match: string; distanceM: number | null };
  nearestParcel: {
    verified: false;
    matchConfidence: string;
    distanceM?: number;
    state?: EvidenceState;
    unitsInBuilding?: Valued<number>;
    ownerOccupied?: Valued<boolean>;
    problemProperty?: Valued<boolean>;
    strOpenViolations?: {
      value: number;
      last6Months: number;
      state: EvidenceState;
    };
    ownerOfRecord?: Valued<string>;
    landUse?: Valued<string>;
    yearBuilt?: Valued<number>;
  };
  records: {
    rentsmart: {
      total: number;
      byType?: Record<string, number>;
      latestDate?: string;
      earliestDate?: string;
      state: EvidenceState;
      note?: string;
    };
  };
  fairRent: {
    zip: string | null;
    hudSafmr: number | null;
    deltaPct: number | null;
    state: EvidenceState;
  };
  nearby: {
    tStop: NearbyPlace;
    cafe: NearbyPlace;
    grocery: NearbyPlace;
    park: NearbyPlace;
    amenitiesWithin800m: number;
  };
  ratings: {
    price: Rating;
    priceAreaBenchmark: Rating;
    maintenance: Rating;
    commute: Rating;
    quiet: Rating;
    dailyLife: Rating;
  };
  flags: EvidenceFlag[];
};
type EvidenceFile = {
  capturedAt: string;
  sources: {
    listings: { period: string };
    parcelsAndReports: { capturedAt: string };
    buildings: { observedAt: string };
    safmr: { kind: string };
  };
  byNeighborhood: Record<string, ListingEvidence[]>;
};

/**
 * @summary The loaded file plus an id → evidence index.
 * Syntax: `as unknown as EvidenceFile` tells TypeScript the JSON matches the type above (the JSON
 *   import infers plain strings where the type has unions); `Object.values(...).flat()` joins the
 *   per-neighborhood arrays into one list for the Map.
 * Logic: one lookup by listing id, built once at module load (70 rows).
 * Connection: evidenceFor() below; the backend tests check the same file's shape.
 */
export const evidenceFile = file as unknown as EvidenceFile;
const byId = new Map(
  Object.values(evidenceFile.byNeighborhood)
    .flat()
    .map((o) => [o.listingId, o]),
);
export const evidenceFor = (id: string): ListingEvidence | undefined =>
  byId.get(id);

/**
 * @summary Turns an evidence state into what StatusLabel can show.
 * Syntax: returns a `{ status, note }` pair; `DataStatus` is the API's five-value enum.
 * Logic: StatusLabel only knows the four Design System phrases. "not_enough_data" is a data gap,
 *   so it shows as "Data unavailable" with the comparable count spelled out in the note.
 * Connection: every StatusLabel in src/components/ListingEvidence.tsx goes through this.
 */
export function statusOf(
  state: EvidenceState,
  detail?: { have?: number; need?: number },
): { status: DataStatus; note: string | null } {
  if (state === "not_enough_data")
    return {
      status: "data_unavailable",
      note:
        detail?.have !== undefined
          ? `too few comparables (${detail.have}${detail.need ? " of " + detail.need : ""})`
          : "too few comparables",
    };
  return { status: state, note: null };
}
