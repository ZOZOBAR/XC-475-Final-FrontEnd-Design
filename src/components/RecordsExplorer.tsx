import { useState } from "react";
import {
  examples,
  lab,
  monthLabel,
  monthlyRows,
  number,
  publicContext,
  scopedRows,
  typeRows,
  type Scope,
} from "../data/landlordLab";

const emoji = (file: string) => import.meta.env.BASE_URL + "design/emoji/" + file;
const views = ["Reports", "Code records", "Students", "Public examples", "Sources"] as const;
type View = (typeof views)[number];
type Row = { label: string; value: number };
const typeNote: Record<string, string> = {
  "Enforcement Violations": "Mostly trash and recycling",
  "Sanitation Requests": "Rodents, dumping",
  "Housing Complaints": "Heat, pests, repairs",
  "Housing Violations": "Confirmed by an inspector",
  "Building Violations": "Building code",
};

/**
 * @summary Bars with a Chart / Numbers switch (v4 replacement for LandlordPlot).
 * Syntax: `kind` picks vertical month bars or horizontal ranked bars; `onSelect` makes a bar a
 *   button; `numbers` state swaps the picture for a small table.
 * Logic: the selected bar is dark green, the rest light; clicking it again clears the focus. The
 *   latest month can be marked partial. Every card ends with its note and source.
 * Connection: RecordsExplorer below; styles redesign-pages.css §24.
 */
function BarCard({ icon, title, rows, kind, selected, onSelect, partialLast, note, source, unit = "records" }: {
  icon: string;
  title: string;
  rows: Row[];
  kind: "months" | "ranked";
  selected?: string;
  onSelect?: (label: string) => void;
  partialLast?: boolean;
  note: string;
  source: string;
  unit?: string;
}) {
  const [numbers, setNumbers] = useState(false);
  const max = Math.max(1, ...rows.map((r) => r.value));
  const name = (l: string) => (kind === "months" && /^\d{4}-\d{2}$/.test(l) ? monthLabel(l) : l);
  return (
    <article className="bento-card">
      <div className="card-head">
        <h3><img src={emoji(icon)} alt="" />{title}</h3>
        <div className="mini-switch" role="group" aria-label={title + " view"}>
          <button aria-pressed={!numbers} onClick={() => setNumbers(false)}>Chart</button>
          <button aria-pressed={numbers} onClick={() => setNumbers(true)}>Numbers</button>
        </div>
      </div>
      {numbers ? (
        <table className="num-table">
          <caption className="sr-only">{title}</caption>
          <thead><tr><th scope="col">{kind === "months" ? "Month" : "Category"}</th><th scope="col">{unit}</th></tr></thead>
          <tbody>{rows.map((r) => <tr key={r.label} className={r.label === selected ? "is-selected" : ""}><td>{name(r.label)}</td><td>{number(r.value)}</td></tr>)}</tbody>
        </table>
      ) : kind === "months" ? (
        <div className="month-bars is-interactive">
          {rows.map((r, i) => {
            const on = r.label === selected;
            const Tag = onSelect ? "button" : "div";
            return (
              <Tag key={r.label} {...(onSelect ? { onClick: () => onSelect(r.label), "aria-pressed": on, title: name(r.label) + ": " + number(r.value) } : {})}>
                {on && <em>{number(r.value)}</em>}
                <span className={(on ? "is-peak" : "") + (partialLast && i === rows.length - 1 ? " is-partial" : "")} style={{ height: (r.value / max) * 100 + "%" }} />
                <small>{name(r.label)}</small>
              </Tag>
            );
          })}
        </div>
      ) : (
        <ul className="type-bars">
          {rows.map((r) => {
            const on = r.label === selected;
            const inner = (
              <>
                <span><strong>{r.label}</strong>{typeNote[r.label] && <small>{typeNote[r.label]}</small>}</span>
                <span className="dock-bar"><span style={{ width: (r.value / max) * 100 + "%", background: selected && !on ? "#a9cdb6" : undefined }} /></span>
                <strong>{number(r.value)}</strong>
              </>
            );
            return <li key={r.label}>{onSelect ? <button className="type-row" aria-pressed={on} onClick={() => onSelect(r.label)}>{inner}</button> : <div className="type-row">{inner}</div>}</li>;
          })}
        </ul>
      )}
      {onSelect && <p className="supporting-text hint">{kind === "months" ? "Tap a month to focus. Tap again to clear." : "Tap a row to focus. Tap again to clear."}</p>}
      <p className="supporting-text">{note}</p>
      <a className="source-line" href={source} target="_blank" rel="noopener noreferrer">Original source ↗</a>
    </article>
  );
}

