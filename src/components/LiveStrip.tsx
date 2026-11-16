import { safeHttpUrl } from "../data/safe";
import type { ReactNode } from "react";
import type { FeedState, LiveCity } from "../live/useLiveCity";
import { bostonClock, type SunTimes } from "../live/sun";
import { lineName, MBTA_ATTRIBUTION } from "../live/mbta";
import type { Dock } from "../live/bluebikes";

/**
 * @summary One-line "Boston right now" strip above the map (brief 04 §F23).
 * Syntax: a `<ul>` of items, each a `<li data-feed data-status>` so tests and styles can address
 *   one feed; `Item` is a small local component; `bostonClock` formats times in Boston's zone.
 * Logic: weather and temperature, computed sunrise and sunset, the next three rail arrivals at
 *   the station nearest the map centre, and bikes at the nearest dock. Every item names its
 *   source and when it was last updated. A feed that failed or returned junk shows "Data
 *   unavailable" for that item only. When live data is switched off the strip keeps the computed sun times and
 *   says the feeds are off, so nothing looks broken. This strip is context about the city now;
 *   it is never used in compare, fit or any neighbourhood judgement.
 * Connection: CityMap.tsx renders it with the result of useLiveCity(); attribution text follows
 *   the MassDOT developer license ("Data provided by MassDOT/MBTA", no logos), Open-Meteo's
 *   CC BY 4.0 and the bike-share data license link. The operator's Data License Agreement
 *   (read 2026-11-09) does not permit using its trade names without written permission, so the
 *   product text says "bike-share" and links the license; the source is named in
 *   docs/data-review.md. Change the two labels here if the team obtains permission.
 */
function Item({ feed, status, label, children }: { feed: string; status: string; label: string; children: ReactNode }) {
  return (
    <li className="live-item nestq-interactive" data-feed={feed} data-status={status}>
      <span className="live-label">{label}</span> {children}
    </li>
  );
}
// Same phrase as StatusLabel's "data_unavailable", so a failed or junk feed reads like every other
// missing source in the app (security review F11). The item's layer on the map is hidden too.
const unavailable = <span className="live-missing">Data unavailable</span>;
const stamp = (source: string, iso: string | null) => (
  <small>
    {source}
    {iso ? " " + bostonClock(new Date(iso)) : ""}
  </small>
);
/** Renders a feed's body, or the loading / unavailable / off text for it. */
function body<T>(feed: FeedState<T>, render: (data: T) => ReactNode): ReactNode {
  if (feed.status === "off") return <span className="live-missing">live feed off</span>;
  if (feed.status === "loading") return <span className="live-missing">loading…</span>;
  if (feed.status === "unavailable" || feed.data === null) return unavailable;
  return render(feed.data);
}
/**
 * @summary Renders the weather, sun, nearest-T arrivals and nearest-dock items plus alerts/credits.
 * Syntax: props are destructured in the signature; `body(feed, render)` handles each feed's
 *   off/loading/unavailable states so each `<Item>` only describes the success case.
 * Logic: arrival minutes are computed from the `now` prop, so rendering stays pure.
 * Connection: CityMap.tsx passes useLiveCity() output, sunTimes(), the centre stop name and dock.
 */
export function LiveStrip({
  live,
  sun,
  now,
  stopName,
  dock,
}: {
  live: LiveCity;
  sun: SunTimes;
  /** Current time in ms, passed in so rendering stays pure (the parent ticks once a minute). */
  now: number;
  stopName: string | null;
  dock: Dock | null;
}) {
  return (
    <section className="live-strip" aria-label="Boston right now">
      <ul>
        <Item feed="weather" status={live.weather.status} label="Boston">
          {body(live.weather, (w) => (
            <>
              {w.temperatureC === null ? "temperature not reported" : w.temperatureC + "°C"} ·{" "}
              {(w.description ?? "conditions not reported").toLowerCase()}
              {w.windy ? " · windy" : ""} {stamp(w.source, w.observedAt)}
            </>
          ))}
        </Item>
        <Item feed="sun" status="ok" label="Sun">
          {sun.sunrise && sun.sunset ? (
            <>
              rise {bostonClock(sun.sunrise)} · set {bostonClock(sun.sunset)} <small>computed for today</small>
            </>
          ) : (
            "times not available"
          )}
        </Item>
        <Item feed="arrivals" status={live.arrivals.status} label={stopName ? stopName + " T" : "Nearest T"}>
          {!stopName && live.enabled ? (
            <span className="live-missing">no station on this map</span>
          ) : (
            body(live.arrivals, (arrivals) =>
              arrivals.length ? (
                <>
                  {arrivals
                    .map((a) => lineName(a.route) + " " + Math.max(0, Math.round((Date.parse(a.at) - now) / 60000)) + " min")
                    .join(" · ")}{" "}
                  {stamp("MBTA", live.arrivals.updatedAt)}
                </>
              ) : (
                <>no predicted arrivals right now {stamp("MBTA", live.arrivals.updatedAt)}</>
              ),
            )
          )}
        </Item>
        <Item feed="bikes" status={live.docks.status} label="Bikes">
          {body(live.docks, (docks) =>
            dock ? (
              <>
                {dock.bikes} at {dock.name} {stamp("bike-share feed", docks.updatedAt)}
              </>
            ) : (
              <>no dock near this view {stamp("bike-share feed", docks.updatedAt)}</>
            ),
          )}
        </Item>
      </ul>
      {/*
        Syntax: alerts render only when the feed returned some; text comes straight from the MBTA.
        Logic: a service alert for stations on this map is shown as written, with its source.
        Connection: /alerts filtered to the map's station ids in src/live/mbta.ts.
      */}
      {live.alerts.data?.slice(0, 2).map((alert) => (
        <p key={alert.id} className="live-alert" data-feed="alerts">
          <strong>MBTA alert</strong> {alert.text}
        </p>
      ))}
      <p className="live-credits">
        {live.enabled ? (
          <>
            Live context, not a neighbourhood judgement. Weather:{" "}
            <a href={safeHttpUrl(live.weather.data?.sourceUrl ?? "https://www.weather.gov/documentation/services-web-api")} target="_blank" rel="noopener noreferrer">
              {live.weather.data?.source === "Open-Meteo" ? "Open-Meteo (CC BY 4.0)" : "National Weather Service"} ↗
            </a>{" "}
            · {MBTA_ATTRIBUTION} ·{" "}
            <a href={safeHttpUrl(live.bikeLicenseUrl)} target="_blank" rel="noopener noreferrer">
              Bike-share data license ↗
            </a>
          </>
        ) : (
          "Live feeds are off in this session; sun times are computed in the browser."
        )}
      </p>
    </section>
  );
}
