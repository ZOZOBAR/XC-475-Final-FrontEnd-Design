import { useEffect, useState } from "react";
import {
  apiGet,
  areaId,
  type NeighborhoodData,
  type ChartData,
} from "../data/api";
import { EvidenceChart } from "./EvidenceChart";
import { GeographyMap } from "./GeographyMap";
import { StatusLabel } from "./StatusLabel";
import { RecordExplorer } from "./RecordExplorer";
import { pilotAreas } from "../data/pilotAreas";
export function NeighborhoodBackend({
  area,
  onAreaChange,
}: {
  area: string;
  onAreaChange: (area: string) => void;
}) {
  const [data, setData] = useState<NeighborhoodData | null>(null),
    [chart, setChart] = useState<ChartData | null>(null),
    [error, setError] = useState(""),
    [retry, setRetry] = useState(0);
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
  const scope = JSON.stringify({ id, from, to, type });
  const [chartScope, setChartScope] = useState("");
  useEffect(() => {
    const c = new AbortController();
    apiGet<NeighborhoodData>("/api/neighborhoods/" + id, c.signal)
      .then((d) => {
        setData(d);
        setError("");
      })
      .catch((e) => {
        if (!c.signal.aborted) setError(e.message);
      });
    return () => c.abort();
  }, [id, retry]);
  useEffect(() => {
    const c = new AbortController(),
      params = new URLSearchParams({ neighborhood: id });
    if (from) params.set("from", from);
    if (to) params.set("to", to);
    if (type) params.set("type", type);
    apiGet<ChartData>("/api/charts?" + params, c.signal)
      .then((d) => {
        setChart(d);
        setChartScope(JSON.stringify({ id, from, to, type }));
        setError("");
      })
      .catch((e) => {
        if (!c.signal.aborted) {
          setChart(null);
          setError(e.message);
        }
      });
    return () => c.abort();
  }, [id, from, to, type, retry]);
  async function compareAreas() {
    try {
      const p = new URLSearchParams({ areas: id + "," + comparison });
      if (from) p.set("from", from);
      if (to) p.set("to", to);
      if (type) p.set("type", type);
      const result = await apiGet<{
        items: ({ id: string } & ChartData)[];
        warning: string;
      }>("/api/compare?" + p);
      setCompare({ ...result, scope });
    } catch (e) {
      setError((e as Error).message);
    }
  }
  const current = data?.id === id ? data : null;
  return (
    <section
      className="neighborhood-live"
      aria-label="Connected neighborhood evidence"
    >
      <h2>{area} · shared public evidence</h2>
      <p>
        Fit basis: your explicit neighborhood choice. Budget, quietness and
        commute fit remain unknown without current listings and routing.
      </p>
      {error && (
        <p role="alert">
          {error}{" "}
          <button onClick={() => setRetry((n) => n + 1)}>Retry evidence</button>
        </p>
      )}
      <GeographyMap area={area} onAreaChange={onAreaChange} />
      {current && (
        <>
          <div className="neighborhood-facts">
            <article>
              <span>Move around</span>
              <strong>
                {area === "Brookline" ? (
                  <StatusLabel status="data_unavailable" />
                ) : (
                  current.amenities.length
                )}
              </strong>
              <p>recorded transit stations</p>
            </article>
            <article>
              <span>Look a little closer</span>
              <strong>
                {current.evidence.count === null ? (
                  <StatusLabel status="data_unavailable" />
                ) : (
                  current.properties.length.toLocaleString()
                )}
              </strong>
              <p>report-derived addresses · not rental inventory</p>
            </article>
            <article>
              <span>Keep this question open</span>
              <strong>
                <StatusLabel status="data_unavailable" />
              </strong>
              <p>Current housing availability and rent: unknown.</p>
            </article>
          </div>
          <p className="station-shortlist">
            {current.amenities
              .slice(0, 4)
              .map((s) => s.name)
              .join(" · ") ||
              "Station coverage unknown or no stations in this boundary."}
            {current.amenities.length > 4
              ? " · +" + (current.amenities.length - 4) + " more on the map"
              : ""}
          </p>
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
                {current.evidence.types.map((r) => (
                  <option key={r.label}>{r.label}</option>
                ))}
              </select>
            </label>
          </div>
        </>
      )}
      {chart && chartScope === scope && (
        <>
          <p>
            {/*
              Syntax: StatusLabel renders nothing for records_found, a phrase otherwise.
              Logic: the API's status drives the empty-state wording (no records vs unavailable)
                instead of one generic "unknown" sentence.
              Connection: chart.status comes from /api/charts (backend/api.mjs evidence()).
            */}
            {chart.coverage}.{" "}
            {chart.count === null ? (
              <StatusLabel status={chart.status ?? "data_unavailable"} />
            ) : chart.count === 0 ? (
              <StatusLabel status={chart.status ?? "no_records_found"} />
            ) : (
              chart.count + " source records"
            )}{" "}
            · Captured {chart.capturedAt.slice(0, 10)} · Source dates{" "}
            {chart.period.earliest ?? "unknown"} through{" "}
            {chart.period.latest ?? "unknown"}.
          </p>
          <div className="chart-grid">
            <EvidenceChart
              title="RentSmart records by month"
              rows={chart.monthly}
              source="https://data.boston.gov/dataset/rentsmart"
              note={chart.unit}
            />
            <EvidenceChart
              title="RentSmart report types"
              rows={chart.types}
              source="https://data.boston.gov/dataset/rentsmart"
              note="Overlapping ISD/311 feeds are not added. Counts do not measure safety or landlord quality."
            />
          </div>
          <RecordExplorer area={area} id={id} from={from} to={to} type={type} />
        </>
      )}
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
      <button disabled={!comparison} onClick={compareAreas}>
        Compare neighborhoods
      </button>
      {compare && compare.scope === scope && (
        <div role="status">
          <p>{compare.warning}</p>
          {compare.items.map((n) => (
            <p key={n.id}>
              {n.id}:{" "}
              {n.count === null ? (
                <StatusLabel status={n.status ?? "data_unavailable"} />
              ) : (
                n.count + " source records"
              )}{" "}
              · {n.coverage}
            </p>
          ))}
        </div>
      )}
      <p>
        Unknown is not zero. A closed record does not prove repair. Ownership
        does not establish managing-landlord responsibility. Report-derived
        addresses are separate from fictional sample homes.
      </p>
    </section>
  );
}
