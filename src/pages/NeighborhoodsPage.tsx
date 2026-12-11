import { lazy, Suspense, useEffect, useState, type CSSProperties } from "react";
import { recordEvent, usePersona } from "../data/persona";
import { getInterfaceHomes } from "../data/demo";
import { areaPoints } from "../data/boxRules";
import { PageAiBox } from "../components/PageAiBox";
import type { DemoContext } from "../screens";
import { guideFor, allBostonAreas, type Guide } from "../data/neighborhoodGuides";
import { interfaceAreas, interfaceAreaNames, isInterfaceArea } from "../data/pilotAreas";
import { NeighborhoodMap } from "../components/NeighborhoodMap";
import { Reveal, useAfterFirstPaint } from "../motion/MotionParts";
import { AreaRightNow } from "../components/AreaRightNow";
import { Emoji, InfoTip } from "../components/BrandUi";
import { StatusLabel } from "../components/StatusLabel";
import { useAreaSafety } from "../data/neighborhoodContext";
import { evidenceMeta } from "../data/listingEvidence";

/* Syntax: lazy import. Logic: an area without a guide falls back to the older evidence dashboard.
   Since Dec 6 all five offered areas have a guide (Mission Hill and Back Bay were added), so this
   path is only a safety net for a future area. Connection: src/evidenceScreens.tsx Neighborhoods. */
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
  /* Syntax: effect keyed on the open tab. Logic (brief 12): looking at an area's guide is a small
     signal (half a point) for the learning persona; only the five offered areas count, and a
     repeat within 30 minutes is ignored by the persona code.
     Connection: src/data/persona.ts recordEvent(); backend/persona.mjs POINTS.mapArea. */
  useEffect(() => {
    if (isInterfaceArea(area)) recordEvent({ type: "mapArea", listingId: null, area, beds: null, rent: null });
  }, [area]);
  /**
   * Syntax: an effect that listens for the window event "nestq:area-pick"; `(e as CustomEvent).detail`
   *   is what the sender attached; the returned function removes the listener when the page closes.
   * Logic: with the map upgrade on, a click on another area's colour while zoomed out flies the
   *   camera there. This opens that area's tab too, so the heading, the live cards, the tour and
   *   the 3D buildings are the clicked area's and not the old one's. Names that are not a tab
   *   are ignored.
   * Connection: sent by src/map/areaTints.ts (only with the upgrade, only when zoomed out); the
   *   classic map sends nothing, so it behaves as before.
   */
  useEffect(() => {
    const pick = (e: Event) => {
      const name = String((e as CustomEvent<{ name?: string }>).detail?.name ?? "");
      if (tabs.includes(name)) setArea(name);
    };
    window.addEventListener("nestq:area-pick", pick);
    return () => window.removeEventListener("nestq:area-pick", pick);
  }, []);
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
  // Brief 13 PR 3: the area box's rule-written points follow the persona (budget, bedrooms, areas).
  const persona = usePersona();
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
          {/* Section: the Neighborhoods AI box (brief 13 PR 3; NEW SURFACE, needs Siyu).
              Syntax: drawn for the five offered areas only (the server has records for those);
                `key` re-creates the box when the tab changes.
              Logic: full width, directly under the heading; the cards move below it. Three
                points: the area in general, how it fits this visitor (general when they said
                nothing), and how many homes NestQ shows here and their rents, filtered by their
                budget and bedrooms. No police figures here: the safety card has them, with limits.
              Connection: PageAiBox.tsx; areaPoints() in src/data/boxRules.ts; server
                boxInputs() kind "area" in backend/ai-boxes.mjs. */}
          {isInterfaceArea(guide.area) && (
            <PageAiBox
              key={guide.area}
              id="area"
              title={"What NestQ sees in " + guide.area}
              subject={{ kind: "area", area: guide.area }}
              rulesPoints={areaPoints(guide.area, guide.love, guide.think, getInterfaceHomes(), persona)}
              askLabel={"Ask about " + guide.area}
              placeholder="Is it quiet at night?"
            />
          )}
          {/* Syntax: one sentence, reworded on Dec 6. Logic: the old line said "Not a score or a
              safety rating", which can no longer sit beside the police-report rank in the last card
              (Ved's decision 7). It now says which part is hand-written and which part is computed.
              Connection: guide.feels (notes) vs SafetyCard (rank). */}
          <p className="supporting-text">The first three cards are notes from NestQ's research and student interviews, not measurements. The last card is police reports per resident, with its limits.</p>
          <div className="fit-row-v4">
            <article className="bento-card">
              {/* Dec 7 emoji map, row 8: the third heading of the row gets its icon too (cityscape), like
                  "Good fit if" and "Think twice if" below. Connection: emoji() helper above. */}
              <h3><img src={emoji("cityscape_3d.png")} alt="" width={28} height={28} />How it feels</h3>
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
            <SafetyCard area={guide.area} />
          </div>
        </section>
      </Reveal>

      {/* Section: sources, folded */}
      <details className="fold-row">
        <summary>Sources for {guide.area}</summary>
        <p>
          {guide.sources} · Boston Police incident reports ({evidenceMeta.sources.safety?.window ?? "window not recorded"}) · MBTA, NWS and Bluebikes live feeds.{" "}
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

