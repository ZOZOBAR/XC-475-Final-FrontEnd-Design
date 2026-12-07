import { safeHttpUrl } from "../data/safe";
import { useEffect, useState } from "react";
import {
  apiGet,
  areaId,
  isCompare,
  isEvaluation,
  type Evaluation,
  type ChartData,
  type DataStatus,
} from "../data/api";
import { EvidenceChart } from "./EvidenceChart";
import { NeighborhoodMap } from "./NeighborhoodMap";
import { StatusLabel } from "./StatusLabel";
import { RecordExplorer } from "./RecordExplorer";
import { pilotAreas } from "../data/pilotAreas";
import { useVisitedAreas } from "../data/shared";
import { money } from "../data/demo";
import "./Dashboard.css";

/**
 * @summary Dashboard V2.1 for one neighborhood: "At a glance" → "Explore the area" → optional
 *   "Detailed analysis" on the same page (design doc §06, §07).
 * Syntax: one `useEffect` fetches /api/neighborhoods/:id/evaluation with the current date/type
 *   filters; `expanded` is plain state toggled by a button with aria-expanded (no <details>, which
 *   the demo specs forbid). `AbortController` cancels stale requests.
 * Logic: every card reads `status` from its Block and renders one of the four empty-state phrases
 *   through StatusLabel; values appear only when the API returned them. Nothing is computed or
 *   guessed on the client. The detailed section keeps the previous filters, charts, comparison and
 *   record explorer, so no data behaviour changed; only the order and presentation did.
 * Connection: rendered by Neighborhoods (evidenceScreens.tsx). Compare still uses /api/compare.
 *   The region label, heading text, filter labels and status texts are kept for the Playwright
 *   journey spec; the spec now opens "View details & sources" before using the filters.
 */
