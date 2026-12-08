import { getJson } from "./feed";
import { isDateText, isFiniteNumber, isRecord, safeHttpUrl } from "../data/safe";

/**
 * @summary Current Boston weather mapped to one of five map presets (brief 04 §F18).
 * Syntax: `loadWeather(signal)` resolves a `Weather`; optional chaining (`?.`) walks the feed's
 *   nested `{ value, unitCode }` fields, which may be null when a sensor did not report.
 * Logic: primary source is the National Weather Service API (public domain, no key): the latest
 *   observation at Logan (KBOS); when that observation has no temperature or description the
 *   current hour of the NWS hourly forecast (found through /points) fills the gap and the label
 *   says so. If NWS fails altogether the fallback is Open-Meteo (CC BY 4.0, attributed in the
 *   strip). The reading is cached for ten minutes in localStorage so reloads and several maps on
 *   one page cost one request. Browsers do not let scripts set a User-Agent header, so the
 *   browser's own is sent; NWS accepts that for client-side use.
 * Connection: useLiveCity.ts polls this; CityMap.tsx renders the preset (tint, particles, fog,
 *   wet roads) and LiveStrip.tsx shows "Boston · 3°C · light snow · NWS 14:20".
 */
export type WeatherPreset = "clear" | "cloudy" | "rain" | "snow" | "fog";
export type Weather = {
  preset: WeatherPreset;
  windy: boolean;
  temperatureC: number | null;
  description: string | null;
  observedAt: string;
  /** Wind and gusts in km/h; null when the station did not report them (added Dec 6 for the weather card). */
  windKmh?: number | null;
  gustKmh?: number | null;
  source: "NWS" | "NWS forecast" | "Open-Meteo";
  sourceUrl: string;
};
/* Dec 7 (evening): the list of recent reports, not /latest. KBOS sends a short report every 5 minutes
   (often no wind speed) and a full one at :54; /latest also lagged ~50 minutes. 13 reports cover more
   than an hour, so a full report is always among them. */
const KBOS_RECENT = "https://api.weather.gov/stations/KBOS/observations?limit=13";
const POINT = "https://api.weather.gov/points/42.3601,-71.0589";
const OPEN_METEO =
  "https://api.open-meteo.com/v1/forecast?latitude=42.3601&longitude=-71.0589&current=temperature_2m,weather_code,wind_speed_10m,wind_gusts_10m,visibility";
const CACHE_KEY = "nestq-live-weather";
const CACHE_MS = 10 * 60000;
const nwsHeaders = { Accept: "application/geo+json" };
/** Number from a feed field, or null when it is missing or not a finite number. */
const numberOrNull = (value: unknown) => (isFiniteNumber(value) ? value : null);
/** Short text from a feed field, or null when it is missing, empty or not a string. */
const textOrNull = (value: unknown) => (typeof value === "string" && value.trim() ? value.slice(0, 120) : null);
const presets: WeatherPreset[] = ["clear", "cloudy", "rain", "snow", "fog"];
const sources: Weather["source"][] = ["NWS", "NWS forecast", "Open-Meteo"];
/**
 * @summary True when a value read back from storage (or built from a feed) is a usable Weather.
 * Syntax: a type predicate; every field is checked for its exact kind and allowed values.
 * Logic: preset and source must be from the fixed lists, windy a boolean, temperature a finite
 *   number or null, description a string or null, observedAt a parseable time, and sourceUrl an
 *   http(s) link. Anything else is rejected, so junk in localStorage["nestq-live-weather"] or
 *   from a feed can never reach render (security review F3, F4).
 * Connection: loadWeather() checks the cached reading and the freshly fetched one with this.
 */
export function isWeather(value: unknown): value is Weather {
  return (
    isRecord(value) &&
    presets.includes(value.preset as WeatherPreset) &&
    typeof value.windy === "boolean" &&
    (value.temperatureC === null || isFiniteNumber(value.temperatureC)) &&
    (value.description === null || typeof value.description === "string") &&
    isDateText(value.observedAt) &&
    sources.includes(value.source as Weather["source"]) &&
    safeHttpUrl(value.sourceUrl) !== undefined
  );
}
/**
 * @summary Chooses the preset from what the feed reported.
 * Syntax: regular expressions over the lower-cased description; numbers compared only when present.
 * Logic: visibility under 1 km is fog whatever the text says; then snow words, then rain words,
 *   then cloud cover ("mostly cloudy", "overcast", "cloudy"); everything else, including "partly
 *   cloudy" and "a few clouds", is clear. `windy` is a modifier for gusts over 35 km/h. A missing
 *   gust reading means "not windy as far as we know", never a guess.
 * Connection: exported for the unit-style checks in tests/live-city.spec.ts via the UI.
 */
