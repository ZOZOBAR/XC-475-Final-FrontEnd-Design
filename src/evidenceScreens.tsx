import { useState } from "react";
import type { DemoContext } from "./screens";
import {
  areaProfile,
  areaProfiles,
  countLabel,
  evidence,
  historicalArea,
  rentSmartMix,
  requestMix,
  sourceDate,
  type PublicReport,
} from "./data/evidence";
import { Button, PageHeading } from "./components/UI";
import { EvidenceChart } from "./components/EvidenceChart";

/** Syntax: find/filter compare exact parcel strings from two public snapshots.
 * Logic: name agreement is a source check, not a finding of legal responsibility.
 * Connection: the email's condo/ownership nuance is visible beside each report. */
function ReportCard({ report }: { report: PublicReport }) {
  const matched = evidence.assessments.filter(
    (row) => row.parcel === report.parcel,
  );
  const ownersAgree =
    matched.length > 0 &&
    matched.every((row) => row.owner === report.recordedOwner);
  return (
    <article className="public-report">
      <div className="public-report-heading">
        <span className="record-type mono">{report.type.toUpperCase()}</span>
        <span className="mono muted">
          SOURCE DATE / {sourceDate(report.date)}
        </span>
      </div>
      <h3>{report.address}</h3>
      <p>{report.description}</p>
      <dl>
        <div>
          <dt>Recorded owner / RentSmart</dt>
          <dd>{report.recordedOwner}</dd>
        </div>
        <div>
          <dt>FY2026 assessment check</dt>
          <dd>
            {ownersAgree
              ? "Same owner name at this parcel ID"
              : "Match not established"}
          </dd>
        </div>
        <div>
          <dt>Parcel</dt>
          <dd className="mono">{report.parcel || "Not provided"}</dd>
        </div>
        <div>
          <dt>Repair status</dt>
          <dd>Not provided in this feed</dd>
        </div>
      </dl>
      <p className="report-unknown">
        Unit responsibility and owner-at-event-date are not established. A
        complaint is a report, not a confirmed violation.
      </p>
      <details>
        <summary>What should I check?</summary>
        <p>
          Ask what was repaired and when. Confirm the unit and who managed it at
          the time. An assessment owner is not automatically the responsible
          landlord.
        </p>
        {matched.map((row, i) => (
          <p className="small muted" key={i}>
            Assessment type: {row.propertyType}. Condo main:{" "}
            {row.condoMain || "not provided"}. {row.scope}.
          </p>
        ))}
        <a
          className="source-link mono"
          target="_blank"
          rel="noreferrer"
          href={`https://data.boston.gov/api/3/action/datastore_search?resource_id=dc615ff7-2ff3-416a-922b-f0f334f085d0&filters=${encodeURIComponent(JSON.stringify({ _id: Number(report.id) }))}`}
        >
          READ SOURCE RECORD ↗
        </a>
      </details>
    </article>
  );
}

/** Syntax: selected area/search state filters only the bounded public examples.
 * Logic: display reports with provenance, not a ranked or official blacklist.
 * Connection: independent from mock listings; graphs reuse one snapshot adapter. */
