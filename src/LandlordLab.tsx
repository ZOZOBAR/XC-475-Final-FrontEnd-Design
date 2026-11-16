import { safeHttpUrl } from "./data/safe";
import { useState } from "react";
import { PageHeading } from "./components/UI";
import { LandlordPlot } from "./components/LandlordPlot";
import { ReviewCard } from "./components/ReviewCard";
import { RecordBrowser } from "./components/RecordBrowser";
import { Segmented } from "./components/Segmented";
import {
  lab,
  monthlyRows,
  monthLabel,
  number,
  publicContext,
  scopedRows,
  typeOptions,
  typeRows,
  examples,
  type Scope,
} from "./data/landlordLab";

/** Syntax: one Scope and one view drive the public evidence workspace.
 * Logic: flat views replace nested disclosures; reviews remain visible by default.
 * Connection: all charts/records use the original Pitchfest snapshots and adapters. */
export function LandlordLab({
  initialArea = "Allston",
}: {
  initialArea?: string;
}) {
  const [scope, setScope] = useState<Scope>({
    area: lab.areas.includes(initialArea) ? initialArea : "Allston",
    year: 2026,
    type: "All types",
    month: "",
  });
  const [search, setSearch] = useState("");
  const [view, setView] = useState("Neighborhood reports");
  const change = (patch: Partial<Scope>) =>
    setScope((current) => ({ ...current, ...patch }));
  const total = scopedRows(scope).reduce((sum, row) => sum + row.count, 0);
  const found = examples(scope, search);
  const codes = [...new Set(lab.bpv.codes.map((row) => row.label))].map(
    (label) => ({
      label,
      value: lab.bpv.codes
        .filter((row) => row.year === scope.year && row.label === label)
        .reduce((sum, row) => sum + row.count, 0),
    }),
  );
  const problemAreas = [
    ...new Set(publicContext.problemProperties.rows.map((row) => row.area)),
  ].map((label) => ({
    label,
    value: publicContext.problemProperties.rows.filter(
      (row) => row.area === label,
    ).length,
  }));
  const reportView = ["Neighborhood reports", "Public examples"].includes(view);
  return (
    <main
      className={
        "page-content landlord-lab theme-" +
        (scope.area === "Allston"
          ? "allston"
          : scope.area === "Brighton"
            ? "brighton"
            : "neutral")
      }
    >
      <PageHeading
        eyebrow="BEFORE THE TOUR / PUBLIC EVIDENCE"
        title="Landlord & property evidence"
        meta={"SNAPSHOT / " + lab.capturedAt.slice(0, 10)}
      />
      <div className="lab-intro">
        <div>
          <h2>A better question before you sign.</h2>
          <p>
            Choose an area. Read the pattern. Bring a question to your tour.
          </p>
        </div>
        <span className="lab-tag">Dated records · human context</span>
      </div>
      <p className="lab-boundary">
        Not an official blacklist or a landlord score. Real records here are
        separate from the fictional homes elsewhere.
      </p>
      {/*
        Syntax: an ordered list styled as a strip; `aria-current` marks the step the current view serves.
        Logic: Landlord Evidence V1.0 reads entity → records and timeline → source and uncertainty →
          follow-up questions. The strip names that order so each lens below is read as one step,
          never as a reputation score.
        Connection: the Segmented lenses already map onto these steps; no data changed.
      */}
      <ol className="evidence-flow" aria-label="How to read this page">
        {[
          ["1", "Entity", "Area, parcel or recorded owner"],
          ["2", "Records & timeline", "Dated source rows by month and type"],
          ["3", "Source & uncertainty", "What the feed cannot tell you"],
          ["4", "Follow-up questions", "What to ask before you sign"],
        ].map(([n, title, hint], i) => (
          <li
            key={title}
            aria-current={
              (i === 0 && reportView) ||
              (i === 1 && view === "Neighborhood reports") ||
              (i === 2 && view === "Sources & method")
                ? "step"
                : undefined
            }
          >
            <span className="mono">{n}</span>
            <strong>{title}</strong>
            <small>{hint}</small>
          </li>
        ))}
      </ol>
      {!lab.areas.includes(initialArea) && (
        <p className="coverage-note small">
          {initialArea} is not covered by this RentSmart extract. Showing
          Allston as a separate public-data example, not evidence about your
          selected home.
        </p>
      )}
      <Segmented
        label="Evidence lens"
        options={[
          "Neighborhood reports",
          "City code records",
          "Student context",
          "Public examples",
          "Sources & method",
        ]}
        value={view}
        onChange={setView}
      />
      {(reportView || view === "City code records") && (
        <div className="lab-filters">
          {reportView && (
            <label>
              Neighborhood
              <select
                aria-label="Area of public records"
                value={scope.area}
                onChange={(e) => {
                  change({
                    area: e.target.value,
                    month: "",
                    type: "All types",
                  });
                  setSearch("");
                }}
              >
                {lab.areas.map((area) => (
                  <option key={area}>{area}</option>
                ))}
              </select>
            </label>
          )}
          <label>
            Recorded year
            <select
              aria-label="Recorded year"
              value={scope.year}
              onChange={(e) =>
                change({ year: Number(e.target.value), month: "" })
              }
            >
              {lab.years.map((year) => (
                <option key={year}>{year}</option>
              ))}
            </select>
          </label>
          {reportView && (
            <>
              <label>
                Report type
                <select
                  aria-label="Report type"
                  value={scope.type}
                  onChange={(e) => change({ type: e.target.value })}
                >
                  {typeOptions.map((type) => (
                    <option key={type}>{type}</option>
                  ))}
                </select>
              </label>
              <button
                className="lab-reset"
                onClick={() => change({ type: "All types", month: "" })}
              >
                RESET FOCUS ↺
              </button>
            </>
          )}
        </div>
      )}
      {reportView && (
        <div className="lab-metrics">
          <article>
            <span>Selected source rows</span>
            <strong>{number(total)}</strong>
            <small>
              {scope.area} · {scope.month || scope.year}
            </small>
          </article>
          <article>
            <span>Bounded public examples</span>
            <strong>
              {examples({ ...scope, type: "All types", month: "" }, "").length}
            </strong>
            <small>Latest six per area / year</small>
          </article>
          <article>
            <span>Feed’s latest record date</span>
            <strong className="lab-date">
              {lab.rentSmart.latest.slice(0, 10)}
            </strong>
            <small>2026 / current month partial</small>
          </article>
        </div>
      )}
      {view === "Neighborhood reports" && (
        <>
          <div className="lab-focus">
            <span>
              {scope.area} / {scope.year} / {scope.type}
              {scope.month ? " / " + monthLabel(scope.month) : ""}
            </span>
            {scope.month && (
              <button onClick={() => change({ month: "" })}>
                Clear month ×
              </button>
            )}
          </div>
          <div className="lab-grid">
            <LandlordPlot
              title="How reports change over time"
              kind="line"
              rows={monthlyRows({ ...scope, month: "" })}
              selected={scope.month}
              onSelect={(month) =>
                change({ month: scope.month === month ? "" : month })
              }
              source={lab.rentSmart.source}
              note="Source-row counts by recorded month, not unique incidents or confirmed unresolved cases. Latest month is partial. Reporting or enforcement changes may affect trends."
            />
            <LandlordPlot
              title="What is being recorded?"
              rows={typeRows(scope)}
              selected={scope.type}
              onSelect={(type) =>
                change({ type: scope.type === type ? "All types" : type })
              }
              source={lab.rentSmart.source}
              note="Distinct source categories. A complaint is not a confirmed violation. RentSmart overlaps 311/ISD; do not add these feeds together."
            />
            <ReviewCard
              key={JSON.stringify(scope) + "renter"}
              title="Put yourself in the story"
              scope={scope}
            />
            <ReviewCard
              key={JSON.stringify(scope) + "staff"}
              title="Turn a pattern into a next step"
              scope={scope}
              initialMode="City staff"
            />
          </div>
          <div className="action-row section-actions">
            <button
              className="button primary"
              onClick={() => setView("Public examples")}
            >
              Read the public examples →
            </button>
            <button
              className="link-button"
              onClick={() => setView("Sources & method")}
            >
              How are records connected?
            </button>
          </div>
        </>
      )}
      {view === "Public examples" && (
        <section className="lab-section">
          <h2>One record at a time.</h2>
          <p className="lab-small">
            Up to six recent examples per area/year. Selection is bounded, not a
            full case history. {found.length} shown.
          </p>
          <label className="lab-search">
            Search address or recorded owner
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="e.g. Commonwealth"
            />
          </label>
          {/*
            Syntax: rendered only when a search is typed and nothing matched; `role="status"`
              announces it; the button clears the query.
            Logic (Handoff V2 §3, search contract): "no matches" is a completed search over the
              loaded examples. It is worded differently from "Data unavailable", which means a
              source is missing or did not answer, and it is never a statement about a property.
            Connection: `found` is the same filtered list RecordBrowser renders; its own bounded-
              selection note stays underneath.
          */}
          {search.trim() && !found.length && (
            <p role="status" className="search-empty">
              No matches for “{search.trim()}” in these examples. The search completed; the data is
              available.{" "}
              <button className="link-button" onClick={() => setSearch("")}>
                Clear search
              </button>
            </p>
          )}
          <RecordBrowser reports={found} />
        </section>
      )}
      {view === "City code records" && (
        <>
          <p className="lab-small">
            Citywide code records use the selected year. The designation list is
            a separate source; neither is a list of confirmed unresolved
            repairs.
          </p>
          <div className="lab-grid">
            <LandlordPlot
              title={scope.year + " · citywide code families"}
              rows={codes}
              source={lab.bpv.source}
              note="Citywide BPV, not a neighborhood filter. Deduplicated case/code/date/SAM signatures; prefixes group code families. Recorded dates are not repair dates."
            />
            <LandlordPlot
              title="Official page · listed properties by area"
              rows={problemAreas}
              unit="listed rows"
              source={publicContext.problemProperties.source}
              note={publicContext.problemProperties.note}
            />
            <ReviewCard
              key={JSON.stringify(scope) + "codes"}
              title="Explain the evidence gap"
              scope={scope}
              initialMode="Owner"
              lens="codes"
            />
            <section className="lab-insight">
              <h3>Two sources. Two meanings.</h3>
              <p>
                Code rows are not the same as City-designated problem
                properties. Neither identifies who was responsible without
                further checks.
              </p>
              <a
                href={safeHttpUrl(publicContext.problemProperties.source)}
                target="_blank"
                rel="noopener noreferrer"
              >
                Check the official designation page ↗
              </a>
              <p className="small">
                Reviewed {publicContext.problemProperties.reviewed}. The
                captured list and dates are in Sources & method.
              </p>
            </section>
          </div>
        </>
      )}
      {view === "Student context" && (
        <>
          <p className="lab-small">
            Historical 2023 aggregates. Report filters do not change these
            student totals. No private student addresses are published.
          </p>
          <div className="lab-grid">
            <LandlordPlot
              title="Students in private housing · Boston"
              kind="line"
              rows={publicContext.student.trend.map((row) => ({
                label: String(row.year),
                value: row.count,
              }))}
              unit="students"
              source={publicContext.student.source}
              note="2023 Student Housing Trends, Table 7: off-campus, not-at-home students within Boston, 2021–2023. Not today's enrollment."
            />
            <LandlordPlot
              title="2023 student housing · five leading ZIPs"
              rows={publicContext.student.zips.map((row) => ({
                label: row.zip + " / " + row.label,
                value: row.count,
              }))}
              unit="students"
              source={publicContext.student.source}
              note={publicContext.student.note}
            />
            <ReviewCard
              key={JSON.stringify(scope) + "students"}
              title="Keep the connection honest"
              scope={scope}
              initialMode="Researcher"
              lens="students"
            />
            <section className="lab-insight">
              <h3>Context, not a causal claim.</h3>
              <p>
                The City total is {number(publicContext.student.totalCity)}; the
                ZIP table covers {number(publicContext.student.geocodedTotal)}{" "}
                locations. Missing locations make those totals differ.
              </p>
              <p>
                Neighborhoods, ZIP boundaries and years differ. This is not
                evidence that students cause complaints.
              </p>
            </section>
          </div>
        </>
      )}
      {view === "Sources & method" && <SourceGuide />}
    </main>
  );
}

