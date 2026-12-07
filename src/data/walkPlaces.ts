/**
 * @summary Loads the places within a 15-minute walk of a listing, one file per area.
 * Syntax: a Map caches one Promise per area file, so a file is downloaded once per visit;
 *   `useWalkPlaces` is a React hook that returns undefined until the file has loaded.
 * Logic: public/walk/<area>.json holds a table of places and, per listing id, either a list of
 *   [placeIndex, minutes] pairs inside 15 minutes, or {nearest: [placeIndex, minutes]} when the
 *   category has none in range, or nothing when no walking route was found. This module turns
 *   those indexes into names. A failed download returns undefined and the cards stay "—".
 * Connection: written by scripts/import-walk-places.mjs; read by getWalkCircle() in
 *   src/data/walkCircle.ts for src/components/WalkCircle.tsx.
 */
import { useEffect, useState } from "react";
import type { Home } from "./demo";

export type NearbyPlace = { name: string; minutes: number };
export type WalkCategoryPlaces = { inRange: NearbyPlace[]; nearest: NearbyPlace | null };
export type WalkPlacesForHome = Partial<
  Record<"groceries" | "pharmacy" | "cafes" | "laundry" | "gym" | "park", WalkCategoryPlaces>
> & { capturedAt: string };

type Pair = [number, number];
type AreaFile = {
  capturedAt: string;
  places: [string, string][];
  homes: Record<string, Record<string, Pair[] | { nearest: Pair }>>;
};
const files = new Map<string, Promise<AreaFile>>();
const areaId = (name: string) => name.toLowerCase().replace(/\s+/g, "-");

function loadArea(area: string): Promise<AreaFile> {
  const id = areaId(area);
  let pending = files.get(id);
  if (!pending) {
    pending = fetch(import.meta.env.BASE_URL + "walk/" + id + ".json", { signal: AbortSignal.timeout(30000) }).then((r) => {
      if (!r.ok) throw new Error("No walk file for " + area);
      return r.json() as Promise<AreaFile>;
    });
    pending.catch(() => files.delete(id));
    files.set(id, pending);
  }
  return pending;
}

export function useWalkPlaces(home: Home): WalkPlacesForHome | undefined {
  const [found, setFound] = useState<{ id: string; value: WalkPlacesForHome } | null>(null);
  useEffect(() => {
    let active = true;
    if (!home.listing) return;
    loadArea(home.area)
      .then((file) => {
        const entry = file.homes[home.id];
        if (!active || !entry) return;
        const named = ([index, minutes]: Pair): NearbyPlace => ({ name: file.places[index]?.[0] ?? "Unnamed", minutes });
        const value: WalkPlacesForHome = { capturedAt: file.capturedAt };
        for (const [category, list] of Object.entries(entry))
          value[category as "cafes"] = Array.isArray(list)
            ? { inRange: list.map(named), nearest: null }
            : { inRange: [], nearest: named(list.nearest) };
        setFound({ id: home.id, value });
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [home.id, home.area, home.listing]);
  return found && found.id === home.id ? found.value : undefined;
}
