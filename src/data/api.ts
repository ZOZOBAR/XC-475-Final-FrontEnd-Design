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
export type ChartData = {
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
