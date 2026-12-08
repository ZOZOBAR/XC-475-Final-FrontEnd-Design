import { useEffect, useState, type FormEvent } from "react";
import { AnimatePresence, motion } from "motion/react";
import type { DemoContext } from "../screens";
import { Emoji } from "./BrandUi";
import { anchors, skyIcon } from "../live/areaAnchors";
import { loadArrivals, lineName, type Arrival } from "../live/mbta";
import { loadWeather, type Weather } from "../live/weather";
import { loadDocks, type Dock } from "../live/bluebikes";
import { liveEnabled } from "../live/feed";
import { bostonClock, dayPhase, sunTimes } from "../live/sun";
import { interfaceAreaNames } from "../data/pilotAreas";
import siteFacts from "../data/site-facts.json" with { type: "json" };

/** Key the building card uses to hand the typed address to the Landlords page (read once there). */
export const CHECK_ADDRESS_KEY = "nestq-check-address";
const mapImage = import.meta.env.BASE_URL + "design/home-map.webp";
const emoji = (file: string) => import.meta.env.BASE_URL + "design/emoji/" + file;
const EASE = [0.2, 0, 0, 1] as const;
const recordsThrough = new Date(siteFacts.buildings.recordsThrough + "T00:00:00Z").toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });

/**
 * @summary A value that rolls softly when it changes (live numbers on the area card).
 * Syntax: AnimatePresence with mode="popLayout" swaps the old <span> out and the new one in,
 *   keyed by the text, so only a real change animates.
 * Logic (Figma A2): numbers refresh every 60 s; a 6 px roll with a fade reads as "updated" without
 *   flashing. Reduced motion (MotionConfig in App.tsx) makes it an instant swap.
 * Connection: LiveAreaCard below.
 */
function Roll({ text }: { text: string }) {
  return (
    <span className="hf-roll">
      <AnimatePresence mode="popLayout" initial={false}>
        <motion.span key={text} initial={{ y: 6, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: -6, opacity: 0 }} transition={{ duration: 0.22, ease: EASE }}>
          {text}
        </motion.span>
      </AnimatePresence>
    </span>
  );
}

/**
 * @summary "<Area> right now": next train, weather and bikes for one of the five areas, live.
 * Syntax: one effect per area polls three public feeds every 60 s with an AbortController; each
 *   result is null until it arrives and null again on failure (shown as "—", never guessed).
 * Logic (Siyu, Dec 7, Figma A2 891:161): the home page shows the live layer on the first screen.
 *   Same station anchors, feeds and sky icons as the Neighborhoods page, so the numbers agree;
 *   area chips switch the three numbers; the link opens Neighborhoods. Live data off (?live=off or
 *   the saved switch) says so instead of showing numbers.
 * Connection: HomeFeatures below; anchors/skyIcon from AreaRightNow.tsx; feeds in src/live/*.
 */
function LiveAreaCard({ context }: { context: DemoContext }) {
  const [area, setArea] = useState(interfaceAreaNames[0] ?? "Allston");
  const [train, setTrain] = useState<Arrival | null | undefined>(undefined);
  const [weather, setWeather] = useState<Weather | null | undefined>(undefined);
  const [bikes, setBikes] = useState<Dock | null | undefined>(undefined);
  const [now, setNow] = useState(() => Date.now());
  const on = liveEnabled();
  const anchor = anchors[area] ?? anchors.Fenway;

  useEffect(() => {
    if (!on) return;
    const ctrl = new AbortController();
    const tick = () => {
      if (document.hidden) return;
      setNow(Date.now());
      loadArrivals(anchor.stop, ctrl.signal)
        .then((list) => setTrain([...list].sort((a, b) => Date.parse(a.at) - Date.parse(b.at))[0] ?? null))
        .catch(() => !ctrl.signal.aborted && setTrain(null));
      loadWeather(ctrl.signal).then(setWeather).catch(() => !ctrl.signal.aborted && setWeather(null));
      loadDocks(ctrl.signal)
        .then((d) => {
          const near = d.docks
            .filter((k) => k.renting)
            .sort((a, b) => Math.hypot(a.latitude - anchor.lat, a.longitude - anchor.lng) - Math.hypot(b.latitude - anchor.lat, b.longitude - anchor.lng))[0];
          setBikes(near ?? null);
        })
        .catch(() => !ctrl.signal.aborted && setBikes(null));
    };
    tick();
    const id = window.setInterval(tick, 60000);
    return () => {
      ctrl.abort();
      window.clearInterval(id);
    };
  }, [anchor.stop, anchor.lat, anchor.lng, on]);

  const clock = new Date(now);
  const night = dayPhase(clock, sunTimes(clock)) === "night";
  const mins = train ? Math.max(0, Math.round((Date.parse(train.at) - now) / 60000)) : null;
  const tiles = [
    { icon: "metro_3d.png", label: train ? (train.route.startsWith("Green-") ? train.route.slice(6) + " branch" : lineName(train.route)) : anchor.stopName, value: mins === null ? "—" : mins === 0 ? "Now" : mins + " min", title: "Next train at " + anchor.stopName + " (MBTA)" },
    { icon: skyIcon(weather?.description ?? null, night), label: weather?.description ?? "Weather", value: weather?.temperatureC == null ? "—" : weather.temperatureC + "°C", title: "Boston, " + (weather?.source ?? "NWS") },
    { icon: "bicycle_3d.png", label: "Bikes", value: bikes ? bikes.bikes + " free" : "—", title: bikes ? bikes.name + " (Bluebikes)" : "Nearest Bluebikes dock" },
  ];
  return (
    <article className="hf-card hf-live" aria-labelledby="hf-live-title">
      <div className="hf-card-head">
        <p className="hf-kicker hf-kicker-warm">The neighborhoods</p>
        <span className={"live-pill" + (on ? " is-on" : "")}><span aria-hidden="true" />{on ? "Live · " + bostonClock(clock) : "Live data off"}</span>
      </div>
      <h3 id="hf-live-title">{area} right now</h3>
      <ul className="hf-tiles">
        {tiles.map((t) => (
          <li key={t.icon + t.title} title={t.title}>
            <span className="hf-tile-label"><img src={emoji(t.icon)} alt="" width={22} height={22} /><span className="hf-tile-text">{t.label}</span></span>
            <strong><Roll text={t.value} /></strong>
          </li>
        ))}
      </ul>
      {/* Syntax: radio-like buttons (aria-pressed). Logic: switch the area the numbers are for.
          Connection: `area` state → the effect above refetches for that station. */}
      <div className="hf-areas" role="group" aria-label="Area">
        {interfaceAreaNames.map((a) => (
          <button key={a} type="button" aria-pressed={a === area} onClick={() => setArea(a)}>{a}</button>
        ))}
      </div>
      <button type="button" className="hf-link" onClick={() => context.navigate("neighborhoods")}>See the neighborhoods →</button>
    </article>
  );
}

