import { useEffect, useRef, useState } from "react";
import { apiGet, isListingDetail, isMapData, type Block, type DataStatus, type MapData } from "./api";
import type { Home } from "./demo";
import destinationsFile from "../../backend/data/destinations.json" with { type: "json" };

/**
 * @summary Small shared stores used by both the map and the listing cards (brief 04 §B8, §C16–17).
 * Syntax: module-level promises and `Map`s act as one-per-page caches; the `use…` functions are
 *   React hooks that subscribe a component to them; `localStorage` access is always in try/catch
 *   because browsers may block storage.
 * Logic: 1) `/api/map` is fetched once and shared, so cards can show the nearest T stop without a
 *   second download; a failed fetch is not cached, so Retry works. 2) The commute destination is
 *   one browser-local choice (default BU Charles River) read by the compass, the commute line and
 *   the cards. 3) Visited pilot areas are a browser-local set behind the exploration chip.
 *   4) A listing's building status comes from `/api/listings/:id`, fetched when the card first
 *   scrolls into view and cached by id. Nothing here is sent to a server; there are no accounts.
 * Connection: CityMap.tsx, screens.tsx (Listing, Explore) and NeighborhoodBackend.tsx. The
 *   destination list is backend/data/destinations.json, the same file the API's commute block uses.
 */
export type Destination = { id: string; name: string; longitude: number; latitude: number };
export const destinations: Destination[] = destinationsFile.items.map((d) => ({
  id: d.id,
  name: d.name,
  longitude: d.longitude,
  latitude: d.latitude,
}));
export const destinationsAsOf: string = destinationsFile.retrievedAt;
export const DEFAULT_DESTINATION = "bu-charles-river";

let mapData: Promise<MapData> | null = null;
/**
 * @summary Fetches /api/map once per page and shares the same promise with every caller.
 * Syntax: `??=` assigns only when `mapData` is null; the `.catch` resets it and rethrows.
 * Logic: success stays cached; failure is not cached, so the next call (Retry) refetches.
 * Connection: CityMap.tsx and useStations() below; resetSharedMapData() clears it for Retry.
 */
export function sharedMapData(): Promise<MapData> {
  mapData ??= apiGet<MapData>("/api/map", undefined, isMapData).catch((error) => {
    mapData = null;
    throw error;
  });
  return mapData;
}
/** Drops the cached map payload so the next call refetches (used by the map's Retry button). */
export function resetSharedMapData() {
  mapData = null;
}
/** MBTA stations from the shared map payload; null until loaded or when the API is unavailable. */
export function useStations() {
  const [stations, setStations] = useState<MapData["amenities"] | null>(null);
  useEffect(() => {
    let active = true;
    sharedMapData()
      .then((d) => active && setStations(d.amenities))
      .catch(() => active && setStations(null));
    return () => {
      active = false;
    };
  }, []);
  return stations;
}
const read = (key: string) => {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
};
const write = (key: string, value: string) => {
  try {
    localStorage.setItem(key, value);
  } catch {
    /* Optional storage: the choice still applies for this page view. */
  }
};
/**
 * @summary Tiny publish/subscribe store over one localStorage key.
 * Syntax: a `Set` of listeners; `set` writes storage and calls every listener.
 * Logic: several components on one page (map, cards, chip) must see the same value at once;
 *   React state alone would be per component.
 * Connection: backs `useDestination` and `useVisitedAreas` below.
 */
function stored(key: string, fallback: string) {
  const listeners = new Set<(value: string) => void>();
  let value = read(key) ?? fallback;
  return {
    get: () => value,
    set: (next: string) => {
      value = next;
      write(key, next);
      listeners.forEach((listener) => listener(next));
    },
    subscribe: (listener: (value: string) => void) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}
const destinationStore = stored("nestq-map-destination", DEFAULT_DESTINATION);
/**
 * @summary React hook for the browser-local commute destination, shared across components.
 * Syntax: returns a `[value, setter]` tuple like useState; `useEffect` subscribes to the store and
 *   returns its unsubscribe function as cleanup.
 * Logic: unknown stored ids fall back to the first destination; setting writes localStorage and
 *   updates every subscribed component at once.
 * Connection: CityMap.tsx (picker and commute line) and the listing card in screens.tsx.
 */
export function useDestination(): [Destination, (id: string) => void] {
  const [id, setId] = useState(destinationStore.get);
  useEffect(() => destinationStore.subscribe(setId), []);
  return [destinations.find((d) => d.id === id) ?? destinations[0], destinationStore.set];
}
const visitedStore = stored("nestq-visited-areas", "");
/**
 * @summary Pilot areas this browser has opened, for "Explored 3 of 4 neighborhoods".
 * Syntax: the set is stored as a comma-separated id list; passing `current` marks it visited.
 * Logic: only ids in `allowed` (the pilot areas) count, so "All areas" or Brookline never inflate it.
 * Connection: Explore's progress chip in screens.tsx; NeighborhoodBackend.tsx marks its area too.
 */
export function useVisitedAreas(current: string | null, allowed: string[]): string[] {
  const [value, setValue] = useState(visitedStore.get);
  useEffect(() => visitedStore.subscribe(setValue), []);
  const allowedKey = allowed.join(",");
  useEffect(() => {
    if (!current || !allowedKey.split(",").includes(current)) return;
    const ids = visitedStore.get().split(",").filter(Boolean);
    if (!ids.includes(current)) visitedStore.set([...ids, current].join(","));
  }, [current, allowedKey]);
  return value.split(",").filter((id) => allowed.includes(id));
}
type BuildingStatus = { status: DataStatus; note: string | null };
const buildingCache = new Map<string, Promise<BuildingStatus>>();
/**
 * @summary Building-record status for one listing, loaded when its card becomes visible.
 * Syntax: returns `[ref, status]`; attach `ref` to the card element. `IntersectionObserver`
 *   fires once, then disconnects. Sample homes (no `listing`) return null and fetch nothing.
 * Logic: the API decides the status (today always "not_verified", because MAPC rows carry no
 *   street address to join); the client only displays it. A failed call reads "data_unavailable".
 * Connection: `/api/listings/:id` → `building` block (backend/api.mjs); shown by StatusLabel.
 */
export function useBuildingStatus(home: Home): [React.RefObject<HTMLElement | null>, BuildingStatus | null] {
  const ref = useRef<HTMLElement | null>(null);
  const [status, setStatus] = useState<BuildingStatus | null>(null);
  const id = home.listing ? home.id : null;
  useEffect(() => {
    const element = ref.current;
    if (!id || !element) return;
    let active = true;
    const load = () => {
      if (!buildingCache.has(id))
        buildingCache.set(
          id,
          apiGet<{ building: Block<unknown> }>("/api/listings/" + encodeURIComponent(id), undefined, isListingDetail)
            .then((r) => ({ status: r.building.status, note: r.building.note }))
            .catch(() => {
              buildingCache.delete(id);
              return { status: "data_unavailable" as DataStatus, note: "Building lookup did not answer." };
            }),
        );
      buildingCache.get(id)!.then((s) => active && setStatus(s));
    };
    const observer = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting)) {
        observer.disconnect();
        load();
      }
    });
    observer.observe(element);
    return () => {
      active = false;
      observer.disconnect();
    };
  }, [id]);
  return [ref, status];
}
