import type { FeatureCollection, Geometry } from "geojson";
import { isFiniteNumber, isLngLat, isRecord } from "./safe";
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
const FILTERS = "Check the selected filters.";
const UNAVAILABLE = "Neighborhood service unavailable. Please retry.";
/**
 * @summary Which route families the hosted API serves, asked once per page.
 * Syntax: a module-level promise cached with `??=`; `Set<string>` for fast `has()`; the type
 *   predicate `(r): r is string` keeps only string entries from an untrusted array.
 * Logic: GET /api/health and read its `routes` list (added to backend/api.mjs ROUTES). A hosted
 *   API that is down, slow (8 s), answers junk, or is older than this site and has no `routes`
 *   field yields an empty set, which means "do not call it; use the bundled snapshot". A failed
 *   probe is forgotten after 30 s so a recovered API is picked up without a reload.
 * Connection: apiGet() below. This replaces "call the route and see whether it 404s", which
 *   logged a console error on every Property and Neighborhoods visit (security review L1) and
 *   left the map's building panel broken against the older Worker (L2).
 */
let hosted: Promise<Set<string>> | null = null;
function hostedRoutes(): Promise<Set<string>> {
  hosted ??= remoteGet<unknown>("/api/health", undefined, 8000)
    .then(
      (health) =>
        new Set(
          isRecord(health) && Array.isArray(health.routes)
            ? health.routes.filter((r): r is string => typeof r === "string")
            : [],
        ),
    )
    .catch(() => {
      setTimeout(() => {
        hosted = null;
      }, 30000);
      return new Set<string>();
    });
  return hosted;
}
/**
 * @summary Route family of an /api path: "/api/neighborhoods/fenway/evaluation" → "evaluation".
 * Syntax: one regex with two capture groups; `m[2] ?? m[1]` prefers the sub-route name.
 * Logic: drop the query string, then take the last named segment (the id segment is skipped).
 * Connection: compared with the hosted API's `routes` list in apiGet(); names match ROUTES in
 *   backend/api.mjs.
 */
export const routeFamily = (path: string) => {
  const m = path.split("?")[0].match(/^\/api\/([a-z]+)(?:\/[^/]+(?:\/([a-z]+))?)?$/);
  return m ? (m[2] ?? m[1]) : "";
};
/**
 * @summary Reads one API route: hosted API first when it serves the route, bundled snapshot second.
 * Syntax: `valid` is a shape check with a default (any JSON object); `signal?.throwIfAborted()`
 *   stops early when the caller cancelled; `import()` keeps the fallback code out of the first
 *   page load.
 * Logic: 1) ask hostedRoutes() whether the hosted API serves this route family. 2) If so call
 *   it: a 400 means the filters are wrong and is reported as is; a good answer that passes
 *   `valid` is returned; any other failure, or valid JSON of the wrong shape, falls through.
 *   3) Run the same route() over the snapshot shipped with the site and check it the same way.
 *   Only when both fail does the caller see "service unavailable" and a retry button; the route
 *   probe is then forgotten so Retry asks the hosted API again.
 * Connection: every component fetches through here (maps, dashboard, compare, record explorer);
 *   the fallback lives in src/data/localApi.ts and the asset is built by npm run build. The
 *   shape checks are the `is…` functions at the end of this file.
 */
export async function apiGet<T>(
  path: string,
  signal?: AbortSignal,
  valid: (value: unknown) => boolean = isRecord,
): Promise<T> {
  let failure: unknown = new Error(UNAVAILABLE);
  if ((await hostedRoutes()).has(routeFamily(path))) {
    signal?.throwIfAborted();
    try {
      const remote = await remoteGet<unknown>(path, signal);
      if (valid(remote)) return remote as T;
    } catch (error) {
      if (signal?.aborted || (error as Error).message === FILTERS) throw error;
      failure = error;
    }
  }
  signal?.throwIfAborted();
  /* Syntax: `import()` is awaited inside a promise chain so one `.catch` covers both the chunk
     download and the route call. Logic (merge of the Nov 16 hardening and Siyu's Dec 6 audit): a
     failed chunk download (offline, or an old tab after a new deploy) used to reach the page as the
     browser's raw "Failed to fetch dynamically imported module: <url>"; it now ends in the same
     plain sentence as any other outage. A 400 from the local route still passes through.
     Connection: src/data/localApi.ts; every retry box that prints the error message. */
  const local = await import("./localApi")
    .then(({ localRoute }) => localRoute<unknown>(path))
    .catch((error: Error) => {
      if (error.message === FILTERS) throw error;
      return null;
    });
  if (local === null || !valid(local)) {
    hosted = null;
    throw failure;
  }
  return local as T;
}

