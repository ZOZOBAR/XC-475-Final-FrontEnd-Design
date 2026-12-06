import type { FeatureCollection, Geometry } from "geojson";
/**
 * @summary Frontend API client and response types for the NestQ read-only API.
 * Syntax: `import type` pulls GeoJSON types only at compile time; generics like `apiGet<T>` and
 *   `Block<T>` let each caller name the response shape it expects.
 * Logic: types mirror backend/api.mjs responses; apiGet() tries the hosted API, then falls back to
 *   the bundled snapshot via src/data/localApi.ts. areaId() converts area names to route ids.
 * Connection: imported by App.tsx, screens.tsx, data/shared.ts and the CityMap, GeographyMap,
 *   NeighborhoodBackend, RecordExplorer and StatusLabel components.
 */
export type Source = {
  id: string;
  label: string;
  url: string;
  capturedAt: string;
  coverage: string;
};
export type PropertyRecord = {
  id: string;
  address: string;
  parcelId: string | null;
  neighborhoodId: string;
  longitude: number;
  latitude: number;
  coordinateMethod: string;
  listingAvailability: null;
};
export type Station = {
  id: string;
  name: string;
  neighborhoodId: string;
  longitude: number;
  latitude: number;
  kind: string;
};
export type MapData = {
  capturedAt: string;
  sources: Source[];
  neighborhoods: FeatureCollection<Geometry, { id: string; name: string }>;
  properties: PropertyRecord[];
  amenities: Station[];
  coverage: string[];
};
/**
 * @summary Shared status contract (mirrors backend/api.mjs STATUS and block()).
 * Syntax: a string-literal union for the enum and a generic `Block<T>` whose `data` is T or null.
 * Logic: every evidence section says how far to trust it; existing responses carry the three
 *   top-level fields (status, asOf, source) beside their old fields, new endpoints use Block.
 * Connection: StatusLabel.tsx turns DataStatus into the four empty-state phrases.
 */
export type DataStatus =
  | "records_found"
  | "no_records_found"
  | "data_unavailable"
  | "not_verified"
  | "coming_later";
export type SourceRef = { id: string; label: string; url: string };
export type Block<T> = {
  status: DataStatus;
  asOf: string | null;
  source: SourceRef | null;
  note: string | null;
  data: T | null;
};
export type ReportRecord = {
  id: string;
  date: string;
  type: string;
  address: string | null;
  parcelId: string | null;
  longitude: number | null;
  latitude: number | null;
  neighborhoodId: string | null;
  sourceUrl: string;
  ownerStatus: "not_verified";
  repairStatus: "not_provided";
};
export type ReportsPage = {
  status: DataStatus;
  asOf: string;
  source: SourceRef | null;
  total: number | null;
  items: ReportRecord[];
  nextOffset: number | null;
};
export type ChartData = {
  status?: DataStatus;
  asOf?: string;
  source?: SourceRef | null;
  capturedAt: string;
  count: number | null;
  monthly: { label: string; value: number }[];
  types: { label: string; value: number }[];
  coverage: string;
  unit: string;
  sources: Source[];
  unknowns: string[];
  period: { earliest: string | null; latest: string | null };
};
export type NeighborhoodData = {
  id: string;
  name: string;
  evidence: ChartData;
  properties: PropertyRecord[];
  amenities: Station[];
  sources: Source[];
  unknowns: string[];
};
/**
 * @summary Turns an area name ("South End") into its API id ("south-end").
 * Syntax: regex `[^a-z0-9]+` with `g` replaces each run of other characters with "-".
 * Logic: lower-case, dash-join, drop a trailing dash; same rule as areaSlug() in backend/api.mjs.
 * Connection: GeographyMap, CityMap, NeighborhoodBackend and the Explore screen use it to match an
 *   area name to API ids and map features; if it drifts from areaSlug(), lookups miss.
 */