/**
 * @summary Landlords records explorer in the v4 style (all interactions of the old LandlordLab).
 * Syntax: one Scope (area, year, type, month) and one View drive every card; `area` comes from
 *   the page's area chips.
 * Logic: five pill tabs. Reports: year and type pills, a focus line with Clear, clickable month and
 *   type bars that filter each other, Chart/Numbers on each card, and buttons to examples and
 *   sources. Code records: citywide code families for the year and the City's listed properties
 *   by area. Students: 2021–2023 trend and top ZIPs. Public examples: search over the bounded
 *   examples with an honest empty state. Sources: how records connect and where they stop.
 *   No scores; every chart keeps its caveat and source link.
 * Connection: LandlordsPage area view; data from src/data/landlordLab.ts and landlord-context.json.
 */
export function RecordsExplorer({ area }: { area: string }) {
  const [view, setView] = useState<View>("Reports");
  const [year, setYear] = useState(2026);
  const [type, setType] = useState("All types");
  const [month, setMonth] = useState("");
  const [search, setSearch] = useState("");
  const scope: Scope = { area, year, type, month };
  const total = scopedRows(scope).reduce((s, r) => s + r.count, 0);
  const months = monthlyRows({ ...scope, month: "" });
  const types = typeRows(scope);
  const found = examples(scope, search);
  const codes = [...new Set(lab.bpv.codes.map((r) => r.label))]
    .map((label) => ({ label, value: lab.bpv.codes.filter((r) => r.year === year && r.label === label).reduce((s, r) => s + r.count, 0) }))
    .sort((a, b) => b.value - a.value);
  const listed = [...new Set(publicContext.problemProperties.rows.map((r) => r.area))]
    .map((label) => ({ label, value: publicContext.problemProperties.rows.filter((r) => r.area === label).length }))
    .sort((a, b) => b.value - a.value);
  const clear = () => { setType("All types"); setMonth(""); };
  const pill = (label: string, on: boolean, onClick: () => void) => (
    <button key={label} className="pill" aria-pressed={on} onClick={onClick}>{label}</button>
  );
  return (
    <section className="records-explorer" aria-labelledby="explorer-title">
      <header className="explorer-head">
        <h2 id="explorer-title" className="section-title">Explore the records</h2>
        <p className="supporting-text">Not an official blacklist or a landlord score. Real records, separate from the sample homes.</p>
      </header>
      <div className="pill-row" role="tablist" aria-label="Records view">
        {views.map((v) => (
          <button key={v} role="tab" aria-selected={view === v} className="pill pill-tab" onClick={() => setView(v)}>{v}</button>
        ))}
      </div>

      {(view === "Reports" || view === "Public examples" || view === "Code records") && (
        <div className="filter-bar">
          {/* Syntax: two labelled rows. Logic: year and type read as separate choices, one per line. */}
          <div className="filter-group">
            <span className="filter-label">Year</span>
            <div className="filter-pills">{lab.years.map((y) => pill(String(y), y === year, () => { setYear(y); setMonth(""); }))}</div>
          </div>
          {view !== "Code records" && (
            <div className="filter-group">
              <span className="filter-label">Type</span>
              <div className="filter-pills">{["All types", ...typeRows({ ...scope, type: "All types", month: "" }).map((r) => r.label)].map((t) => pill(t === "All types" ? "All" : t, t === type, () => setType(t)))}</div>
            </div>
          )}
        </div>
      )}

      {view === "Reports" && (
        <>
          <p className="focus-line">
            <strong>{number(total)}</strong> city reports · {area} · {year}
            {type !== "All types" && " · " + type}
            {month && " · " + monthLabel(month)}
            {(type !== "All types" || month) && <button className="text-link" onClick={clear}>Clear focus ×</button>}
          </p>
          <div className="nq-bento nq-bento-2">
            <BarCard icon="spiral_calendar_3d.png" title="How reports change over time" kind="months" rows={months} selected={month}
              onSelect={(m) => setMonth(month === m ? "" : m)} partialLast={year === 2026}
              note="Counts by recorded month, not unique incidents or unresolved cases. The latest month is partial."
              source={lab.rentSmart.source} />
            <BarCard icon="clipboard_3d.png" title="What is being recorded?" kind="ranked" rows={types} selected={type === "All types" ? undefined : type}
              onSelect={(t) => setType(type === t ? "All types" : t)}
              note="A complaint is not a confirmed violation. RentSmart overlaps 311 and ISD; don't add these feeds together."
              source={lab.rentSmart.source} />
          </div>
          <div className="action-row">
            <button className="btn btn-primary" onClick={() => setView("Public examples")}>Read the public examples</button>
            <button className="text-link" onClick={() => setView("Sources")}>How are records connected?</button>
          </div>
        </>
      )}

      {view === "Code records" && (
        <>
          <p className="supporting-text">Citywide code records for {year}. The designation list is a separate source; neither is a list of confirmed unresolved repairs.</p>
          <div className="nq-bento nq-bento-2">
            <BarCard icon="wrench_3d.png" title={year + " · citywide code families"} kind="ranked" rows={codes}
              note="Citywide, not filtered by neighborhood. Recorded dates are not repair dates." source={lab.bpv.source} />
            <BarCard icon="office_building_3d.png" title="Listed problem properties by area" kind="ranked" rows={listed} unit="listed rows"
              note={publicContext.problemProperties.note} source={publicContext.problemProperties.source} />
          </div>
          <article className="bento-card">
            <h3><img src={emoji("information_3d.png")} alt="" />Two sources, two meanings</h3>
            <p>Code rows are not the same as City-designated problem properties. Neither shows who was responsible without further checks. Reviewed {publicContext.problemProperties.reviewed}.</p>
            <a className="source-line" href={publicContext.problemProperties.source} target="_blank" rel="noopener noreferrer">Official designation page ↗</a>
          </article>
        </>
      )}

      {view === "Students" && (
        <>
          <p className="supporting-text">Historical 2023 aggregates. Filters don't change these totals. No private student addresses are published.</p>
          <div className="nq-bento nq-bento-2">
            <BarCard icon="graduation_cap_3d.png" title="Students in private housing · Boston" kind="months" unit="students"
              rows={publicContext.student.trend.map((r) => ({ label: String(r.year), value: r.count }))}
              note="2023 Student Housing Trends, Table 7: off-campus students living away from home in Boston, 2021–2023." source={publicContext.student.source} />
            <BarCard icon="house_3d.png" title="2023 student housing · top five ZIPs" kind="ranked" unit="students"
              rows={publicContext.student.zips.map((r) => ({ label: r.zip + " · " + r.label, value: r.count }))}
              note={publicContext.student.note} source={publicContext.student.source} />
          </div>
          <article className="bento-card">
            <h3><img src={emoji("information_3d.png")} alt="" />Context, not a cause</h3>
            <p>The City total is {number(publicContext.student.totalCity)}; the ZIP table covers {number(publicContext.student.geocodedTotal)} located students. This is not evidence that students cause complaints.</p>
          </article>
        </>
      )}

      {view === "Public examples" && (
        <article className="bento-card">
          <h3><img src={emoji("clipboard_3d.png")} alt="" />One record at a time</h3>
          <p className="supporting-text">Up to six recent examples per area and year. A bounded selection, not a full case history. {found.length} shown.</p>
          <label className="explorer-search">
            <span className="sr-only">Search address or recorded owner</span>
            <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search an address or owner, like Commonwealth" />
          </label>
          {search.trim() && !found.length ? (
            <p role="status" className="supporting-text">No matches for “{search.trim()}” in these examples. The search finished; the data is available. <button className="text-link" onClick={() => setSearch("")}>Clear search</button></p>
          ) : !found.length ? (
            <p className="supporting-text">No examples for this focus. <button className="text-link" onClick={() => { clear(); setSearch(""); }}>Clear focus</button></p>
          ) : (
            <ul className="record-rows">
              {found.map((r) => (
                <li key={r.id}>
                  <span className="tick-label">{r.type} · {r.date.slice(0, 7)}</span>
                  <strong>{r.description}</strong>
                  <span className="supporting-text">{r.address} · owner of record: {r.owner}</span>
                </li>
              ))}
            </ul>
          )}
          <p className="source-line">City of Boston RentSmart · snapshot {lab.capturedAt.slice(0, 10)}</p>
        </article>
      )}

      {view === "Sources" && (
        <div className="nq-bento nq-bento-2">
          <article className="bento-card">
            <h3><img src={emoji("information_3d.png")} alt="" />How records connect, and where they stop</h3>
            <ol className="chain">{["Public report", "Address", "Parcel", "Recorded owner", "Unit or repair?"].map((s) => <li key={s}>{s}</li>)}</ol>
            <p>Examples connect by exact parcel number to the FY2026 assessment. A matching name is shown; it does not prove legal responsibility or a unit match.</p>
            <p className="supporting-text">Not available: live address checks, rental registration, enforcement status and verified repairs. No automatic owner merging.</p>
          </article>
          <article className="bento-card">
            <h3><img src={emoji("clipboard_3d.png")} alt="" />Source coverage</h3>
            <p>RentSmart: 2024–2026, four neighborhoods, up to six recent examples per area and year. Building violations: {number(lab.bpv.distinct)} de-duplicated records; {lab.bpv.missingDates} without a date.</p>
            <p className="supporting-text">Keep 311, RentSmart and ISD totals separate. No risk ranking.</p>
            <ul className="source-list">
              <li><a href={lab.rentSmart.source} target="_blank" rel="noopener noreferrer">RentSmart ↗</a></li>
              <li><a href={lab.bpv.source} target="_blank" rel="noopener noreferrer">Building and property violations ↗</a></li>
              <li><a href={lab.assessments.source} target="_blank" rel="noopener noreferrer">Property assessment FY2026 ↗</a></li>
              <li><a href={publicContext.problemProperties.source} target="_blank" rel="noopener noreferrer">Problem properties ↗</a></li>
              <li><a href={publicContext.student.source} target="_blank" rel="noopener noreferrer">Student housing trends ↗</a></li>
            </ul>
          </article>
        </div>
      )}
    </section>
  );
}
