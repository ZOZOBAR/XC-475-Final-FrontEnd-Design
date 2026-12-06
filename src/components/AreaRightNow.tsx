import { useEffect, useState } from "react";
import { loadAlerts, loadArrivals, lineName, type Arrival, type TransitAlert } from "../live/mbta";
import { loadWeather, type Weather } from "../live/weather";
import { loadDocks, type Dock } from "../live/bluebikes";
import { liveEnabled } from "../live/feed";
import { bostonClock, sunTimes } from "../live/sun";
import snapshot from "../data/listings-snapshot.json" with { type: "json" };

const emoji = (file: string) => import.meta.env.BASE_URL + "design/emoji/" + file;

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

  const byDir = [0, 1].map((d) => (arrivals.data ?? []).filter((a) => a.directionId === d).map((a) => minutesUntil(a.at)));
  const next = (arrivals.data ?? []).map((a) => minutesUntil(a.at)).sort((a, b) => a - b)[0];
  const sun = sunTimes(new Date(now));
  const dayFrac = (t: Date | null) => (t ? (t.getHours() * 60 + t.getMinutes()) / 1440 : 0);
  const rents = (snapshot as { homes: { area: string; rent: number; beds: number }[] }).homes
    .filter((h) => h.area === area)
    .map((h) => h.rent)
    .sort((a, b) => a - b);
  const median = rents.length ? rents[Math.floor(rents.length / 2)] : null;
  const temp = weather.data?.temperatureC;
  const busy = (alerts.data?.length ?? 0) > 0;

  return (
    <section className="right-now" aria-labelledby="right-now-title">
      <header className="right-now-head">
        <div>
          <h2 id="right-now-title" className="section-title">{area} right now</h2>
          <p className="supporting-text">Live from the MBTA, the National Weather Service and Bluebikes.</p>
        </div>
        <span className="live-pill"><span aria-hidden="true" />{on ? "Live · " + bostonClock(new Date(now)) : "Live data off"}</span>
      </header>

      <div className="nq-bento nq-bento-3">
        {/* Syntax: status card. Logic: one plain sentence per feed. Connection: all feeds above. */}
        <article className="bento-card bento-status">
          <h3><span className={"status-dot" + (busy ? " is-busy" : "")} aria-hidden="true" />{busy ? "Heads up on the T" : "A normal day"}</h3>
          <ul className="status-rows">
            <li><img src={emoji("metro_3d.png")} alt="" /><div><strong>Trains</strong><span>{next !== undefined ? "Next train at " + anchor.stopName + " in " + next + " min." : arrivals.failed ? "Not available right now." : arrivals.data ? "No trains predicted at " + anchor.stopName + " right now." : "Checking " + anchor.stopName + "…"}</span></div></li>
            <li><img src={emoji("sun_behind_small_cloud_3d.png")} alt="" /><div><strong>Weather</strong><span>{temp != null ? Math.round(temp) + "°C, " + (weather.data?.description ?? "").toLowerCase() + "." : weather.failed ? "Not available right now." : "Checking…"}</span></div></li>
            <li><img src={emoji("bicycle_3d.png")} alt="" /><div><strong>Bikes</strong><span>{docks.data?.[0] ? docks.data[0].bikes + " bikes at " + docks.data[0].name + "." : docks.failed ? "Not available right now." : "Checking…"}</span></div></li>
            <li><img src={emoji("warning_3d.png")} alt="" /><div><strong>Alerts</strong><span className="clamp" title={alerts.data?.[0]?.text}>{alerts.data ? (alerts.data.length ? alerts.data[0].text : "No alerts at " + anchor.stopName + ".") : alerts.failed ? "Not available right now." : "Checking…"}</span></div></li>
          </ul>
        </article>

        <article className="bento-card">
          <h3><img src={emoji("metro_3d.png")} alt="" />Next trains · {anchor.stopName}</h3>
          <div className="big-pair">
            {["Outbound", "Inbound"].map((label, d) => (
              <div key={label}>
                <span className="tick-label">{label}</span>
                <strong className="big-number">{byDir[d][0] ?? "—"}<small> min</small></strong>
                <span className="supporting-text">{byDir[d].length > 1 ? "then " + byDir[d].slice(1, 3).join(", ") + " min" : " "}</span>
              </div>
            ))}
          </div>
          <div className="arrival-strip" aria-label="Arrivals in the next 30 minutes">
            {(arrivals.data ?? []).map((a) => {
              const m = minutesUntil(a.at);
              return m <= 30 ? <span key={a.id} style={{ left: (m / 30) * 100 + "%" }} title={lineName(a.route) + " · " + m + " min"} /> : null;
            })}
            <em>Now</em><em>+30</em>
          </div>
          <p className="source-line">MBTA predictions · {arrivals.failed ? "unavailable" : "updated " + ago(arrivals.at).toLowerCase()}</p>
        </article>

        <article className="bento-card">
          <h3><img src={emoji("thermometer_3d.png")} alt="" />Current weather</h3>
          <div className="weather-row">
            <strong className="big-number">{temp != null ? Math.round(temp) : "—"}<small>°C</small></strong>
            <img src={emoji(dayFrac(new Date(now)) > dayFrac(sun.sunset) || dayFrac(new Date(now)) < dayFrac(sun.sunrise) ? "crescent_moon_3d.png" : "sun_3d.png")} alt="" className="weather-art" />
          </div>
          <p className="supporting-text">{weather.data?.description ?? " "}</p>
          <div className="daylight">
            <span className="daylight-bar"><span style={{ left: dayFrac(sun.sunrise) * 100 + "%", width: (dayFrac(sun.sunset) - dayFrac(sun.sunrise)) * 100 + "%" }} /><i style={{ left: dayFrac(new Date(now)) * 100 + "%" }} /></span>
            <span className="daylight-labels"><span>Sunrise {sun.sunrise ? bostonClock(sun.sunrise) : "—"}</span><span>Sunset {sun.sunset ? bostonClock(sun.sunset) : "—"}</span></span>
          </div>
          <p className="source-line">{weather.data?.source ?? "NWS"} · {weather.failed ? "unavailable" : "reported " + ago(weather.data ? Date.parse(weather.data.observedAt) : null).toLowerCase()}</p>
        </article>
      </div>

      <div className="nq-bento nq-bento-2">
        <article className="bento-card">
          <h3><img src={emoji("house_3d.png")} alt="" />Rent in {area}</h3>
          {median !== null ? (
            <>
              <div className="rent-top">
                <div><strong className="big-number">${median.toLocaleString("en-US")}</strong><span className="supporting-text">median of {rents.length} listings</span></div>
                <dl><div><dt>${rents[0].toLocaleString("en-US")}</dt><dd>lowest</dd></div><div><dt>${rents[rents.length - 1].toLocaleString("en-US")}</dt><dd>highest</dd></div></dl>
              </div>
              <div className="rent-strip" aria-label="Every listing by rent">
                {rents.map((r, i) => <span key={i} style={{ left: ((r - 1000) / 4500) * 100 + "%" }} />)}
                <i style={{ left: ((median - 1000) / 4500) * 100 + "%" }} />
              </div>
              <div className="rent-scale"><span>$1,000</span><span>$3,250</span><span>$5,500</span></div>
            </>
          ) : (
            <p className="supporting-text">No listings for {area} in this snapshot.</p>
          )}
          <p className="source-line">MAPC listings · Sept 2026 · a sample, not a market median</p>
        </article>

        <article className="bento-card">
          <h3><img src={emoji("bicycle_3d.png")} alt="" />Bluebikes nearby</h3>
          <ul className="dock-list">
            {(docks.data ?? []).map((d) => {
              const total = d.bikes + (d.docksFree ?? 0) || 1;
              return (
                <li key={d.id}>
                  <span className="dock-name">{d.name}</span>
                  <span className="dock-bar"><span style={{ width: (d.bikes / total) * 100 + "%" }} /></span>
                  <strong>{d.bikes} · {d.docksFree ?? "—"}</strong>
                </li>
              );
            })}
            {!docks.data && <li className="supporting-text">{docks.failed ? "Not available right now." : "Checking…"}</li>}
          </ul>
          <p className="source-line">Bluebikes GBFS · bikes · docks free · {docks.failed ? "unavailable" : "updated " + ago(docks.at).toLowerCase()}</p>
        </article>
      </div>
    </section>
  );
}
