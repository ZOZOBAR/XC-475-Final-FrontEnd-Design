/**
 * @summary The result of "Check this address": what the City has on record for one building.
 * Syntax: a function component; `useEffect` runs the lookup when the submitted text changes and
 *   ignores an answer that arrives after a newer search (`active` flag); a tagged-union result
 *   picks which block renders. `aria-live="polite"` announces the result to screen readers.
 * Logic: the lookup reads the citywide building index (79,812 residential buildings) in the
 *   browser. One match shows three cards: the building (type, year, owner of record), the City's
 *   records (RentSmart reports by type, open and closed building-code violations, flags) and how
 *   it compares (upkeep rank against similar buildings, nearest T stop and park). Several
 *   buildings at one number show a short list to choose from. An address that is a college,
 *   dorm, shop or office shows its land use and owner only, and says why there is no history.
 *   A number not on record offers other addresses on that street; nothing is borrowed from a
 *   neighbour. Every figure is a public record about the building, not a unit or a person.
 * Connection: rendered by src/pages/LandlordsPage.tsx; data from src/data/buildingLookup.ts
 *   (public/buildings/*.json) and src/data/isdViolations.ts (public/buildings/violations.json).
 *   Styles: the existing .lr-*, .bento-card, .status-rows and .suggestions classes.
 */
import { useEffect, useState } from "react";
import { lookupAddress, type Building, type LookupResult } from "../data/buildingLookup";
import { isdFor, loadIsdViolations, type IsdViolations } from "../data/isdViolations";

const emoji = (file: string) => import.meta.env.BASE_URL + "design/emoji/" + file;
const areaName = (id: string | null) => (id ? id.replace(/-/g, " ").replace(/\b[a-z]/g, (c) => c.toUpperCase()) : "Boston");
const reportLabels: Record<string, string> = {
  housingViolations: "housing violations",
  buildingViolations: "building violations",
  enforcementViolations: "trash and sidewalk tickets",
  housingComplaints: "housing complaints",
  sanitationRequests: "sanitation requests",
  civicMaintenanceRequests: "street and sidewalk requests",
};
const metres = (m: number | null | undefined) => (m == null ? null : m < 1000 ? "about " + Math.round(m / 10) * 10 + " m away" : "about " + (m / 1000).toFixed(1) + " km away");

type State = { for: string; result: LookupResult | null; failed: boolean };

