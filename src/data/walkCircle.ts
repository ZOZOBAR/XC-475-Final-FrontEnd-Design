import type { Home } from "./demo";

/**
 * @summary Data contract for the "Within a 15-minute walk" section (reserved, Dec 5).
 * Syntax: TypeScript types plus one getter; `null` means "no source yet", never zero.
 * Logic: per home, how many places of each kind are within a 15-minute walk and how many minutes
 *   to the nearest one. Walk minutes are unknown unless a routing source says otherwise
 *   (CLAUDE.md data rules), so until the data team connects one, getWalkCircle() returns a
 *   "pending" record and the UI shows no numbers.
 * Connection: read by src/components/WalkCircle.tsx (Property page). To fill it, a script in
 *   scripts/ should write public/data/walk-circle.json (shape: WalkCircleFile) with a manifest
 *   (source URL, licence, retrievedAt, sha256). Suggested sources: OpenStreetMap places via
 *   Overpass + a walking-route service (OpenRouteService or Valhalla); any key stays in the Worker.
 */
export type WalkCategory =
  | "groceries"
  | "pharmacy"
  | "cafes"
  | "laundry"
  | "gym"
  | "park"
  | "tStop"
  | "campus";

export type WalkPlace = {
  /** Places of this kind inside the 15-minute walk area; null = unknown. */
  count: number | null;
  /** Minutes on foot to the nearest one; null = unknown. */
  nearestMinutes: number | null;
  /** Name of the nearest one, e.g. "Star Market"; null = unknown. */
  nearestName: string | null;
};

export type WalkCircle = {
  homeId: string;
  status: "pending" | "ok" | "unavailable";
  /** Where the walk is measured from. Listing coordinates are approximate. */
  centre: { lat: number; lng: number; approximate: boolean } | null;
  places: Record<WalkCategory, WalkPlace>;
  source: string | null;
  retrievedAt: string | null;
};

/** The file a data script will write: one record per home id. */
export type WalkCircleFile = { schemaVersion: 1; homes: Record<string, WalkCircle> };

export const walkCategories: { id: WalkCategory; label: string; icon: string }[] = [
  { id: "groceries", label: "Groceries", icon: "shopping_cart_3d.png" },
  { id: "pharmacy", label: "Pharmacy", icon: "pill_3d.png" },
  { id: "cafes", label: "Cafés", icon: "hot_beverage_3d.png" },
  { id: "laundry", label: "Laundry", icon: "basket_3d.png" },
  { id: "gym", label: "Gym", icon: "flexed_biceps_3d.png" },
  { id: "park", label: "Park", icon: "deciduous_tree_3d.png" },
  { id: "tStop", label: "T stop", icon: "station_3d.png" },
  { id: "campus", label: "BU", icon: "graduation_cap_3d.png" },
];

const unknown: WalkPlace = { count: null, nearestMinutes: null, nearestName: null };

/**
 * Syntax: builds a record with every category set to `unknown`.
 * Logic: no source is connected yet, so every home is "pending". Replace the body with a lookup
 *   into the loaded WalkCircleFile once it exists; keep the pending fallback for missing homes.
 * Connection: WalkCircle.tsx.
 */
export function getWalkCircle(home: Home): WalkCircle {
  return {
    homeId: home.id,
    status: "pending",
    centre: null,
    places: Object.fromEntries(walkCategories.map((c) => [c.id, unknown])) as Record<WalkCategory, WalkPlace>,
    source: null,
    retrievedAt: null,
  };
}
