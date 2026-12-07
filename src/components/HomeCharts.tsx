import { useState } from "react";
import { axisPercent, priceSentence, scoreRows, travelRows } from "../../backend/home-charts.mjs";
import { money, type Home } from "../data/demo";
import { priceCheck, rentPeerCount, sizeWord } from "../data/homeCharts";
import { evidenceMeta, type ListingEvidence } from "../data/listingEvidence";
import { statusPhraseFor } from "../data/evidenceText";
import { Emoji } from "./BrandUi";

/**
 * @summary The graphs on a listing page (Price check, Getting there) and on Compare (How this
 *   home scores). Added Dec 7 at Dhruv's request; new cards, so they need Siyu's look.
 * Syntax: three function components that return a `.bento-card`. They reuse the classes of the
 *   Landlords graphs (card-head, mini-switch, type-row, dock-bar, num-table, source-line), so the
 *   new graphs look like the ones already on the site; only the rent bars have new CSS
 *   (.rent-hist in src/styles/redesign-pages.css).
 * Logic: one question per graph, one sentence that answers it, then the picture, then how to
 *   read it and where it comes from. Every number is counted from shipped data by
 *   backend/home-charts.mjs. One hue (the site's green): dark marks "this home", light marks the
 *   other ads. A graph with too little data says so instead of drawing a thin picture.
 * Connection: PropertyPage.tsx (first two) and ComparePage.tsx (third). Checked by
 *   backend/home-charts.test.mjs and tests/v4-demo-path.spec.ts.
 */

/** Syntax: a two-button group with aria-pressed. Logic: the same Chart / Numbers (or Walk / Bike)
 *  switch the Landlords cards use. Connection: .mini-switch in src/styles/redesign-pages.css. */
function MiniSwitch<T extends string>({ label, options, value, onChange }: { label: string; options: readonly T[]; value: T; onChange: (v: T) => void }) {
  return (
    <div className="mini-switch" role="group" aria-label={label}>
      {options.map((o) => (
        <button key={o} aria-pressed={value === o} onClick={() => onChange(o)}>{o}</button>
      ))}
    </div>
  );
}

/**
 * @summary "Price check": where this home's rent sits among ads of the same size in its area.
 * Syntax: `hist.bins` become bars whose height is the number of ads in that rent band; the band
 *   holding this home is dark green and carries its rent. Two thin lines mark the middle rent
 *   (solid brown) and HUD's fair-market rent (dashed); the key under the graph names all three
 *   with their dollar values, so nothing depends on colour alone. `title` on a bar is the
 *   browser's own tooltip. The Numbers view is the same data as a table.
 * Logic: three reference rents on one dollar axis: this home, the middle of the area's ads, and
 *   HUD's benchmark. HUD's line is drawn only when it falls on the axis; otherwise the key says
 *   it is off the chart. With fewer than 8 comparable ads no bars are drawn: the card says how
 *   many there are and shows the two numbers it does have.
 * Connection: PropertyPage.tsx; priceCheck() in src/data/homeCharts.ts.
 */
