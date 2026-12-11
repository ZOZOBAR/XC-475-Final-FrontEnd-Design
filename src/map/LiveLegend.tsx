import { Emoji } from "../components/BrandUi";
import { useEffect, useId, useState, useSyncExternalStore, type ReactNode, type RefObject } from "react";
import { MBTA_ATTRIBUTION, type Vehicle } from "../live/mbta";
import { busesNow, subscribeBuses } from "../live/mbtaBuses";
import { docksNow, subscribeDocks } from "../live/bikeDocks";
import type { DayPhase } from "../live/sun";
import { planesNow, subscribePlanes } from "./livePlanes";
import type { NextFlags } from "./nextFlags";
import { safeHttpUrl } from "../data/safe";
import "./liveLegend.css";

/**
 * @summary The map's small "Live" legend (brief 18 §4b): which moving or changing things on the
 *   map are real right now, where each comes from, and how fresh it is.
 * Syntax: `useSyncExternalStore(subscribe, getSnapshot)` reads the three small stores outside
 *   React (aircraft, buses, bike docks) and re-renders when one changes. `clock` is a state
 *   holding two readings of "now" (wall clock and `performance.now()`), refreshed by an interval
 *   once a second while the panel is open, so ages tick without reading a clock during render.
 * Logic:
 *   - A row exists only for a live layer that is DRAWING now (its id is in `activeLayers`), so the
 *     legend never lists something the visitor cannot see. No live layer drawing: no legend.
 *   - Each row: a dot (pulsing when the feed answered recently, still for reduced motion, grey
 *     when the feed is not answering), what it is in plain words, the source as a link, and its
 *     age ("updated 8 s ago"). A feed whose newest report is old is shown as not live with its
 *     true age. Sample aircraft (tests only) and a previewed weather say so.
 *   - Collapsed (the default) it is one quiet chip, "Show live · 4". Open, it is a short list.
 *   - Required credit: the MBTA asks for "Data provided by MassDOT/MBTA" wherever its data shows.
 *     MapNext's credit line covers the trains. When buses draw and that line is not up (no
 *     trains, or the trains layer is off), this component shows the credit itself as a small
 *     note that is visible whether the chip is open or closed, also while walking.
 *   - It also writes a few data attributes on the stage for scripts and tests.
 * Connection: mounted by ONE block in MapNext.tsx behind `features.liveLegend`; data from
 *   src/live/mbtaBuses.ts, src/live/bikeDocks.ts, src/map/livePlanes.ts and CityMap's props.
 *   Styles in liveLegend.css. Remove it and the map works the same, minus this list.
 */
export type LiveLegendProps = {
  stage: RefObject<HTMLDivElement | null>;
  flags: NextFlags;
  /** Ids of the 3D layers drawing now (empty outside the full tier). */
  activeLayers: string[];
  /** The MBTA trains CityMap already has (each carries the MBTA's own report time). */
  trains: Vehicle[];
  areaName: string;
  weather: string;
  phase: DayPhase;
  /** True when the weather or hour shown is a preview the visitor or a test chose, not Boston's now. */
  preview?: boolean;
  /** True while a walk or the tour owns the screen: the chip steps aside, a required credit stays. */
  quiet?: boolean;
};
type Row = { id: string; state: "live" | "down" | "paused" | "sample"; what: string; detail: string; source: ReactNode; age: string };
type Clock = { wall: number; perf: number };
/** Fluent 3D emoji per live row id (file stems in public/design/emoji). */
const ROW_ICON: Record<string, string> = { trains: "metro", buses: "bus", planes: "airplane", bikes: "bicycle", weather: "sun_behind_cloud" };

/** "updated 8 s ago" from an age in milliseconds; minutes after 90 s. Never negative. */
function ago(ms: number): string {
  const s = Math.max(0, Math.round(ms / 1000));
  return s < 90 ? "updated " + s + " s ago" : "updated " + Math.round(s / 60) + " min ago";
}
/** Syntax: an age in ms and a limit in seconds. Logic: a feed whose newest report is older than the
 *  limit is not called live: the row goes grey and says "Not live" next to its true age. */
const stale = (ms: number, limitSeconds: number): Row["state"] => (ms > limitSeconds * 1000 ? "down" : "live");
/* Syntax: safeHttpUrl() returns the address only when it is http(s); otherwise the link is plain text.
   Logic: two of these addresses come from live feeds (the bike-share licence, the aircraft feed), so
   all of them pass the same guard. Connection: src/data/safe.ts. */
const link = (href: string, text: string) => (
  <a href={safeHttpUrl(href)} target="_blank" rel="noopener noreferrer">
    {text}
  </a>
);
const weatherWords: Record<string, string> = { clear: "Clear", cloudy: "Cloudy", rain: "Rain", snow: "Snow", fog: "Fog" };
const phaseWords: Record<string, string> = { day: "Day", dusk: "Dusk", night: "Night", dawn: "Dawn" };

