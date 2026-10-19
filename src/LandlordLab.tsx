import { useId, useState } from "react";
import { PageHeading } from "./components/UI";
import { LandlordPlot } from "./components/LandlordPlot";
import {
  demoReview,
  examples,
  lab,
  monthlyRows,
  monthLabel,
  number,
  publicContext,
  recordReview,
  scopedRows,
  typeOptions,
  typeRows,
  type LabReport,
  type Scope,
} from "./data/landlordLab";

// Syntax: local state controls one scope; pure adapters compute every view.
// Logic: red graphs sit above blue explanations, following Ved's sketch.
// Connection: this screen alone uses the newer public snapshot and styles.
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
  const [tab, setTab] = useState("Neighborhood reports");
  const total = scopedRows(scope).reduce((sum, row) => sum + row.count, 0);
  const found = examples(scope, search);
  const bounded = examples(
    { ...scope, type: "All types", month: "" },
    "",
  ).length;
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
  const change = (patch: Partial<Scope>) =>
    setScope((current) => ({ ...current, ...patch }));
  return (
    <main className="page-content landlord-lab">
      <PageHeading
        eyebrow="PITCHFEST DEMO / HOUSING EVIDENCE LAB"
        title="Landlord & property evidence"
        meta={`SNAPSHOT / ${lab.capturedAt.slice(0, 10)}`}
      />
      <div className="lab-intro">
        <div>
          <h2>Patterns worth a closer look.</h2>
          <p>
            Explore the records. Ask better questions. Keep the unknowns
            visible.
          </p>
        </div>
        <span className="lab-tag">PUBLIC DATA + DEMO EXPLANATIONS</span>
      </div>
      <p className="lab-boundary">
        Not an official blacklist or a landlord score. Real records here are
        separate from the fictional homes elsewhere.
      </p>
      <div className="lab-filters">
        <label>
          Neighborhood
          <select
            aria-label="Area of public records"
            value={scope.area}
            onChange={(e) => {
              change({ area: e.target.value, month: "" });
              setSearch("");
            }}
          >
            {lab.areas.map((area) => (
              <option key={area}>{area}</option>
            ))}
          </select>
        </label>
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
      </div>
      <div className="lab-metrics">
        <article>
          <span>Selected RentSmart rows</span>
          <strong>{number(total)}</strong>
          <small>
            {scope.area} · {scope.month || scope.year}
          </small>
        </article>
        <article>
          <span>Recent public examples</span>
          <strong>{bounded}</strong>
          <small>Latest six rows for this area/year</small>
        </article>
        <article>
          <span>Feed’s latest record date</span>
          <strong className="lab-date">
            {lab.rentSmart.latest.slice(0, 10)}
          </strong>
          <small>2026 is incomplete; current month is partial</small>
        </article>
      </div>
      <div className="lab-tabs" role="group" aria-label="Evidence lens">
        {["Neighborhood reports", "City code records", "Student context"].map(
          (name) => (
            <button
              key={name}
              aria-pressed={tab === name}
              onClick={() => setTab(name)}
            >
              {name}
            </button>
          ),
        )}
      </div>
      {tab !== "Neighborhood reports" && (
        <p className="lab-small">
          {tab === "City code records"
            ? "The code chart is citywide and uses the selected year. Neighborhood/type filters above apply to RentSmart."
            : "Historical 2023 student context. Report filters above do not change these student totals."}
        </p>
      )}
      {tab === "Neighborhood reports" ? (
        <>
          <div className="lab-focus">
            <span>
              {scope.area} / {scope.year} / {scope.type}
              {scope.month ? ` / ${monthLabel(scope.month)}` : ""}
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
              note="Source-row counts by recorded month, not unique incidents or confirmed unresolved cases. A zero means no rows for this filter, not no housing problems. Latest month is partial; reporting/enforcement changes may affect trends."
            />
            <LandlordPlot
              title="What is being recorded?"
              rows={typeRows(scope)}
              selected={scope.type}
              onSelect={(type) =>
                change({ type: scope.type === type ? "All types" : type })
              }
              source={lab.rentSmart.source}
              note="Distinct source categories. Selecting a bar filters the trend and examples. This mix respects the selected month but includes all types for comparison. Complaints are not confirmed violations; RentSmart overlaps 311/ISD, so feeds are not added together."
            />
            <ReviewCard
              key={JSON.stringify(scope) + "renter"}
              title="Put yourself in the story"
              scope={scope}
              initialMode="Renter"
            />
            <ReviewCard
              key={JSON.stringify(scope) + "staff"}
              title="Turn a pattern into a next step"
              scope={scope}
              initialMode="City staff"
            />
          </div>
          <details className="lab-section">
            <summary>
              Inspect public examples <span>{found.length} shown</span>
            </summary>
            <label className="lab-search">
              Search address or recorded owner
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="e.g. Commonwealth"
              />
            </label>
            <p className="mono">
              {found.length} OF {bounded} EXAMPLES SHOWN
            </p>
            <p className="lab-small">
              Examples are bounded to six latest rows per area/year. Month/type
              filters may hide them even when the graph has more records.
            </p>
            <div className="public-report-grid">
              {found.map((report) => (
                <RecordCard key={report.id} report={report} />
              ))}
            </div>
            {!found.length && (
              <p>
                No example matches; this is not proof there are no records.
                Clear the month, type or search.
              </p>
            )}
          </details>
        </>
      ) : tab === "City code records" ? (
        <div className="lab-grid">
          <LandlordPlot
            title={`${scope.year} · citywide code families`}
            rows={codes}
            source={lab.bpv.source}
            note="Citywide building/property violations, independent of the neighborhood filter above. Deduplicated case/code/date/SAM signatures. Families use documented code prefixes; Other remains unmapped. status_dttm is a recorded-entry/status date, not proof of an incident or repair date."
          />
          <LandlordPlot
            title="Official page · listed properties by area"
            rows={problemAreas}
            unit="listed rows"
            source={publicContext.problemProperties.source}
            note={publicContext.problemProperties.note}
          />
          <ReviewCard
            key={JSON.stringify(scope) + "code"}
            title="Explain the evidence gap"
            scope={scope}
            initialMode="Owner"
            lens="codes"
          />
          <div className="lab-insight">
            <h3>Two sources. Two meanings.</h3>
            <p>
              Code rows are not the same as City-designated problem properties.
              This chart is citywide; it does not identify who was responsible.
            </p>
            <details>
              <summary>Inspect the designation list</summary>
              <p className="lab-small">
                Reviewed {publicContext.problemProperties.reviewed}; check the
                official page for changes.
              </p>
              {publicContext.problemProperties.rows.map((row) => (
                <details key={row.parcel}>
                  <summary>
                    {row.address} · {row.area}
                  </summary>
                  <p>
                    Parcel as listed: {row.parcel}. Designated: {row.designated}
                    . Repair status not established here.
                  </p>
                </details>
              ))}
            </details>
          </div>
        </div>
      ) : (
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
            note="Table 7, 2023 Student Housing Trends: off-campus, not-at-home students within Boston; 2021–2023. These are historical aggregates, not today's enrollment or private student locations."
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
            key={JSON.stringify(scope) + "research"}
            title="Keep the connection honest"
            scope={scope}
            initialMode="Researcher"
            lens="students"
          />
          <div className="lab-insight">
            <h3>Context, not a causal claim.</h3>
            <p>
              The 2023 city total is {number(publicContext.student.totalCity)}.
              The ZIP table covers {number(publicContext.student.geocodedTotal)}{" "}
              locations; missing locations make those totals differ.
            </p>
            <details>
              <summary>Why not join every student address?</summary>
              <p>
                Use published aggregates for this public demo. Individual
                university address files are not included. ZIP boundaries,
                neighborhoods and years differ; this is not evidence that
                students cause complaints.
              </p>
            </details>
          </div>
        </div>
      )}
      <Connections />
      <details className="lab-section">
        <summary>Pitchfest fit & questions for ISD</summary>
        <div className="lab-pitch">
          <article>
            <span>#52 / RENTAL REGISTRATION</span>
            <h3>Find gaps earlier.</h3>
            <p>
              Could a reviewed address/parcel match support outreach?
              Registration status and rental use are not verified in this demo.
            </p>
          </article>
          <article>
            <span>#53 / COMPLAINT FOLLOW-UP</span>
            <h3>Make the next action clear.</h3>
            <p>
              Could dated records support follow-up? Ask for inspection
              outcomes, responsible units and verified repairs.
            </p>
          </article>
        </div>
        <p>
          Ask: which official source and status fields could a small pilot use?
          Who would verify matches and keep the results current?
        </p>
      </details>
    </main>
  );
}

