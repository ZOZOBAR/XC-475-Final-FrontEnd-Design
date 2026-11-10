import { getJson } from "./feed";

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
  const stations = (await info).data.stations;
  const status = await getJson<Status>(FEED + "station_status.json", signal);
  const live = new Map(status.data.stations.map((s) => [s.station_id, s]));
  return {
    updatedAt: new Date(status.last_updated * 1000).toISOString(),
    docks: stations.flatMap((s) => {
      const now = live.get(s.station_id);
      if (!now || now.is_installed === 0) return [];
      return [
        {
          id: s.station_id,
          name: s.name,
          longitude: s.lon,
          latitude: s.lat,
          capacity: s.capacity ?? null,
          bikes: now.num_bikes_available,
          docksFree: now.num_docks_available ?? null,
          renting: now.is_renting !== 0,
        },
      ];
    }),
  };
}
/** License link read from the feed at run time, else the published Bluebikes license page. */
export async function loadBikeLicense(signal: AbortSignal): Promise<string> {
  const body = await getJson<{ data?: { license_url?: string } }>(FEED + "system_information.json", signal).catch(() => null);
  return body?.data?.license_url || BLUEBIKES_LICENSE_PAGE;
}
