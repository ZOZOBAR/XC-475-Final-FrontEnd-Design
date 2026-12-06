import { lazy, Suspense, useMemo, useState } from "react";
import { lab, typeRows, monthlyRows, number } from "../data/landlordLab";
import { landlordQuestions } from "../data/demo";
import snapshot from "../data/landlord-snapshot.json" with { type: "json" };

/* Syntax: lazy import. Logic: the full records explorer (charts, filters, examples) stays
   available, folded at the bottom. Connection: src/LandlordLab.tsx. */
const LandlordLab = lazy(() => import("../LandlordLab").then((m) => ({ default: m.LandlordLab })));

type Report = (typeof lab.rentSmart.reports)[number];

/**
 * @summary Landlords page (Figma 07 · Landlords, node 677:482).
 * Syntax: function component; `query` is the address field, `address` the chosen result, `area`
 *   the browsed area.
 * Logic: address search first → one plain sentence about what the city recorded there → counts by
 *   type → questions to ask on the tour → folded details (each record, owner of record, how to
 *   read this). Search covers the public example records in our snapshot; the area view uses the
 *   full RentSmart counts. A report is not proof of a problem and this is not a landlord score.
 * Connection: App.tsx "landlords" screen. Data: src/data/landlordLab.ts (RentSmart 2026-10-14).
 */
export function LandlordsPage() {
  const [query, setQuery] = useState("");
  const [address, setAddress] = useState<string | null>(null);
  // Syntax: area starts on the first covered area. Logic: the page opens with the v4 area view
  // instead of an empty search box; typing an address replaces it. Connection: AreaResult below.
  const [area, setArea] = useState<string | null>(lab.areas[0] ?? null);

  /* Syntax: group reports by address. Logic: case-insensitive match on address or owner, 3+
     characters. Connection: suggestion list under the field. */
  const matches = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (q.length < 3) return [];
    const byAddress = new Map<string, Report[]>();
    for (const r of lab.rentSmart.reports)
      if (`${r.address} ${r.owner}`.toLowerCase().includes(q))
        byAddress.set(r.address, [...(byAddress.get(r.address) ?? []), r]);
    return [...byAddress.entries()].slice(0, 5);
  }, [query]);

  const records = address ? lab.rentSmart.reports.filter((r) => r.address === address) : [];

  return (
    <main className="page landlords-page-v3">
      {/* Section: page header */}
      <header className="page-header">
        <h1>Check a building before you sign.</h1>
        <p className="supporting-text page-lead">
          Type an address. We show what the City of Boston has recorded there, in plain words.
        </p>
      </header>

      {/* Section: address search */}
      <form
        className="address-search"
        role="search"
        onSubmit={(e) => {
          e.preventDefault();
          if (matches[0]) {
            setAddress(matches[0][0]);
            setArea(null);
          }
        }}
      >
        <label className="sr-only" htmlFor="address-field">Address or owner</label>
        <input
          id="address-field"
          type="search"
          placeholder="54 Gardner St"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          autoComplete="off"
        />
        <button className="btn btn-primary" type="submit">Check this address</button>
      </form>
      {query.trim().length >= 3 && (
        <ul className="suggestions">
          {matches.length ? (
            matches.map(([a, rows]) => (
              <li key={a}>
                <button onClick={() => { setAddress(a); setArea(null); }}>
                  <strong>{a}</strong>
                  <span className="supporting-text">{rows[0].area} · {rows.length} record{rows.length > 1 ? "s" : ""}</span>
                </button>
              </li>
            ))
          ) : (
            <li className="supporting-text">
              No public example at that address. Browse the area instead.
            </li>
          )}
        </ul>
      )}
      <div className="area-browse">
        <span className="supporting-text">Or browse an area:</span>
        {lab.areas.map((a) => (
          <button key={a} className="info-tag info-tag-removable" aria-pressed={area === a} onClick={() => { setArea(a); setAddress(null); }}>
            {a}
          </button>
        ))}
      </div>

      {address && <AddressResult address={address} records={records} />}
      {area && <AreaResult area={area} />}

      <p className="supporting-text">Source: City of Boston RentSmart, snapshot Oct 14, 2026.</p>

      {/* Section: full explorer, folded */}
      <details className="fold-row">
        <summary>Open the full records explorer</summary>
        <Suspense fallback={<p role="status">Opening the records…</p>}>
          <LandlordLab initialArea={area ?? records[0]?.area ?? "Allston"} showReviews={false} />
        </Suspense>
      </details>
    </main>
  );
}

