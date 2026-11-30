import { lazy, Suspense, useMemo, useState } from "react";
import type { DemoContext } from "../screens";
import { lab, typeRows, number } from "../data/landlordLab";
import { landlordQuestions } from "../data/demo";
import { CountUp } from "../motion/MotionParts";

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
export function LandlordsPage(_context: DemoContext) {
  const [query, setQuery] = useState("");
  const [address, setAddress] = useState<string | null>(null);
  const [area, setArea] = useState<string | null>(null);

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
        <p className="eyebrow">Landlords and buildings</p>
        <h1>Check a building before you sign.</h1>
        <p className="supporting-text page-lead">
          Type an address. We show what the City of Boston has recorded there, in plain words, and
          what to ask on the tour.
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

/**
 * @summary Result card for one address.
 * Syntax: counts records by type with a Map. Logic: one sentence, then up to four counts, then
 *   questions; details folded. Connection: LandlordsPage.
 */
function AddressResult({ address, records }: { address: string; records: Report[] }) {
  const byType = new Map<string, number>();
  for (const r of records) byType.set(r.type, (byType.get(r.type) ?? 0) + 1);
  const types = [...byType.entries()].sort((a, b) => b[1] - a[1]);
  const years = [...new Set(records.map((r) => r.year))].sort();
  return (
    <section className="result-card" aria-label={"Records for " + address}>
      <header className="result-head">
        <h2>{address}</h2>
        <span className="info-tag">{records[0]?.area}</span>
      </header>
      <p>
        The city recorded {records.length} report{records.length > 1 ? "s" : ""} at this address in{" "}
        {years.join("–")}, mostly {types[0][0].toLowerCase()}. That doesn't prove a problem today,
        but it's worth asking about.
      </p>
      <ul className="count-tiles">
        {types.slice(0, 4).map(([t, n]) => (
          <li key={t}>
            <strong><CountUp value={n} /></strong>
            <span>{t}</span>
          </li>
        ))}
      </ul>
      <Questions />
      <details className="fold-row fold-outline">
        <summary>All records</summary>
        <ul className="record-list-v3">
          {records.map((r) => (
            <li key={r.id}>
              <strong>{r.date.slice(0, 10)}</strong> · {r.type} · {r.description}
            </li>
          ))}
        </ul>
      </details>
      <details className="fold-row fold-outline">
        <summary>Owner of record</summary>
        <p>{records[0]?.owner}. Who the city lists as owner is not always who manages the building.</p>
      </details>
      <details className="fold-row fold-outline">
        <summary>How to read this</summary>
        <p>A report is not proof of a problem, and a complaint is not a repair status. This is not a landlord score.</p>
      </details>
    </section>
  );
}

/**
 * @summary Result card for an area: counts by report type for 2026.
 * Syntax: typeRows() from landlordLab. Logic: plain sentence plus the top four types.
 * Connection: LandlordsPage "browse an area".
 */
function AreaResult({ area }: { area: string }) {
  const rows = typeRows({ area, year: 2026, type: "All types", month: "" });
  const total = rows.reduce((s, r) => s + r.value, 0);
  return (
    <section className="result-card" aria-label={"Records in " + area}>
      <header className="result-head">
        <h2>{area} in 2026</h2>
        <span className="info-tag">Area only</span>
      </header>
      <p>
        The city recorded {number(total)} source rows in {area} this year, mostly{" "}
        {rows[0]?.label.toLowerCase()}. These are area counts, not about one building.
      </p>
      <ul className="count-tiles">
        {rows.slice(0, 4).map((r) => (
          <li key={r.label}>
            <strong><CountUp value={number(r.value)} /></strong>
            <span>{r.label}</span>
          </li>
        ))}
      </ul>
      <Questions />
    </section>
  );
}

/** Syntax: static list. Logic: the same three questions the app already uses.
 * Connection: both result cards. */
function Questions() {
  return (
    <div className="ask-panel">
      <h3>Ask on the tour</h3>
      <ul className="bullet-list">
        {landlordQuestions.slice(0, 3).map((q) => <li key={q}>{q}</li>)}
      </ul>
    </div>
  );
}
