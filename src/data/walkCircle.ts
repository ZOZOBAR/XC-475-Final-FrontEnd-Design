import type { Home } from "./demo";
import { evidenceMeta, type ListingEvidence } from "./listingEvidence";
import type { NearbyPlace, WalkPlacesForHome } from "./walkPlaces";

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
  /** Every place of this kind inside the 15-minute walk, nearest first (absent when unknown). */
  list?: NearbyPlace[];
  /** Set when none is inside 15 minutes: the nearest one further away. */
  beyond?: NearbyPlace | null;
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
 * @summary The walk record for one home, filled from its evidence where a routed time exists.
 * Syntax: builds a record with every category set to `unknown`, then overwrites the two it can.
 * Logic: no source is connected yet, so every home is "pending". Replace the body with a lookup
 *   into the loaded WalkCircleFile once it exists; keep the pending fallback for missing homes.
 * Connection: WalkCircle.tsx.
 */
export function getWalkCircle(home: Home, evidence?: ListingEvidence, nearby?: WalkPlacesForHome): WalkCircle {
  const places = Object.fromEntries(walkCategories.map((c) => [c.id, unknown])) as Record<WalkCategory, WalkPlace>;
  /* Syntax: `!= null` is true for a number and false for null or undefined; optional chaining
       reads nested fields safely; `for...of` walks the six place categories.
     Logic: every minute shown was routed on foot (OSRM over OpenStreetMap); a straight-line
       distance is never turned into minutes. The nearest T stop and the walk to BU's Charles
       River campus come from the listing evidence. Groceries, pharmacy, cafés, laundry, gym and
       park come from the walk-places file: the nearest one's minutes, how many are inside 15
       minutes, and the full list for the card's dropdown. A category with none in range keeps
       `nearestMinutes: null` and carries `beyond` (the nearest one further away). A category the
       file has no routed time for stays unknown ("—").
     Connection: evidence from useFullEvidence() (src/data/useListingEvidence.ts); `nearby` from
       useWalkPlaces() (src/data/walkPlaces.ts, built by scripts/import-walk-places.mjs). */
  for (const id of ["groceries", "pharmacy", "cafes", "laundry", "gym", "park"] as const) {
    const found = nearby?.[id];
    if (!found) continue;
    places[id] = found.inRange.length
      ? { count: found.inRange.length, nearestMinutes: found.inRange[0].minutes, nearestName: found.inRange[0].name, list: found.inRange }
      : { count: 0, nearestMinutes: null, nearestName: null, list: [], beyond: found.nearest };
  }
  const tStop = evidence?.nearby.tStop;
  if (tStop?.walkMin != null)
    places.tStop = { count: null, nearestMinutes: tStop.walkMin, nearestName: tStop.name ?? null };
  const bu = evidence?.commute?.destinations?.["bu-charles-river"]?.walk;
  if (bu) places.campus = { count: null, nearestMinutes: bu.min, nearestName: "BU Charles River Campus" };
  const any = places.tStop.nearestMinutes !== null || places.campus.nearestMinutes !== null || nearby !== undefined;
  return {
    homeId: home.id,
    status: any ? "ok" : "pending",
    centre: home.listing ? { lat: home.listing.latitude, lng: home.listing.longitude, approximate: true } : null,
    places,
    source: any
      ? nearby
        ? "Places: OpenStreetMap and City of Boston parks · Walking routes: OSRM"
        : "Walking routes: OSRM over OpenStreetMap · T stop and BU only so far"
      : null,
    retrievedAt: any ? (nearby?.capturedAt ?? evidenceMeta.capturedAt) : null,
  };
}