const emoji = (file: string) => import.meta.env.BASE_URL + "design/emoji/" + file;
const assessments = (snapshot as { assessments: { rows: { parcel: string; owner: string; propertyType: string | null }[] } }).assessments.rows;
const typeColor: Record<string, string> = {
  "Housing Complaints": "#1F6B45",
  "Sanitation Requests": "#5E9E78",
  "Enforcement Violations": "#2E5B44",
  "Housing Violations": "#8FBFA2",
  "Building Violations": "#C2DDCB",
};
const typeNote: Record<string, string> = {
  "Enforcement Violations": "Mostly trash and recycling",
  "Sanitation Requests": "Rodents, dumping",
  "Housing Complaints": "Heat, pests, repairs",
  "Housing Violations": "Confirmed by an inspector",
  "Building Violations": "Building code",
};
/** Syntax: keyword tests on the record text. Logic: tour questions follow what was reported here;
 *  the general list fills any gap. Connection: AddressResult "Ask on the tour". */
function questionsFor(records: Report[]) {
  const text = records.map((r) => r.type + " " + r.description).join(" ").toLowerCase();
  const out: string[] = [];
  if (/mice|rodent|pest|roach|bed bug/.test(text)) out.push("When was the last pest treatment, and how often is it done?");
  if (/heat|hot water|boiler/.test(text)) out.push("How is the heat, and how fast is it fixed in winter?");
  if (/trash|barrel|dumpster|recycl/.test(text)) out.push("Where is trash stored, and how often is it picked up?");
  if (/mold|leak|water/.test(text)) out.push("Any leaks or mold in the last year, and what was fixed?");
  return [...out, ...landlordQuestions].slice(0, 3);
}
const plural = (n: number, w: string) => n + " " + w + (n === 1 ? "" : "s");
const pretty = (t: string) => t.charAt(0) + t.slice(1).toLowerCase();

/**
 * @summary Building report for one address (Figma 07v4 · building report).
 * Syntax: counts records by type and year; looks up the parcel in the assessment rows.
 * Logic: neutral status card in plain words, records over time (years only, as the sample is
 *   dated by year), what was reported, owner of record with its caveat, the area's monthly
 *   pattern for context, and tour questions chosen from the record types. No scores, no red.
 *   Fixes the v3 bug where the count tile showed 0 (plain numbers, no count-up animation).
 * Connection: LandlordsPage; styles redesign-pages.css §21–22.
 */
