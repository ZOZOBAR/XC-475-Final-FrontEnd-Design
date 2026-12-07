import { useEffect, useState } from "react";
import { loadAlerts, loadArrivals, lineName, type Arrival, type TransitAlert } from "../live/mbta";
import { loadRain, loadWeather, type Rain, type Weather } from "../live/weather";
import { loadDocks, type Dock } from "../live/bluebikes";
import { liveEnabled } from "../live/feed";
import { bostonClock, sunTimes } from "../live/sun";
import { getInterfaceHomes } from "../data/demo";

const emoji = (file: string) => import.meta.env.BASE_URL + "design/emoji/" + file;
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
function skyIcon(desc: string | null, night: boolean): string {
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

/**
 * @summary Per-area anchor for the live cards: the main T station and the point bikes are measured from.
 * Syntax: a lookup by area name. Logic: one station per area keeps the cards simple; ids are MBTA
 *   parent stations. Connection: AreaRightNow below.
 */
const anchors: Record<string, { stop: string; stopName: string; lat: number; lng: number }> = {
  Fenway: { stop: "place-kencl", stopName: "Kenmore", lat: 42.3489, lng: -71.0952 },
  Allston: { stop: "place-harvd", stopName: "Harvard Ave", lat: 42.3503, lng: -71.131 },
  Brighton: { stop: "place-wrnst", stopName: "Warren St", lat: 42.3488, lng: -71.1404 },
  "Mission Hill": { stop: "place-brmnl", stopName: "Brigham Circle", lat: 42.3342, lng: -71.1047 },
  // Back Bay: Copley, id checked against api-v3.mbta.com/stops/place-coecl on 2026-12-06.
  "Back Bay": { stop: "place-coecl", stopName: "Copley", lat: 42.35, lng: -71.0775 },
  Brookline: { stop: "place-cool", stopName: "Coolidge Corner", lat: 42.342, lng: -71.1211 },
};

type Feed<T> = { data: T | null; at: number | null; failed: boolean };
const empty = <T,>(): Feed<T> => ({ data: null, at: null, failed: false });
const minutesUntil = (iso: string) => Math.max(0, Math.round((Date.parse(iso) - Date.now()) / 60000));
const ago = (at: number | null) => {
  if (at === null) return "";
  const m = Math.max(0, Math.round((Date.now() - at) / 60000));
  return m === 0 ? "JUST NOW" : m + " MIN AGO";
};
const metres = (a: { lat: number; lng: number }, b: { latitude: number; longitude: number }) =>
  Math.hypot((a.lat - b.latitude) * 111320, (a.lng - b.longitude) * 82000);

/**
 * @summary "<Area> right now": live trains, weather, daylight, bikes, plus the rent snapshot.
 * Syntax: one effect loads four public feeds (MBTA, NWS, Bluebikes; daylight is computed) and
 *   refreshes every 60 s while the tab is visible; each feed keeps its own state so one failure
 *   never blanks the others.
 * Logic: Flighty-style bento. First card states the situation in plain words; the others show one
 *   big number each, and every card ends with its source and age in small caps. Rent uses the
 *   dated MAPC listing snapshot (a sample, not a market median). Nothing is invented: a feed that
 *   fails shows "Not available right now".
 * Connection: rendered by GuideSections in src/pages/NeighborhoodsPage.tsx; feeds in src/live/;
 *   styles in redesign-pages.css §21; Figma 04v4 · Neighborhoods.
 */
export function AreaRightNow({ area }: { area: string }) {
  const anchor = anchors[area] ?? anchors.Fenway;
  const [arrivals, setArrivals] = useState<Feed<Arrival[]>>(empty);
  const [alerts, setAlerts] = useState<Feed<TransitAlert[]>>(empty);
  const [weather, setWeather] = useState<Feed<Weather>>(empty);
  const [rain, setRain] = useState<Feed<Rain>>(empty);
  const [docks, setDocks] = useState<Feed<Dock[]>>(empty);
  const [now, setNow] = useState(() => Date.now());
  const on = liveEnabled();

  useEffect(() => {
    if (!on) return;
    const ctrl = new AbortController();
    const run = <T,>(p: Promise<T>, set: (f: Feed<T>) => void) =>
      p.then((data) => set({ data, at: Date.now(), failed: false })).catch(() => {
        if (!ctrl.signal.aborted) set({ data: null, at: null, failed: true });
      });
    const tick = () => {
      if (document.hidden) return;
      setNow(Date.now());
      run(loadArrivals(anchor.stop, ctrl.signal), setArrivals);
      run(loadAlerts([anchor.stop], ctrl.signal), setAlerts);
      run(loadWeather(ctrl.signal), setWeather);
      run(loadRain(ctrl.signal), setRain);
      run(
        loadDocks(ctrl.signal).then((d) =>
          d.docks.filter((k) => k.renting).sort((a, b) => metres(anchor, a) - metres(anchor, b)).slice(0, 4),
        ),
        setDocks,
      );
    };
    tick();
    const id = window.setInterval(tick, 60000); // 60 s: MBTA allows ~20 calls a minute without a key
    return () => {
      ctrl.abort();
      window.clearInterval(id);
    };
  }, [anchor, on]);

  /**
   * Syntax: a self-rescheduling setTimeout; 60000 - (Date.now() % 60000) is the time left in the
   *   current minute, so each tick lands on :00 and never drifts the way setInterval can.
   * Logic: the clock, daylight marker, "min away" and "x min ago" all read `now`, so they move with
   *   real time, independent of the 60 s data fetch (and without reloading the page). A hidden tab
   *   skips the render; the next visible tick catches up.
   * Connection: the Live pill (bostonClock), daylight bar and train times below; removing it brings
   *   back the old behaviour where the time only changed when data refreshed.
   */
  useEffect(() => {
    if (!on) return;
    let id = 0;
    const schedule = () => {
      id = window.setTimeout(() => {
        if (!document.hidden) setNow(Date.now());
        schedule();
      }, 60000 - (Date.now() % 60000) + 50);
    };
    const wake = () => { if (!document.hidden) setNow(Date.now()); };
    schedule();
    document.addEventListener("visibilitychange", wake);
    return () => {
      window.clearTimeout(id);
      document.removeEventListener("visibilitychange", wake);
    };
  }, [on]);

  /* ---------- derived values (all from the feeds above; nothing estimated) ---------- */
  const list = arrivals.data ?? [];
  // MBTA direction_id: 1 = inbound (towards downtown), 0 = outbound. Figma shows Inbound first.
  const byDir = [1, 0].map((d) => list.filter((a) => a.directionId === d).map((a) => minutesUntil(a.at)).sort((x, y) => x - y));
  const soonest = [...list].sort((x, y) => Date.parse(x.at) - Date.parse(y.at))[0];
  const nextMin = soonest ? minutesUntil(soonest.at) : undefined;
  const clock = new Date(now);
  const sun = sunTimes(clock);
  const dayFrac = (t: Date | null) => (t ? (t.getHours() * 60 + t.getMinutes()) / 1440 : 0);
  const isNight = dayFrac(clock) > dayFrac(sun.sunset) || dayFrac(clock) < dayFrac(sun.sunrise);
  const hour = clock.getHours();
  const part = hour >= 5 && hour < 12 ? "morning" : hour >= 12 && hour < 17 ? "afternoon" : hour >= 17 && hour < 22 ? "evening" : "night";
  const alertList = alerts.data ?? [];
  /* Syntax: `.some` is true when any current alert at this stop is a suspension or a shuttle.
     Logic (Dhruv, 2026-12-06): during a planned shutdown the MBTA sends no predictions, and the
     cards read "No trains predicted", which looks like missing data. When the stop has such an
     alert, the cards say service is suspended there instead. Nothing is inferred beyond the
     MBTA's own alert effect. Connection: loadAlerts() in src/live/mbta.ts; the Trains row and
     the "Next trains" empty line below. */
  const suspended = alertList.some((a) => a.effect === "SUSPENSION" || a.effect === "SHUTTLE");
  // Busy = many trains in the next half hour; an alert turns the dot amber but never invents a rush.
  const busy = list.filter((a) => minutesUntil(a.at) <= 30).length >= 6;
  /* Syntax: getInterfaceHomes() is the shown-listing set (quality rule, five areas).
     Logic (Ved, Dec 6): the rent card counts the same listings Explore shows, so "median of N
     listings" agrees with the list (Back Bay 31, not the 80 raw rows). Flagged for Dhruv: his
     price ranks still use every row. Connection: src/data/demo.ts; listing-quality.json. */
  const homes = getInterfaceHomes().filter((h) => h.area === area);
  const rents = homes.map((h) => h.rent).sort((x, y) => x - y);
  const median = rents.length ? rents[Math.floor(rents.length / 2)] : null;
  const sizes = [
    { label: "Studio", n: homes.filter((h) => h.beds === 0).length, color: "#1f6b45" },
    { label: "1 bed", n: homes.filter((h) => h.beds === 1).length, color: "#3fa36b" },
    { label: "2 beds", n: homes.filter((h) => h.beds === 2).length, color: "#7cc29a" },
    { label: "3+ beds", n: homes.filter((h) => h.beds >= 3).length, color: "#bfe0cc" },
  ];
  const temp = weather.data?.temperatureC;
  const desc = weather.data?.description ?? null;
  /** Syntax: first sentence, then a hard cap. Logic: MBTA alert headers are long; the card keeps one
   *  short line and the full text stays in the title tooltip. Connection: status card "Alerts" row. */
  const shortAlert = (t: string) => {
    const first = t.split(/(?<=\.)\s/)[0];
    return first.length > 90 ? first.slice(0, 88).trimEnd() + "…" : first;
  };
  const walkWord = weather.data?.preset === "rain" ? " Bring an umbrella." : weather.data?.preset === "snow" ? " Dress for snow." : temp != null && temp >= 5 && temp <= 28 && weather.data?.preset === "clear" ? " Good walking weather." : "";

  /* Rent dot strip: whole-thousand axis around the listings; overlapping dots stack upwards. */
  const lo = rents.length ? Math.floor(rents[0] / 1000) * 1000 : 0;
  const hi = rents.length ? Math.max(lo + 1000, Math.ceil(rents[rents.length - 1] / 1000) * 1000) : 1;
  const pos = (r: number) => ((r - lo) / (hi - lo)) * 100;
  /* Syntax: one {r, left, level} per listing, plus the strip's dot size, row step and height.
     Logic (Dec 7, Siyu approved the Figma "rent dots" frame): every listing is one dot.
       Few listings (40 or fewer): the original solid 12px dots, in 36 rent bands so each band's dots
       stack cleanly. Many listings: rents fall into 60 equal bands and each band's dots stack into a column
       (a dot histogram), so a taller column = more listings at that rent. The step shrinks for very
       tall columns so the strip never grows past ~84px of dots; nothing is hidden or merged.
     Connection: the "Every listing, by rent" strip below; .rn-dots styles in redesign-pages.css. */
  const many = rents.length > 40;
  const cols = many ? 60 : 36;
  const counts: number[] = new Array(cols).fill(0);
  const placed = rents.map((r) => {
    const b = Math.min(cols - 1, Math.max(0, Math.floor((pos(r) / 100) * cols)));
    return { r, b, level: counts[b]++ };
  });
  const tallest = Math.max(1, ...counts);
  const step = many ? Math.min(8, 84 / tallest) : 13;
  const dotSize = many ? Math.max(3, step - 1) : 12;
  const dots = placed.map((d) => ({ r: d.r, left: ((d.b + 0.5) / cols) * 100, level: d.level }));
  const stripH = 22 + (tallest - 1) * step + dotSize + 8;
  const ticks = Array.from({ length: (hi - lo) / 1000 + 1 }, (_, i) => lo + i * 1000).filter((_, i, all) => all.length <= 5 || i % 2 === 0);

  /* Wind ticks: 22 ticks, 2 km/h each; blue = calm, green = breezy, amber = strong. */
  const windTicks = (v: number | null | undefined) =>
    Array.from({ length: 22 }, (_, i) => (v == null || i >= Math.round(v / 2) ? "#e8e1da" : i < 6 ? "#6fb1d6" : i < 11 ? "#7cc29a" : "#e0a13b"));
  /* Syntax: 22 ticks like the wind bar; mm per hour → how many ticks and which blue.
     Logic (Dec 7, Siyu approved the Figma "rain" frame): light → dark blue = light → heavy, AMS
       bands: under 2.5 light, 2.5–7.6 moderate, 7.6–16 heavy, above that very heavy. The bar fills
       with intensity; a dry hour shows an empty bar and the chance of rain instead.
     Connection: the rain tile in the weather card below; Rain from src/live/weather.ts. */
  const rainBand = (mm: number) => (mm < 2.5 ? 0 : mm < 7.6 ? 1 : mm < 16 ? 2 : 3);
  const RAIN_BLUES = ["#cfe2f5", "#8db9e6", "#3f7fc6", "#1e4f8f"];
  const RAIN_WORDS = ["Light rain", "Moderate rain", "Heavy rain", "Very heavy rain"];
  const rainTicks = (mm: number | null) =>
    Array.from({ length: 22 }, (_, i) => {
      if (mm == null || mm < 0.1) return "#e8e1da";
      const filled = Math.max(1, Math.min(22, Math.round((Math.min(mm, 20) / 20) * 22)));
      return i < filled ? RAIN_BLUES[rainBand((i / 22) * 20)] : "#e8e1da";
    });
  /* Syntax: km/h → a plain word, grouped from the Beaufort scale (calm <6, light 6–19, breezy
     20–38, windy 39–61, very windy 62+). Logic (Dec 7, Siyu): both tiles get a word under the bar,
     so Wind and Rain read the same way. Dry hours: chance → "Likely dry / Maybe rain / Rain likely". */
  const windWord = (v: number | null | undefined) => (v == null ? null : v < 6 ? "Calm" : v < 20 ? "Light wind" : v < 39 ? "Breezy" : v < 62 ? "Windy" : "Very windy");
  const chanceWord = (p: number | null | undefined) => (p == null ? null : p < 30 ? "Likely dry" : p < 60 ? "Maybe rain" : "Rain likely");
  const mm = rain.data?.mmPerHour ?? null;
  const raining = mm != null && mm >= 0.1;
  const branchColor: Record<string, string> = { B: "#00843d", C: "#3fa36b", D: "#7cc29a", E: "#1f6b45" };
  const branchOf = (route: string) => route.split("-")[1] ?? "";
  const soon = list.filter((a) => minutesUntil(a.at) <= 30);
  const branches = [...new Set(soon.map((a) => branchOf(a.route)).filter(Boolean))].sort();

  return (
    <section className="right-now rn" aria-labelledby="right-now-title">
      <header className="right-now-head">
        <div>
          <h2 id="right-now-title" className="section-title">{area} right now</h2>
          <p className="supporting-text">Live from the MBTA, the National Weather Service and Bluebikes.</p>
        </div>
        {/* Syntax: .is-on adds the breathing ring (redesign-pages.css §Live). Logic: the dot only moves
            while live data is on, so a still dot means "off". Connection: `on` state above. */}
        <span className={"live-pill" + (on ? " is-on" : "")}><span aria-hidden="true" />{on ? "Live · " + bostonClock(clock) : "Live data off"}</span>
      </header>

      <div className="rn-row rn-row-3">
        {/* Syntax: status card (Figma 748:885). Logic: a two-word headline from time of day and how
            busy the T is, then one short sentence per feed, then a link up to the map.
            Connection: all four feeds; "Open the map" scrolls to .guide-map-v4 in NeighborhoodsPage. */}
        <article className="rn-card rn-status">
          <h3><span className={"rn-dot" + (alertList.length ? " is-busy" : "")} aria-hidden="true" />{(busy ? "Busy " : "Quiet ") + part}</h3>
          <ul className="rn-status-rows">
            <li><img src={emoji("metro_3d.png")} alt="" /><div><strong>Trains</strong><span>{soonest && nextMin !== undefined ? lineName(soonest.route).replace(/ [A-E]$/, "") + " running. Next train at " + anchor.stopName + " in " + nextMin + " min." : arrivals.failed ? "Not available right now." : arrivals.data ? (suspended ? "Train service is suspended at " + anchor.stopName + " right now. See the alert below." : "No trains predicted at " + anchor.stopName + " right now.") : "Checking " + anchor.stopName + "…"}</span></div></li>
            <li><img src={emoji(skyIcon(desc, isNight))} alt="" /><div><strong>Weather</strong><span>{temp != null ? (desc ?? "Now") + " and " + temp + "°C." + walkWord : weather.failed ? "Not available right now." : "Checking…"}</span></div></li>
            <li><img src={emoji("bicycle_3d.png")} alt="" /><div><strong>Bikes</strong><span>{docks.data?.[0] ? docks.data[0].bikes + " bikes free at " + docks.data[0].name + "." : docks.failed ? "Not available right now." : "Checking…"}</span></div></li>
            <li><img src={emoji("warning_3d.png")} alt="" /><div><strong>Alerts</strong><span title={alertList[0]?.text}>{alerts.data ? (alertList.length ? shortAlert(alertList[0].text) + (alertList.length > 1 ? " +" + (alertList.length - 1) + " more" : "") : "No alerts at " + anchor.stopName + ".") : alerts.failed ? "Not available right now." : "Checking…"}</span></div></li>
          </ul>
          <button className="rn-link" onClick={() => document.querySelector(".guide-map-v4")?.scrollIntoView({ behavior: "smooth", block: "start" })}>Open the map ›</button>
        </article>

        {/* Syntax: trains card (748:914). Logic: next arrival per direction, the two after it, then a
            30-minute strip where each bar is one predicted train coloured by Green Line branch. */}
        <article className="rn-card">
          <h3><img src={emoji("metro_3d.png")} alt="" />Next trains · {anchor.stopName}</h3>
          <div className="rn-pair">
            {["Inbound", "Outbound"].map((label, d) => (
              <div key={label}>
                <span className="rn-tick">{label}</span>
                <strong className="rn-num">{byDir[d][0] ?? "—"}<small>min</small></strong>
                <span className="rn-sub">{byDir[d].length > 1 ? "then " + byDir[d].slice(1, 3).join(", ") + " min" : byDir[d].length ? "no more predicted" : "none predicted"}</span>
              </div>
            ))}
          </div>
          <p className="rn-label">Next 30 minutes</p>
          <div className="rn-trains" role="img" aria-label={soon.length + " trains predicted in the next 30 minutes"}>
            <i className="rn-now" />
            {soon.length === 0 && <p className="rn-empty">{arrivals.data ? (suspended ? "Service is suspended here right now, so the MBTA is not predicting trains." : "No trains predicted in the next 30 minutes.") : arrivals.failed ? "Predictions not available right now." : "Checking…"}</p>}
            {soon.map((a) => (
              <span key={a.id} style={{ left: "calc(12px + " + (minutesUntil(a.at) / 30) * 92 + "%)", height: a.directionId === 1 ? 44 : 30, background: branchColor[branchOf(a.route)] ?? "#00843d" }} title={lineName(a.route) + " · " + minutesUntil(a.at) + " min"} />
            ))}
            <em style={{ left: 0 }} className="is-now">Now</em><em style={{ left: "33%" }}>+10</em><em style={{ left: "64%" }}>+20</em><em style={{ right: 0 }}>+30</em>
          </div>
          {branches.length > 0 && (
            <div className="rn-legend">{branches.map((b) => <span key={b} className="rn-tick" style={{ borderColor: branchColor[b] }}>{b} branch</span>)}<span className="rn-sub">tall = inbound</span></div>
          )}
          <p className="source-line">MBTA predictions · {arrivals.failed ? "unavailable" : "updated " + ago(arrivals.at).toLowerCase()}</p>
        </article>

        {/* Syntax: weather card (748:962). Logic: temperature, sky icon from the feed, a day/night bar with the current
            phase tag, then wind and gusts as 22 two-km/h ticks. Missing readings show "—". */}
        <article className="rn-card">
          <h3><img src={emoji("thermometer_3d.png")} alt="" />Current weather</h3>
          <div className="rn-weather">
            <div>
              <strong className="rn-temp">{temp ?? "—"}<sup>°C</sup></strong>
              <span className="rn-sky">{desc ? desc + (isNight && /clear|fair/i.test(desc) ? " night" : "") : " "}</span>
            </div>
            {/* Syntax: skyIcon() above. Logic: the big icon follows the reported sky (cloud, rain, snow,
                fog, sun or moon), not just the clock. Connection: alt text names the sky for screen readers. */}
            <img src={emoji(skyIcon(desc, isNight))} alt={desc ?? ""} />
          </div>
          <div className="rn-daylight">
            {/* Syntax: small sun/moon at the right end of the daylight row. Logic: day vs night lives here,
                in the empty right corner, so the big icon above can show the real sky. Connection: isNight from sunTimes(). */}
            <span className="rn-daylight-head"><b>{isNight ? "NIGHT" : "DAY"}</b>Daylight<img src={emoji(isNight ? "crescent_moon_3d.png" : "sun_3d.png")} alt="" /></span>
            <span className="rn-daylight-bar">
              <span style={{ flex: dayFrac(sun.sunrise) || 1 }} />
              <span className="is-day" style={{ flex: dayFrac(sun.sunset) - dayFrac(sun.sunrise) || 1 }} />
              <span style={{ flex: 1 - dayFrac(sun.sunset) || 1 }} />
            </span>
            <span className="rn-daylight-labels"><span>Sunrise {sun.sunrise ? bostonClock(sun.sunrise) : "—"}</span><span>Sunset {sun.sunset ? bostonClock(sun.sunset) : "—"}</span></span>
          </div>
          <div className="rn-pair rn-wind">
            <div>
              <span className="rn-sub">Wind</span>
              <strong>{weather.data?.windKmh == null ? "—" : weather.data.windKmh + " km/h"}</strong>
              <span className="rn-ticks" aria-hidden="true">{windTicks(weather.data?.windKmh).map((c, i) => <i key={i} style={{ background: c }} />)}</span>
              {windWord(weather.data?.windKmh) && <small>{windWord(weather.data?.windKmh)}</small>}
            </div>
            {/* Syntax: one tile, two states. Logic: raining → amount this hour + band word in the
                band's blue; dry → chance of rain this hour; no feed → "—". Connection: rainTicks above. */}
            <div className="rn-rain">
              <span className="rn-sub">{raining ? "Rain this hour" : "Chance of rain"}</span>
              <strong>{raining ? mm + " mm/h" : rain.data?.chancePct == null ? "—" : rain.data.chancePct + "%"}</strong>
              <span className="rn-ticks" aria-hidden="true">{rainTicks(mm).map((c, i) => <i key={i} style={{ background: c }} />)}</span>
              {raining
                ? <small style={{ color: rainBand(mm) >= 2 ? "#1e4f8f" : undefined }}>{RAIN_WORDS[rainBand(mm)]}</small>
                : chanceWord(rain.data?.chancePct) && <small>{chanceWord(rain.data?.chancePct)}</small>}
            </div>
          </div>
          <p className="source-line">{weather.data?.source ?? "NWS"}{rain.data && rain.data.source !== weather.data?.source ? " · rain: " + rain.data.source : ""} · {weather.failed ? "unavailable" : "reported " + ago(weather.data ? Date.parse(weather.data.observedAt) : null).toLowerCase()}</p>
        </article>
      </div>

      <div className="rn-row rn-row-2">
        {/* Syntax: rent card (748:1040). Logic: median and range, every listing as a dot on a
            whole-thousand axis (stacked when they overlap), then listings by size as a green scale.
            Connection: getInterfaceHomes() in src/data/demo.ts (MAPC, Sept 2026, shown listings). */}
        <article className="rn-card">
          <h3><img src={emoji("house_3d.png")} alt="" />Rent in {area}</h3>
          {median !== null ? (
            <>
              <div className="rn-rent-top">
                <div><strong className="rn-num">${median.toLocaleString("en-US")}</strong><span className="rn-sub rn-sub-15">median of {rents.length} listings</span></div>
                <i aria-hidden="true" />
                <dl>
                  <div><dt>${rents[0].toLocaleString("en-US")}</dt><dd>lowest</dd></div>
                  <div><dt>${rents[rents.length - 1].toLocaleString("en-US")}</dt><dd>highest</dd></div>
                  <div><dt>{sizes.filter((x) => x.n).length} of 4</dt><dd>sizes listed</dd></div>
                </dl>
              </div>
              <p className="rn-label">Every listing, by rent</p>
              <div className={"rn-dots" + (many ? " is-many" : "")} style={{ height: stripH }} role="img" aria-label={"Listings from $" + rents[0] + " to $" + rents[rents.length - 1] + "; median $" + median}>
                {dots.map((d, i) => <span key={i} style={{ left: d.left + "%", bottom: 22 + d.level * step, width: dotSize, height: dotSize, marginLeft: -dotSize / 2 }} title={"$" + d.r.toLocaleString("en-US")} />)}
                <i style={{ left: pos(median) + "%", height: stripH - 14 }} />
                {ticks.map((t) => <em key={t} style={{ left: pos(t) + "%" }}>${t.toLocaleString("en-US")}</em>)}
              </div>
              {/* Dec 7: one plain line so the columns aren't read as views or popularity. */}
              <p className="rn-note">Each dot is one listing; the more listings at a rent, the taller its stack.</p>
              <p className="rn-label">Sizes</p>
              <div className="rn-sizes">
                {sizes.filter((x) => x.n).map((x) => (
                  <div key={x.label} style={{ flex: x.n }}>
                    <span style={{ background: x.color }} />
                    <small>{x.label} · {x.n}</small>
                  </div>
                ))}
              </div>
            </>
          ) : (
            <p className="rn-sub">No listings for {area} in this snapshot.</p>
          )}
          <p className="source-line">MAPC listings shown on Explore · Sept 2026 · a sample, not a market median</p>
        </article>

        {/* Syntax: Bluebikes card (748:1095). Logic: nearest renting docks; the bar splits bikes
            (green) and free docks (grey). The second line is straight-line distance from the T stop:
            walk minutes have no source, so they are not shown. Connection: src/live/bluebikes.ts. */}
        <article className="rn-card">
          <h3 className="rn-head-split"><span><img src={emoji("bicycle_3d.png")} alt="" />Bluebikes nearby</span><small>Bikes · Docks free</small></h3>
          <ul className="rn-docks">
            {(docks.data ?? []).map((d) => (
              <li key={d.id}>
                <span className="rn-dock-name"><strong title={d.name}>{d.name}</strong><small>{Math.round(metres(anchor, d) / 10) * 10} m from {anchor.stopName}</small></span>
                <span className="rn-dock-bar"><span style={{ flex: d.bikes || 0.001 }} /><span style={{ flex: d.docksFree ?? 0.001 }} /></span>
                <b>{d.bikes} · {d.docksFree ?? "—"}</b>
              </li>
            ))}
            {!docks.data && <li className="rn-sub">{docks.failed ? "Not available right now." : "Checking…"}</li>}
          </ul>
          <p className="source-line">Bluebikes GBFS · {docks.failed ? "unavailable" : "updated " + ago(docks.at).toLowerCase()}</p>
        </article>
      </div>
    </section>
  );
}
