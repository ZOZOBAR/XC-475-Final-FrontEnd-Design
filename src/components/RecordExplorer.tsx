import { safeHttpUrl } from "../data/safe";
import { useEffect, useState } from "react";
import { apiGet, isReportsPage, type ReportsPage } from "../data/api";
import { examples } from "../data/landlordLab";
import { StatusLabel } from "./StatusLabel";
/**
 * @summary Public record explorer backed by /api/reports, with a labelled bundled fallback.
 * Syntax: `AbortController` cancels an in-flight request when the scope changes; the effect's
 *   dependency list re-runs the fetch whenever area, dates, type or the retry counter change.
 *   `URLSearchParams` builds the query so values are escaped.
 * Logic: ask the API for the first ten records in the current scope (newest first). When the call
 *   fails, show the examples bundled on October 14 from the landlord snapshot, clearly labelled as
 *   such, with a retry button. Every row states what is not known: owner not verified, repair
 *   status not provided. Each row links to its own CKAN record.
 * Connection: rendered by NeighborhoodBackend under the charts. The lab's RecordBrowser keeps
 *   using the bundled snapshot only; this component is the live counterpart.
 */
export function RecordExplorer({
  area,
  id,
  from,
  to,
  type,
}: {
  area: string;
  id: string;
  from: string;
  to: string;
  type: string;
}) {
  const [page, setPage] = useState<ReportsPage | null>(null),
    [failed, setFailed] = useState(false),
    [retry, setRetry] = useState(0);
  useEffect(() => {
    const c = new AbortController(),
      params = new URLSearchParams({ neighborhood: id, limit: "10" });
    if (from) params.set("from", from);
    if (to) params.set("to", to);
    if (type) params.set("type", type);
    apiGet<ReportsPage>("/api/reports?" + params, c.signal, isReportsPage)
      .then((d) => {
        setPage(d);
        setFailed(false);
      })
      .catch(() => {
        if (!c.signal.aborted) {
          setPage(null);
          setFailed(true);
        }
      });
    return () => c.abort();
  }, [id, from, to, type, retry]);
  const bundled = failed
    ? examples({ area, year: 2026, type: "All types", month: "" }, "").slice(
        0,
        10,
      )
    : [];
  return (
    <section className="record-explorer" aria-label="Public record explorer">
      <h3>Public record explorer</h3>
      {page && (
        <>
          <p className="small muted">
            <StatusLabel status={page.status} />{" "}
            {page.total === null
              ? "Record count unknown for this area."
              : `${page.total.toLocaleString()} RentSmart records in this scope · showing the newest ${page.items.length}.`}{" "}
            Captured {page.asOf.slice(0, 10)}. Owner and repair status are not
            in this feed.
          </p>
          <ol className="record-explorer-list">
            {page.items.map((r) => (
              <li key={r.id}>
                <strong>{r.address ?? "Address not provided"}</strong>
                <span>
                  {r.date} · {r.type} · Parcel {r.parcelId ?? "unknown"}
                </span>
                <span>Owner: not verified · Repair status: not provided</span>
                <a href={safeHttpUrl(r.sourceUrl)} target="_blank" rel="noopener noreferrer">
                  Read original record ↗
                </a>
              </li>
            ))}
          </ol>
        </>
      )}
      {failed && (
        <>
          <p className="small muted">
            <StatusLabel status="data_unavailable" /> Record service
            unavailable; showing bundled Oct 14 examples instead.{" "}
            <button onClick={() => setRetry((n) => n + 1)}>
              Retry records
            </button>
          </p>
          {bundled.length ? (
            <ol className="record-explorer-list">
              {bundled.map((r) => (
                <li key={r.id}>
                  <strong>{r.address}</strong>
                  <span>
                    {r.date.slice(0, 10)} · {r.type} · Parcel{" "}
                    {r.parcel || "unknown"}
                  </span>
                  <span>Bundled example · repair status not provided</span>
                </li>
              ))}
            </ol>
          ) : (
            <p className="small muted">
              No bundled examples for {area}; this does not mean no reports
              exist.
            </p>
          )}
        </>
      )}
    </section>
  );
}
