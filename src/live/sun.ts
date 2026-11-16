/**
 * @summary Sunrise and sunset for a place and date, computed in the browser (brief 04 §F19).
 * Syntax: plain trigonometry on degrees (`sinD`, `cosD` convert to radians); `Intl.DateTimeFormat`
 *   with `timeZone` reads the calendar date as it is in Boston, whatever the viewer's own zone.
 * Logic: the standard almanac sunrise equation (zenith 90.833° for refraction and the sun's
 *   radius): day of year → sun's mean anomaly → true longitude → right ascension and declination
 *   → local hour angle → UTC hour. Accurate to about a minute or two at Boston's latitude, which
 *   is enough to pick a palette. Returns null for either time on a polar day/night.
 * Connection: CityMap.tsx picks the day / dusk / night palette from `dayPhase`; LiveStrip.tsx
 *   shows the two times labelled "computed". No network call and no dependency.
 */
export const BOSTON = { latitude: 42.3601, longitude: -71.0589, timeZone: "America/New_York" };
export type SunTimes = { sunrise: Date | null; sunset: Date | null };
export type DayPhase = "day" | "dusk" | "night";
const rad = Math.PI / 180;
const sinD = (d: number) => Math.sin(d * rad),
  cosD = (d: number) => Math.cos(d * rad),
  norm = (v: number, m: number) => ((v % m) + m) % m;
/** Calendar year, month and day in the given time zone. */
function localDate(now: Date, timeZone: string): [number, number, number] {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(now);
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value);
  return [get("year"), get("month"), get("day")];
}
function eventUtcHour(dayOfYear: number, latitude: number, longitude: number, rising: boolean): number | null {
  const lngHour = longitude / 15;
  const t = dayOfYear + ((rising ? 6 : 18) - lngHour) / 24;
  const anomaly = 0.9856 * t - 3.289;
  const sunLong = norm(anomaly + 1.916 * sinD(anomaly) + 0.02 * sinD(2 * anomaly) + 282.634, 360);
  let ascension = norm(Math.atan(0.91764 * Math.tan(sunLong * rad)) / rad, 360);
  // Right ascension must sit in the same quadrant as the sun's longitude.
  ascension = (ascension + Math.floor(sunLong / 90) * 90 - Math.floor(ascension / 90) * 90) / 15;
  const sinDec = 0.39782 * sinD(sunLong),
    cosDec = Math.cos(Math.asin(sinDec));
  const cosHour = (cosD(90.833) - sinDec * sinD(latitude)) / (cosDec * cosD(latitude));
  if (cosHour > 1 || cosHour < -1) return null;
  const hourAngle = (rising ? 360 - Math.acos(cosHour) / rad : Math.acos(cosHour) / rad) / 15;
  return norm(hourAngle + ascension - 0.06571 * t - 6.622 - lngHour, 24);
}
/**
 * @summary Sunrise and sunset (as Date objects) for the place's local calendar day.
 * Syntax: default parameter `place = BOSTON`; `Date.UTC` builds UTC timestamps from date parts.
 * Logic: get the local date, compute day of year, ask eventUtcHour() for each event, and push a
 *   sunset past midnight UTC onto the next UTC day. Null when the sun does not rise/set.
 * Connection: CityMap.tsx memoizes it per clock tick for dayPhase() and LiveStrip.tsx's sun item.
 */
export function sunTimes(now: Date, place = BOSTON): SunTimes {
  const [year, month, day] = localDate(now, place.timeZone);
  const dayOfYear = Math.round((Date.UTC(year, month - 1, day) - Date.UTC(year, 0, 0)) / 86400000);
  const at = (rising: boolean) => {
    const hour = eventUtcHour(dayOfYear, place.latitude, place.longitude, rising);
    if (hour === null) return null;
    // West of Greenwich a late-afternoon local sunset can fall after 00:00 UTC, i.e. the next UTC day.
    const next = !rising && hour < 12 && place.longitude < 0 ? 1 : 0;
    return new Date(Date.UTC(year, month - 1, day + next) + hour * 3600000);
  };
  return { sunrise: at(true), sunset: at(false) };
}
/**
 * @summary Day, dusk or night for the map palette.
 * Syntax: millisecond arithmetic on `Date.getTime()`; `TWILIGHT` is 40 minutes either side.
 * Logic: within 40 minutes of sunrise or sunset is "dusk" (also used for dawn, the same warm
 *   low-light palette); darker than that is "night"; otherwise "day". Unknown times read as day.
 * Connection: CityMap.tsx when the time toggle is on "auto".
 */
const TWILIGHT = 40 * 60000;
export function dayPhase(now: Date, times: SunTimes): DayPhase {
  if (!times.sunrise || !times.sunset) return "day";
  const t = now.getTime(),
    rise = times.sunrise.getTime(),
    set = times.sunset.getTime();
  if (Math.abs(t - rise) <= TWILIGHT || Math.abs(t - set) <= TWILIGHT) return "dusk";
  return t < rise || t > set ? "night" : "day";
}
/**
 * @summary "06:27" style clock time in Boston's zone; "—" when the date is not a real time.
 * Syntax: `Number.isNaN(date.getTime())` is the test for an invalid Date; `Intl.DateTimeFormat`
 *   with `timeZone` formats in Boston's zone whatever the viewer's zone is.
 * Logic: `format()` throws RangeError on an invalid Date, and this runs during render, so a
 *   feed timestamp that is not a date used to take the whole page down (security review F3).
 *   An invalid date now prints a dash.
 * Connection: LiveStrip.tsx (update stamps, sun times) and CityMap.tsx (weather line).
 */
export const bostonClock = (date: Date) =>
  Number.isNaN(date.getTime())
    ? "—"
    : new Intl.DateTimeFormat("en-GB", { timeZone: BOSTON.timeZone, hour: "2-digit", minute: "2-digit", hour12: false }).format(date);