export function LiveLegend({ stage, flags, activeLayers, trains, areaName, weather, phase, preview = false, quiet = false }: LiveLegendProps) {
  const [open, setOpen] = useState(false);
  const [clock, setClock] = useState<Clock>(() => ({ wall: Date.now(), perf: performance.now() }));
  const planes = useSyncExternalStore(subscribePlanes, planesNow);
  const buses = useSyncExternalStore(subscribeBuses, busesNow);
  const docks = useSyncExternalStore(subscribeDocks, docksNow);
  const panelId = useId();

  /* Section: the ticking clock. Syntax: an interval that only calls setState from its callback.
     Logic: once a second while open (ages are on screen), every 10 s while closed (only the dot's
     "is it fresh" needs it). Stopped with the component. Connection: `ago()` and `fresh` below. */
  useEffect(() => {
    const tick = () => setClock({ wall: Date.now(), perf: performance.now() });
    const timer = window.setInterval(tick, open ? 1000 : 10000);
    return () => window.clearInterval(timer);
  }, [open]);

  const has = (id: string) => activeLayers.includes(id);
  const trainsOn = has("trains"),
    busesOn = has("buses") && buses.status !== "idle",
    planesOn = has("planes"),
    bikesOn = has("bikes") && docks.status !== "idle";
  const mbta = link("https://www.mbta.com/developers/v3-api", "MBTA");

  const rows: Row[] = [];
  if (trainsOn) {
    const newest = trains.reduce((best, v) => Math.max(best, v.updatedAt ? Date.parse(v.updatedAt) || 0 : 0), 0);
    rows.push(
      trains.length > 0
        ? { id: "trains", state: newest ? stale(clock.wall - newest, 120) : "live", what: "Trains", detail: trains.length + " on the T now, faint in tunnels", source: mbta, age: newest ? ago(clock.wall - newest) : "" }
        : { id: "trains", state: "down", what: "Trains", detail: "Feed not answering", source: mbta, age: "" },
    );
  }
  if (busesOn) {
    const count = buses.buses.length;
    rows.push(
      buses.status === "unavailable"
        ? { id: "buses", state: "down", what: "Buses", detail: "Feed not answering", source: mbta, age: "" }
        : !buses.wanted
          ? { id: "buses", state: "paused", what: "Buses", detail: "Zoom in on " + areaName + " to see them", source: mbta, age: "" }
          : { id: "buses", state: stale(clock.wall - (buses.feedAt ?? buses.receivedAt), 120), what: "Buses", detail: count + (count === 1 ? " bus" : " buses") + " in and around " + areaName, source: mbta, age: ago(clock.wall - (buses.feedAt ?? buses.receivedAt)) },
    );
  }
  if (planesOn) {
    if (flags.planes === "sample") rows.push({ id: "planes", state: "sample", what: "Aircraft", detail: "Sample paths, not live aircraft", source: "Sample data", age: "" });
    else if (planes.status === "live" && planes.source)
      rows.push({ id: "planes", state: stale(clock.perf - planes.receivedAt, 90), what: "Aircraft", detail: planes.planes.length + " over Boston, drawn lower than they fly", source: link(planes.source.url, planes.source.name), age: ago(clock.perf - planes.receivedAt) });
    else if (planes.status === "unavailable") rows.push({ id: "planes", state: "down", what: "Aircraft", detail: "Feed not answering", source: "Open aircraft feeds", age: "" });
  }
  if (bikesOn) {
    const bikes = docks.docks.reduce((n, d) => n + d.bikes, 0);
    const source = (
      <>
        Bluebikes station data (GBFS) · {link(docks.licenseUrl, "data licence")}
      </>
    );
    rows.push(
      docks.status === "unavailable"
        ? { id: "bikes", state: "down", what: "Bluebikes docks", detail: "Feed not answering", source, age: "" }
        : !docks.wanted
          ? { id: "bikes", state: "paused", what: "Bluebikes docks", detail: "Zoom in on " + areaName + " to see them", source, age: "" }
          : { id: "bikes", state: stale(clock.wall - (docks.feedAt ?? docks.receivedAt), 600), what: "Bluebikes docks", detail: bikes + " bikes at " + docks.docks.length + " docks (counts, not moving bikes)", source, age: docks.feedAt ? ago(clock.wall - docks.feedAt) : "" },
    );
  }
  const liveCount = rows.filter((r) => r.state === "live").length;
  // Weather and daylight share one row, listed with the live layers, never alone.
  if (rows.length > 0) {
    const sky = (weatherWords[weather] ?? weather) + ", " + (phaseWords[phase] ?? phase).toLowerCase();
    rows.push(
      preview
        ? { id: "weather", state: "sample", what: "Weather and daylight", detail: sky + ": a preview, not Boston right now", source: "Preview", age: "" }
        : {
            id: "weather",
            state: "live",
            what: "Weather and daylight",
            detail: sky + " in Boston (daylight from the clock)",
            source: (
              <>
                {link("https://www.weather.gov/documentation/services-web-api", "weather.gov")} or {link("https://open-meteo.com/", "Open-Meteo")} · checked every 10 min
              </>
            ),
            age: "",
          },
    );
  }

  /* Section: facts for scripts, as data attributes on CityMap's stage.
     Syntax: an effect that writes attributes and removes them on cleanup. Logic: how many buses
     and docks are in the lists, how many bikes, and which rows are live or down.
     Connection: the helper's own Playwright scripts; no UI reads them. */
  const facts = {
    "data-nx-buses": busesOn && buses.status === "live" ? String(buses.buses.length) : "",
    "data-nx-bikes": bikesOn && docks.status === "live" ? String(docks.docks.length) : "",
    "data-nx-bike-count": bikesOn && docks.status === "live" ? String(docks.docks.reduce((n, d) => n + d.bikes, 0)) : "",
    "data-nx-live": rows.map((r) => r.id + ":" + r.state).join(","),
  };
  const factsKey = Object.values(facts).join("|");
  useEffect(() => {
    const el = stage.current;
    if (!el) return;
    for (const [name, value] of Object.entries(facts)) el.setAttribute(name, value);
    return () => {
      for (const name of Object.keys(facts)) el.removeAttribute(name);
    };
    // `facts` is rebuilt every render; its joined values are the real dependency.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stage, factsKey]);

  if (rows.length === 0) return null;
  // The MBTA credit of MapNext's own line shows only with trains; buses alone need it here.
  const busCredit = busesOn && buses.status === "live" && buses.buses.length > 0 && !(trainsOn && trains.length > 0);
  return (
    <div className={quiet ? "nx-live nx-live-quiet" : "nx-live"} data-open={open}>
      {busCredit && <p className="nx-note nx-live-credit">Live buses · {MBTA_ATTRIBUTION}</p>}
      {!quiet && (
        <button type="button" className="nx-tool nx-live-chip nestq-interactive" aria-expanded={open} aria-controls={panelId} onClick={() => setOpen((v) => !v)}>
          <span className="nx-live-dot" data-state={liveCount > 0 ? "live" : "down"} aria-hidden="true" />
          {/* Syntax: one short label. Logic (Dec 11, Figma 967:159): the chip just says "Live" with
              the count; the chevron shows it opens. Connection: .nx-live-chip in liveLegend.css. */}
          {"Live · " + liveCount}
          <span className="nx-chevron" aria-hidden="true">{open ? "▴" : "▾"}</span>
          <span className="nx-live-sr"> {open ? "" : "things on the map are live now"}</span>
        </button>
      )}
      {!quiet && open && (
        <section
          id={panelId}
          className="nx-live-panel"
          aria-label="What is live on this map"
          onKeyDown={(e) => {
            if (e.key === "Escape") setOpen(false);
          }}
        >
          <h3>Live on this map</h3>
          <ul>
            {rows.map((row) => (
              <li key={row.id} data-row={row.id} data-state={row.state}>
                <span className="nx-live-dot" data-state={row.state} aria-hidden="true" />
                {/* Syntax: Fluent 3D emoji per feed, decorative (alt ""). Logic (Dec 11): colour keeps
                    one meaning (green = live, grey = paused or down); the icon carries the fun.
                    Connection: ROW_ICON above; public/design/emoji. */}
                {ROW_ICON[row.id] && <Emoji name={ROW_ICON[row.id]} size={22} className="nx-live-icon" />}
                <div>
                  <p className="nx-live-what">
                    <strong>{row.what}</strong>
                    {row.state === "sample" && <span className="nx-live-flag">Sample</span>}
                    {row.state === "down" && <span className="nx-live-flag">Not live</span>}
                    {row.state === "paused" && <span className="nx-live-flag">Paused</span>}
                    {row.age && <span className="nx-live-age">{row.age}</span>}
                  </p>
                  <p className="nx-live-detail">{row.detail}</p>
                  <p className="nx-live-source">
                    {row.source}
                    {(row.id === "trains" || row.id === "buses") && <> · {MBTA_ATTRIBUTION}</>}
                  </p>
                </div>
              </li>
            ))}
          </ul>
          <p className="nx-live-foot">Real positions, drawn larger than life.</p>
        </section>
      )}
    </div>
  );
}
