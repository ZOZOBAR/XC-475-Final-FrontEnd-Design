import { lazy, Suspense, useState, type CSSProperties } from "react";
import type { DemoContext } from "../screens";
import { guideFor, allBostonAreas, type Guide } from "../data/neighborhoodGuides";
import { interfaceAreas, interfaceAreaNames } from "../data/pilotAreas";
import { NeighborhoodMap } from "../components/NeighborhoodMap";
import { Reveal, useAfterFirstPaint } from "../motion/MotionParts";
import { AreaRightNow } from "../components/AreaRightNow";

/* Syntax: lazy import. Logic: Mission Hill has no guide yet, so it keeps the existing evidence
   dashboard. Connection: src/evidenceScreens.tsx Neighborhoods. */
const EvidenceNeighborhoods = lazy(() =>
  import("../evidenceScreens").then((m) => ({ default: m.Neighborhoods })),
);

/* Syntax: tabs and colours are derived from interfaceAreas; Object.fromEntries builds the lookup.
   Logic: exactly the five offered areas get a tab (brief 11): Back Bay is new, Brookline is no
   longer offered. One colour per area, set in src/data/pilotAreas.ts.
   Connection: interfaceAreas; --area-color and --tab-color in redesign-pages.css. */
const tabs = interfaceAreaNames;
const tabColor: Record<string, string> = Object.fromEntries(interfaceAreas.map((a) => [a.name, a.color]));
/* Syntax: a constant switch. Logic: the "All Boston neighborhoods" list would now be five rows that
   repeat the tabs plus twenty-two "Not covered yet" rows, which points people at areas the
   interface cannot support. Ved's decision (Dec 6): hide it, keep the code. Set to true to show
   it again. Connection: the last <section> of NeighborhoodsPage. */
const SHOW_ALL_BOSTON = false;

/**
 * @summary Neighborhoods page (Figma 04 · Neighborhoods, node 676:281; Fenway is the template).
 * Syntax: function component; `area` is local state started from the user's area preference.
 * Logic: area tabs → the guide for that area (or the evidence dashboard for Mission Hill) →
 *   "All Boston neighborhoods". Each area has its own colour, set as --area-color.
 * Connection: App.tsx renders it for "neighborhoods"; content from src/data/neighborhoodGuides.ts.
 */
export function NeighborhoodsPage(context: DemoContext) {
  const start = tabs.includes(context.preferences.area) ? context.preferences.area : "Fenway";
  const [area, setArea] = useState(start);
  const guide = guideFor(area);
  return (
    <main
      className="page neighborhoods-page-v3"
      style={{ "--area-color": tabColor[area] } as CSSProperties}
    >
      {/* Section: header and area tabs */}
      <header className="page-header">
        <h1>{area}</h1>
        {guide && <p className="supporting-text page-lead">{guide.lead}</p>}
        <div className="guide-tabs" role="tablist" aria-label="Neighborhood">
          {tabs.map((t) => (
            <button
              key={t}
              role="tab"
              aria-selected={t === area}
              className="area-tab"
              style={{ "--tab-color": tabColor[t] } as CSSProperties}
              onClick={() => setArea(t)}
            >
              <span className="area-dot" aria-hidden="true" />
              {t}
            </button>
          ))}
        </div>
      </header>

      {guide ? (
        <GuideSections guide={guide} context={context} />
      ) : (
        <Suspense fallback={<p role="status">Opening the evidence…</p>}>
          <EvidenceNeighborhoods {...context} preferences={{ ...context.preferences, area }} />
        </Suspense>
      )}

      {/* Section: every Boston neighborhood (hidden since Dec 6, see SHOW_ALL_BOSTON above) */}
      {SHOW_ALL_BOSTON && <section className="content-section">
        <h2 className="section-title">All Boston neighborhoods</h2>
        <p className="supporting-text">
          Full guides for four areas so far. Others show homes and records only when we have them.
        </p>
        <ul className="all-areas">
          {allBostonAreas.map((name) => {
            const key = name.replace(" (next door)", "");
            const full = !!guideFor(key);
            return (
              <li key={name} className={full ? "is-covered" : ""} style={{ "--tab-color": tabColor[key] } as CSSProperties}>
                {full ? (
                  <button onClick={() => { setArea(key); window.scrollTo({ top: 0, behavior: "smooth" }); }}>
                    <strong>{name}</strong>
                    <span>Full guide →</span>
                  </button>
                ) : (
                  <>
                    <strong>{name}</strong>
                    <span>{key === "Mission Hill" ? "Records only" : "Not covered yet"}</span>
                  </>
                )}
              </li>
            );
          })}
        </ul>
      </section>}
    </main>
  );
}

const emoji = (file: string) => import.meta.env.BASE_URL + "design/emoji/" + file;
/** Syntax: keyword → icon file. Logic: places in every guide get a fitting Fluent 3D icon without
 *  hand-picking per area; anything unmatched gets the building icon. Connection: "What's in". */