/** Syntax: flat semantic cards keep method notes separate from exploration.
 * Logic: every link has a purpose; unknown joins remain explicit.
 * Connection: source pages explain the exact boundaries of the shared adapters. */
function SourceGuide() {
  return (
    <div className="source-workspace">
      <section className="bento">
        <h2>How the data connects · and where it stops</h2>
        <div className="lab-chain">
          {[
            "Public report",
            "SAM / address",
            "Parcel / PID",
            "Recorded owner",
            "Unit / repair?",
          ].map((label, i) => (
            <span key={label}>
              {i > 0 && "→ "}
              {label}
            </span>
          ))}
        </div>
        <p>
          Examples connect by exact parcel string to FY2026 assessments. Name
          agreement is displayed; it does not prove legal responsibility or a
          unit match.
        </p>
        <p>
          Live SAM verification, rental registration, enforcement status and
          verified repairs remain gaps. No automatic owner merging or court
          scraping.
        </p>
      </section>
      <div className="lab-grid">
        <section className="bento">
          <h2>Source coverage</h2>
          <p>
            RentSmart: 2024–2026, four neighborhoods, up to six recent examples
            per area/year. BPV: {number(lab.bpv.distinct)} deduplicated
            signatures; {lab.bpv.missingDates} lacks a date.
          </p>
          <p>
            Keep 311 / RentSmart / ISD totals separate. No denominator or risk
            ranking. MAPC listings, Reddit accusations, emails and private
            university addresses are not published.
          </p>
          <div className="source-links">
            <a href={safeHttpUrl(lab.rentSmart.source)} target="_blank" rel="noopener noreferrer">
              RentSmart ↗
            </a>
            <a href={safeHttpUrl(lab.bpv.source)} target="_blank" rel="noopener noreferrer">
              Building / property violations ↗
            </a>
            <a href={safeHttpUrl(lab.assessments.source)} target="_blank" rel="noopener noreferrer">
              FY2026 assessment ↗
            </a>
            <a
              href={safeHttpUrl(publicContext.student.source)}
              target="_blank"
              rel="noopener noreferrer"
            >
              2023 student report ↗
            </a>
          </div>
        </section>
        <section className="bento">
          <h2>Historical proposal ≠ current classification</h2>
          <p>
            The 2023 scofflaw proposal discussed active enforcement, six or more
            relevant violations in twelve months, or a City designation. This
            demo does not apply that proposal as enacted law or classify owners.
          </p>
          <a
            href="https://boston.legistar.com/LegislationDetail.aspx?ID=6073254&GUID=1A80328A-1AA4-4528-A5B5-46E1C06ECFB7"
            target="_blank"
            rel="noopener noreferrer"
          >
            Read historical docket ↗
          </a>
        </section>
      </div>
      <section className="bento">
        <h2>Captured City designation list</h2>
        <p>
          Reviewed {publicContext.problemProperties.reviewed} · not verified
          repair status. Check the{" "}
          <a
            href={safeHttpUrl(publicContext.problemProperties.source)}
            target="_blank"
            rel="noopener noreferrer"
          >
            official page ↗
          </a>{" "}
          for updates.
        </p>
        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                <th>Address / area</th>
                <th>Parcel</th>
                <th>Designated</th>
              </tr>
            </thead>
            <tbody>
              {publicContext.problemProperties.rows.map((row) => (
                <tr key={row.parcel}>
                  <th scope="row">
                    {row.address} · {row.area}
                  </th>
                  <td>{row.parcel}</td>
                  <td>{row.designated}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
      <section className="bento">
        <h2>A possible City pilot</h2>
        <div className="lab-pitch">
          <article>
            <span>#52 / rental registration</span>
            <h3>Find gaps earlier.</h3>
            <p>
              Can a reviewed parcel match support outreach? Rental use and
              registry status still need verification.
            </p>
          </article>
          <article>
            <span>#53 / complaint follow-up</span>
            <h3>Make the next action clear.</h3>
            <p>
              Ask ISD for inspection outcomes, responsible units, verified
              repairs and a person to maintain the pilot.
            </p>
          </article>
        </div>
      </section>
    </div>
  );
}