/**
 * @summary One GET to the configured API origin with a timeout and strict response checks.
 * Syntax: `AbortSignal.any([...])` aborts on whichever fires first, the timeout or the caller's
 *   signal; `response.json()` rejects on a body that is not JSON.
 * Logic: a non-2xx status is an error (400 gets its own message so apiGet can tell bad filters
 *   from an outage); a 2xx that is not `application/json` is an error; bad JSON rejects.
 * Connection: only apiGet() and hostedRoutes() call this.
 */
async function remoteGet<T>(path: string, signal?: AbortSignal, timeoutMs = 15000): Promise<T> {
  const response = await fetch(
    (import.meta.env.VITE_API_BASE_URL || "") + path,
    {
      signal: AbortSignal.any([
        AbortSignal.timeout(timeoutMs),
        ...(signal ? [signal] : []),
      ]),
    },
  );
  if (!response.ok)
    throw new Error(response.status === 400 ? FILTERS : UNAVAILABLE);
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

/**
 * @summary Run-time shape checks for API answers (docs/security-review.md F5).
 * Syntax: each `is…` function takes `unknown` and returns a boolean; they are passed as the
 *   third argument of apiGet(). `every` walks arrays; `isRecord` is "a plain JSON object".
 * Logic: TypeScript types vanish at run time, so an answer is checked before it reaches React
 *   state: the containers the screens read must exist with the right kind (array, object,
 *   string), and anything drawn on a map must have a string id and real coordinates. An answer
 *   that fails is treated like a failed request, so the bundled snapshot is used instead of
 *   rendering junk. These check the outline of each answer, not every nested field; the error
 *   boundaries (components/ErrorBoundary.tsx) are the backstop for the rest.
 * Connection: isMapData → /api/map (CityMap, GeographyMap, shared.ts); isEvaluation →
 *   /api/neighborhoods/:id/evaluation (NeighborhoodBackend, CityMap); isReportsPage →
 *   /api/reports (RecordExplorer, the map's records pulse); isBlock → /api/buildings;
 *   isListingDetail → /api/listings/:id; isCompare → /api/compare.
 */
const isPlace = (value: unknown) =>
  isRecord(value) && typeof value.id === "string" && isLngLat(value.longitude, value.latitude);
export const isBlock = (value: unknown) =>
  isRecord(value) && typeof value.status === "string" && "data" in value;
export function isMapData(value: unknown): boolean {
  if (!isRecord(value) || !isRecord(value.neighborhoods)) return false;
  const features = value.neighborhoods.features;
  return (
    Array.isArray(features) &&
    features.every(
      (f) =>
        isRecord(f) &&
        isRecord(f.properties) &&
        typeof f.properties.id === "string" &&
        typeof f.properties.name === "string" &&
        isRecord(f.geometry),
    ) &&
    Array.isArray(value.properties) &&
    value.properties.every((p) => isPlace(p) && typeof (p as PropertyRecord).address === "string") &&
    Array.isArray(value.amenities) &&
    value.amenities.every((a) => isPlace(a) && typeof (a as Station).name === "string") &&
    Array.isArray(value.sources) &&
    value.sources.every((s) => isRecord(s) && typeof s.id === "string" && typeof s.label === "string") &&
    Array.isArray(value.coverage) &&
    typeof value.capturedAt === "string"
  );
}
export function isReportsPage(value: unknown): boolean {
  return (
    isRecord(value) &&
    typeof value.status === "string" &&
    (value.total === null || isFiniteNumber(value.total)) &&
    Array.isArray(value.items) &&
    value.items.every((r) => isRecord(r) && typeof r.id === "string" && typeof r.date === "string" && typeof r.type === "string")
  );
}
export function isEvaluation(value: unknown): boolean {
  return (
    isRecord(value) &&
    typeof value.id === "string" &&
    typeof value.name === "string" &&
    typeof value.capturedAt === "string" &&
    [value.rentalMarket, value.commute, value.transit, value.evidence, value.records].every(isBlock) &&
    isRecord(value.context) &&
    Array.isArray(value.comparisonCandidates) &&
    Array.isArray(value.unknowns)
  );
}
export const isListingDetail = (value: unknown) => isRecord(value) && isBlock(value.building);
export const isCompare = (value: unknown) =>
  isRecord(value) &&
  typeof value.warning === "string" &&
  Array.isArray(value.items) &&
  value.items.every((item) => isRecord(item) && typeof item.id === "string" && Array.isArray(item.monthly) && Array.isArray(item.types));
