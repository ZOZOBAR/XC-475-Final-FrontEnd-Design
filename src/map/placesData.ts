import { isFiniteNumber, isRecord } from "../data/safe";

/**
 * @summary The place cards' data: types, the on-demand loader and the small pure helpers the
 *   card needs (open now, distance, labels). Brief 18 §4c.
 * Syntax: TypeScript types mirror the compact file scripts/prewrite-places.mjs writes; `fetch`
 *   of a static file under the site's own base URL; a Map caches one promise per area.
 * Logic: an area's file is fetched the first time the area is live with the feature on, never at
 *   page load. Rows that are not shaped like a place are dropped, not repaired. A failed fetch
 *   is not cached, so the next visit to the area tries again. Every fact carries `source`:
 *   "osm" (OpenStreetMap) or the address of the web page whose cited passage supports it.
 * Connection: src/map/Places.tsx (loader), src/map/PlaceCard.tsx (helpers),
 *   src/map/placesLayer.ts (kinds); files in public/places/.
 */
export type PlaceKind = "food" | "coffee" | "bar" | "shop" | "groceries" | "pharmacy" | "hotel" | "culture";
export type PlaceStatus = "full" | "partial" | "osm-only" | "unconfirmed" | "closed";
export type Week = Record<(typeof DAYS)[number], string>;
export type PlaceSource = { url: string; title: string; site: string; pageDate: string | null; retrieved: string };
export type Place = {
  id: string;
  osm: string;
  name: string;
  kind: PlaceKind;
  lng: number;
  lat: number;
  status: PlaceStatus;
  /** The day the AI text was written, or null when the place has OpenStreetMap facts only. */
  written: string | null;
  facts: {
    hours?: { week?: Week; text?: string; source: string };
    address?: { text: string; source: string };
    kind?: { text: string; source: string };
    price?: { text: string; source: string };
  };
  description: string | null;
  sources: PlaceSource[];
  website: string | null;
  phone: string | null;
  cuisine: string | null;
  osmKind: string | null;
};
export type AreaPlaces = { area: string; osmRetrievedAt: string; osmLicence: string; model: string | null; writtenAt: string | null; places: Place[] };

export const DAYS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"] as const;
export const DAY_NAMES: Record<(typeof DAYS)[number], string> = { mon: "Monday", tue: "Tuesday", wed: "Wednesday", thu: "Thursday", fri: "Friday", sat: "Saturday", sun: "Sunday" };
/** The kinds in legend order, with the words and the calm colour each marker uses. */
export const KINDS: { id: PlaceKind; label: string; colour: string }[] = [
  { id: "food", label: "Food", colour: "#B4532F" },
  { id: "coffee", label: "Coffee", colour: "#7A5236" },
  { id: "bar", label: "Bars", colour: "#6E4A82" },
  { id: "groceries", label: "Groceries", colour: "#1F6B45" },
  { id: "shop", label: "Shops", colour: "#3F5FA0" },
  { id: "pharmacy", label: "Pharmacy", colour: "#A63446" },
  { id: "hotel", label: "Hotels", colour: "#2F6D7D" },
  { id: "culture", label: "Venues", colour: "#8A6417" },
];
const KIND_IDS = new Set<string>(KINDS.map((k) => k.id));
const STATUSES = new Set<string>(["full", "partial", "osm-only", "unconfirmed", "closed"]);

const cache = new Map<string, Promise<AreaPlaces>>();
/**
 * @summary Fetches one area's places once.
 * Syntax: `import.meta.env.BASE_URL` is the site's base path ("/" locally, "/repo/" on Pages).
 * Logic: shape-check each row; drop the promise from the cache when the fetch fails.
 * Connection: Places.tsx calls this when the area becomes live.
 */
export function loadPlaces(areaId: string): Promise<AreaPlaces> {
  let wait = cache.get(areaId);
  if (!wait) {
    wait = fetch(`${import.meta.env.BASE_URL}places/${encodeURIComponent(areaId)}.json`)
      .then((response) => {
        if (!response.ok) throw new Error(`places file answered ${response.status}`);
        return response.json() as Promise<unknown>;
      })
      .then((raw) => {
        if (!isRecord(raw) || !Array.isArray(raw.places)) throw new Error("places file has an unexpected shape");
        const places = (raw.places as unknown[]).filter(
          (p): p is Place => isRecord(p) && typeof p.id === "string" && typeof p.name === "string" && KIND_IDS.has(String(p.kind)) && STATUSES.has(String(p.status)) && isFiniteNumber(p.lng) && isFiniteNumber(p.lat) && isRecord(p.facts) && Array.isArray(p.sources),
        );
        return { area: areaId, osmRetrievedAt: String(raw.osmRetrievedAt ?? ""), osmLicence: String(raw.osmLicence ?? ""), model: typeof raw.model === "string" ? raw.model : null, writtenAt: typeof raw.writtenAt === "string" ? raw.writtenAt : null, places };
      });
    cache.set(areaId, wait);
    wait.catch(() => cache.delete(areaId));
  }
  return wait;
}