function AddressResult({ address, records }: { address: string; records: Report[] }) {
  const years = [...new Set(records.map((r) => r.year))].sort();
  const owner = records[0]?.owner ?? null;
  const parcel = assessments.find((a) => a.parcel === records[0]?.parcel);
  const ownerBuildings = new Set(lab.rentSmart.reports.filter((r) => r.owner === owner).map((r) => r.address)).size;
  const area = records[0]?.area ?? "";
  const areaYear = years[years.length - 1] ?? 2026;
  const months = monthlyRows({ area, year: areaYear, type: "All types", month: "" });
  const peak = Math.max(1, ...months.map((m) => m.value));
  const allYears = [2024, 2025, 2026];
  return (
    <section className="lr-result" aria-label={"Records for " + address}>
      <header className="lr-head">
        <img src={emoji("office_building_3d.png")} alt="" width={44} height={44} />
        <div>
          <h2>{address}</h2>
          <p className="supporting-text">{area}{parcel?.propertyType ? " · " + pretty(parcel.propertyType) : ""}</p>
        </div>
      </header>
      <div className="nq-bento nq-bento-3">
        <article className="bento-card lr-status">
          <h3>{plural(records.length, "city record")}{years.length === 1 ? ", " + (records.length > 1 ? "all " : "") + "in " + years[0] : ", " + years[0] + "–" + years[years.length - 1]}</h3>
          <ul className="status-rows">
            <li><img src={emoji("clipboard_3d.png")} alt="" /><div><strong>What was reported</strong><span>{[...new Set(records.map((r) => r.description))].slice(0, 2).join("; ")}.</span></div></li>
            <li><img src={emoji("spiral_calendar_3d.png")} alt="" /><div><strong>When</strong><span>{allYears.filter((y) => !years.includes(y)).length ? "Nothing in " + allYears.filter((y) => !years.includes(y)).join(" or ") + " in this snapshot." : "Records in every year of this snapshot."}</span></div></li>
            <li><img src={emoji("bust_in_silhouette_3d.png")} alt="" /><div><strong>Owner of record</strong><span>{owner ?? "Not listed"}.</span></div></li>
          </ul>
          <p className="lr-caveat">A report is not proof of a problem today. This is not a landlord score.</p>
        </article>
        <article className="bento-card">
          <h3><img src={emoji("spiral_calendar_3d.png")} alt="" />Records over time</h3>
          <div className="year-track">
            {allYears.map((y) => (
              <div key={y}>
                <span className="year-dots">{records.filter((r) => r.year === y).map((r) => <i key={r.id} style={{ background: typeColor[r.type] ?? "#7FB394" }} title={r.type} />)}</span>
                <span className="year-label">{y}</span>
              </div>
            ))}
          </div>
          <div className="tick-row">{[...new Set(records.map((r) => r.type))].map((t) => <span key={t} className="tick-label" style={{ borderColor: typeColor[t] }}>{t}</span>)}</div>
          <p className="source-line">City of Boston RentSmart · year only</p>
        </article>
        <article className="bento-card">
          <h3><img src={emoji("clipboard_3d.png")} alt="" />What was reported</h3>
          <ul className="record-rows">
            {records.map((r) => (
              <li key={r.id}>
                <span className="tick-label" style={{ borderColor: typeColor[r.type] }}>{r.type}</span>
                <strong>{r.description}</strong>
                <span className="supporting-text">Recorded {r.year}</span>
              </li>
            ))}
          </ul>
          <p className="source-line">RentSmart · snapshot Oct 14 2026</p>
        </article>
      </div>
      <div className="nq-bento nq-bento-3">
        <article className="bento-card">
          <h3><img src={emoji("bust_in_silhouette_3d.png")} alt="" />Owner of record</h3>
          <strong className="lr-owner">{owner ?? "Not listed"}</strong>
          {parcel?.propertyType && <p><strong>{pretty(parcel.propertyType)}</strong> <span className="supporting-text">(FY2026 assessment)</span></p>}
          <p><strong>{ownerBuildings}</strong> <span className="supporting-text">{ownerBuildings === 1 ? "building" : "buildings"} with this owner in our sample</span></p>
          <p className="supporting-text">The owner the city lists is not always the company that manages the building. Ask who handles repairs.</p>
          <p className="source-line">City of Boston property assessment · FY2026</p>
        </article>
        <article className="bento-card">
          <h3><img src={emoji("bar_chart_3d.png")} alt="" />{area} in {areaYear}</h3>
          <p><strong className="big-number lr-num">{number(months.reduce((s, m) => s + m.value, 0))}</strong> <span className="supporting-text">city reports in the area</span></p>
          <div className="mini-bars" aria-label="Reports by month">
            {months.map((m) => <span key={m.label} title={m.label + ": " + number(m.value)} style={{ height: (m.value / peak) * 100 + "%" }} className={m.value === peak ? "is-peak" : ""} />)}
          </div>
          <p className="supporting-text">Most area reports are trash and recycling tickets, and they peak around the Sept 1 move-in.</p>
          <p className="source-line">RentSmart · monthly counts</p>
        </article>
        <article className="bento-card">
          <h3><img src={emoji("speech_balloon_3d.png")} alt="" />Ask on the tour</h3>
          <p className="supporting-text">Based on what was reported here:</p>
          <ul className="bullet-list">{questionsFor(records).map((q) => <li key={q}>{q}</li>)}</ul>
        </article>
      </div>
      <details className="fold-row">
        <summary>All records at this address ({records.length})</summary>
        <ul className="record-list-v3">
          {records.map((r) => <li key={r.id}><strong>{r.year}</strong> · {r.type} · {r.description}</li>)}
        </ul>
      </details>
      <details className="fold-row">
        <summary>How to read this</summary>
        <p>A report is not proof of a problem, and a complaint is not a repair status. The owner on record may not manage the building. This is not a landlord score.</p>
      </details>
    </section>
  );
}