const phrase: Record<DataStatus, string> = {
  records_found: "Records found",
  no_records_found: "No records found",
  data_unavailable: "Data unavailable",
  not_verified: "Not verified",
  coming_later: "Coming later",
};
export function NeighborhoodBackend({
  area,
  onAreaChange,
}: {
  area: string;
  onAreaChange: (area: string) => void;
}) {
  const [data, setData] = useState<Evaluation | null>(null),
    [error, setError] = useState(""),
    [retry, setRetry] = useState(0),
    [expanded, setExpanded] = useState(false),
    [sourcesOpen, setSourcesOpen] = useState(false);
  const [from, setFrom] = useState(""),
    [to, setTo] = useState(""),
    [type, setType] = useState(""),
    [comparison, setComparison] = useState("");
  const [compare, setCompare] = useState<{
    items: ({ id: string } & ChartData)[];
    warning: string;
    scope: string;
  } | null>(null);
  const id = areaId(area);
  // Opening a pilot area here counts toward Explore's "Explored n of 4" chip (browser-local).
  useVisitedAreas(id, pilotAreas.map((a) => a.id));
  const scope = JSON.stringify({ id, from, to, type });
  const [dataScope, setDataScope] = useState("");
  useEffect(() => {
    const c = new AbortController(),
      params = new URLSearchParams();
    if (from) params.set("from", from);
    if (to) params.set("to", to);
    if (type) params.set("type", type);
    const query = params.toString() ? "?" + params : "";
    apiGet<Evaluation>("/api/neighborhoods/" + id + "/evaluation" + query, c.signal, isEvaluation)
      .then((d) => {
        setData(d);
        setDataScope(JSON.stringify({ id, from, to, type }));
        setError("");
      })
      .catch((e) => {
        if (!c.signal.aborted) setError(e.message);
      });
    return () => c.abort();
  }, [id, from, to, type, retry]);
  async function compareAreas() {
    try {
      const p = new URLSearchParams({ areas: id + "," + comparison });
      if (from) p.set("from", from);
      if (to) p.set("to", to);
      if (type) p.set("type", type);
      const result = await apiGet<{ items: ({ id: string } & ChartData)[]; warning: string }>(
        "/api/compare?" + p,
        undefined,
        isCompare,
      );
      setCompare({ ...result, scope });
    } catch (e) {
      setError((e as Error).message);
    }
  }
  const current = data?.id === id ? data : null;
  const fresh = current && dataScope === scope ? current : null;
  const evidence = fresh?.evidence;
  const chart = evidence?.data ?? null;
  const rental = current?.rentalMarket,
    commute = current?.commute,
    transit = current?.transit;
  const bedLabel = (b: number) => (b === 0 ? "Studio" : b + " bd");
  /**
   * @summary What a card shows before its Block arrives.
   * Syntax: a JSX element stored in a const; `error` is the fetch error message state above.
   * Logic: while the request is in flight say "Loading…"; once it has failed (service down, or a
   *   published API that does not serve this route yet) say "Data unavailable" so no card is stuck
   *   on a loading message. The alert above keeps the retry button.
   * Connection: used by the three At-a-glance cards and the Belief review status row below.
   */
  const pending = error ? (
    <p className="glance-status">
      <StatusLabel status="data_unavailable" />
    </p>
  ) : (
    /* Syntax: three empty spans drawn as bars by .nq-skeleton (layout.css); the sr-only span is the
       text a screen reader gets. Logic: a card that is waiting shows the shape of its rows, and the
       bars only appear after 100 ms so a fast answer never flashes a loader. Connection: replaces
       the "Loading…" line in the three At-a-glance cards. */
    <div className="nq-skeleton" role="status" aria-busy="true">
      <span className="sr-only">Loading</span>
      <span />
      <span />
      <span />
    </div>
  );
  return (
    <section className="neighborhood-live dashboard" aria-label="Connected neighborhood evidence">
      <header className="dashboard-head">
        {/*
          Syntax: each dashboard section opens with one <h2> and one caption line.
          Logic (clean demo, 2026-11-16): the header used to stack an eyebrow, a paragraph, a second
            eyebrow and a subtitle before the first card. Now it is "At a glance" plus one line; the
            fit-basis sentence joins the other caveats at the end of the dashboard.
          Connection: section rhythm in src/styles/layout.css (.dashboard-head, .glance-head).
        */}
        <div>
          <h2>At a glance</h2>
          <p>The essentials, before the details.</p>
        </div>
        {current && (
          <span className="evidence-badge unknown">
            Snapshot {current.capturedAt.slice(0, 10)}
          </span>
        )}
      </header>
      {error && (
        <p role="alert">
          {error} <button onClick={() => setRetry((n) => n + 1)}>Retry evidence</button>
        </p>
      )}
      {/*
        Syntax: three cards in a grid; each reads one Block from the evaluation response.
        Logic: "At a glance" shows the essentials with an honest status before any detail; a card
          with no data shows the phrase and the block's note, never a placeholder number.
        Connection: rentalMarket/commute/transit blocks from backend/api.mjs; StatusLabel phrases.
      */}
      <div className="glance-grid">
        <article className="glance-card">
          <h3>Rental market</h3>
          {rental ? (
            <>
              <p className="glance-status">
                <StatusLabel status={rental.status} />
                {rental.status === "records_found" ? <span>{phrase.records_found}</span> : null}
              </p>
              {rental.data ? (
                <>
                  <ul className="glance-list">
                    {rental.data.byBeds
                      .filter((b) => b.n > 0)
                      .map((b) => (
                        <li key={b.beds}>
                          <span>{bedLabel(b.beds)}</span>
                          <strong>
                            {b.n === 1 ? money(b.min ?? 0) : money(b.min ?? 0) + " – " + money(b.max ?? 0)}
                          </strong>
                          <small>
                            {b.n} example{b.n === 1 ? "" : "s"}
                          </small>
                        </li>
                      ))}
                  </ul>
                  {rental.data.benchmark ? (
                    <p className="small muted">
                      {rental.data.benchmark.kind}: 2 bd{" "}
                      {money(rental.data.benchmark.values["2"])} (voucher payment standard, ZIPs{" "}
                      {rental.data.benchmark.zips.join(", ")}). Not an asking rent.
                    </p>
                  ) : (
                    <p className="small muted">
                      <StatusLabel status={rental.data.benchmarkStatus} /> HUD benchmark
                    </p>
                  )}
                </>
              ) : null}
              <p className="small muted">{rental.note}</p>
              {rental.source && (
                <a href={safeHttpUrl(rental.source.url)} target="_blank" rel="noopener noreferrer">
                  Source: {rental.source.label} ↗ {rental.asOf ? "· " + rental.asOf : ""}
                </a>
              )}
            </>
          ) : (
            pending
          )}
        </article>
        <article className="glance-card">
          <h3>Commute to campus</h3>
          {commute ? (
            <>
              <p className="glance-status">
                <StatusLabel status={commute.status} />
                {commute.status === "records_found" ? <span>{phrase.records_found}</span> : null}
              </p>
              {commute.data && (
                <ul className="glance-list">
                  {commute.data.destinations.slice(0, 4).map((d) => (
                    <li key={d.id}>
                      <span>{d.name}</span>
                      <strong>{d.km} km</strong>
                      <small>straight line · travel time coming later</small>
                    </li>
                  ))}
                </ul>
              )}
              <p className="small muted">{commute.note}</p>
              {commute.source && (
                <a href={safeHttpUrl(commute.source.url)} target="_blank" rel="noopener noreferrer">
                  Source: {commute.source.label} ↗
                </a>
              )}
            </>
          ) : (
            pending
          )}
        </article>
        <article className="glance-card">
          <h3>Transit access</h3>
          {transit ? (
            <>
              <p className="glance-status">
                <StatusLabel status={transit.status} />
                {transit.status === "records_found" ? <span>{phrase.records_found}</span> : null}
              </p>
              <strong className="glance-number">
                {transit.data ? transit.data.count : <StatusLabel status="data_unavailable" />}
              </strong>
              <p>recorded transit stations inside this planning boundary</p>
              {transit.data && transit.data.stations.length > 0 && (
                <p className="small">
                  Nearest: {transit.data.stations.map((s) => `${s.name} (${s.km} km)`).join(" · ")}
                </p>
              )}
              <p className="small muted">{transit.note}</p>
              {transit.source && (
                <a href={safeHttpUrl(transit.source.url)} target="_blank" rel="noopener noreferrer">
                  Source: {transit.source.label} ↗
                </a>
              )}
            </>
          ) : (
            pending
          )}
        </article>
      </div>
      {/*
        Syntax: the map and the Belief review sit side by side inside one recessed well.
        Logic: "Explore the area" keeps location context next to the evidence snapshot: verification
          status, the key finding (count and period) and the source, with "View full review"
          opening the detailed section below.
        Connection: NeighborhoodMap picks the city map (CityMap) or the flat GeographyMap fallback; evidence block from the API.
      */}
      <div className="glance-head">
        <h2>Explore the area</h2>
        <p>Location, connections and nearby places.</p>
      </div>
      <div className="explore-area">
        <NeighborhoodMap area={area} onAreaChange={onAreaChange} />
        <aside className="belief-panel" aria-label="Belief review">
          <strong>Belief review</strong>
          <small>Evidence snapshot</small>
          <dl>
            <dt>Verification status</dt>
            <dd>
              {evidence ? (
                <>
                  <StatusLabel status={evidence.status} />{" "}
                  {evidence.status === "records_found" ? "Source records available" : phrase[evidence.status]}
                </>
              ) : error ? (
                <StatusLabel status="data_unavailable" />
              ) : (
                "Loading…"
              )}
            </dd>
            <dt>Key finding</dt>
            <dd>
              {chart
                ? chart.count === null
                  ? "Record count unknown for this area."
                  : `${chart.count.toLocaleString()} RentSmart source records, ${chart.period.earliest ?? "unknown"} through ${chart.period.latest ?? "unknown"}${chart.partialLatestMonth ? " (latest month partial)" : ""}.`
                : "No evidence item yet"}
            </dd>
            <dt>Source</dt>
            <dd>
              {evidence?.source ? (
                <a href={safeHttpUrl(evidence.source.url)} target="_blank" rel="noopener noreferrer">
                  {evidence.source.label} ↗
                </a>
              ) : (
                "not connected"
              )}
            </dd>
          </dl>
          <p className="small muted">Current housing availability and rent: unknown.</p>
          <button className="link-button" onClick={() => setExpanded(true)}>
            View full review
          </button>
        </aside>
      </div>
      <div className="details-cta">
        <div>
          <strong>Curious about the details?</strong>
          <p>Explore record trends, the record explorer, rental analysis, comparisons and every source.</p>
        </div>
        <button
          className="button primary"
          aria-expanded={expanded}
          aria-controls="detailed-analysis"
          onClick={() => setExpanded((v) => !v)}
        >
          {expanded ? "Collapse details" : "View details & sources"}
        </button>
      </div>
      {expanded && (
        <div id="detailed-analysis" className="detailed-analysis">
          <div className="glance-head">
            <h2>Detailed analysis</h2>
            <p>Public evidence from the shared snapshot, then rental analysis and comparison.</p>
          </div>
          <section className="bento analysis-block" aria-label="Public evidence overview">
            <h3>Public evidence overview</h3>
            <div className="live-filters">
              <label>
                Evidence from
                <input
                  type="date"
                  value={from}
                  onChange={(e) => {
                    setFrom(e.target.value);
                    setCompare(null);
                  }}
                />
              </label>
              <label>
                Evidence through
                <input
                  type="date"
                  value={to}
                  onChange={(e) => {
                    setTo(e.target.value);
                    setCompare(null);
                  }}
                />
              </label>
              <label>
                Report type
                <select
                  value={type}
                  onChange={(e) => {
                    setType(e.target.value);
                    setCompare(null);
                  }}
                >
                  <option value="">All report types</option>
                  {(current?.evidence.data?.types ?? []).map((r) => (
                    <option key={r.label} value={r.label}>
                      {r.label}
                    </option>
                  ))}
                </select>
              </label>
              {/*
                Syntax: shown only while a filter is set; one click resets all three states.
                Logic (Handoff V2 §3, filter contract): clearing reverses the real result set,
                  because the same effect refetches the evaluation with no filters.
                Connection: `from`, `to`, `type` feed the evaluation request above.
              */}
              {(from || to || type) && (
                <button
                  className="link-button"
                  onClick={() => {
                    setFrom("");
                    setTo("");
                    setType("");
                    setCompare(null);
                  }}
                >
                  Clear filters
                </button>
              )}
            </div>
            {chart && (
              <>
                <div className="evidence-metrics">
                  <article>
                    <span>Selected source rows</span>
                    <strong>
                      {chart.count === null ? <StatusLabel status="data_unavailable" /> : chart.count.toLocaleString()}
                    </strong>
                    <p>Rows, not unique incidents or properties</p>
                  </article>
                  <article>
                    <span>Report-derived addresses</span>
                    <strong>
                      {chart.propertiesCount === null ? <StatusLabel status="data_unavailable" /> : chart.propertiesCount.toLocaleString()}
                    </strong>
                    <p>not rental inventory</p>
                  </article>
                  <article>
                    <span>Latest record date</span>
                    <strong className="lab-date">{chart.period.latest ?? "unknown"}</strong>
                    <p>{chart.partialLatestMonth ? "Latest month is partial" : "Source dates as captured"}</p>
                  </article>
                </div>
                <p className="small muted">
                  {chart.coverage}.{" "}
                  {chart.count === null ? (
                    <StatusLabel status={evidence?.status ?? "data_unavailable"} />
                  ) : chart.count === 0 ? (
                    <StatusLabel status="no_records_found" />
                  ) : (
                    chart.count + " source records"
                  )}{" "}
                  · Captured {chart.capturedAt.slice(0, 10)} · Source dates {chart.period.earliest ?? "unknown"} through{" "}
                  {chart.period.latest ?? "unknown"}. Report type is a category, not a finding.
                </p>
                <div className="chart-grid">
                  <EvidenceChart
                    title="How reports change over time"
                    rows={chart.monthly}
                    source="https://data.boston.gov/dataset/rentsmart"
                    note={chart.unit + ". Months with no rows are shown as zero. Mark the latest month as partial."}
                  />
                  <EvidenceChart
                    title="What is being recorded?"
                    rows={chart.types}
                    source="https://data.boston.gov/dataset/rentsmart"
                    note="Overlapping ISD/311 feeds are not added. Counts do not measure safety or landlord quality."
                  />
                </div>
              </>
            )}
            <RecordExplorer area={area} id={id} from={from} to={to} type={type} />
          </section>
          <section className="bento analysis-block" aria-label="Rental analysis">
            <h3>Rental analysis</h3>
            {rental && (
              <>
                <p className="glance-status">
                  <StatusLabel status={rental.status} /> <span>{rental.note}</span>
                </p>
                {rental.data && (
                  <table className="rental-table">
                    <caption className="sr-only">Listing examples by bedroom count</caption>
                    <thead>
                      <tr>
                        <th scope="col">Bedrooms</th>
                        <th scope="col">Examples</th>
                        <th scope="col">Lowest</th>
                        <th scope="col">Median</th>
                        <th scope="col">Highest</th>
                        <th scope="col">HUD SAFMR FY2027</th>
                      </tr>
                    </thead>
                    <tbody>
                      {rental.data.byBeds.map((b) => (
                        <tr key={b.beds}>
                          <th scope="row">{bedLabel(b.beds)}</th>
                          <td>{b.n}</td>
                          <td>{b.min === null ? <StatusLabel status="no_records_found" /> : money(b.min)}</td>
                          <td>{b.median === null ? "—" : money(b.median)}</td>
                          <td>{b.max === null ? "—" : money(b.max)}</td>
                          <td>
                            {rental.data?.benchmark ? money(rental.data.benchmark.values[String(b.beds)]) : <StatusLabel status={rental.data?.benchmarkStatus ?? "coming_later"} />}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
                <p className="small muted">
                  {rental.data?.benchmarkNote ?? "Benchmark is a voucher payment standard, not an asking rent."}{" "}
                  Period {rental.asOf ?? "unknown"}. Current availability unknown.
                </p>
              </>
            )}
          </section>
          <section className="bento analysis-block" aria-label="Neighborhood comparison">
            <h3>Neighborhood comparison</h3>
            <p className="small muted">Comparison remains secondary: coverage differs between areas.</p>
            <div className="action-row">
              <label>
                Compare evidence with
                <select
                  value={comparison}
                  onChange={(e) => {
                    setComparison(e.target.value);
                    setCompare(null);
                  }}
                >
                  <option value="">Choose a neighborhood</option>
                  {pilotAreas
                    .filter((a) => a.id !== id)
                    .map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.name}
                      </option>
                    ))}
                </select>
              </label>
              <button className="button outline" disabled={!comparison} onClick={compareAreas}>
                Compare neighborhoods
              </button>
            </div>
            {compare && compare.scope === scope && (
              <div role="status" className="compare-result">
                <p>{compare.warning}</p>
                {compare.items.map((n) => (
                  <p key={n.id}>
                    {n.id}:{" "}
                    {n.count === null ? <StatusLabel status={n.status ?? "data_unavailable"} /> : n.count + " source records"} ·{" "}
                    {n.coverage}
                  </p>
                ))}
              </div>
            )}
          </section>
          <section className="bento analysis-block" aria-label="Evidence and sources">
            <h3>Evidence & sources</h3>
            <p className="small muted">A short summary first. Open source details only when needed.</p>
            <button
              className="button outline"
              aria-expanded={sourcesOpen}
              aria-controls="source-details"
              onClick={() => setSourcesOpen((v) => !v)}
            >
              {sourcesOpen ? "Hide source details" : "View source details"}
            </button>
            {sourcesOpen && current && (
              <div id="source-details" className="source-details">
                <ul>
                  {[current.evidence.source, current.transit.source, current.commute.source, current.rentalMarket.source]
                    .filter((s): s is NonNullable<typeof s> => !!s)
                    .map((s) => (
                      <li key={s.id}>
                        <a href={safeHttpUrl(s.url)} target="_blank" rel="noopener noreferrer">
                          {s.label} ↗
                        </a>
                      </li>
                    ))}
                </ul>
                <p className="small">
                  Snapshot captured {current.capturedAt.slice(0, 10)}. Census context:{" "}
                  <StatusLabel status={current.context.status} /> {current.context.note}
                </p>
                <ul className="small muted">
                  {current.unknowns.map((u) => (
                    <li key={u}>{u}</li>
                  ))}
                </ul>
              </div>
            )}
          </section>
        </div>
      )}
      <p className="small muted">
        Fit basis: your explicit neighborhood choice. Budget, quietness and commute fit remain unknown
        without current listings and routing. Unknown is not zero. A closed record does not prove repair. Ownership does not establish
        managing-landlord responsibility. Report-derived addresses are separate from fictional sample
        homes.
      </p>
    </section>
  );
}