export function Landlords({ home }: DemoContext) {
  const [area, setArea] = useState(
    ["Allston", "Brighton"].includes(home.area) ? home.area : "Allston",
  );
  const [search, setSearch] = useState("");
  const [type, setType] = useState("All types");
  const allReports = evidence.rentSmart.reports.filter(
    (report) => report.area === area,
  );
  const reports = allReports.filter(
    (report) =>
      (type === "All types" || report.type === type) &&
      `${report.address} ${report.recordedOwner}`
        .toLowerCase()
        .includes(search.toLowerCase()),
  );
  return (
    <main className="page-content evidence-page">
      <PageHeading
        eyebrow="BAD LANDLORDS? / START WITH EVIDENCE"
        title="LANDLORD & PROPERTY EVIDENCE"
        meta={`PUBLIC SNAPSHOT / ${sourceDate(evidence.capturedAt)}`}
      />
      <div className="evidence-intro">
        <h2>LESS GUESSWORK. BETTER QUESTIONS.</h2>
        <p>
          Read City records, compare what the sources agree on, and see what
          still needs checking. This is not an official scofflaw list or a
          verdict on an owner.
        </p>
        <p className="small muted">
          Public examples cover Allston and Brighton only; they are not matched
          to the fictional demo homes. Demo prices and roommate profiles remain
          fictional.
        </p>
      </div>
      <div className="evidence-metrics">
        <article>
          <span className="mono">CURRENT BPV SNAPSHOT</span>
          <strong>{countLabel(evidence.currentViolations.records)}</strong>
          <p>distinct case/code/date/address records</p>
        </article>
        <article>
          <span className="mono">HISTORICAL SPARK SNAPSHOT</span>
          <strong>{countLabel(evidence.historical.records)}</strong>
          <p>
            records after {countLabel(evidence.historical.duplicatesRemoved)}{" "}
            duplicates removed
          </p>
        </article>
        <article>
          <span className="mono">PUBLIC EXAMPLES</span>
          <strong>{evidence.rentSmart.reports.length}</strong>
          <p>recent RentSmart records, with parcel checks</p>
        </article>
      </div>
      <div className="chart-grid">
        <EvidenceChart
          title="Historical records by area"
          rows={evidence.historical.areas.map((row) => ({
            label: row.area,
            value: row.records,
          }))}
          source={evidence.historical.sourceUrl}
          note={`Spring 2023 Spark file · ${sourceDate(evidence.historical.earliest)} to ${sourceDate(evidence.historical.latest)}. Duplicate signatures removed. Raw counts are not a neighborhood quality ranking.`}
        />
        <EvidenceChart
          title="BPV source-recorded status"
          rows={evidence.currentViolations.status}
          source={evidence.currentViolations.sourceUrl}
          note={`Captured ${sourceDate(evidence.capturedAt)}; recorded dates ${sourceDate(evidence.currentViolations.earliest)}–${sourceDate(evidence.currentViolations.latest)}. “Open” is the feed's label, not proof an issue remains unresolved today; ${evidence.currentViolations.missingDates} record lacks a date.`}
        />
      </div>
      <section className="public-examples">
        <div className="examples-heading">
          <div>
            <p className="mono">RECENT REPORTS / BOUNDED EXAMPLES</p>
            <h2>LOOK AT THE RECORD, NOT A SCORE.</h2>
          </div>
          <p className="small muted">
            Six recent rows per area. No ranking or population-adjusted risk
            score.
          </p>
        </div>
        <div className="evidence-filters">
          <label>
            Area
            <select
              aria-label="Area of public records"
              value={area}
              onChange={(e) => {
                setArea(e.target.value);
                setType("All types");
              }}
            >
              {["Allston", "Brighton"].map((name) => (
                <option key={name}>{name}</option>
              ))}
            </select>
          </label>
          <label>
            Search address or recorded owner
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="e.g. Commonwealth"
            />
          </label>
          <label>
            Record type
            <select value={type} onChange={(e) => setType(e.target.value)}>
              {["All types", ...new Set(allReports.map((row) => row.type))].map(
                (name) => (
                  <option key={name}>{name}</option>
                ),
              )}
            </select>
          </label>
        </div>
        <p className="mono muted">
          {reports.length} OF {allReports.length} EXAMPLES SHOWN
        </p>
        <div className="public-report-grid">
          {reports.map((report) => (
            <ReportCard key={report.id} report={report} />
          ))}
        </div>
        {!reports.length && (
          <p className="no-source-data">
            No example matches. Clear the search or choose another record type;
            this is not proof there are no records.
          </p>
        )}
      </section>
      <div className="chart-grid">
        <EvidenceChart
          title={`${area} · RentSmart record mix`}
          rows={rentSmartMix(area)}
          source={evidence.rentSmart.sourceUrl}
          color="#496c7c"
          note={`All source rows for this area in the current resource, ${sourceDate(evidence.rentSmart.earliest)}–${sourceDate(evidence.rentSmart.latest)}. Complaints and violations are distinct categories. RentSmart overlaps 311/ISD; do not add their totals.`}
        />
        <EmailNuances />
      </div>
    </main>
  );
}

function EmailNuances() {
  return (
    <section className="email-nuances">
      <p className="mono">WHY WE SHOW UNKNOWNS</p>
      <h2>THE 2023 COLLABORATION’S LESSONS.</h2>
      <ol>
        <li>
          A street-address record may not identify the affected condo unit.
        </li>
        <li>
          Owner of record does not reveal every ownership interest, nor prove
          who was responsible at the time.
        </li>
        <li>Keep SAM/address IDs, parcel IDs and condo-main IDs separate.</li>
        <li>
          A dated prototype is useful; City publication would be the
          authoritative version.
        </li>
      </ol>
      <p className="small muted">
        From the four supplied Aug 11, 2023 emails. Files (2) and (3) duplicate
        the same reply. Their proposed ordinance is historical context, not an
        implemented eligibility rule here.
      </p>
      <a
        href="https://boston.legistar.com/LegislationDetail.aspx?GUID=1A80328A-1AA4-4528-A5B5-46E1C06ECFB7&ID=6073254"
        className="source-link mono"
        target="_blank"
        rel="noreferrer"
      >
        2023 PROPOSAL / OFFICIAL DOCKET ↗
      </a>
    </section>
  );
}