export function PriceCheckCard({ home, evidence }: { home: Home; evidence: ListingEvidence | undefined }) {
  const [view, setView] = useState<"Chart" | "Numbers">("Chart");
  if (!home.listing) return null;
  const hist = priceCheck(home, evidence);
  const kind = sizeWord(home.beds);
  const hud = evidence?.fairRent.hudSafmr ?? null;
  const zip = evidence?.fairRent.zip;
  const source = "MAPC listings " + evidenceMeta.sources.listings.period + (hud !== null ? " · " + evidenceMeta.sources.safmr.kind : "");
  if (!hist) {
    const others = Math.max(0, rentPeerCount(home) - 1);
    return (
      <article className="bento-card chart-card" data-chart="price">
        <div className="card-head">
          <h3><Emoji name="bar_chart" size={28} />Price check</h3>
        </div>
        <p className="chart-lead">
          <strong>Too few ads to compare.</strong> Only {others} other {kind} {others === 1 ? "ad" : "ads"} in {home.area} in this snapshot.
        </p>
        {/* Syntax: two ranked bars on one dollar scale (the larger of the two is full width).
            Logic: with no spread to show, the card still compares the two numbers it has: the
            asking rent and HUD's benchmark for this ZIP and size. Connection: .type-bars (Landlords). */}
        {hud !== null && (
          <ul className="type-bars travel-bars">
            {([["This home", home.rent, "asking rent"], ["HUD fair rent", hud, "voucher benchmark, ZIP " + zip]] as const).map(([label, value, note]) => (
              <li key={label}>
                <div className="type-row">
                  <span><strong>{label}</strong><small>{note}</small></span>
                  <span className="dock-bar"><span className={label === "This home" ? "" : "is-light"} style={{ width: (value / Math.max(home.rent, hud)) * 100 + "%" }} /></span>
                  <strong>{money(value)}</strong>
                </div>
              </li>
            ))}
          </ul>
        )}
        <p className="supporting-text">A fair picture needs at least 8 ads of the same size in the same area.</p>
        <p className="source-line">{source}</p>
      </article>
    );
  }
  const max = Math.max(1, ...hist.bins.map((b) => b.count));
  const sentence = priceSentence(hist, kind, home.area);
  const every = Math.ceil(hist.bins.length / 4);
  // A tick closer to the right end than one full interval is dropped, so it cannot run into the end label.
  const ticks = hist.bins.map((b, i) => ({ i, value: b.from })).filter((t) => t.i % every === 0 && hist.bins.length - t.i >= every);
  const ads = (n: number) => n + (n === 1 ? " ad" : " ads");
  return (
    <article className="bento-card chart-card" data-chart="price">
      <div className="card-head">
        <h3><Emoji name="bar_chart" size={28} />Price check</h3>
        <MiniSwitch label="Price check view" options={["Chart", "Numbers"] as const} value={view} onChange={setView} />
      </div>
      <p className="chart-lead"><strong>{sentence.lead}</strong>{sentence.rest}</p>
      {view === "Chart" ? (
        <div
          className="rent-hist"
          role="img"
          aria-label={
            "Asking rents in " + hist.n + " " + kind + " ads in " + home.area + ". This home " + money(hist.rent) +
            ", middle rent " + money(hist.median) + (hist.hud !== null ? ", HUD fair rent " + money(hist.hud) : "") +
            ". " + ads(hist.below) + " ask less and " + ads(hist.above) + " ask more."
          }
        >
          <div className="rent-hist-plot">
            {hist.bins.map((b) => (
              <div key={b.from} className="rent-hist-col" title={b.label + ": " + ads(b.count)}>
                {b.home && <em>{money(hist.rent)}</em>}
                <span className={b.home ? "is-home" : ""} style={{ height: b.count ? Math.max(4, (b.count / max) * 100) + "%" : 0 }} />
              </div>
            ))}
            <i className="rent-mark rent-mark-median" style={{ left: axisPercent(hist, hist.median) + "%" }} />
            {hist.hud !== null && hist.hudOnAxis && <i className="rent-mark rent-mark-hud" style={{ left: axisPercent(hist, hist.hud) + "%" }} />}
          </div>
          <div className="rent-hist-axis">
            {ticks.map((t) => (
              <small key={t.value} style={{ left: (t.i / hist.bins.length) * 100 + "%" }}>{money(t.value)}</small>
            ))}
            <small className="is-end">{money(hist.hi)}</small>
          </div>
        </div>
      ) : (
        <table className="num-table">
          <caption className="sr-only">Asking rents in {hist.n} {kind} ads in {home.area}</caption>
          <thead><tr><th scope="col">Monthly rent</th><th scope="col">Ads</th></tr></thead>
          <tbody>
            {hist.bins.map((b) => (
              <tr key={b.from} className={b.home ? "is-selected" : ""}><td>{b.label}{b.home ? " (this home)" : ""}</td><td>{b.count}</td></tr>
            ))}
          </tbody>
        </table>
      )}
      <ul className="chart-key">
        <li><i className="key-home" aria-hidden="true" />This home <strong>{money(hist.rent)}</strong></li>
        <li><i className="key-median" aria-hidden="true" />Middle rent <strong>{money(hist.median)}</strong></li>
        {hist.hud !== null && (
          <li><i className="key-hud" aria-hidden="true" />HUD fair rent <strong>{money(hist.hud)}</strong>{hist.hudOnAxis ? "" : " (off the chart)"}</li>
        )}
      </ul>
      {/* Dec 7 (Siyu: fold by default): the reading notes sit behind one line, like every chart. */}
      <details className="fold-row">
        <summary>How to read this</summary>
        <p>
          Rents are grouped in bands; a taller bar means more ads. {ads(hist.below)} ask less than this home and {hist.above} ask more.
          Repeated ads and rents too low to be real are left out.{hist.hud !== null ? " HUD fair rent is a voucher benchmark for ZIP " + zip + ", not a market price." : ""}
        </p>
      </details>
      <p className="source-line">{source}</p>
    </article>
  );
}