const placeIcon = (name: string) =>
  /fenway park|stadium|landing/i.test(name) ? "stadium_3d.png"
  : /fens|park|reservoir|pond|garden|common/i.test(name) ? "deciduous_tree_3d.png"
  : /museum|gardner/i.test(name) ? (/gardner/i.test(name) ? "framed_picture_3d.png" : "classical_building_3d.png")
  : /square|station|corner|circle/i.test(name) ? "station_3d.png"
  : "office_building_3d.png";
const dayIcons = ["sunrise_3d.png", "sun_3d.png", "sunset_3d.png", "night_with_stars_3d.png"];

/**
 * @summary The guide sections for one area (Figma 04v4 · Neighborhoods, Dec 5).
 * Syntax: a component that maps the Guide object into semantic sections.
 * Logic: map → "<Area> right now" (live bento) → what's in the area → one-line story strip →
 *   a weekday timeline → "Is <Area> for you?" (feel bars, good fit, think twice) → sources.
 *   Removed from v3: the transit/market side cards (now in the live cards and map), story numbers
 *   without a source, the four day cards, per-bar notes and the tour questions (to Property).
 * Connection: NeighborhoodsPage; AreaRightNow for live data. Styles: redesign-pages.css §21.
 */
function GuideSections({ guide, context }: { guide: Guide; context: DemoContext }) {
  const mapReady = useAfterFirstPaint();
  const seeHomes = () => {
    context.setAreaFilter(guide.area === "Brookline" ? "Brookline" : guide.area);
    context.navigate("explore");
  };
  return (
    <>
      {/* Section: map (shared component, unchanged here) and the way to homes */}
      <section className="guide-map-v4">
        {mapReady && <NeighborhoodMap area={guide.area} onAreaChange={() => {}} />}
        <button className="btn btn-primary" onClick={seeHomes}>See homes in {guide.area} →</button>
      </section>

      <AreaRightNow area={guide.area} />

      {/* Section: what's in the area, one tile per place */}
      <Reveal>
        <section className="content-section">
          <h2 className="section-title">What's in {guide.area}</h2>
          <ul className="place-tiles">
            {guide.around.map(([name, note]) => (
              <li key={name} className="bento-card">
                <img src={emoji(placeIcon(name))} alt="" width={44} height={44} />
                <strong>{name}</strong>
                <span className="supporting-text">{note}</span>
              </li>
            ))}
          </ul>
        </section>
      </Reveal>

      {/* Section: the area's story as one strip (no unsourced numbers) */}
      <aside className="story-strip">
        <img src={emoji(/game|sox/i.test(guide.story.label) ? "stadium_3d.png" : "light_bulb_3d.png")} alt="" width={52} height={52} />
        <div>
          <strong>{guide.story.title}</strong>
          <p>{guide.story.body.replace(/About \d+ home games a year, /, "")}</p>
        </div>
      </aside>

      {/* Section: a weekday as a timeline */}
      <Reveal>
        <section className="content-section">
          <h2 className="section-title">{guide.dayTitle}</h2>
          <ol className="day-timeline">
            {guide.day.map(([time, title, body], i) => (
              <li key={time}>
                <img src={emoji(dayIcons[i] ?? dayIcons[0])} alt="" width={44} height={44} />
                <span className="eyebrow">{time}</span>
                <strong>{title}</strong>
                <span className="supporting-text">{body}</span>
              </li>
            ))}
          </ol>
        </section>
      </Reveal>

      {/* Section: fit check */}
      <Reveal>
        <section className="content-section">
          <h2 className="section-title">Is {guide.area} for you?</h2>
          <p className="supporting-text">Notes from NestQ's research and student interviews. Not a score or a safety rating.</p>
          <div className="fit-row-v4">
            <article className="bento-card">
              <h3>How it feels</h3>
              <dl className="feel-list-v4">
                {guide.feels.map((f) => (
                  <div key={f.label}>
                    <dt>{f.label}</dt>
                    <dd className="feel-value">{f.value}</dd>
                    <dd className="feel-bars" aria-label={f.level + " of 5"}>
                      {[1, 2, 3, 4, 5].map((n) => <span key={n} className={n <= f.level ? "is-on" : ""} />)}
                    </dd>
                  </div>
                ))}
              </dl>
            </article>
            <article className="bento-card">
              <h3 className="fit-good"><img src={emoji("check_mark_button_3d.png")} alt="" width={28} height={28} />Good fit if</h3>
              <ul className="bullet-list">{guide.love.map((x) => <li key={x}>{x}</li>)}</ul>
            </article>
            <article className="bento-card">
              <h3 className="fit-think"><img src={emoji("light_bulb_3d.png")} alt="" width={28} height={28} />Think twice if</h3>
              <ul className="bullet-list">{guide.think.map((x) => <li key={x}>{x}</li>)}</ul>
            </article>
          </div>
        </section>
      </Reveal>

      {/* Section: sources, folded */}
      <details className="fold-row">
        <summary>Sources for {guide.area}</summary>
        <p>
          {guide.sources} · MBTA, NWS and Bluebikes live feeds.{" "}
          {guide.area !== "Brookline" && (
            <button className="text-link" onClick={() => context.navigate("landlords")}>
              Open building records →
            </button>
          )}
        </p>
      </details>
    </>
  );
}