export function presetFrom(input: { text: string | null; visibilityM: number | null; gustKmh: number | null }): { preset: WeatherPreset; windy: boolean } {
  const text = (input.text ?? "").toLowerCase();
  let preset: WeatherPreset = "clear";
  if (input.visibilityM !== null && input.visibilityM < 1000) preset = "fog";
  else if (/snow|sleet|flurr|ice|blizzard|wintry/.test(text)) preset = "snow";
  else if (/rain|drizzle|shower|thunder/.test(text)) preset = "rain";
  else if (/fog|mist|haze/.test(text) && input.visibilityM === null) preset = "fog";
  else if (/overcast|mostly cloudy|^cloudy|\bcloudy$/.test(text) && !/partly/.test(text)) preset = "cloudy";
  return { preset, windy: input.gustKmh !== null && input.gustKmh > 35 };
}
/** WMO weather-code groups used by Open-Meteo (fallback only). */
function wmoText(code: number | null): string | null {
  if (code === null) return null;
  if (code === 0 || code === 1) return "Clear";
  if (code === 2) return "Partly cloudy";
  if (code === 3) return "Overcast";
  if (code === 45 || code === 48) return "Fog";
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return "Snow";
  if (code >= 51 && code <= 99) return "Rain";
  return null;
}
type NwsValue = { value: number | null } | null | undefined;
type NwsObservation = {
  properties?: { timestamp?: string; textDescription?: string | null; temperature?: NwsValue; windSpeed?: NwsValue; windGust?: NwsValue; visibility?: NwsValue };
};
type NwsHourly = { properties?: { periods?: { startTime: string; temperature: number | null; temperatureUnit: string; shortForecast: string | null }[] } };
/**
 * @summary The newest value of one field among recent KBOS reports, within 90 minutes of the newest report.
 * Syntax: `pick` reads one field from a report's properties; numberOrNull/textOrNull reject junk.
 * Logic: reports arrive newest first; the first report in the window that has the field wins, so
 *   temperature and sky come from the newest report and wind from the newest report that measured it.
 *   Older than 90 minutes is too stale to show; then the value stays null.
 * Connection: fromNws() below; replaces the Dec 7 afternoon recentWind() (which read only 6 reports,
 *   all 5-minute ones without wind, so the Wind tile still showed "—").
 */
function newest<T>(reports: NonNullable<NwsObservation["properties"]>[], pick: (p: NonNullable<NwsObservation["properties"]>) => T | null): T | null {
  const cutoff = reports.length ? Date.parse(reports[0].timestamp ?? "") - 90 * 60 * 1000 : 0;
  for (const p of reports) {
    if (Date.parse(p.timestamp ?? "") < cutoff) break;
    const v = pick(p);
    if (v !== null) return v;
  }
  return null;
}
/**
 * @summary Boston weather from the most recent KBOS reports.
 * Syntax: one request for the 13 newest reports; `reports` keeps those with a real timestamp.
 * Logic: the newest report sets the time and gusts (a missing gust means it was not gusty); temperature,
 *   sky and wind each come from the newest report that has them (see newest()). A gap in temperature
 *   or sky still falls back to the hourly forecast, and a total failure to Open-Meteo (loadWeather).
 * Connection: loadWeather() below; LiveStrip.tsx, AreaRightNow.tsx and CityMap.tsx show the result.
 */
