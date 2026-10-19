import { lazy, Suspense, useState } from "react";
import { neighborhoodEvidence } from "../data/neighborhoodEvidence";
import { number } from "../data/landlordLab";
const Panel = lazy(() => import("./NeighborhoodEvidencePanel"));
/** Syntax: lazy loads charts only when the disclosure opens.
 * Logic: compact context keeps the page calm; details remain accessible.
 * Connection: area observations never become evidence against a sample home. */
export function NeighborhoodEvidence({
  area,
  compact = false,
}: {
  area: string;
  compact?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const data = neighborhoodEvidence(area);
  return (
    <details
      className={"neighborhood-evidence " + (compact ? "compact" : "")}
      onToggle={(e) => setOpen(e.currentTarget.open)}
    >
      <summary>
        <span>
          <strong>{area} · public context</strong>
          <small>
            {data
              ? number(data.total) +
                " source rows in 2026 · snapshot " +
                data.captured
              : "Not covered by this neighborhood extract"}
          </small>
        </span>
        <span aria-hidden="true">↗</span>
      </summary>
      <p className="evidence-boundary">
        {data
          ? "Area context only. These reports are not matched to this sample home. Counts are not a landlord or safety score."
          : area === "Brookline"
            ? "Brookline is outside Boston. No Boston match means unknown, not problem-free."
            : "This bounded extract covers Allston, Brighton, Mission Hill and Dorchester. Missing coverage is not a finding about this home."}
      </p>
      {data && (
        <p className="small muted">
          2026 and the latest month are partial. Feeds may overlap; do not add
          these counts to 311 or ISD totals.
        </p>
      )}
      {open && data && (
        <Suspense fallback={<p role="status">Opening dated evidence…</p>}>
          <Panel key={area} area={area} />
        </Suspense>
      )}
      {!data && (
        <a
          href="https://data.boston.gov/dataset/rentsmart"
          target="_blank"
          rel="noreferrer"
        >
          Read Boston source coverage ↗
        </a>
      )}
    </details>
  );
}
