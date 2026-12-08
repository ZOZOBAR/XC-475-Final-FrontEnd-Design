/* Shared by the Neighborhoods live cards (AreaRightNow.tsx) and Home's live area card
   (HomeFeatures.tsx), moved here on Dec 7 evening so both show the same station and the same sky
   icon (lint: component files export components only). */
/**
 * @summary Per-area anchor for the live cards: the main T station and the point bikes are measured from.
 * Syntax: a lookup by area name. Logic: one station per area keeps the cards simple; ids are MBTA
 *   parent stations. Connection: AreaRightNow below.
 */
export const anchors: Record<string, { stop: string; stopName: string; lat: number; lng: number }> = {
  Fenway: { stop: "place-kencl", stopName: "Kenmore", lat: 42.3489, lng: -71.0952 },
  Allston: { stop: "place-harvd", stopName: "Harvard Ave", lat: 42.3503, lng: -71.131 },
  Brighton: { stop: "place-wrnst", stopName: "Warren St", lat: 42.3488, lng: -71.1404 },
  "Mission Hill": { stop: "place-brmnl", stopName: "Brigham Circle", lat: 42.3342, lng: -71.1047 },
  // Back Bay: Copley, id checked against api-v3.mbta.com/stops/place-coecl on 2026-12-06.
  "Back Bay": { stop: "place-coecl", stopName: "Copley", lat: 42.35, lng: -71.0775 },
  Brookline: { stop: "place-cool", stopName: "Coolidge Corner", lat: 42.342, lng: -71.1211 },
};

/**
 * @summary Picks the weather icon from what the feed says the sky is doing.
 * Syntax: regular expressions over the lower-cased NWS / Open-Meteo description; `night` comes
 *   from the sunrise/sunset maths in the component.
 * Logic: storms, snow, rain and fog first; then overcast or mostly cloudy = a cloud; partly cloudy
 *   = sun behind a cloud by day, a cloud at night; mostly sunny / a few clouds = small cloud by day,
 *   moon at night; clear or fair = sun by day, moon at night.
 *   No description yet = the old day/night icon, so the card never shows a sky the feed did not report.
 *   Day vs night stays visible in the DAY / NIGHT tag of the daylight bar.
 * Connection: weather card (748:962) and the Weather row of the status card; PNGs in
 *   public/design/emoji (Fluent Emoji 3D, MIT).
 */
export function skyIcon(desc: string | null, night: boolean): string {
  const t = (desc ?? "").toLowerCase();
  if (/thunder|t-storm|lightning/.test(t)) return "cloud_with_lightning_and_rain_3d.png";
  if (/snow|sleet|flurr|ice|blizzard|wintry/.test(t)) return "cloud_with_snow_3d.png";
  if (/rain|drizzle|shower/.test(t)) return night || !/chance|slight|showers|partly/.test(t) ? "cloud_with_rain_3d.png" : "sun_behind_rain_cloud_3d.png";
  if (/fog|mist|haze|smoke/.test(t)) return "fog_3d.png";
  if (/overcast|mostly cloudy|^cloudy|\bcloudy$/.test(t) && !/partly/.test(t)) return "cloud_3d.png";
  if (/mostly sunny|mostly clear|few clouds/.test(t)) return night ? "crescent_moon_3d.png" : "sun_behind_small_cloud_3d.png";
  if (/partly|scattered/.test(t)) return night ? "cloud_3d.png" : "sun_behind_cloud_3d.png";
  return night ? "crescent_moon_3d.png" : "sun_3d.png";
}
