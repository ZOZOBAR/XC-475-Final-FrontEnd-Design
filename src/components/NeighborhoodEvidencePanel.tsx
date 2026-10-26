import { useState } from "react";
import { LandlordPlot } from "./LandlordPlot";
import { RecordBrowser } from "./RecordBrowser";
import {
  lab,
  monthlyRows,
  typeRows,
  examples,
  type Scope,
} from "../data/landlordLab";
import { ReviewCard } from "./ReviewCard";

/** Syntax: one Scope feeds charts, records and the explanation.
 * Logic: every selection immediately produces a fresh scoped review.
 * Connection: reuse the same Pitchfest adapter instead of a second data copy. */
export default function NeighborhoodEvidencePanel({
  area,
  view,
}: {
  area: string;
  view: string;
}) {
  const [scope, setScope] = useState<Scope>({
    area,
    year: 2026,
    type: "All types",
    month: "",
  });
  const change = (patch: Partial<Scope>) =>
    setScope((current) => ({ ...current, ...patch }));
  return (
    <div className="landlord-lab evidence-inline">
      <div className="inline-evidence-controls">
        <label>
          Recorded year
          <select
            aria-label={area + " context year"}
            value={scope.year}
            onChange={(e) =>
              change({
                year: Number(e.target.value),
                month: "",
                type: "All types",
              })
            }
          >
            {lab.years.map((year) => (
              <option key={year}>{year}</option>
            ))}
          </select>
        </label>
        <button
          className="button outline"
          onClick={() => change({ month: "", type: "All types" })}
        >
          Reset context filters
        </button>
        <span className="small muted">
          {scope.month || scope.year} · {scope.type}
        </span>
      </div>
      {view === "Charts" ? (
        <>
          <div className="lab-grid">
            <LandlordPlot
              title={area + " · recorded reports"}
              rows={monthlyRows(scope)}
              kind="line"
              selected={scope.month}
              onSelect={(month) => change({ month })}
              source={lab.rentSmart.source}
              note="RentSmart recorded dates; current year/month partial. Area observations, not unresolved cases or personal risk."
            />
            <LandlordPlot
              title="What was recorded?"
              rows={typeRows(scope)}
              selected={scope.type}
              onSelect={(type) => change({ type })}
              source={lab.rentSmart.source}
              note="Source labels may overlap 311/ISD. Keep feeds separate."
            />
          </div>
          <ReviewCard key={JSON.stringify(scope)} scope={scope} />
        </>
      ) : (
        <>
          <p className="small muted">
            Up to six recent examples per area/year. An empty filtered sample
            does not mean no reports exist.
          </p>
          <RecordBrowser reports={examples(scope, "")} />
        </>
      )}
    </div>
  );
}