/**
 * @summary "Getting there": minutes on foot or by bike from this home to seven places.
 * Syntax: one row per destination (label + miles, a bar, the minutes), nearest first. The Walk /
 *   Bike switch changes which minutes are drawn; both use the same scale (the longest walk), so
 *   a bike bar is honestly shorter than the walk bar it replaces.
 * Logic: the listing page already says how far BU is; a student at Northeastern or Longwood
 *   needs their own campus. Times are routed on streets and paths from the home's approximate
 *   point: not door to door, and there are no bus or subway times in the data yet.
 * Connection: PropertyPage.tsx; evidence.commute.destinations from public/evidence/<area>.json
 *   (scripts/import-commute-destinations.mjs); travelRows() in backend/home-charts.mjs.
 */
export function TravelTimesCard({ evidence }: { evidence: ListingEvidence | undefined }) {
  const [mode, setMode] = useState<"Walk" | "Bike">("Walk");
  const { rows, maxMin } = travelRows(evidence?.commute?.destinations);
  if (!rows.length) return null;
  const nearest = rows[0];
  const captured = evidenceMeta.sources.buildings.builtAt?.slice(0, 10) ?? evidenceMeta.capturedAt.slice(0, 10);
  return (
    <article className="bento-card chart-card" data-chart="travel">
      <div className="card-head">
        <h3><Emoji name={mode === "Walk" ? "station" : "bicycle"} size={28} />Getting there</h3>
        <MiniSwitch label="Travel mode" options={["Walk", "Bike"] as const} value={mode} onChange={setMode} />
      </div>
      <p className="chart-lead">
        <strong>{nearest.label} is closest:</strong> {nearest.walkMin} min on foot{nearest.bikeMin !== null ? ", " + nearest.bikeMin + " by bike" : ""}.
      </p>
      <ul className="type-bars travel-bars">
        {rows.map((r) => {
          const minutes = mode === "Walk" ? r.walkMin : r.bikeMin;
          const miles = mode === "Walk" ? r.walkMiles : r.bikeMiles;
          return (
            <li key={r.id}>
              <div className="type-row">
                <span><strong>{r.label}</strong>{miles !== null && <small>{miles.toFixed(1)} mi</small>}</span>
                <span className="dock-bar">{minutes !== null && <span style={{ width: Math.max(2, (minutes / maxMin) * 100) + "%" }} />}</span>
                <strong>{minutes !== null ? minutes + " min" : "No route"}</strong>
              </div>
            </li>
          );
        })}
      </ul>
      <details className="fold-row">
        <summary>How to read this</summary>
        <p>Routed on streets and paths from the home's approximate location, not door to door. Bus and subway times are not in the data yet.</p>
      </details>
      <p className="source-line">OSRM · OpenStreetMap · built {captured}</p>
    </article>
  );
}

/**
 * @summary "How this home scores": one home's five 1-10 scores as bars, for the Compare page.
 * Syntax: `other` is the home it is compared with; rows come from scoreRows(). A bar is dark
 *   green where this home is ahead of the other one and light green otherwise; the row also
 *   says "Ahead" in words, so the meaning never rests on colour alone.
 * Logic: one graph per compared home, on the same 0-10 scale, so the two cards can be read
 *   across. A score that does not exist shows the shared status phrase and no bar. There is no
 *   total and no winner: each score is a rank against similar listings or buildings. Safety is
 *   left out because it is one rank for a whole neighborhood, not a fact about a home.
 * Connection: ComparePage.tsx; home.evidence.ratings (slim card evidence) from
 *   scripts/refresh-listing-evidence.mjs; scoreRows() in backend/home-charts.mjs.
 */
export function ScoreProfileCard({ home, other }: { home: Home; other: Home | undefined }) {
  const ratings = home.evidence?.ratings;
  const rows = scoreRows(ratings, other?.evidence?.ratings);
  const scored = rows.filter((r) => r.score !== null);
  const ahead = rows.filter((r) => r.ahead).length;
  return (
    <article className="bento-card chart-card" data-chart="scores">
      <div className="card-head">
        <h3><Emoji name="bar_chart" size={28} />{home.title}</h3>
        <span className="chart-rent">{money(home.rent)} / mo</span>
      </div>
      {!ratings || !scored.length ? (
        <p className="chart-lead">{home.listing ? "No scores for this home yet." : "Sample home: scores exist only for real listings."}</p>
      ) : (
        <>
          <p className="chart-lead">
            {other ? <><strong>Ahead on {ahead} of {scored.length}</strong> scores against {other.title}.</> : <><strong>{scored.length} scores</strong> out of 10.</>}
          </p>
          <ul className="type-bars score-bars">
            {rows.map((r) => (
              <li key={r.key}>
                <div className="type-row">
                  <span><strong>{r.label}</strong><small>{r.note}</small></span>
                  <span className="dock-bar">{r.score !== null && <span className={r.ahead ? "" : "is-light"} style={{ width: r.score * 10 + "%" }} />}</span>
                  <strong>{r.score !== null ? r.score + "/10" : statusPhraseFor(r.state)}{r.ahead && <small> Ahead</small>}</strong>
                </div>
              </li>
            ))}
          </ul>
        </>
      )}
      <p className="supporting-text">
        Each score is a 1 to 10 rank against similar listings or buildings; higher is better. Dark green means ahead of the other home. There is no overall score.
      </p>
      <p className="source-line">MAPC {evidenceMeta.sources.listings.period} · City of Boston · OpenStreetMap · built {evidenceMeta.capturedAt.slice(0, 10)}</p>
    </article>
  );
}

