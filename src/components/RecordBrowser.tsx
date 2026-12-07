import { safeHttpUrl } from "../data/safe";
import { useState } from "react";
import {
  lab,
  publicContext,
  recordReview,
  type LabReport,
} from "../data/landlordLab";
import { Segmented } from "./Segmented";

/** Syntax: a selected ID resolves against the current array, never a stale scope.
 * Logic: one list and one inspector replace six nested, expanding record cards.
 * Connection: both the lab and renter context reuse the same public examples. */
/* Syntax: `onClear?` is an optional callback prop. Logic: an empty list is never a dead end, so when
   the caller can reset its filters the message carries a one-click "Clear all filters" button.
   Connection: LandlordLab.tsx passes its filter reset; NeighborhoodEvidencePanel has no filters. */
export function RecordBrowser({ reports, onClear }: { reports: LabReport[]; onClear?: () => void }) {
  const [selected, setSelected] = useState("");
  const report = reports.find((r) => r.id === selected) ?? reports[0];
  if (!report)
    return (
      <p className="empty-records">
        No examples in this bounded selection. This does not mean no reports
        exist.{" "}
        {onClear && (
          <button className="link-button" onClick={onClear}>
            Clear all filters
          </button>
        )}
      </p>
    );
  return (
    <div className="record-browser">
      <div className="record-list" aria-label="Public example records">
        {reports.map((row) => (
          <button
            key={row.id}
            aria-pressed={report.id === row.id}
            onClick={() => setSelected(row.id)}
          >
            <span>{row.address}</span>
            <small>
              {row.date.slice(0, 10)} · {row.type}
            </small>
          </button>
        ))}
      </div>
      <RecordCard key={report.id} report={report} />
    </div>
  );
}
/**
 * @summary Inspector for one public RentSmart example: "The record" or "Parcel connection" view.
 * Syntax: two `useState`s hold the tab and the scripted-review version; a template literal builds
 *   the data.boston.gov datastore_search link for the original row.
 * Logic: the parcel view compares owner names with FY2026 assessment rows and checks the captured
 *   City designation list, stating plainly when a match is not established (never clearance).
 * Connection: rendered by RecordBrowser above (keyed by report id); data from src/data/landlordLab.ts.
 */
export function RecordCard({ report }: { report: LabReport }) {
  const [view, setView] = useState("The record");
  const [version, setVersion] = useState(0);
  const assessments = lab.assessments.rows.filter(
    (r) => r.parcel === report.parcel,
  );
  const same =
    assessments.length > 0 &&
    assessments.every((r) => r.owner === report.owner);
  const designation = publicContext.problemProperties.rows.find(
    (r) => r.parcel === report.parcel,
  );
  const href = `https://data.boston.gov/api/3/action/datastore_search?resource_id=${lab.rentSmart.resourceId}&filters=${encodeURIComponent(JSON.stringify({ _id: Number(report.id) }))}`;
  return (
    <article className="public-report lab-record">
      <span className="mono">Public example · separate from demo homes</span>
      <h3>{report.address}</h3>
      <Segmented
        label="Record view"
        options={["The record", "Parcel connection"]}
        value={view}
        onChange={setView}
      />
      {view === "The record" ? (
        <>
          <p>{report.description}</p>
          <dl>
            <dt>Recorded</dt>
            <dd>
              {report.date.slice(0, 10)} · {report.type}
            </dd>
            <dt>Recorded owner</dt>
            <dd>{report.owner}</dd>
            <dt>Repair status</dt>
            <dd>Not provided in this feed</dd>
          </dl>
          <p className="small muted">
            A complaint is not a confirmed violation. Unit responsibility and
            owner-at-event-date are not established.
          </p>
          <div className="lab-record-review">
            <span className="mono">✦ Scripted AI review preview</span>
            <p role="status">{recordReview(report, version)}</p>
            <button onClick={() => setVersion((v) => v + 1)}>
              Another record scenario
            </button>
          </div>
        </>
      ) : (
        <>
          <p>
            RentSmart parcel {report.parcel || "unknown"} → FY2026 assessment:{" "}
            {same ? "same owner name at this parcel" : "match not established"}.
          </p>
          {assessments.map((row, i) => (
            <p key={i}>
              {row.propertyType} · Condo-main ID:{" "}
              {row.condoMain || "not provided"}.
            </p>
          ))}
          <p>
            An assessment owner is not automatically the managing landlord or
            owner at the report date. A building match may not identify the
            unit. Rental use is unverified.
          </p>
          <p>
            {designation
              ? `Row on the reviewed City designation page: ${designation.designated}.`
              : "No match in the captured City designation list. This is not clearance."}
          </p>
        </>
      )}
      <a href={safeHttpUrl(href)} target="_blank" rel="noopener noreferrer">
        Read original record ↗
      </a>
    </article>
  );
}
