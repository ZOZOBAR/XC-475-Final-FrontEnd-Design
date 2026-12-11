import { pollFeed } from "./feed";
import { BLUEBIKES_LICENSE_PAGE, loadBikeLicense, loadDocks, type Dock } from "./bluebikes";

/**
 * @summary Bluebikes docks near one map area with their live counts, as a tiny store outside
 *   React (brief 18 §4b).
 * Syntax: the same shape as mbtaBuses.ts: `startDocks(bounds)` returns its stop, `subscribeDocks`
 *   + `docksNow` feed `useSyncExternalStore`, `setDocksWanted` pauses the poller.
 * Logic: `loadDocks` (bluebikes.ts) joins the station list with the station status of the public
 *   GBFS feed. The feed itself refreshes about once a minute, so this asks every 60 s and never
 *   faster, only while the layer is drawing, the tab is visible and the camera is near the area.
 *   What the feed publishes is how many bikes and free docks each station has now. It does NOT
 *   publish where a moving bike is, so nothing here (or in the layer) pretends to know that.
 *   A failed answer sets "unavailable" with no docks: the layer then draws nothing.
 * Connection: three/layers/bikes.ts (draws the docks), map/LiveLegend.tsx (the "Bluebikes docks"
 *   row with the feed's licence link). CityMap's own flat dock dots keep their own poller in
 *   useLiveCity.ts; the browser revalidates the same address, so the second ask is a small 304.
 */
export type DocksState = {
  status: "idle" | "live" | "unavailable";
  docks: Dock[];
  /** The feed's own `last_updated` (ms) and when this browser received it (Date.now(), ms). */
  feedAt: number | null;
  receivedAt: number;
  licenseUrl: string;
  wanted: boolean;
};
export const DOCK_POLL_MS = 60_000;
/** Stations this far outside the area box are still shown (degrees: about 250 m). */
const MARGIN = { lng: 0.003, lat: 0.0022 };
let state: DocksState = { status: "idle", docks: [], feedAt: null, receivedAt: 0, licenseUrl: BLUEBIKES_LICENSE_PAGE, wanted: false };
const listeners = new Set<() => void>();
let poller: { stop: () => void; wake: () => void } | null = null;
let users = 0;
const set = (next: DocksState) => {
  state = next;
  listeners.forEach((l) => l());
};

/**
 * @summary Starts asking for the docks inside `bounds` (counted; returns the matching stop).
 * Syntax: `pollFeed` runs `load` every 60 s while `isActive()`; `loadBikeLicense` is read once.
 * Logic: keep the stations inside the box plus a margin; remember the feed's own update time so
 *   the legend can say how old the counts are.
 * Connection: three/layers/bikes.ts attach() and detach().
 */
export function startDocks(bounds: [number, number, number, number]): () => void {
  if (users++ === 0) {
    const [w, s, e, n] = bounds;
    const licence = new AbortController();
    void loadBikeLicense(licence.signal).then((url) => {
      if (!licence.signal.aborted && url !== state.licenseUrl) set({ ...state, licenseUrl: url });
    });
    const feed = pollFeed({
      load: loadDocks,
      everyMs: DOCK_POLL_MS,
      isActive: () => state.wanted,
      onData: (answer) => {
        const docks = answer.docks.filter((d) => d.longitude >= w - MARGIN.lng && d.longitude <= e + MARGIN.lng && d.latitude >= s - MARGIN.lat && d.latitude <= n + MARGIN.lat).slice(0, 80);
        set({ ...state, status: "live", docks, feedAt: Date.parse(answer.updatedAt), receivedAt: Date.now() });
      },
      onError: () => set({ ...state, status: "unavailable", docks: [], feedAt: null, receivedAt: Date.now() }),
    });
    poller = {
      wake: feed.wake,
      stop: () => {
        licence.abort();
        feed.stop();
      },
    };
  }
  return () => {
    if (--users > 0) return;
    poller?.stop();
    poller = null;
    set({ status: "idle", docks: [], feedAt: null, receivedAt: 0, licenseUrl: state.licenseUrl, wanted: false });
  };
}
/** Syntax: called every frame by the layer; does work only on a change. Logic: pause when far away. */
export function setDocksWanted(wanted: boolean) {
  if (state.wanted === wanted) return;
  set({ ...state, wanted });
  if (wanted) poller?.wake();
}
export const docksNow = () => state;
export const subscribeDocks = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};