/** Syntax: state selects a profile; lookups keep demo style and real data apart.
 * Logic: personalization is a labeled hypothesis, never inferred from race/crime.
 * Connection: area selection can refine the shared mock-home map preferences. */
export function Neighborhoods({ home, setAreaFilter, navigate }: DemoContext) {
  const [area, setArea] = useState(home.area);
  const profile = areaProfile(area);
  const historic = historicalArea(area);
  const zipRents = evidence.rents.rows.filter(
    (row) =>
      row.area === area || (area === "Fenway" && row.area.startsWith("Fenway")),
  );
  return (
    <main className={`page-content neighborhood-page theme-${profile.theme}`}>
      <PageHeading
        eyebrow="NEIGHBORHOODS / YOUR DAILY RHYTHM"
        title="A PLACE THAT FEELS LIKE YOUR DAY."
      />
      <div className="area-tabs" aria-label="Neighborhood selection">
        {areaProfiles.map((item) => (
          <button
            key={item.name}
            className={`theme-${item.theme}`}
            aria-pressed={area === item.name}
            onClick={() => setArea(item.name)}
          >
            <span className="area-swatch" />
            {item.name}
          </button>
        ))}
      </div>
      <section className="area-hero">
        <div>
          <p className="mono">
            {area.toUpperCase()} / ILLUSTRATIVE PERSONALITY
          </p>
          <h2>{profile.title}</h2>
          <p>{profile.vibe}</p>
          <div className="tag-row">
            {profile.tags.map((tag) => (
              <span key={tag}>{tag}</span>
            ))}
          </div>
          <p className="small">
            Demo vibe to test, not a verified rating. These colors never mean
            safe/unsafe.
          </p>
        </div>
        <div className="day-route">
          <span className="mono">IMAGINE YOUR ROUTINE / DEMO</span>
          <p>{profile.routine}</p>
          <p className="small">
            No real café recommendation or routed journey is claimed.
          </p>
          <p>{profile.caution}</p>
        </div>
      </section>
      <div className="action-row area-actions">
        <Button
          onClick={() => {
            setAreaFilter(area);
            navigate("explore");
          }}
        >
          EXPLORE SAMPLE HOMES HERE →
        </Button>
        <Button kind="outline" onClick={() => navigate("landlords")}>
          VIEW LANDLORD EVIDENCE
        </Button>
      </div>
      {area === "Brookline" ? (
        <section className="coverage-note">
          <h2>BOSTON RECORDS STOP AT THE CITY BOUNDARY.</h2>
          <p>
            Brookline needs its own municipal sources. No matched Boston data
            here means unknown, not problem-free.
          </p>
        </section>
      ) : (
        <div className="chart-grid">
          <EvidenceChart
            title={`${area} · historic source status`}
            rows={historic?.status ?? []}
            source={evidence.historical.sourceUrl}
            note={`Spring 2023 Spark snapshot; ${historic?.records ?? 0} deduplicated records across ${historic?.cases ?? 0} cases. Source neighborhood labels are not independently re-geocoded.`}
          />
          <EvidenceChart
            title={`${area} · 311 topics`}
            rows={requestMix(area)}
            source={evidence.requests311.sourceUrl}
            color="#496c7c"
            note={`Top five topics from the new 311 system only, captured ${sourceDate(evidence.capturedAt)}. All dates in that resource; legacy system not combined. These service requests are not landlord violations.`}
          />
        </div>
      )}
      <EvidenceChart
        title="2023 two-bedroom rent reference"
        rows={zipRents.map((row) => ({
          label: `${row.zip} / ${row.area}`,
          value: row.twoBedroom,
        }))}
        source={evidence.rents.sourceUrl}
        color="#8a6447"
        unit="dollars / month"
        note="HUD Small Area Fair Market Rent reference, effective Oct 1, 2022, from Spark's CSV. Voucher benchmark by ZIP; not a current asking rent, live listing price or affordability guarantee."
      />
    </main>
  );
}