export const areaId = (area: string) =>
  area
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/-$/, "");
/**
 * @summary Reads one API route: hosted API first, bundled snapshot second.
 * Syntax: `try/catch` around the remote call; `signal?.aborted` tells a cancelled request apart
 *   from a failed one; `import()` keeps the fallback code out of the first page load.
 * Logic: call the configured API origin. If it answers 400 the filters are wrong and no fallback
 *   helps. If it fails any other way (offline, 404 because the hosted Worker is older than this
 *   site, 503, timeout, non-JSON) run the same route() over the snapshot shipped with the site.
 *   Only when both fail does the caller see "service unavailable" and a retry button.
 * Connection: every component fetches through here (maps, dashboard, compare, record explorer);
 *   the fallback lives in src/data/localApi.ts and the asset is built by npm run build.
 */
export async function apiGet<T>(
  path: string,
  signal?: AbortSignal,
): Promise<T> {
  try {
    return await remoteGet<T>(path, signal);
  } catch (error) {
    if (signal?.aborted || (error as Error).message === "Check the selected filters.")
      throw error;
    /* Dec 6 audit: a failed chunk download (offline, or an old tab after a new deploy) used to
       reach the page as the browser's raw "Failed to fetch dynamically imported module: <url>".
       Any failure here now ends in the one plain sentence every retry box already expects. */
    const local = await import("./localApi")
      .then(({ localRoute }) => localRoute<T>(path))
      .catch(() => null);
    if (local === null) throw new Error(SERVICE_DOWN, { cause: error });
    return local;
  }
}
/** The one user-facing sentence for "neither the API nor the bundled snapshot answered". */
const SERVICE_DOWN = "Neighborhood service unavailable. Please retry.";

async function remoteGet<T>(path: string, signal?: AbortSignal): Promise<T> {
  const response = await fetch(
    (import.meta.env.VITE_API_BASE_URL || "") + path,
    {
      signal: AbortSignal.any([
        AbortSignal.timeout(15000),
        ...(signal ? [signal] : []),
      ]),
    },
  );
  if (!response.ok)
    throw new Error(
      response.status === 400
        ? "Check the selected filters."
        : SERVICE_DOWN,
    );
  if (!response.headers.get("content-type")?.includes("application/json"))
    throw new Error("Neighborhood API is not configured for this website.");
  return response.json();
}

/**
 * @summary Shape of /api/neighborhoods/:id/evaluation (one call per dashboard page).
 * Syntax: each section is a Block<T>; `Evaluation["evidence"]` reuses ChartData plus the extra
 *   fields the endpoint adds (zero-filled months, partial-month flag, import stats).
 * Logic: the Dashboard V2.1 cards read `status` from each block and show Siyu's four phrases via
 *   StatusLabel; `data` is null whenever the status is not records_found/not_verified.
 * Connection: backend/api.mjs route(); consumed by NeighborhoodBackend.tsx.
 */
export type RentalMarket = {
  byBeds: { beds: number; n: number; min: number | null; median: number | null; max: number | null }[];
  period: string;
  examples: number;
  benchmark: {
    kind: string;
    zips: string[];
    values: Record<string, number>;
    effectiveDate?: string;
  } | null;
  benchmarkStatus: DataStatus;
  benchmarkNote: string | null;
};
export type Commute = {
  from: { longitude: number; latitude: number; method: string };
  destinations: { id: string; name: string; km: number; travelMinutes: null; osmUrl: string }[];
};
export type Transit = {
  count: number;
  stations: { id: string; name: string; neighborhoodId: string; km: number }[];
  inside: { id: string; name: string }[];
};
export type Evaluation = {
  id: string;
  name: string;
  pilot: boolean;
  capturedAt: string;
  rentalMarket: Block<RentalMarket>;
  commute: Block<Commute>;
  transit: Block<Transit>;
  evidence: Block<
    ChartData & {
      partialLatestMonth: boolean;
      propertiesCount: number | null;
      importStats: { byArea?: Record<string, number> } & Record<string, unknown>;
    }
  >;
  records: Block<{ total: number | null; items: ReportRecord[]; nextOffset: number | null }>;
  context: { status: DataStatus; asOf: string; note: string | null; measures: Record<string, Block<Record<string, unknown>>> };
  comparisonCandidates: string[];
  unknowns: string[];
};