function ReviewCard({
  title,
  scope,
  initialMode,
  lens = "reports",
}: {
  title: string;
  scope: Scope;
  initialMode: string;
  lens?: string;
}) {
  const id = useId();
  const [mode, setMode] = useState(initialMode);
  const [version, setVersion] = useState(-1);
  const review = demoReview(scope, mode, Math.max(0, version), lens);
  return (
    <section className="lab-review">
      <div className="lab-review-heading">
        <span className="mono">✦ DEMO AI REVIEW</span>
        <span>Scripted · not live AI</span>
      </div>
      <h2>{title}</h2>
      <label htmlFor={id}>Perspective</label>
      <select
        id={id}
        value={mode}
        onChange={(e) => {
          setMode(e.target.value);
          setVersion(-1);
        }}
      >
        {["Renter", "City staff", "Owner", "Researcher"].map((item) => (
          <option key={item}>{item}</option>
        ))}
      </select>
      {version < 0 ? (
        <p className="lab-placeholder">
          Click to explain this data in everyday terms.
        </p>
      ) : (
        <div role="status" className="lab-answer">
          <strong>{review.fact}</strong>
          <p>{review.story}</p>
          <details>
            <summary>Next question & evidence</summary>
            <p>{review.question}</p>
            <details>
              <summary>What is this based on?</summary>
              <p>{review.basis}</p>
            </details>
          </details>
        </div>
      )}
      <button
        className="lab-generate"
        onClick={() => setVersion((value) => value + 1)}
      >
        {version < 0 ? "Generate demo review" : "Show another example"} →
      </button>
      {version >= 0 && (
        <small>
          Example {(version % 4) + 1} of 4 · change perspective for more
        </small>
      )}
    </section>
  );
}

