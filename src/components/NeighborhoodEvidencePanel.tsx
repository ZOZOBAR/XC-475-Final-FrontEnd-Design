import { useState } from "react";
import { LandlordPlot } from "./LandlordPlot";
import { RecordCard } from "../LandlordLab";
import {
  lab,
  monthlyRows,
  typeRows,
  examples,
  demoReview,
  type Scope,
} from "../data/landlordLab";
/** Syntax: one Scope feeds both graphs, examples and a deterministic review.
 * Logic: new filters clear old explanations before showing new facts.
 * Connection: reuse the Pitchfest functions and record cards, not copies. */
export default function NeighborhoodEvidencePanel({ area }: { area: string }) {
  const [scope, setScope] = useState<Scope>({
    area,
    year: 2026,
    type: "All types",
    month: "",
  });
  const [version, setVersion] = useState(-1);
  const change = (patch: Partial<Scope>) => {
    setScope((current) => ({ ...current, ...patch }));
    setVersion(-1);
  };
  const review = demoReview(scope, "Renter", Math.max(0, version));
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
      <div className="lab-grid">
        <LandlordPlot
          title={area + " · recorded reports"}
          rows={monthlyRows(scope)}
          kind="line"
          selected={scope.month}
          onSelect={(month) => change({ month })}
          source="https://data.boston.gov/dataset/rentsmart"
          note="RentSmart recorded dates; current year/month partial. Area observations, not unresolved cases or personal risk."
        />
        <LandlordPlot
          title="What was recorded?"
          rows={typeRows(scope)}
          selected={scope.type}
          onSelect={(type) => change({ type })}
          source="https://data.boston.gov/dataset/rentsmart"
          note="Source labels may overlap 311/ISD material. Keep feeds separate."
        />
      </div>
      <section className="context-review">
        <span className="mono">✦ Scripted explanation · not live AI</span>
        {version >= 0 && (
          <div className="context-answer" role="status">
            <strong>{review.fact}</strong>
            <p>{review.story}</p>
            <p>{review.question}</p>
            <small>{review.basis}</small>
          </div>
        )}
        <button
          className="button outline"
          onClick={() => setVersion((v) => v + 1)}
        >
          {version < 0 ? "Explain this context" : "Show another scenario"} →
        </button>
      </section>
      <details className="lab-section">
        <summary>Inspect public examples · separate from demo homes</summary>
        <p className="small muted">
          Up to six recent examples per area/year. An empty filtered sample does
          not mean no reports exist.
        </p>
        {examples(scope, "").length ? (
          examples(scope, "").map((report) => (
            <RecordCard key={report.id} report={report} />
          ))
        ) : (
          <p>
            No examples in this bounded selection. The graphs still show the
            wider source.
          </p>
        )}
      </details>
    </div>
  );
}
