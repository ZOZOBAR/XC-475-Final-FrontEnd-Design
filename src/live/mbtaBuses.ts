import { getJson, pollFeed } from "./feed";
import { isFiniteNumber, isLngLat, isRecord } from "../data/safe";

/**
 * @summary Live MBTA buses near one map area, as a tiny store outside React (brief 18 §4b).
 * Syntax: `startBuses(bounds)` starts one polite poller (`pollFeed` from feed.ts) and returns its
 *   stop; `subscribeBuses` + `busesNow` are the pair React's `useSyncExternalStore` needs; the
 *   three.js layer reads `busesNow()` and calls `setBusesWanted()` as the camera moves.
 * Logic: the MBTA's /vehicles call has no "inside this box" filter, so ONE request asks for every
 *   bus (route type 3: about 350 rows, 11 kB) with only its position, bearing, report time and
 *   the route's short name; the rows outside the area box plus a margin are dropped here.
 *   Budget: the keyless MBTA limit is 20 requests a minute for the whole page. Trains, alerts and
 *   arrival times use 9 to 11; this adds one request every 20 s (3 a minute) and only while it is
 *   wanted: the layer is drawing, the tab is visible, and the camera is close to the area.
 *   `pollFeed` also spaces every live request on the page 1.1 s apart and backs off after a failure.
 *   A failed or junk answer sets "unavailable" with no buses: nothing is drawn, nothing is made up.
 * Connection: three/layers/buses.ts (draws them), map/LiveLegend.tsx (the "Buses" row and the
 *   MBTA credit). Same host and optional key as src/live/mbta.ts; the CSP already allows it.
 */
export type Bus = { id: string; route: string; longitude: number; latitude: number; bearing: number | null; updatedAt: string | null };
export type BusesState = {
  status: "idle" | "live" | "unavailable";
  buses: Bus[];
  /** When this browser received the list (Date.now(), ms), and the newest report time in it. */
  receivedAt: number;
  feedAt: number | null;
  /** False while the camera is too far out for buses to be asked for (the list is then old on purpose). */
  wanted: boolean;
};
export const BUS_POLL_MS = 20_000;
/** Buses this far outside the area box are still kept, so one driving in is already gliding (degrees: about 600 m). */
const MARGIN = { lng: 0.0075, lat: 0.0055 };
const key = (import.meta.env.VITE_MBTA_KEY as string | undefined) || "";
const address = () =>
  "https://api-v3.mbta.com/vehicles?" +
  new URLSearchParams({
    "filter[route_type]": "3",
    "fields[vehicle]": "latitude,longitude,bearing,updated_at",
    include: "route",
    "fields[route]": "short_name",
    ...(key ? { api_key: key } : {}),
  });

let state: BusesState = { status: "idle", buses: [], receivedAt: 0, feedAt: null, wanted: false };
const listeners = new Set<() => void>();
let poller: { stop: () => void; wake: () => void } | null = null;
let users = 0;
const set = (next: BusesState) => {
  state = next;
  listeners.forEach((l) => l());
};

/**
 * @summary Turns one JSON:API answer into the buses inside the box.
 * Syntax: `included` holds the route rows asked for with `include=route`; a `Map` joins them to
 *   the vehicles by id. Every field is checked before use (the feed is a third party).
 * Logic: keep a bus only with a string id, a real position inside the box, and a route; the
 *   label is the route's short name ("57", "CT2", "SL4"), else the route id. At most 200 kept.
 * Connection: called by the poller below; exported for a direct check in scripts.
 */
export function readBuses(body: unknown, bounds: [number, number, number, number]): Bus[] {
  if (!isRecord(body) || !Array.isArray(body.data)) throw new Error("MBTA answer has no data list");
  const names = new Map<string, string>();
  for (const row of Array.isArray(body.included) ? body.included : []) {
    if (!isRecord(row) || typeof row.id !== "string" || !isRecord(row.attributes)) continue;
    const short = row.attributes.short_name;
    if (typeof short === "string" && short && short.length <= 6) names.set(row.id, short);
  }
  const [w, s, e, n] = bounds;
  const out: Bus[] = [];
  for (const row of body.data) {
    if (!isRecord(row) || typeof row.id !== "string" || !isRecord(row.attributes)) continue;
    const a = row.attributes;
    if (!isLngLat(a.longitude, a.latitude)) continue;
    const lng = a.longitude as number,
      lat = a.latitude as number;
    if (lng < w - MARGIN.lng || lng > e + MARGIN.lng || lat < s - MARGIN.lat || lat > n + MARGIN.lat) continue;
    const relationships = isRecord(row.relationships) ? row.relationships : {};
    const routeRow = isRecord(relationships.route) && isRecord(relationships.route.data) ? relationships.route.data.id : null;
    if (typeof routeRow !== "string" || routeRow.length > 40) continue;
    out.push({
      id: row.id.slice(0, 40),
      route: names.get(routeRow) ?? routeRow.slice(0, 6),
      longitude: lng,
      latitude: lat,
      bearing: isFiniteNumber(a.bearing) ? a.bearing : null,
      updatedAt: typeof a.updated_at === "string" ? a.updated_at : null,
    });
    if (out.length >= 200) break;
  }
  return out;
}

/**
 * @summary Starts asking for buses around `bounds` (counted, so two users share one poller).
 * Syntax: returns the matching stop function. `pollFeed` calls `isActive` before every request.
 * Logic: nothing is requested until `setBusesWanted(true)`; stopping the last user clears the list.
 * Connection: three/layers/buses.ts attach() and detach().
 */
export function startBuses(bounds: [number, number, number, number]): () => void {
  if (users++ === 0) {
    poller = pollFeed<Bus[]>({
      load: async (signal) => readBuses(await getJson<Record<string, unknown>>(address(), signal), bounds),
      everyMs: BUS_POLL_MS,
      isActive: () => state.wanted,
      onData: (buses) => {
        const times = buses.map((b) => (b.updatedAt ? Date.parse(b.updatedAt) : NaN)).filter((t) => Number.isFinite(t));
        set({ status: "live", buses, receivedAt: Date.now(), feedAt: times.length ? Math.max(...times) : null, wanted: state.wanted });
      },
      onError: () => set({ status: "unavailable", buses: [], receivedAt: Date.now(), feedAt: null, wanted: state.wanted }),
    });
  }
  return () => {
    if (--users > 0) return;
    poller?.stop();
    poller = null;
    set({ status: "idle", buses: [], receivedAt: 0, feedAt: null, wanted: false });
  };
}
/** Syntax: a setter the layer calls every frame; it does work only on a change. Logic: wanted = the
 *  camera is close enough to see buses. Turning it on wakes the poller at once if it is overdue. */
export function setBusesWanted(wanted: boolean) {
  if (state.wanted === wanted) return;
  set({ ...state, wanted });
  if (wanted) poller?.wake();
}
export const busesNow = () => state;
export const subscribeBuses = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};