export function RecordCard({ report }: { report: LabReport }) {
  const [review, setReview] = useState(-1);
  const assessments = lab.assessments.rows.filter(
    (row) => row.parcel === report.parcel,
  );
  const same =
    assessments.length > 0 &&
    assessments.every((row) => row.owner === report.owner);
  const designation = publicContext.problemProperties.rows.find(
    (row) => row.parcel === report.parcel,
  );
  const href = `https://data.boston.gov/api/3/action/datastore_search?resource_id=${lab.rentSmart.resourceId}&filters=${encodeURIComponent(JSON.stringify({ _id: Number(report.id) }))}`;
  return (
    <article className="public-report lab-record">
      <span className="mono">
        {report.type} / {report.date.slice(0, 10)}
      </span>
      <h3>{report.address}</h3>
      <p>{report.description}</p>
      <details>
        <summary>What should I check?</summary>
        <dl>
          <dt>Recorded owner / source</dt>
          <dd>{report.owner}</dd>
          <dt>Repair status</dt>
          <dd>Not provided in this feed</dd>
        </dl>
        <p>
          A complaint is not a confirmed violation. Unit responsibility and
          owner-at-event-date are not established.
        </p>
        <details>
          <summary>Trace the parcel connection</summary>
          <p>
            RentSmart parcel {report.parcel || "unknown"} → FY2026 assessment:{" "}
            {same ? "same owner name at this parcel" : "match not established"}.
          </p>
          {assessments.map((row, i) => (
            <p key={i}>
              {row.propertyType}. Condo-main ID:{" "}
              {row.condoMain || "not provided"}.
            </p>
          ))}
          <details>
            <summary>Does this prove responsibility?</summary>
            <p>
              No. An assessment owner is not automatically the managing landlord
              or owner at the report date. A parcel/building match may not
              identify the unit. Rental use is unverified.
            </p>
            <p>
              {designation
                ? `Matched a row on the reviewed City designation page, dated ${designation.designated}.`
                : "No match in the captured designation list. This is not clearance or proof of no problems."}
            </p>
          </details>
        </details>
        <a href={href} target="_blank" rel="noreferrer">
          READ SOURCE RECORD ↗
        </a>
        <div className="lab-record-review">
          <button onClick={() => setReview((value) => value + 1)}>
            Generate record demo review →
          </button>
          {review >= 0 && <p role="status">{recordReview(report, review)}</p>}
          <small>Scripted example; no live AI assessment</small>
        </div>
      </details>
    </article>
  );
}