/**
 * @summary Dhruv's neighborhood safety panel and provisional 1–10 rank, as one v4 card.
 * Syntax: a `.bento-card` built only from existing parts (big-number, status-rows, StatusLabel,
 *   InfoTip, source-line). `useAreaSafety()` is undefined while loading and null on failure. The
 *   inline `gridColumn: "1 / -1"` makes the card span the row under the three fit cards.
 * Logic (brief 11, decisions 2 and 7; NEW CARD, needs Siyu's review): shows the rank exactly as
 *   built: police-reported violent and property incidents per 1,000 residents, ranked between
 *   Boston neighborhoods, marked provisional and "Not verified". Under it: the counts by group,
 *   the rate, and the ratio to the Boston median. Two limits stay on the card itself: it is about
 *   the whole neighborhood, never a building or street; and for the areas the data build names
 *   (Back Bay, Fenway) the visitor caveat is printed, because shoppers and visitors inflate a
 *   per-resident rate. All five of Dhruv's caveats sit behind the ⓘ. Nothing is recomputed,
 *   softened or hidden; an area with no score shows the status phrase instead of a number.
 * Connection: GuideSections above (end of "Is <Area> for you?"); data from
 *   public/evidence/neighborhoods.json via src/data/neighborhoodContext.ts; caveats from
 *   src/data/evidence-meta.json; docs/data-review.md "the safety score".
 */
function SafetyCard({ area }: { area: string }) {
  const panel = useAreaSafety(area);
  const caveats = evidenceMeta.sources.safety?.caveats ?? [];
  const visitors = caveats.find((c) => c.includes(area) && /visitors/i.test(c));
  const s = panel?.area;
  const n = (v: number) => v.toLocaleString("en-US");
  return (
    <article className="bento-card" style={{ gridColumn: "1 / -1" }}>
      <h3><Emoji name="information" size={28} />Police reports in {area}</h3>
      {panel === undefined ? (
        <p className="supporting-text">Checking…</p>
      ) : !s || !s.counts || !s.per1000 ? (
        <p><StatusLabel status="data_unavailable" /></p>
      ) : (
        <>
          {/* Syntax: big-number + unit, one plain sentence, then two bars (.rate-bars) scaled to the
              larger of the two rates. `rate` and `median` come straight from the file.
            Logic (Dec 7, Siyu: data, not scores, and say it plainly): a bare "16.4" is abstract, so
              the card says what it counts in everyday words and shows it next to a typical Boston
              neighborhood (the city median). The words "below / close to / above" only restate the
              ratio already in the data (under 0.9, 0.9–1.1, over 1.1); no rank, no "safe".
            Connection: SafetyPanel.cityMedian (src/data/neighborhoodContext.ts); styles .rate-bars
              in redesign-pages.css; tests/v4-demo-path.spec.ts. */}
          {(() => {
            const rate = s.per1000.violentPlusProperty;
            const median = panel.cityMedian;
            const ratio = s.vsCityMedian ?? null;
            const near = ratio === null ? null : ratio < 0.9 ? "below" : ratio > 1.1 ? "above" : "close to";
            const max = Math.max(rate ?? 0, median ?? 0) || 1;
            return (
              <>
                <p className="rate-head"><strong className="big-number">{rate ?? "—"}</strong><span>reports per 1,000 residents</span></p>
                <p className="supporting-text">
                  In the past year, police logged about {rate === null ? "—" : Math.round(rate)} reports of violence or
                  theft for every 1,000 people who live in {area}{near ? ", " + near + " a typical Boston neighborhood" : ""}.{" "}
                  <span className="status-label" data-status="not_verified">Provisional</span> Under team review.
                </p>
                {rate !== null && median !== null && (
                  <div className="rate-bars" aria-hidden="true">
                    <div><span>{area}</span><i style={{ width: (rate / max) * 100 + "%" }} /><b>{rate}</b></div>
                    <div className="is-ref"><span>Typical Boston neighborhood</span><i style={{ width: (median / max) * 100 + "%" }} /><b>{median}</b></div>
                  </div>
                )}
              </>
            );
          })()}
          <ul className="status-rows">
            <li><Emoji name="clipboard" /><div><strong>Reports to police, {panel.window}</strong><span>{n(s.counts.violent)} violent · {n(s.counts.property)} property · {n(s.counts.otherReports)} other reports (not in the rate)</span></div></li>
            {s.population ? <li><Emoji name="bar_chart" /><div><strong>Residents</strong><span>{n(s.population)} people, the base of the rate</span></div></li> : null}
            <li><Emoji name="house" /><div><strong>About the whole neighborhood</strong><span>The same for every home in {area}. It says nothing about a building or a street, and reports are not a measure of personal risk.</span></div></li>
            {visitors && <li><Emoji name="warning" /><div><strong>Why {area} can look high</strong><span>{visitors}</span></div></li>}
          </ul>
          <InfoTip label="About this rank">
            <ul className="bullet-list">{caveats.map((c) => <li key={c}>{c}</li>)}</ul>
          </InfoTip>
        </>
      )}
      <p className="source-line">{panel?.source ?? "Boston Police Department incident reports"} · observed {panel?.window ?? evidenceMeta.sources.safety?.window ?? ""}</p>
    </article>
  );
}
