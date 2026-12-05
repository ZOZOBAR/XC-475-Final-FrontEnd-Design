import meta from "./evidence-meta.json" with { type: "json" };
import type { DataStatus } from "./api";

/**
 * @summary Types and on-demand loading for the per-listing evidence.
 * Syntax: `type` aliases describe the JSON shape; `EvidenceState` widens the API's DataStatus with
 *   "not_enough_data"; `import()` and `fetch` load data only when it is needed.
 * Logic: the evidence is no longer bundled into the app (it is ~16 MB for 2,492 listings). Three
 *   tiers instead: 1) `evidenceMeta`, a few kB of dates/sources/counts, imported directly;
 *   2) card evidence (the slim file, one lazy chunk) loaded after first paint for chips and
 *   scores; 3) full evidence for ONE neighbourhood (`public/evidence/<area>.json`) fetched when
 *   a listing is opened: building detail, recent reports, walk and bike times to 7 destinations,
 *   park, quiet and safety context. Every value travels with its `state`; null is never shown
 *   as 0. A match is "verified" only when MAPC's parcel id and the map point agree.
 * Connection: files are written by scripts/refresh-listing-evidence.mjs. demo.ts attachEvidence()
 *   reads evidenceFor(); App.tsx calls loadCardEvidence(); ListingEvidence.tsx calls
 *   loadAreaEvidence(). backend/api.mjs reads the same slim file for /api/listings/:id.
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
  medianRent?: number;
  provisional?: boolean;
  scope?: string;
};
export type NearbyPlace = {
  name?: string | null;
  kind?: string;
  distM?: number;
  walkMin?: number | null;
  acres?: number;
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
export type CommuteLeg = { distM: number; min: number };
export type ListingEvidence = {
  listingId: string;
  neighborhood: string;
  observedDate: string;
  parcel: {
    parcelId: string | null;
    match: "verified" | "approximate" | "none";
    basis?: string;
    distanceM: number | null;
  };
  nearestParcel: {
    verified: boolean;
    matchConfidence: string;
    distanceM?: number;
    state?: EvidenceState;
    note?: string;
    address?: Valued<string>;
    buildingType?: Valued<string>;
    unitsInBuilding?: Valued<number>;
    ownerOccupied?: Valued<boolean>;
    problemProperty?: Valued<boolean>;
    strOpenViolations?: {
      value: number | null;
      last6Months: number | null;
      state: EvidenceState;
    };
    ownerOfRecord?: Valued<string>;
    landUse?: Valued<string>;
    yearBuilt?: Valued<number>;
    // Full evidence only (public/evidence/<area>.json):
    yearRemodeled?: Valued<number>;
    heating?: Valued<string>;
    airConditioning?: Valued<string>;
    parking?: Valued<number>;
    condition?: Valued<string>;
    assessedValue?: Valued<number>;
  };
  records: {
    rentsmart: {
      total: number | null;
      byType?: Record<string, number>;
      latestDate?: string;
      earliestDate?: string;
      violationsInWindow?: number;
      recent?: { date: string; type: string; description: string | null }[];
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
    majorRoad?: NearbyPlace;
    noiseReports?: { value: number | null; radiusM?: number; window?: string; state: EvidenceState; note?: string };
    amenitiesWithin800m?: number | null;
  };
  ratings: {
    price: Rating;
    priceAreaBenchmark: Rating;
    maintenance: Rating;
    commute: Rating;
    quiet: Rating;
    dailyLife: Rating;
    safety?: Rating;
  };
  flags: EvidenceFlag[];
  // Full evidence only:
  rent?: number;
  beds?: number;
  title?: string;
  outboundUrl?: string;
  outboundLabel?: string;
  streetViewUrl?: string;
  availability?: Valued<boolean>;
  commute?: {
    destination: string;
    routedMin: number | null;
    distM?: number;
    mode: string;
    state: EvidenceState;
    transitNote?: string;
    destinations: Record<string, { name: string; walk: CommuteLeg | null; bike: CommuteLeg | null; transit: null; state: EvidenceState }>;
  };
  safetyContext?: {
    state: EvidenceState;
    window?: string;
    counts?: Record<string, number>;
    per1000?: Record<string, number | null>;
    vsCityMedian?: number | null;
    source?: string;
  };
};
type EvidenceMeta = {
  capturedAt: string;
  sources: {
    listings: { period: string };
    parcelsAndReports: { capturedAt: string; period?: string };
    buildings: { observedAt: string | null; builtAt?: string };
    safmr: { kind: string };
    safety?: { source: string; window: string; caveats: string[] };
  };
  counts: Record<string, unknown>;
  method: Record<string, string>;
  files: Record<string, { id: string; file: string; listings: number; bytes: number }>;
};

/**
 * @summary Small always-available summary plus the id → evidence cache.
 * Syntax: `as unknown as EvidenceMeta` tells TypeScript the JSON matches the type; `Map` is the
 *   cache both loaders fill. `evidenceFile` is the old export name, kept so existing imports work.
 * Logic: card evidence fills the map first; a neighbourhood's full file later replaces those
 *   entries with the richer objects for the same ids.
 * Connection: evidenceFor() is read by demo.ts attachEvidence() and ListingEvidence.tsx.
 */
export const evidenceMeta = meta as unknown as EvidenceMeta;
export const evidenceFile = evidenceMeta;
const byId = new Map<string, ListingEvidence>();
export const evidenceFor = (id: string): ListingEvidence | undefined =>
  byId.get(id);

/**
 * @summary Loads the slim card evidence for every listing, once, as a separate chunk.
 * Syntax: dynamic `import()` makes Vite split the JSON out of the main bundle; `??=` keeps one
 *   promise for all callers.
 * Logic: entries already upgraded to full evidence are not overwritten.
 * Connection: App.tsx calls it after mount, then re-attaches evidence to the homes.
 */
let cards: Promise<void> | null = null;
export const loadCardEvidence = (): Promise<void> =>
  (cards ??= import("./listings-evidence.json").then((m) => {
    const file = m.default as unknown as { byNeighborhood: Record<string, ListingEvidence[]> };
    for (const o of Object.values(file.byNeighborhood).flat())
      if (!byId.has(o.listingId)) byId.set(o.listingId, o);
  }));

/**
 * @summary Fetches one neighbourhood's full evidence file and upgrades the cache.
 * Syntax: `fetch` from `${BASE_URL}evidence/<id>.json`; one cached promise per area name.
 * Logic: unknown area names resolve to nothing (no file is guessed). A failed download clears
 *   its cache entry so a later visit can retry; callers keep showing the card evidence.
 * Connection: ListingEvidenceSection (Property page) calls this for the open listing's area.
 */
const areaLoads = new Map<string, Promise<void>>();
export function loadAreaEvidence(area: string): Promise<void> {
  const entry = evidenceMeta.files[area];
  if (!entry) return Promise.resolve();
  let p = areaLoads.get(area);
  if (!p) {
    p = fetch(import.meta.env.BASE_URL + entry.file, { signal: AbortSignal.timeout(30000) })
      .then((r) => {
        if (!r.ok) throw new Error("Evidence file missing: " + entry.file);
        return r.json() as Promise<{ listings: ListingEvidence[] }>;
      })
      .then((doc) => {
        for (const o of doc.listings) byId.set(o.listingId, o);
      })
      .catch((error: unknown) => {
        areaLoads.delete(area);
        throw error;
      });
    areaLoads.set(area, p);
  }
  return p;
}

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