function Connections() {
  return (
    <details className="lab-section lab-connections">
      <summary>How the data connects · and where it stops</summary>
      <div className="lab-chain">
        {[
          "Public report",
          "SAM / address",
          "Parcel / PID",
          "Recorded owner",
          "Unit / repair?",
        ].map((name, i) => (
          <span key={name}>
            {i > 0 && "→ "}
            {name}
          </span>
        ))}
      </div>
      <details>
        <summary>What is actually connected here?</summary>
        <p>
          Public example → exact parcel string → FY2026 assessment. Name
          agreement is displayed, not legal responsibility. Student data is
          aggregate context; not a person/property join.
        </p>
        <details>
          <summary>Missing links</summary>
          <p>
            Live SAM-to-parcel verification, rental registration,
            enforcement-court status and verified repairs remain gaps. No court
            scraping or automatic owner merging was performed.
          </p>
        </details>
      </details>
      <details>
        <summary>What the old scofflaw proposal meant</summary>
        <p>
          The 2023 proposal discussed active enforcement, six or more relevant
          violations in twelve months, or a City problem-property designation.
          This demo does not apply those criteria as an enacted law or classify
          owners.
        </p>
        <a
          href="https://boston.legistar.com/LegislationDetail.aspx?ID=6073254&GUID=1A80328A-1AA4-4528-A5B5-46E1C06ECFB7"
          target="_blank"
          rel="noreferrer"
        >
          Read historical docket ↗
        </a>
      </details>
      <details>
        <summary>Source coverage & freshness</summary>
        <p>
          RentSmart: 2024–2026 aggregates for four neighborhoods; six latest
          examples per area/year. Citywide BPV: {number(lab.bpv.distinct)}{" "}
          deduplicated signatures; {lab.bpv.missingDates} lacks a date. Student
          report: 2023 Tables 7/11. City designation page: reviewed October 14.
        </p>
        <p>
          Keep 311, RentSmart and ISD totals separate. No denominator or risk
          ranking. Raw university address files, private email contacts, MAPC
          listings and Reddit accusations are not published.
        </p>
        <a href={lab.rentSmart.source} target="_blank" rel="noreferrer">
          RentSmart ↗
        </a>{" "}
        ·{" "}
        <a href={lab.bpv.source} target="_blank" rel="noreferrer">
          Building/property violations ↗
        </a>{" "}
        ·{" "}
        <a href={lab.assessments.source} target="_blank" rel="noreferrer">
          Assessment ↗
        </a>
      </details>
    </details>
  );
}
