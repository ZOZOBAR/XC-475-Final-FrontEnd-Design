import { getJson } from "./feed";
import { isDateText, isFiniteNumber, isLngLat, isRecord } from "../data/safe";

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
/**
 * @summary Checked rows of a JSON:API answer (security review F6).
 * Syntax: generic `<A>` is the attribute shape the caller expects; `filter` with a type
 *   predicate keeps only rows that are objects with a string `id` and an `attributes` object.
 * Logic: `data` must be an array, otherwise the answer is junk and the loader throws (the
 *   poller then shows "Data unavailable" for that feed). Rows of the wrong shape are dropped
 *   one by one; at most 500 are kept, far above anything the three requests can return.
 * Connection: loadVehicles, loadAlerts and loadArrivals below.
 */
function rows<A>(body: { data?: unknown }): Resource<A>[] {
  if (!Array.isArray(body.data)) throw new Error("MBTA answer has no data list");
  return body.data
    .filter((row): row is Resource<A> => isRecord(row) && typeof row.id === "string" && isRecord(row.attributes))
    .slice(0, 500);
}
/** Route id from the optional relationship, or "" when it is missing or not a short string. */
const routeOf = (row: Resource<unknown>) => {
  const id = row.relationships?.route?.data?.id;
  return typeof id === "string" && id.length <= 40 ? id : "";
};
const textOrNull = (value: unknown) => (typeof value === "string" ? value : null);
/**
 * @summary Current positions of every MBTA light- and heavy-rail vehicle (route types 0 and 1).
 * Syntax: `getJson<{ data: Resource<...>[] }>` types the JSON:API body; `?.` walks the optional
 *   route relationship; `flatMap` drops vehicles without a position.
 * Logic: request only latitude, longitude, bearing and updated_at; map to the small Vehicle shape.
 * Connection: polled every 12 s by useLiveCity.ts; CityMap.tsx draws the vehicle dots.
 */
export async function loadVehicles(signal: AbortSignal): Promise<Vehicle[]> {
  const body = await getJson<{ data: Resource<{ latitude: number | null; longitude: number | null; bearing: number | null; updated_at: string | null }>[] }>(
    url("/vehicles", { "filter[route_type]": "0,1", "fields[vehicle]": "latitude,longitude,bearing,updated_at" }),
    signal,
  );
  // A vehicle is drawn only when its position is two real, in-range numbers.
  return rows<{ latitude: number | null; longitude: number | null; bearing: number | null; updated_at: string | null }>(body).flatMap((v) =>
    !isLngLat(v.attributes.longitude, v.attributes.latitude)
      ? []
      : [
          {
            id: v.id,
            route: routeOf(v),
            longitude: v.attributes.longitude as number,
            latitude: v.attributes.latitude as number,
            bearing: isFiniteNumber(v.attributes.bearing) ? v.attributes.bearing : null,
            updatedAt: textOrNull(v.attributes.updated_at),
          },
        ],
  );
}
/**
 * @summary Active rail service alerts for the stations on the map (up to 5).
 * Syntax: bracketed JSON:API filters (`filter[stop]`, `filter[datetime]=NOW`) via URLSearchParams.
 * Logic: no stations → empty list without a request; otherwise ask for at most 25 stop ids and
 *   keep alerts that have a short header or header, shown as the MBTA wrote them.
 * Connection: polled every 60 s by useLiveCity.ts; LiveStrip.tsx shows the first two.
 */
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
  // Alert text is shown as the MBTA wrote it, as plain text, capped at 300 characters.
  return rows<{ header: string | null; short_header: string | null; effect: string | null; updated_at: string | null }>(body).flatMap((a) => {
    const text = textOrNull(a.attributes.short_header) || textOrNull(a.attributes.header);
    return text ? [{ id: a.id, text: text.slice(0, 300), effect: textOrNull(a.attributes.effect), updatedAt: textOrNull(a.attributes.updated_at) }] : [];
  });
}
/**
 * @summary Next three predicted rail arrivals at one station.
 * Syntax: `arrival_time ?? departure_time` covers terminal stops that only report departures;
 *   `Date.parse` turns the ISO time into milliseconds for the freshness check.
 * Logic: request up to 8 predictions sorted by time, drop ones more than 30 s in the past, keep 3.
 * Connection: polled every 20 s by useLiveCity.ts for the station nearest the map centre;
 *   LiveStrip.tsx turns `at` into "n min".
 */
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
  // A prediction counts only when its time is a real timestamp (isDateText), not just truthy.
  return rows<{ arrival_time: string | null; departure_time: string | null; direction_id: number | null }>(body)
    .flatMap((p) => {
      const at = p.attributes.arrival_time ?? p.attributes.departure_time;
      return isDateText(at) && Date.parse(at) >= now - 30000
        ? [{ id: p.id, route: routeOf(p), at, directionId: isFiniteNumber(p.attributes.direction_id) ? p.attributes.direction_id : null }]
        : [];
    })
    .slice(0, 3);
}