/** Syntax: "2026-12-10" or a full timestamp in, "Dec 10, 2026" out; anything unreadable gives
 *  "no date given" (the chat's wording).
 *  Logic: a stored day is written out as it is (UTC, so it never shifts with the visitor's time
 *  zone); a full timestamp is shown as the day it was in Boston. */
export function dayText(iso: string | null | undefined): string {
  const t = iso ? Date.parse(iso) : NaN;
  if (!Number.isFinite(t)) return "no date given";
  return new Date(t).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: iso && iso.length > 10 ? "America/New_York" : "UTC" });
}

/** Syntax: "07:00-18:00,19:00-22:00" in, "7 am – 6 pm, 7 pm – 10 pm" out; "closed" stays "Closed". */
export function hoursText(value: string): string {
  if (value === "closed") return "Closed";
  if (value === "00:00-24:00") return "Open 24 hours";
  const clock = (t: string) => {
    const [h, m] = t.split(":").map(Number);
    const hour = h % 24;
    return `${hour % 12 === 0 ? 12 : hour % 12}${m ? ":" + String(m).padStart(2, "0") : ""} ${hour < 12 ? "am" : "pm"}`;
  };
  return value.split(",").map((range) => range.split("-").map(clock).join(" – ")).join(", ");
}

/**
 * @summary Boston's weekday and minute of the day for a moment in time.
 * Syntax: `Intl.DateTimeFormat(..., { timeZone: "America/New_York" }).formatToParts` gives the
 *   weekday and clock in Boston whatever the visitor's own time zone is.
 */
export function bostonNow(now: Date): { day: (typeof DAYS)[number]; minutes: number } {
  const parts = new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", weekday: "short", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(now);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
  const day = get("weekday").toLowerCase().slice(0, 3) as (typeof DAYS)[number];
  return { day: DAYS.includes(day) ? day : "mon", minutes: Number(get("hour")) * 60 + Number(get("minute")) };
}

/**
 * @summary "Open now" or "Closed now" from stored weekly hours, or null when it cannot be sure.
 * Syntax: a week object and a Date in; `{ open, until }` or null out.
 * Logic: only a complete, well-formed week is used. Today's ranges are checked, and yesterday's
 *   when one runs past midnight ("17:00-02:00"). The answer is a reading of the stored hours, not
 *   a live status: the card says so next to it.
 * Connection: PlaceCard.tsx; hours come from checkPlace() in backend/places-check.mjs.
 */
export function openNow(week: Week | undefined, now: Date): { open: boolean; until: string | null } | null {
  if (!week || !DAYS.every((d) => /^(closed|\d\d:\d\d-\d\d:\d\d(,\d\d:\d\d-\d\d:\d\d)*)$/.test(week[d] ?? ""))) return null;
  const { day, minutes } = bostonNow(now);
  const ranges = (d: (typeof DAYS)[number]) =>
    week[d] === "closed" ? [] : week[d].split(",").map((r) => r.split("-").map((t) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5))) as [number, number]);
  for (const [from, to] of ranges(day)) {
    const end = to <= from ? to + 1440 : to;
    if (minutes >= from && minutes < end) return { open: true, until: hoursText(`${String(Math.floor(to / 60) % 24).padStart(2, "0")}:${String(to % 60).padStart(2, "0")}-00:00`).split(" – ")[0] };
  }
  const yesterday = DAYS[(DAYS.indexOf(day) + 6) % 7];
  for (const [from, to] of ranges(yesterday)) if (to <= from && minutes < to) return { open: true, until: hoursText(`${String(Math.floor(to / 60)).padStart(2, "0")}:${String(to % 60).padStart(2, "0")}-00:00`).split(" – ")[0] };
  return { open: false, until: null };
}

/** Syntax: haversine metres between two [lng, lat] points. Connection: the card's "from here" line. */
export function straightLineM(a: [number, number], b: [number, number]): number {
  const rad = Math.PI / 180;
  const s = Math.sin(((b[1] - a[1]) * rad) / 2) ** 2 + Math.cos(a[1] * rad) * Math.cos(b[1] * rad) * Math.sin(((b[0] - a[0]) * rad) / 2) ** 2;
  return 2 * 6371000 * Math.asin(Math.sqrt(s));
}