async function fromNws(signal: AbortSignal): Promise<Weather> {
  const list = await getJson<{ features?: NwsObservation[] }>(KBOS_RECENT, signal, nwsHeaders);
  const reports = (Array.isArray(list.features) ? list.features : [])
    .map((f) => f?.properties)
    .filter((p): p is NonNullable<NwsObservation["properties"]> => isRecord(p) && isDateText(p.timestamp));
  const observation = reports[0];
  // Syntax: isDateText() is "a string Date.parse understands"; numberOrNull/textOrNull coerce a
  //   field of the wrong kind to null instead of trusting it.
  // Logic: without a real timestamp the observation is junk and the feed counts as failed.
  // Connection: security review F6; a null field shows as "not reported" in LiveStrip.tsx.
  if (!isRecord(observation) || !isDateText(observation.timestamp)) throw new Error("NWS observation missing");
  let temperatureC = newest(reports, (p) => numberOrNull(p.temperature?.value)),
    description = newest(reports, (p) => textOrNull(p.textDescription)),
    source: Weather["source"] = "NWS";
  if (temperatureC === null || description === null) {
    // Sensor gap: read the current hour of the gridded forecast instead of leaving a blank.
    const point = await getJson<{ properties?: { forecastHourly?: string } }>(POINT, signal, nwsHeaders);
    // Only follow the forecast link when it stays on the NWS API host (security review F7).
    const link = point.properties?.forecastHourly;
    const hourly = typeof link === "string" && link.startsWith("https://api.weather.gov/") ? link : null;
    const first = hourly ? (await getJson<NwsHourly>(hourly, signal, nwsHeaders)).properties?.periods : undefined;
    const period = Array.isArray(first) && isRecord(first[0]) ? first[0] : undefined;
    if (period) {
      const forecast = numberOrNull(period.temperature);
      if (temperatureC === null && forecast !== null)
        temperatureC = period.temperatureUnit === "F" ? ((forecast - 32) * 5) / 9 : forecast;
      description = description ?? textOrNull(period.shortForecast);
      source = "NWS forecast";
    }
  }
  const windKmh = newest(reports, (p) => numberOrNull(p.windSpeed?.value));
  return {
    ...presetFrom({ text: description, visibilityM: numberOrNull(observation.visibility?.value), gustKmh: numberOrNull(observation.windGust?.value) }),
    temperatureC: temperatureC === null ? null : Math.round(temperatureC),
    description,
    observedAt: observation.timestamp,
    // NWS reports wind in km/h (unitCode wmoUnit:km_h-1); a missing reading stays null.
    windKmh: windKmh === null ? null : Math.round(windKmh),
    gustKmh: observation.windGust?.value == null ? null : Math.round(observation.windGust.value),
    source,
    sourceUrl: "https://www.weather.gov/documentation/services-web-api",
  };
}
type OpenMeteo = { current?: { time?: string; temperature_2m?: number | null; weather_code?: number | null; wind_speed_10m?: number | null; wind_gusts_10m?: number | null; visibility?: number | null } };
async function fromOpenMeteo(signal: AbortSignal): Promise<Weather> {
  const current = (await getJson<OpenMeteo>(OPEN_METEO, signal)).current;
  // Same rule as the NWS path: a reading without a real time is junk; odd fields become null.
  if (!isRecord(current) || !isDateText(current.time + "Z")) throw new Error("Open-Meteo reading missing");
  const description = wmoText(numberOrNull(current.weather_code));
  const temperature = numberOrNull(current.temperature_2m);
  return {
    ...presetFrom({ text: description, visibilityM: numberOrNull(current.visibility), gustKmh: numberOrNull(current.wind_gusts_10m) }),
    temperatureC: temperature === null ? null : Math.round(temperature),
    description,
    observedAt: current.time + "Z", // the request uses the API's default GMT timestamps
    windKmh: current.wind_speed_10m == null ? null : Math.round(current.wind_speed_10m),
    gustKmh: current.wind_gusts_10m == null ? null : Math.round(current.wind_gusts_10m),
    source: "Open-Meteo",
    sourceUrl: "https://open-meteo.com/",
  };
}
/**
 * @summary Current Boston weather: 10-minute browser cache, then NWS, then Open-Meteo as fallback.
 * Syntax: `localStorage` reads/writes are wrapped in try/catch; `.catch` on fromNws() switches
 *   source unless the request was aborted.
 * Logic: return a cached reading younger than CACHE_MS, else fetch NWS (KBOS observation) and
 *   fall back to Open-Meteo on failure, then cache the result for the next tab or reload.
 * Connection: polled every 10 min by useLiveCity.ts; CityMap's weather layer and LiveStrip read it.
 */