export function BuildingCheck({ query, onSearch }: { query: string; onSearch: (address: string) => void }) {
  const [state, setState] = useState<State>({ for: "", result: null, failed: false });
  const [picked, setPicked] = useState<string | null>(null);
  useEffect(() => {
    let active = true;
    lookupAddress(query)
      .then((result) => active && setState({ for: query, result, failed: false }))
      .catch(() => active && setState({ for: query, result: null, failed: true }));
    return () => {
      active = false;
    };
  }, [query]);
  const ready = state.for === query;
  const result = ready ? state.result : null;

  return (
    <section className="lr-result building-check" aria-live="polite" aria-label={"Building check for " + query}>
      {!ready && <p className="supporting-text">Looking up the building…</p>}
      {ready && state.failed && (
        <p className="supporting-text">The building records could not be loaded. Check your connection and try again.</p>
      )}
      {result?.status === "need_address" && <p className="supporting-text">{result.message}</p>}
      {result?.status === "street_not_found" && (
        <div>
          <p className="supporting-text">
            We could not find that street in Boston's records. Check the spelling, or try the street name without "Apt" or a unit.
          </p>
          {result.suggestions.length > 0 && <p className="supporting-text">Close matches: {result.suggestions.slice(0, 4).join(", ")}.</p>}
        </div>
      )}
      {result?.status === "street_only" && (
        <div>
          <p className="supporting-text">
            No building is on record at that number. These addresses on the same street are:
          </p>
          <ul className="suggestions">
            {result.sameStreet.filter((s) => /^\d/.test(s.address)).slice(0, 8).map((s) => (
              <li key={s.id}>
                <button type="button" onClick={() => onSearch(s.address + ", " + s.zip)}>
                  <strong>{s.address}</strong>
                  <span className="supporting-text">{s.zip}</span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
      {result?.status === "other" && (
        <>
          <header className="lr-head">
            <img src={emoji("office_building_3d.png")} alt="" width={44} height={44} />
            <div>
              <h2>{result.matches[0].address}</h2>
              <p className="supporting-text">Boston {result.matches[0].zip ?? ""} · not a rental building in City records</p>
            </div>
          </header>
          <div className="nq-bento nq-bento-3">
            <article className="bento-card lr-status">
              <h3>What the City lists here</h3>
              <ul className="status-rows">
                <li><img src={emoji("clipboard_3d.png")} alt="" /><div><strong>Land use</strong><span>{result.matches[0].landUse ?? "Not listed"}</span></div></li>
                <li><img src={emoji("bust_in_silhouette_3d.png")} alt="" /><div><strong>Owner of record</strong><span>{result.matches[0].ownerOfRecord ?? "Not listed"}</span></div></li>
                {result.matches[0].yearBuilt && <li><img src={emoji("spiral_calendar_3d.png")} alt="" /><div><strong>Built</strong><span>{result.matches[0].yearBuilt}</span></div></li>}
              </ul>
              <p className="lr-caveat">
                This address is a college, commercial or other non-residential property on the tax record. We keep violation history and comparisons for residential buildings only, so there is none to show here.
              </p>
              <p className="source-line">City of Boston property assessment · FY2026</p>
            </article>
          </div>
        </>
      )}
      {result?.status === "found" && result.matches.length > 1 && !result.matches.some((b) => b.id === picked) && (
        <div>
          <p className="supporting-text">More than one building is on record at that number. Choose one:</p>
          <ul className="suggestions">
            {result.matches.slice(0, 8).map((b) => (
              <li key={b.id}>
                <button type="button" onClick={() => setPicked(b.id)}>
                  <strong>{b.address}</strong>
                  <span className="supporting-text">{[b.buildingType.value, b.yearBuilt.value ? "built " + b.yearBuilt.value : null].filter(Boolean).join(" · ")}</span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
      {result?.status === "found" && (result.matches.length === 1 || result.matches.some((b) => b.id === picked)) && (
        <BuildingCards key={picked ?? result.matches[0].id} building={result.matches.find((b) => b.id === picked) ?? result.matches[0]} />
      )}
    </section>
  );
}

/**
 * @summary Three cards for one residential building from the index.
 * Syntax: `useEffect` loads the building-code violations file once and reads this building's row.
 * Logic: values the record lacks are left out, not filled; estimates say "Estimate"; distances
 *   are straight-line and rounded to 10 m, never turned into minutes.
 * Connection: BuildingCheck above; Building type from backend/address.mjs.
 */
// Exported for src/map/RoofCard.tsx (brief 16) so the roof card shows these same three cards, word for word.
export function BuildingCards({ building: b }: { building: Building }) {
  const [isd, setIsd] = useState<IsdViolations | undefined>(undefined);
  useEffect(() => {
    let active = true;
    loadIsdViolations()
      .then(() => active && setIsd(isdFor(b.id)))
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [b.id]);
  const rs = b.records.rentsmart;
  const types = Object.entries(rs.byType ?? {}).filter(([, n]) => n > 0).sort((x, y) => y[1] - x[1]);
  // Logic: RentSmart's file starts on 2021-12-30, so the count is "since December 2021".
  const since = rs.violationsSince?.startsWith("2021-12") ? "December 2021" : (rs.violationsSince?.slice(0, 4) ?? "2022");
  const upkeep = b.ratings.maintenance;
  const quiet = b.ratings.quiet;
  const t = b.nearby.tStop;
  const park = b.nearby.park;
  return (
    <>
      <header className="lr-head">
        <img src={emoji("office_building_3d.png")} alt="" width={44} height={44} />
        <div>
          <h2>{b.address}</h2>
          <p className="supporting-text">
            {[areaName(b.neighborhoodId), b.buildingType.value, b.yearBuilt.value ? "built " + b.yearBuilt.value : null].filter(Boolean).join(" · ")}
          </p>
        </div>
      </header>
      <div className="nq-bento nq-bento-3">
        <article className="bento-card lr-status">
          <h3><img src={emoji("office_building_3d.png")} alt="" />The building</h3>
          <ul className="status-rows">
            <li><img src={emoji("house_3d.png")} alt="" /><div><strong>Type</strong><span>{[b.buildingType.value, b.unitsInBuilding.value ? b.unitsInBuilding.value + " units" : null].filter(Boolean).join(" · ") || "Not listed"}</span></div></li>
            {b.yearBuilt.value && <li><img src={emoji("spiral_calendar_3d.png")} alt="" /><div><strong>Built</strong><span>{b.yearBuilt.value}{b.yearRemodeled.value ? " · remodeled " + b.yearRemodeled.value : ""}</span></div></li>}
            <li><img src={emoji("bust_in_silhouette_3d.png")} alt="" /><div><strong>Owner of record</strong><span>{b.ownerOfRecord.value ?? "Many owners (condominium) or not listed"}</span></div></li>
          </ul>
          <p className="lr-caveat">The owner on the tax record may not be who manages the building. Ask who handles repairs.</p>
          <p className="source-line">City of Boston property assessment · FY2026</p>
        </article>
        <article className="bento-card">
          <h3><img src={emoji("clipboard_3d.png")} alt="" />City records</h3>
          <p><strong className="big-number lr-num">{rs.total}</strong> <span className="supporting-text">{rs.total === 1 ? "city report" : "city reports"} since {since}</span></p>
          <ul className="status-rows">
            {types.length > 0 && <li><img src={emoji("clipboard_3d.png")} alt="" /><div><strong>What was reported</strong><span>{types.map(([k, n]) => n + " " + (reportLabels[k] ?? k)).join(", ")}{rs.latestDate ? ". Latest " + rs.latestDate : ""}.</span></div></li>}
            {isd && <li><img src={emoji("wrench_3d.png")} alt="" /><div><strong>Building-code violations</strong><span>{isd.open + isd.closed === 0 ? "None on record." : isd.open + " open, " + isd.closed + " closed."}</span></div></li>}
            {b.flags.map((f) => <li key={f.type}><img src={emoji("warning_3d.png")} alt="" /><div><strong>Flag</strong><span>{f.note}</span></div></li>)}
          </ul>
          <p className="lr-caveat">A report is not proof of a problem today. RentSmart does not say whether it was resolved.</p>
          <p className="source-line">City of Boston RentSmart · building violations</p>
        </article>
        <article className="bento-card">
          <h3><img src={emoji("bar_chart_3d.png")} alt="" />How it compares</h3>
          <ul className="status-rows">
            {upkeep.score !== null && <li><img src={emoji("wrench_3d.png")} alt="" /><div><strong>Building upkeep · {upkeep.score}/10</strong><span>{upkeep.basis}</span></div></li>}
            {t?.name && <li><img src={emoji("metro_3d.png")} alt="" /><div><strong>Nearest T stop</strong><span>{[t.name, metres(t.distM)].filter(Boolean).join(" · ")}</span></div></li>}
            {park?.name && <li><img src={emoji("deciduous_tree_3d.png")} alt="" /><div><strong>Nearest park</strong><span>{[park.name, metres(park.distM)].filter(Boolean).join(" · ")}</span></div></li>}
            {quiet.score !== null && <li><img src={emoji("crescent_moon_3d.png")} alt="" /><div><strong>Quiet · {quiet.score}/10</strong><span>{quiet.basis} <span className="status-label" data-status="not_verified">Estimate</span></span></div></li>}
          </ul>
          <p className="lr-caveat">Scores are 1 to 10 against similar buildings. Higher is better. Distances are straight-line.</p>
          <p className="source-line">City of Boston · MBTA · MassDOT</p>
        </article>
      </div>
    </>
  );
}
