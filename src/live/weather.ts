import { getJson } from "./feed";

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
const KBOS = "https://api.weather.gov/stations/KBOS/observations/latest";
const POINT = "https://api.weather.gov/points/42.3601,-71.0589";
const OPEN_METEO =
  "https://api.open-meteo.com/v1/forecast?latitude=42.3601&longitude=-71.0589&current=temperature_2m,weather_code,wind_speed_10m,wind_gusts_10m,visibility";
const CACHE_KEY = "nestq-live-weather";
const CACHE_MS = 10 * 60000;
const nwsHeaders = { Accept: "application/geo+json" };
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
async function fromNws(signal: AbortSignal): Promise<Weather> {
  const observation = (await getJson<NwsObservation>(KBOS, signal, nwsHeaders)).properties;
  if (!observation?.timestamp) throw new Error("NWS observation missing");
  let temperatureC = observation.temperature?.value ?? null,
    description = observation.textDescription || null,
    source: Weather["source"] = "NWS";
  if (temperatureC === null || description === null) {
    // Sensor gap: read the current hour of the gridded forecast instead of leaving a blank.
    const point = await getJson<{ properties?: { forecastHourly?: string } }>(POINT, signal, nwsHeaders);
    const hourly = point.properties?.forecastHourly;
    const period = hourly ? (await getJson<NwsHourly>(hourly, signal, nwsHeaders)).properties?.periods?.[0] : undefined;
    if (period) {
      if (temperatureC === null && period.temperature !== null)
        temperatureC = period.temperatureUnit === "F" ? ((period.temperature - 32) * 5) / 9 : period.temperature;
      description = description ?? period.shortForecast;
      source = "NWS forecast";
    }
  }
  return {
    ...presetFrom({ text: description, visibilityM: observation.visibility?.value ?? null, gustKmh: observation.windGust?.value ?? null }),
    temperatureC: temperatureC === null ? null : Math.round(temperatureC),
    description,
    observedAt: observation.timestamp,
    // NWS reports wind in km/h (unitCode wmoUnit:km_h-1); a missing reading stays null.
    windKmh: observation.windSpeed?.value == null ? null : Math.round(observation.windSpeed.value),
    gustKmh: observation.windGust?.value == null ? null : Math.round(observation.windGust.value),
    source,
    sourceUrl: "https://www.weather.gov/documentation/services-web-api",
  };
}
type OpenMeteo = { current?: { time?: string; temperature_2m?: number | null; weather_code?: number | null; wind_speed_10m?: number | null; wind_gusts_10m?: number | null; visibility?: number | null } };
async function fromOpenMeteo(signal: AbortSignal): Promise<Weather> {
  const current = (await getJson<OpenMeteo>(OPEN_METEO, signal)).current;
  if (!current?.time) throw new Error("Open-Meteo reading missing");
  const description = wmoText(current.weather_code ?? null);
  return {
    ...presetFrom({ text: description, visibilityM: current.visibility ?? null, gustKmh: current.wind_gusts_10m ?? null }),
    temperatureC: current.temperature_2m == null ? null : Math.round(current.temperature_2m),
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
    const cached = JSON.parse(localStorage.getItem(CACHE_KEY) ?? "null") as { at: number; weather: Weather } | null;
    if (cached && Date.now() - cached.at < CACHE_MS) return cached.weather;
  } catch {
    /* Optional storage: fall through to the network. */
  }
  const weather = await fromNws(signal).catch((error) => {
    if (signal.aborted) throw error;
    return fromOpenMeteo(signal);
  });
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify({ at: Date.now(), weather }));
  } catch {
    /* Optional storage. */
  }
  return weather;
}