export async function loadWeather(signal: AbortSignal): Promise<Weather> {
  try {
    // Syntax: JSON.parse result is `unknown` until isRecord/isWeather prove its shape.
    // Logic: a cached reading is used only when it is younger than CACHE_MS, not from the
    //   future, and a complete Weather; anything else is ignored and refetched.
    // Connection: written a few lines below; security review F3.
    const cached: unknown = JSON.parse(localStorage.getItem(CACHE_KEY) ?? "null");
    if (isRecord(cached) && isFiniteNumber(cached.at) && isWeather(cached.weather)) {
      const age = Date.now() - cached.at;
      if (age >= 0 && age < CACHE_MS) return cached.weather;
    }
  } catch {
    /* Optional storage or unreadable cache: fall through to the network. */
  }
  const weather = await fromNws(signal).catch((error) => {
    if (signal.aborted) throw error;
    return fromOpenMeteo(signal);
  });
  if (!isWeather(weather)) throw new Error("Weather reading is not valid");
  // Logic (Dec 7 evening): a reading without wind is shown but not cached, so the next poll or
  //   reload tries again instead of keeping "—" for ten minutes.
  if (weather.windKmh == null) return weather;
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify({ at: Date.now(), weather }));
  } catch {
    /* Optional storage. */
  }
  return weather;
}

/** Rain for the weather card: this hour's modelled amount and the chance of rain (Dec 7). */
export type Rain = { mmPerHour: number | null; chancePct: number | null; hourStart: string; source: "Open-Meteo" | "NWS" };
const OPEN_METEO_RAIN =
  "https://api.open-meteo.com/v1/forecast?latitude=42.3601&longitude=-71.0589&hourly=precipitation,precipitation_probability&forecast_hours=1";
type OpenMeteoHourly = { hourly?: { time?: unknown[]; precipitation?: unknown[]; precipitation_probability?: unknown[] } };
/**
 * @summary This hour's rain over Boston from Open-Meteo: amount (mm in the hour) and chance (%).
 * Syntax: one hourly request limited to the current hour (`forecast_hours=1`); fields of the wrong
 *   kind become null through numberOrNull, as in the rest of this file.
 * Logic (Dec 7, Siyu): NWS reports gusts only when it is gusty, so that tile was "—" most of the
 *   time. Rain always has something true to show: the amount when it is raining, else the chance.
 *   It is the model's value for the hour, not a rain gauge; the card's source line says Open-Meteo.
 * Connection: AreaRightNow.tsx weather card (rain tile); host already allowed in index.html CSP.
 */
export async function loadRain(signal: AbortSignal): Promise<Rain> {
  // Dec 7: Open-Meteo's free tier has a daily cap per IP; when it refuses, fall back to NWS.
  return rainFromOpenMeteo(signal).catch((e) => {
    if (signal.aborted) throw e;
    return rainFromNws(signal);
  });
}
async function rainFromOpenMeteo(signal: AbortSignal): Promise<Rain> {
  const hourly = (await getJson<OpenMeteoHourly>(OPEN_METEO_RAIN, signal)).hourly;
  const time = Array.isArray(hourly?.time) ? hourly.time[0] : undefined;
  if (!isRecord(hourly) || typeof time !== "string" || !isDateText(time + "Z")) throw new Error("Open-Meteo rain missing");
  const mm = numberOrNull(Array.isArray(hourly.precipitation) ? hourly.precipitation[0] : null);
  const pct = numberOrNull(Array.isArray(hourly.precipitation_probability) ? hourly.precipitation_probability[0] : null);
  return { mmPerHour: mm === null ? null : Math.round(mm * 10) / 10, chancePct: pct === null ? null : Math.round(pct), hourStart: time + "Z", source: "Open-Meteo" };
}
/**
 * @summary Fallback: the chance of rain for this hour from the NWS hourly forecast (no amount).
 * Syntax: follows the point's forecastHourly link only on the NWS host (security review F7).
 * Logic: NWS publishes probabilityOfPrecipitation per hour; the amount stays null, so the tile shows
 *   the chance and its word. Connection: loadRain above.
 */
async function rainFromNws(signal: AbortSignal): Promise<Rain> {
  const point = await getJson<{ properties?: { forecastHourly?: string } }>(POINT, signal, nwsHeaders);
  const link = point.properties?.forecastHourly;
  if (typeof link !== "string" || !link.startsWith("https://api.weather.gov/")) throw new Error("NWS hourly link missing");
  const periods = (await getJson<{ properties?: { periods?: unknown[] } }>(link, signal, nwsHeaders)).properties?.periods;
  const first = Array.isArray(periods) && isRecord(periods[0]) ? (periods[0] as Record<string, unknown>) : null;
  const start = first?.startTime;
  if (!first || typeof start !== "string" || !isDateText(start)) throw new Error("NWS hourly period missing");
  const pop = isRecord(first.probabilityOfPrecipitation) ? numberOrNull(first.probabilityOfPrecipitation.value) : null;
  return { mmPerHour: null, chancePct: pop === null ? null : Math.round(pop), hourStart: start, source: "NWS" };
}
