import { lazy, Suspense, useState } from "react";
import { neighborhoodEvidence } from "../data/neighborhoodEvidence";
import { number } from "../data/landlordLab";
import { Segmented } from "./Segmented";
const Panel = lazy(() => import("./NeighborhoodEvidencePanel"));

/** Syntax: one state value chooses a flat view; charts load only on request.
 * Logic: the human explanation is visible first; no nested dropdowns.
 * Connection: the same dated area context travels across the renter journey. */
export function NeighborhoodEvidence({
  area,
  compact = false,
}: {
  area: string;
  compact?: boolean;
}) {
  const [view, setView] = useState("Review");
  const [example, setExample] = useState(0);
  const data = neighborhoodEvidence(area);
  const stories = [
    "Imagine touring tomorrow. A dated report gives you a question to bring, not a verdict on the apartment. Ask what was repaired and which unit it concerned.",
    "You have just arrived in Boston and want to sign quickly. Before paying, ask for the maintenance contact and repair history. A source count cannot tell you how the home feels today.",
    "Picture your first winter here. If a heating issue were unresolved, a late night after class could be uncomfortable. Only repair evidence can tell you whether it was fixed.",
  ];
  const coverage = data
    ? number(data.total) + " source rows in 2026 · snapshot " + data.captured
    : "Not covered by this neighborhood extract";
  const boundary = data
    ? "Area context only. These reports are not matched to this sample home. Counts are not a landlord or safety score."
    : area === "Brookline"
      ? "Brookline is outside Boston. No Boston match means unknown, not problem-free."
      : "This bounded extract covers Allston, Brighton, Mission Hill and Dorchester. Missing coverage is not a finding about this home.";
  /*
    Syntax: an early return for the `compact` prop, placed after the hooks so their order never
      changes between renders.
    Logic (clean demo, 2026-11-16; Figma 505:159 and 520:206): on Compare and Shortlist the
      context card is three things only: the area, how much data there is, and the boundary
      sentence. The scripted review, its "Another scenario" button and the charts stay on the
      full card (Property, Neighborhoods), so the same paragraph no longer repeats on every screen.
    Connection: called with `compact` from Compare and Shortlist in src/screens.tsx.
  */
  if (compact)
    return (
      <section
        className="neighborhood-evidence compact"
        aria-label={area + " public context"}
      >
        <header className="context-head">
          <div>
            {/* The section heading above already says "public context"; the card names the area. */}
            <strong>{area}</strong>
            <small>{coverage}</small>
          </div>
          <span className="evidence-badge unknown">Area only</span>
        </header>
        <p className="evidence-boundary">{boundary}</p>
      </section>
    );
  return (
    <section
      className={"neighborhood-evidence " + (compact ? "compact" : "")}
      aria-label={area + " public context"}
    >
      <header className="context-head">
        <div>
          <strong>{area} · public context</strong>
          <small>
            {data
              ? number(data.total) +
                " source rows in 2026 · snapshot " +
                data.captured
              : "Not covered by this neighborhood extract"}
          </small>
        </div>
        <span className="evidence-badge unknown">Area only</span>
      </header>
      {!compact && data && (
        <Segmented
          label={area + " evidence views"}
          options={["Review", "Charts", "Records"]}
          value={view}
          onChange={setView}
        />
      )}
      <p className="evidence-boundary">
        {data
          ? "Area context only. These reports are not matched to this sample home. Counts are not a landlord or safety score."
          : area === "Brookline"
            ? "Brookline is outside Boston. No Boston match means unknown, not problem-free."
            : "This bounded extract covers Allston, Brighton, Mission Hill and Dorchester. Missing coverage is not a finding about this home."}
      </p>
      {view === "Review" || compact || !data ? (
        <div className="inline-human-review">
          <span className="mono">✦ AI review preview · scripted</span>
          <p role="status">
            {data
              ? stories[example % stories.length]
              : "A blank source panel can look reassuring. Here it means we do not know. Before you commit, ask for the home's repair history and the correct town's records."}
          </p>
          <div className="action-row">
            {data && (
              <button
                className="link-button"
                onClick={() => setExample((v) => v + 1)}
              >
                Another scenario
              </button>
            )}
            <a
              href={
                data
                  ? "https://data.boston.gov/dataset/rentsmart"
                  : area === "Brookline"
                    ? "https://www.brooklinema.gov/building"
                    : "https://data.boston.gov/dataset/rentsmart"
              }
              target="_blank"
              rel="noopener noreferrer"
            >
              {data ? "RentSmart source ↗" : "Check source coverage ↗"}
            </a>
          </div>
          {data && (
            <small>
              2026 / latest month partial. Source feeds may overlap; do not add
              totals.
            </small>
          )}
        </div>
      ) : (
        <Suspense fallback={<p role="status">Opening dated evidence…</p>}>
          <Panel key={area} area={area} view={view} />
        </Suspense>
      )}
    </section>
  );
}
