import { getJson } from "./feed";

/**
 * @summary MBTA V3 API readers for the live transit layer (brief 04 §F20, §F23).
 * Syntax: JSON:API responses (`data[].attributes`, `data[].relationships.route.data.id`);
 *   `URLSearchParams` builds the bracketed filter names; `import.meta.env.VITE_MBTA_KEY` is an
 *   optional public rate-limit key (VITE_ values are visible to every visitor by design).
 * Logic: vehicles = every light- and heavy-rail train (route types 0 and 1) with its position;
 *   alerts = current alerts for the stations on the map; predictions = the next arrivals at one
 *   station. Only the fields the map shows are requested. Line colours are the MBTA's published
 *   line colours used as plain dots; no logo or roundel artwork is used.
 * Connection: useLiveCity.ts polls these (12 s, 60 s and 20 s); with no key the three together
 *   stay near 9 requests a minute, under the keyless limit of 20. Attribution "Data provided by
 *   MassDOT/MBTA" is rendered by LiveStrip.tsx.
 */
const BASE = "https://api-v3.mbta.com";
const key = (import.meta.env.VITE_MBTA_KEY as string | undefined) || "";
const url = (path: string, params: Record<string, string>) =>
  BASE + path + "?" + new URLSearchParams(key ? { ...params, api_key: key } : params);
export const MBTA_ATTRIBUTION = "Data provided by MassDOT/MBTA";
export type Vehicle = { id: string; route: string; longitude: number; latitude: number; bearing: number | null; updatedAt: string | null };
export type TransitAlert = { id: string; text: string; effect: string | null; updatedAt: string | null };
export type Arrival = { id: string; route: string; at: string; directionId: number | null };
const lineColors: Record<string, string> = { Red: "#DA291C", Mattapan: "#DA291C", Orange: "#ED8B00", Blue: "#003DA5" };
/** Dot colour for a route id ("Green-B" → green). Unknown routes get a neutral slate. */
export const lineColor = (route: string) => (route.startsWith("Green") ? "#00843D" : (lineColors[route] ?? "#8E9CA3"));
/** "Green-B" → "Green Line B", "Red" → "Red Line". */
export const lineName = (route: string) => {
  const [line, branch] = route.split("-");
  return line + " Line" + (branch ? " " + branch : "");
};
type Resource<A> = { id: string; attributes: A; relationships?: { route?: { data?: { id?: string } | null } } };
export async function loadVehicles(signal: AbortSignal): Promise<Vehicle[]> {
  const body = await getJson<{ data: Resource<{ latitude: number | null; longitude: number | null; bearing: number | null; updated_at: string | null }>[] }>(
    url("/vehicles", { "filter[route_type]": "0,1", "fields[vehicle]": "latitude,longitude,bearing,updated_at" }),
    signal,
  );
  return body.data.flatMap((v) =>
    v.attributes.latitude === null || v.attributes.longitude === null
      ? []
      : [
          {
            id: v.id,
            route: v.relationships?.route?.data?.id ?? "",
            longitude: v.attributes.longitude,
            latitude: v.attributes.latitude,
            bearing: v.attributes.bearing,
            updatedAt: v.attributes.updated_at,
          },
        ],
  );
}
export async function loadAlerts(stopIds: string[], signal: AbortSignal): Promise<TransitAlert[]> {
  if (!stopIds.length) return [];
  const body = await getJson<{ data: Resource<{ header: string | null; short_header: string | null; effect: string | null; updated_at: string | null }>[] }>(
    url("/alerts", {
      "filter[stop]": stopIds.slice(0, 25).join(","),
      "filter[route_type]": "0,1",
      "filter[datetime]": "NOW",
      "fields[alert]": "header,short_header,effect,updated_at",
      "page[limit]": "5",
    }),
    signal,
  );
  return body.data.flatMap((a) => {
    const text = a.attributes.short_header || a.attributes.header;
    return text ? [{ id: a.id, text, effect: a.attributes.effect, updatedAt: a.attributes.updated_at }] : [];
  });
}
export async function loadArrivals(stopId: string, signal: AbortSignal): Promise<Arrival[]> {
  const body = await getJson<{ data: Resource<{ arrival_time: string | null; departure_time: string | null; direction_id: number | null }>[] }>(
    url("/predictions", {
      "filter[stop]": stopId,
      "filter[route_type]": "0,1",
      sort: "time",
      "fields[prediction]": "arrival_time,departure_time,direction_id",
      "page[limit]": "8",
    }),
    signal,
  );
  const now = Date.now();
  return body.data
    .flatMap((p) => {
      const at = p.attributes.arrival_time ?? p.attributes.departure_time;
      return at && Date.parse(at) >= now - 30000
        ? [{ id: p.id, route: p.relationships?.route?.data?.id ?? "", at, directionId: p.attributes.direction_id }]
        : [];
    })
    .slice(0, 3);
}
