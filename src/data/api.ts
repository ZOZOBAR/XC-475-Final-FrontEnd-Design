import type { FeatureCollection, Geometry } from "geojson";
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
export const areaId = (area: string) =>
  area
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/-$/, "");
export async function apiGet<T>(
  path: string,
  signal?: AbortSignal,
): Promise<T> {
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
        : "Neighborhood service unavailable. Please retry.",
    );
  if (!response.headers.get("content-type")?.includes("application/json"))
    throw new Error("Neighborhood API is not configured for this website.");
  return response.json();
}