/* Syntax: one entry per measure: the two ends of the line, left = better for a renter.
   Logic: words for each end so the line reads without a legend; order matches SCORE_ROWS.
   Connection: PositionCompareCard below. */
const POSITION_ENDS: Record<string, [string, string]> = {
  priceAreaBenchmark: ["cheaper", "pricier"],
  maintenance: ["fewer records", "more records"],
  dailyLife: ["more places", "fewer places"],
  commute: ["shorter walk", "longer walk"],
  quiet: ["quieter", "louder"],
};

/**
 * @summary "Where each home sits": the compared homes as dots on one line per measure.
 * Syntax: rows from scoreRows() for each home; a dot's `left` is (10 - score) / 9 of the line,
 *   so a higher stored rank sits further left. One <li> per measure, one dot per home.
 * Logic (Dec 7, Siyu: data, not grades, but as quick to read as a score): the stored 1-10 value is
 *   a rank against similar listings or buildings, so it is drawn as a position, never printed as
 *   "n/10". Left is always better for the renter; the tick is the middle of similar homes. The
 *   second home is a ring, so two homes at the same place both stay visible. Positions are
 *   rounded ranks, an overview; the fold says so. No total, no winner.
 * Connection: ComparePage.tsx; scoreRows() in backend/home-charts.mjs; styles .pos-* in
 *   src/styles/redesign-pages.css; tests/home-graphs-bird.spec.ts.
 */
export function PositionCompareCard({ homes }: { homes: Home[] }) {
  const rows = homes.map((h) => scoreRows(h.evidence?.ratings, undefined));
  return (
    <article className="bento-card chart-card" data-chart="positions">
      <div className="pos-legend">
        {homes.map((h, i) => (
          <span key={h.id}><i className={"pos-dot is-" + i} />{h.title} · {money(h.rent)}</span>
        ))}
      </div>
      <ul className="pos-rows">
        {SCORE_ROWS_KEYS.map((key, k) => {
          const ends = POSITION_ENDS[key];
          return (
            <li key={key}>
              <div className="pos-head">
                <strong><Emoji name={POSITION_ICON[key]} size={22} />{rows[0][k].label === "Price" ? "Rent" : rows[0][k].label}</strong>
                {/* Logic: the end labels under the line already say which way is better, so words
                    appear only for a home with no rank (its status phrase). */}
                <span>{homes.map((h, i) => rows[i][k].score === null
                  ? <em key={h.id}><i className={"pos-dot is-" + i} />{statusPhraseFor(rows[i][k].state)}</em>
                  : null)}</span>
              </div>
              <div className="pos-line" aria-hidden="true">
                <b className="pos-mid" />
                {homes.map((h, i) => {
                  const s = rows[i][k].score;
                  return s === null ? null : <i key={h.id} className={"pos-dot is-" + i} style={{ left: ((10 - s) / 9) * 100 + "%" }} />;
                })}
              </div>
              <div className="pos-ends"><span>{ends[0]}</span><span>middle</span><span>{ends[1]}</span></div>
            </li>
          );
        })}
      </ul>
      <details className="fold-row">
        <summary>How to read this</summary>
        <p>
          Each line places a home among similar listings or buildings in its area: left is better for a renter, the
          tick is the middle. Positions come from ranks in the public records and listings, rounded, so read them as
          an overview, not an exact measure. Building records count reports, not repairs; quiet is estimated from
          road type and noise reports. There is no overall score, and neither home is picked for you.
        </p>
      </details>
      <p className="source-line">MAPC {evidenceMeta.sources.listings.period} · City of Boston · OpenStreetMap · built {evidenceMeta.capturedAt.slice(0, 10)}</p>
    </article>
  );
}
const SCORE_ROWS_KEYS = Object.keys(POSITION_ENDS);
/* Dec 7: one Fluent emoji per measure, the same ones the Property page uses for these facts. */
const POSITION_ICON: Record<string, string> = { priceAreaBenchmark: "house", maintenance: "wrench", dailyLife: "shopping_cart", commute: "metro", quiet: "crescent_moon" };
