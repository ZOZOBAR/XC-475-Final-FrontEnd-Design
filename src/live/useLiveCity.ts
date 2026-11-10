import { useEffect, useRef, useState, type RefObject } from "react";
import { liveEnabled, pollFeed } from "./feed";
import { loadWeather, type Weather } from "./weather";
import { loadAlerts, loadArrivals, loadVehicles, type Arrival, type TransitAlert, type Vehicle } from "./mbta";
import { BLUEBIKES_LICENSE_PAGE, loadBikeLicense, loadDocks, type Docks } from "./bluebikes";

/**
 * @summary React hook that keeps the map's live city feeds fresh (brief 04 §F18–23, §D).
 * Syntax: one `useEffect` per feed starts a `pollFeed` loop and returns its `stop` as cleanup;
 *   `IntersectionObserver` reports whether the map is on screen; `FeedState<T>` is the small
 *   status record every consumer reads.
 * Logic: each feed has its own state, so one failing never blanks another: "loading" until the
 *   first answer, "ok" with data and the time we received it, "unavailable" after a failure
 *   (data cleared so nothing stale is presented as current), "off" when live data is disabled.
 *   Polling stops while the tab is hidden or the map is scrolled away and resumes on return.
 *   Alerts and arrivals restart when their station parameters change.
 * Connection: CityMap.tsx calls this once per map and passes the result to LiveStrip.tsx and to
 *   its own vehicle, dock and weather layers. Nothing fetched here is stored or sent to NestQ.
 */
export type FeedState<T> = { status: "loading" | "ok" | "unavailable" | "off"; data: T | null; updatedAt: string | null };
const start = <T,>(enabled: boolean): FeedState<T> => ({ status: enabled ? "loading" : "off", data: null, updatedAt: null });
export type LiveCity = {
  enabled: boolean;
  weather: FeedState<Weather>;
  vehicles: FeedState<Vehicle[]>;
  alerts: FeedState<TransitAlert[]>;
  arrivals: FeedState<Arrival[]>;
  docks: FeedState<Docks>;
  bikeLicenseUrl: string;
};
/**
 * @summary Hook body: per-feed state, an on-screen observer and one pollFeed loop per feed.
 * Syntax: `stage` is a ref to the map element; `useState(liveEnabled)` reads the on/off flag once;
 *   each `useEffect` returns the poller's cleanup so unmounting stops it.
 * Logic: weather 10 min, vehicles 12 s, docks 60 s, alerts 60 s (map stations), arrivals 20 s
 *   (nearest station); the bike license URL is read once. Returns the LiveCity snapshot.
 * Connection: called by CityMap.tsx with the map stage, station ids and nearest station id.
 */
export function useLiveCity(stage: RefObject<HTMLElement | null>, stopIds: string[], nearestStopId: string | null): LiveCity {
  const [enabled] = useState(liveEnabled);
  const onScreen = useRef(true);
  const wakers = useRef(new Set<() => void>());
  const [weather, setWeather] = useState(() => start<Weather>(enabled)),
    [vehicles, setVehicles] = useState(() => start<Vehicle[]>(enabled)),
    [alerts, setAlerts] = useState(() => start<TransitAlert[]>(enabled)),
    [arrivals, setArrivals] = useState<{ stop: string | null; feed: FeedState<Arrival[]> }>({ stop: null, feed: start<Arrival[]>(enabled) }),
    [docks, setDocks] = useState(() => start<Docks>(enabled)),
    [bikeLicenseUrl, setBikeLicenseUrl] = useState(BLUEBIKES_LICENSE_PAGE);
  // Off-screen maps stop polling; coming back into view wakes every feed.
  useEffect(() => {
    const element = stage.current;
    if (!enabled || !element) return;
    const observer = new IntersectionObserver(([entry]) => {
      onScreen.current = entry.isIntersecting;
      if (entry.isIntersecting) wakers.current.forEach((wake) => wake());
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, [enabled, stage]);
  /**
   * Syntax: a generic helper so each feed is one line; `set` is that feed's state setter.
   * Logic: start the poller, record data with the receive time, mark failures as unavailable.
   * Connection: `wakers` lets the IntersectionObserver above restart idle pollers.
   */
  const run = <T,>(load: (signal: AbortSignal) => Promise<T>, everyMs: number, set: (state: FeedState<T>) => void) => {
    const poller = pollFeed<T>({
      load,
      everyMs,
      isActive: () => onScreen.current,
      onData: (data) => set({ status: "ok", data, updatedAt: new Date().toISOString() }),
      onError: () => set({ status: "unavailable", data: null, updatedAt: new Date().toISOString() }),
    });
    wakers.current.add(poller.wake);
    return () => {
      wakers.current.delete(poller.wake);
      poller.stop();
    };
  };
  useEffect(() => (enabled ? run(loadWeather, 10 * 60000, setWeather) : undefined), [enabled]);
  useEffect(() => (enabled ? run(loadVehicles, 12000, setVehicles) : undefined), [enabled]);
  useEffect(() => (enabled ? run(loadDocks, 60000, setDocks) : undefined), [enabled]);
  const stopKey = stopIds.join(",");
  useEffect(() => {
    if (!enabled || !stopKey) return;
    return run((signal) => loadAlerts(stopKey.split(","), signal), 60000, setAlerts);
  }, [enabled, stopKey]);
  useEffect(() => {
    if (!enabled || !nearestStopId) return;
    return run((signal) => loadArrivals(nearestStopId, signal), 20000, (feed) => setArrivals({ stop: nearestStopId, feed }));
  }, [enabled, nearestStopId]);
  // The license link is read once from the feed itself (brief: "read the license at run time").
  useEffect(() => {
    if (!enabled) return;
    const controller = new AbortController();
    loadBikeLicense(controller.signal).then((url) => {
      if (!controller.signal.aborted) setBikeLicenseUrl(url);
    });
    return () => controller.abort();
  }, [enabled]);
  return {
    enabled,
    weather,
    vehicles,
    // No stations on the map means there is nothing to ask alerts about: an empty, valid answer.
    alerts: enabled && !stopKey ? { status: "ok", data: [], updatedAt: null } : alerts,
    // Arrivals belong to one station; until the current station has answered, show "loading".
    arrivals: arrivals.stop === nearestStopId ? arrivals.feed : start<Arrival[]>(enabled),
    docks,
    bikeLicenseUrl,
  };
}