/**
 * @summary Area view (Figma 07v4 · area): total, monthly bars, report types, how to read.
 * Syntax: monthlyRows/typeRows from landlordLab for the area in 2026.
 * Logic: one big number with three plain sentences; the busiest month is dark green and the
 *   current (partial) month is outlined. "Source rows" are called "city reports" on screen.
 * Connection: LandlordsPage "browse an area".
 */
function AreaResult({ area }: { area: string }) {
  const scope = { area, year: 2026, type: "All types", month: "" };
  const rows = typeRows(scope);
  const months = monthlyRows(scope);
  const total = rows.reduce((s, r) => s + r.value, 0);
  const peak = months.reduce((a, b) => (b.value > a.value ? b : a), months[0] ?? { label: "", value: 1 });
  const housing = rows.filter((r) => /Housing/.test(r.label));
  const monthName = (m: string) => new Date(m + "-15").toLocaleString("en-US", { month: "short" });
  return (
    <section className="lr-result" aria-label={"Records in " + area}>
      <header className="lr-head">
        <img src={emoji("bar_chart_3d.png")} alt="" width={44} height={44} />
        <div>
          <h2>{area} in 2026</h2>
          <p className="supporting-text">Area counts, not about one building. January to mid-October.</p>
        </div>
      </header>
      <div className="nq-bento lr-area-top">
        <article className="bento-card lr-status">
          <strong className="big-number">{number(total)}</strong>
          <span className="supporting-text">city reports so far this year</span>
          <ul className="status-rows">
            {rows[0] && <li><img src={emoji("wrench_3d.png")} alt="" /><div><strong>Most are {/Enforcement/.test(rows[0].label) ? "about trash" : rows[0].label.toLowerCase()}</strong><span>{rows[0].label}: {number(rows[0].value)} of {number(total)}.</span></div></li>}
            <li><img src={emoji("office_building_3d.png")} alt="" /><div><strong>Housing-related</strong><span>{housing.map((h) => number(h.value) + " " + h.label.toLowerCase()).join(" and ") || "None"}.</span></div></li>
            <li><img src={emoji("spiral_calendar_3d.png")} alt="" /><div><strong>Busiest month</strong><span>{peak.label ? new Date(peak.label + "-15").toLocaleString("en-US", { month: "long" }) : "—"}.</span></div></li>
          </ul>
        </article>
        <article className="bento-card">
          <h3><img src={emoji("spiral_calendar_3d.png")} alt="" />Reports by month</h3>
          <div className="month-bars">
            {months.map((m, i) => (
              <div key={m.label}>
                {m === peak && <em>{number(m.value)}</em>}
                <span className={(m === peak ? "is-peak" : "") + (i === months.length - 1 ? " is-partial" : "")} style={{ height: (m.value / (peak.value || 1)) * 100 + "%" }} />
                <small>{monthName(m.label)}</small>
              </div>
            ))}
          </div>
          <p className="supporting-text">The latest month is partial (snapshot Oct 14).</p>
          <p className="source-line">City of Boston RentSmart · monthly counts</p>
        </article>
      </div>
      <div className="nq-bento nq-bento-2">
        <article className="bento-card">
          <h3><img src={emoji("clipboard_3d.png")} alt="" />What gets reported</h3>
          <ul className="type-bars">
            {rows.slice(0, 5).map((r) => (
              <li key={r.label}>
                <span><strong>{r.label}</strong><small>{typeNote[r.label] ?? ""}</small></span>
                <span className="dock-bar"><span style={{ width: (r.value / (rows[0]?.value || 1)) * 100 + "%" }} /></span>
                <strong>{number(r.value)}</strong>
              </li>
            ))}
          </ul>
          <p className="source-line">RentSmart · source rows, not unique cases</p>
        </article>
        <article className="bento-card">
          <h3><img src={emoji("information_3d.png")} alt="" />How to read this</h3>
          <ul className="bullet-list">
            <li>A complaint is someone asking the city to look. A violation is what an inspector confirmed.</li>
            <li>Most reports in student areas are trash and recycling tickets, not problems inside homes.</li>
            <li>Counts follow move-in season and city enforcement, not only building quality.</li>
            <li>This is not a landlord score, and the owner on record may not manage the building.</li>
          </ul>
        </article>
      </div>
    </section>
  );
}