/**
 * @summary The three NestQ features on the first screen of Home: map (big), live area, building check.
 * Syntax: a bento grid (.hf-grid): the map card spans two rows on wide screens; motion fades the
 *   cards up in order (map first, then the right two 80 ms apart) once, on load.
 * Logic (Siyu + professor, Dec 7: "show the features first, don't make people hunt"; Figma A2
 *   891:161): the map is the star; the area card is live; the address box works right here and
 *   opens Landlords with the result. Replaces "Three steps", whose three icons these cards carry.
 *   Counts are read from the data (listings shown, buildings in the index), never typed.
 * Connection: HomeStory.tsx under the hero; LandlordsPage reads CHECK_ADDRESS_KEY; styles .hf-* in
 *   src/styles/redesign-pages.css; tests/home-graphs-bird.spec.ts.
 */
export function HomeFeatures({ context }: { context: DemoContext }) {
  const [address, setAddress] = useState("");
  const listings = context.homes.filter((h) => h.listing).length; // same count as the "real listings" tile
  const check = (e: FormEvent) => {
    e.preventDefault();
    try {
      if (address.trim()) sessionStorage.setItem(CHECK_ADDRESS_KEY, address.trim().slice(0, 120));
    } catch {
      /* storage blocked: Landlords opens with an empty box */
    }
    context.navigate("landlords");
  };
  const rise = (i: number) => ({ initial: { opacity: 0, y: 16 }, animate: { opacity: 1, y: 0 }, transition: { duration: 0.4, ease: EASE, delay: 0.1 + i * 0.08 } });
  return (
    <section className="home-features" aria-label="What NestQ shows you">
      <div className="hf-grid">
        <motion.article className="hf-card hf-map" {...rise(0)}>
          {/* Syntax: the whole card is one button; the image is decorative (alt="").
              Logic: the map is NestQ's strongest visual, so it is shown edge to edge and drifts a
              little on hover. Connection: Explore page; image public/design/home-map.webp (our map,
              OpenFreeMap tiles of OpenStreetMap data, credited on the card). */}
          <button type="button" className="hf-map-hit" onClick={() => context.navigate("explore")} aria-label="Open the map of homes">
            <img src={mapImage} alt="" />
          </button>
          <span className="hf-tag">The map</span>
          <div className="hf-map-text">
            <h3>Every home on one map</h3>
            <p>{listings} real listings · T stops · Bluebikes · city records, in 3D around each home.</p>
            <div className="hf-map-row">
              <button type="button" className="btn btn-primary" onClick={() => context.navigate("explore")}>Open the map →</button>
              <span className="hf-stat">{interfaceAreaNames.length} areas · Sept 2026</span>
            </div>
          </div>
          <small className="hf-credit">© OpenStreetMap · OpenFreeMap</small>
        </motion.article>
        <motion.div {...rise(1)} className="hf-cell">
          <LiveAreaCard context={context} />
        </motion.div>
        <motion.article className="hf-card hf-check" aria-labelledby="hf-check-title" {...rise(2)}>
          <div className="hf-card-head">
            <p className="hf-kicker">The building check</p>
            <Emoji name="office_building" size={40} />
          </div>
          <h3 id="hf-check-title">Check any Boston building</h3>
          <p className="supporting-text">Repairs, heat and pest records from the City, in plain words.</p>
          {/* Syntax: a search form with a visible-on-focus label. Logic: type → Enter or Check →
              Landlords opens with the address checked. Connection: CHECK_ADDRESS_KEY. */}
          <form className="hf-search" role="search" onSubmit={check}>
            <label className="sr-only" htmlFor="hf-address">Boston address</label>
            <input id="hf-address" type="search" placeholder="e.g. 1152 Commonwealth Ave" value={address} onChange={(e) => setAddress(e.target.value)} autoComplete="off" />
            <button className="btn btn-primary" type="submit">Check</button>
          </form>
          <p className="hf-meta">{siteFacts.buildings.residential.toLocaleString("en-US")} Boston buildings · records to {recordsThrough}</p>
        </motion.article>
      </div>
    </section>
  );
}
