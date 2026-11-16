/**
 * @summary Small guards for values that come from outside the code: API responses, third-party
 *   feeds, the URL and browser storage (docs/security-review.md F3–F6, F10).
 * Syntax: `unknown` forces a check before use; `value is T` is a type predicate, so after the
 *   check TypeScript treats the value as `T`; `new URL()` throws on text that is not a URL.
 * Logic: nothing here trusts its input. `safeHttpUrl` returns a link target only when it parses
 *   as http: or https:, so a `javascript:`, `data:` or malformed value from data can never become
 *   an `href`. `streetViewUrl` builds the one Google Maps link the app uses from two checked
 *   numbers. The `is…` helpers are the shape checks the fetch code uses to tell a real answer
 *   from junk.
 * Connection: every `href` built from data calls `safeHttpUrl` (screens.tsx, LandlordLab.tsx and
 *   the map, dashboard, record and live-strip components); src/data/api.ts and src/live/*.ts use
 *   the shape helpers. If `safeHttpUrl` is removed, data-driven links go back to being trusted.
 */
export const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);
export const isFiniteNumber = (value: unknown): value is number =>
  typeof value === "number" && Number.isFinite(value);
/** A [longitude, latitude] pair inside the valid WGS84 range. */
export const isLngLat = (longitude: unknown, latitude: unknown): boolean =>
  isFiniteNumber(longitude) && isFiniteNumber(latitude) && Math.abs(longitude) <= 180 && Math.abs(latitude) <= 90;
/** A string that `Date.parse` understands (ISO timestamps from the feeds). */
export const isDateText = (value: unknown): value is string =>
  typeof value === "string" && value.length <= 40 && Number.isFinite(Date.parse(value));

/**
 * @summary Returns `value` when it is an absolute http(s) URL, otherwise `undefined`.
 * Syntax: the return type `string | undefined` fits React's `href` prop directly: an anchor
 *   whose `href` is undefined renders as plain, unclickable text.
 * Logic: only strings up to 2,048 characters are considered; `new URL(value)` must succeed
 *   without a base (so relative paths and bare words fail) and the protocol must be exactly
 *   "http:" or "https:".
 * Connection: used as `href={safeHttpUrl(source.url)}` wherever a link comes from the API, a
 *   bundled data file, a live feed or storage.
 */
export function safeHttpUrl(value: unknown): string | undefined {
  if (typeof value !== "string" || value.length > 2048) return undefined;
  try {
    const url = new URL(value);
    return url.protocol === "http:" || url.protocol === "https:" ? value : undefined;
  } catch {
    return undefined;
  }
}

/**
 * @summary Google Maps Street View link for a point, or `undefined` when the point is not valid.
 * Syntax: template literal with two numbers; `isLngLat` rejects strings, NaN and out-of-range.
 * Logic: the host and path are fixed; only two checked numbers are inserted, so data can never
 *   change where the link goes.
 * Connection: the "See the street" links on listing cards (screens.tsx) and in the map's walk
 *   HUD and home preview (CityMap.tsx). No API key, nothing embedded.
 */
export function streetViewUrl(latitude: unknown, longitude: unknown): string | undefined {
  if (!isLngLat(longitude, latitude)) return undefined;
  return `https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=${latitude},${longitude}`;
}
