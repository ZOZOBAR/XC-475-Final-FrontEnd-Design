import { getJson } from "./feed";
import { isFiniteNumber, isLngLat, isRecord, safeHttpUrl } from "../data/safe";

/**
 * @summary Bluebikes dock locations and live bike counts from the public GBFS feed (brief 04 §F21).
 * Syntax: GBFS 1.1 JSON (`data.stations[]`, `last_updated` in Unix seconds); a module-level
 *   promise caches the rarely-changing station list for the life of the page.
 * Logic: `station_information` gives each dock's name, position and capacity (fetched once);
 *   `station_status` gives bikes available right now (polled every 60 s, the feed's own ttl).
 *   The two are joined on `station_id`; docks that are not installed are dropped. The feed's
 *   `system_information` carries no `license_url` (checked 2026-11-09), so `loadBikeLicense`
 *   returns that field if Lyft ever adds it and otherwise the published Bluebikes data-license
 *   page; either way the UI names the source and links the terms.
 * Connection: useLiveCity.ts polls `loadDocks`; CityMap.tsx draws the docks in view and
 *   LiveStrip.tsx shows bikes at the dock nearest the map centre.
 */
const FEED = "https://gbfs.lyft.com/gbfs/1.1/bos/en/";
export const BLUEBIKES_LICENSE_PAGE = "https://bluebikes.com/data-license-agreement";
export type Dock = { id: string; name: string; longitude: number; latitude: number; capacity: number | null; bikes: number; docksFree: number | null; renting: boolean };
export type Docks = { docks: Dock[]; updatedAt: string };
type Info = { data: { stations: { station_id: string; name: string; lon: number; lat: number; capacity?: number }[] } };
type Status = {
  last_updated: number;
  data: { stations: { station_id: string; num_bikes_available: number; num_docks_available?: number; is_installed?: number; is_renting?: number }[] };
};
let info: Promise<Info> | null = null;
/**
 * @summary Loads every installed dock with its live bike count and the feed's update time.
 * Syntax: `AbortSignal` lets the poller cancel the request; `??=` caches station_information;
 *   `flatMap` returning `[]` drops a station in the same pass that maps the rest.
 * Logic: await the cached station list, fetch station_status, join on station_id, skip docks
 *   with no status or `is_installed === 0`, and convert `last_updated` seconds to ISO time.
 * Connection: polled every 60 s by useLiveCity.ts via pollFeed; consumed by CityMap and LiveStrip.
 */
export async function loadDocks(signal: AbortSignal): Promise<Docks> {
  info ??= getJson<Info>(FEED + "station_information.json", signal).catch((error) => {
    info = null; // a failed first load must not poison later polls
    throw error;
  });
  // Syntax: `?.` reaches into the feed without assuming its shape; `Array.isArray` is the gate.
  // Logic: both station lists must be arrays and `last_updated` a sane Unix time, otherwise the
  //   feed is junk and this throws (shown as "Data unavailable" for bikes only). Each dock is
  //   kept only with a string id and name, real coordinates and a non-negative bike count.
  // Connection: security review F6; `new Date(NaN).toISOString()` would otherwise throw here.
  const stations = (await info).data?.stations;
  const status = await getJson<Status>(FEED + "station_status.json", signal);
  const current = status.data?.stations;
  if (!Array.isArray(stations) || !Array.isArray(current)) throw new Error("Bike-share feed has no station list");
  if (!isFiniteNumber(status.last_updated) || status.last_updated <= 0 || status.last_updated > 4102444800)
    throw new Error("Bike-share feed has no update time");
  const live = new Map(current.filter((s) => isRecord(s) && typeof s.station_id === "string").map((s) => [s.station_id, s]));
  return {
    updatedAt: new Date(status.last_updated * 1000).toISOString(),
    docks: stations.flatMap((s) => {
      if (!isRecord(s) || typeof s.station_id !== "string" || typeof s.name !== "string" || !isLngLat(s.lon, s.lat)) return [];
      const now = live.get(s.station_id);
      if (!now || now.is_installed === 0 || !isFiniteNumber(now.num_bikes_available) || now.num_bikes_available < 0) return [];
      return [
        {
          id: s.station_id,
          name: s.name.slice(0, 120),
          longitude: s.lon,
          latitude: s.lat,
          capacity: isFiniteNumber(s.capacity) ? s.capacity : null,
          bikes: now.num_bikes_available,
          docksFree: isFiniteNumber(now.num_docks_available) ? now.num_docks_available : null,
          renting: now.is_renting !== 0,
        },
      ];
    }),
  };
}
/**
 * @summary License link read from the feed at run time, else the published license page.
 * Syntax: `.catch(() => null)` turns any failure into "no answer"; `safeHttpUrl` returns the
 *   value only when it is an http(s) URL; `??` supplies the fixed page otherwise.
 * Logic: the feed is a third party, so its `license_url` becomes a link only if it is a real
 *   web address. Anything else (missing, a `javascript:` or `data:` URL, junk) uses the page
 *   we chose ourselves (security review F4).
 * Connection: useLiveCity.ts reads it once; LiveStrip.tsx renders the link.
 */
export async function loadBikeLicense(signal: AbortSignal): Promise<string> {
  const body = await getJson<{ data?: { license_url?: unknown } }>(FEED + "system_information.json", signal).catch(() => null);
  return safeHttpUrl(body?.data?.license_url) ?? BLUEBIKES_LICENSE_PAGE;
}
