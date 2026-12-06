import { useEffect, useState, type ReactNode } from "react";
import type { Home } from "../data/demo";
import { money } from "../data/demo";
import { safeHttpUrl } from "../data/safe";
import { isdFor, isdWindow, loadIsdViolations, type IsdViolations } from "../data/isdViolations";
import {
  evidenceFile,
  evidenceFor,
  loadAreaEvidence,
  type EvidenceFlag,
  type EvidenceState,
  type ListingEvidence,
  type NearbyPlace,
  type Rating,
  type Valued,
} from "../data/listingEvidence";

/**
 * @summary A plain-words note for an evidence state on listing cards and the listing page.
 * Syntax: small component returning a muted text span or nothing.
 * Logic: a found value needs no label; an estimate, an empty search or a gap gets everyday words.
 * Connection: used by every row below; `plainState` holds the wording.
 */
function State({
  state,
  note,
  have,
  need,
}: {
  state: EvidenceState;
  note?: string | null;
  have?: number;
  need?: number;
}) {
  /* Syntax: `plainState` maps each evidence state to everyday words, or null for "say nothing".
     Logic: listing surfaces no longer show the shared status pills ("Not verified", "Data
     unavailable", "too few comparables"); a found value needs no label, an estimate says
     "Estimate", and the reason follows in plain text that wraps inside the card. `have`/`need`
     are accepted for callers but not printed. Connection: Row and the chips below; the shared
     StatusLabel pills are unchanged on the other screens (design handoff §3). */
  void have;
  void need;
  const label = plainState[state];
  const text = [label, note].filter(Boolean).join(" · ");
  return text ? <span className="muted small evidence-plain">{text}</span> : null;
}
const plainState: Record<EvidenceState, string | null> = {
  records_found: null,
  no_records_found: "None on record",
  not_verified: "Estimate",
  data_unavailable: "No data",
  not_enough_data: "Not enough similar homes nearby to compare",
  coming_later: "Not available yet",
};

const fairRentText = (d: number) =>
  d === 0
    ? "At HUD fair rent"
    : Math.abs(d) + "% " + (d < 0 ? "below" : "above") + " HUD fair rent";
const rentVsFair = (d: number) =>
  d === 0 ? "at that level" : Math.abs(d) + "% " + (d < 0 ? "below" : "above");
const metres = (m: number | undefined) =>
  m === undefined ? "" : m + " m straight line";
const placeName = (p: NearbyPlace) =>
  p.name ?? (p.kind ? "Unnamed " + p.kind + " store" : "Unnamed place");
const flagTitle: Record<string, string> = {
  high_violation_rate: "Violation records above 9 in 10 similar buildings",
  problem_property: "City problem-property flag",
};
const flagLabel = (f: EvidenceFlag) =>
  flagTitle[f.type] ?? f.type.replaceAll("_", " ");
const bedLabel = (beds: number) => (beds === 0 ? "studio" : beds + "BR");
const plain = (basis: string | undefined) =>
  (basis ?? "").replace(/\b0BR\b/g, "studio");
/** Plain-language reading of a flag: the evidence sentence written by the data build. */
const flagExplain = (f: EvidenceFlag) => f.evidence;
/** Friendly names for RentSmart's six report types (keys from scripts/build-building-index.mjs). */
const reportLabel: Record<string, string> = {
  housingViolations: "housing violations",
  buildingViolations: "building violations",
  enforcementViolations: "enforcement tickets (mostly trash)",
  housingComplaints: "housing complaints",
  sanitationRequests: "sanitation requests",
  civicMaintenanceRequests: "civic maintenance requests",
};
const scoreText = (r: Rating) => (r.score === null ? null : r.score + "/10");
const yesNo = (v: boolean | null) => (v === null ? null : v ? "Yes" : "No");

/**
 * @summary Compact evidence on a listing card: price chip, two scores, and any flags.
 * Syntax: returns a list (`<ul>`) of chips; flags render as `.evidence-flag` pills with the
 *   evidence text in `title` and a visible "Flag:" prefix so meaning is not colour-only.
 * Logic: price chip = rent vs HUD fair rent for the ZIP and bedroom count; then the area price
 *   rank, daily life and maintenance (1–10, each on its own, no overall score). Maintenance comes
 *   from a nearby parcel, so it carries "Not verified".
 * Connection: rendered by Listing in src/screens.tsx for homes with `home.evidence` (MAPC rows);
 *   sample EXAMPLE homes have no evidence and show nothing here.
 */
export function ListingEvidenceChips({
  evidence,
  area,
}: {
  evidence: ListingEvidence;
  area: string;
}) {
  const { fairRent, ratings, flags } = evidence;
  return (
    <ul className="evidence-chips" aria-label="Listing evidence">
      {fairRent.deltaPct !== null && (
        <li className="evidence-chip price">{fairRentText(fairRent.deltaPct)}</li>
      )}
      {/* Syntax: each chip renders only when its score exists. Logic: a card shows what is known;
          a category with no score is left off instead of printing a status. Connection: ratings
          from scripts/refresh-listing-evidence.mjs. */}
      {scoreText(ratings.priceAreaBenchmark) && (
        <li className="evidence-chip">
          Price vs {area} {scoreText(ratings.priceAreaBenchmark)}
        </li>
      )}
      {scoreText(ratings.dailyLife) && (
        <li className="evidence-chip">Daily life {scoreText(ratings.dailyLife)}</li>
      )}
      {scoreText(ratings.maintenance) && (
        <li className="evidence-chip">
          <span className="chip-text">Maintenance {scoreText(ratings.maintenance)}</span>
        </li>
      )}
      {flags.map((f) => (
        <li
          key={f.type}
          className="evidence-flag"
          title={f.evidence + " · " + f.note}
        >
          Flag: {flagLabel(f)}
        </li>
      ))}
    </ul>
  );
}

/**
 * @summary One labeled row in an evidence group: term, value (if any) and its state.
 * Syntax: `<div><dt/><dd/></div>` matches the existing .facts-list markup.
 * Logic: a null value is never printed; only the state shows.
 * Connection: ListingEvidenceSection below.
 */
function Row({
  term,
  value,
  state,
  note,
}: {
  term: string;
  value: ReactNode | null;
  state: EvidenceState;
  note?: string | null;
}) {
  /* Syntax: an early `return null` renders nothing. Logic: a row with no value is left out,
     unless the search itself found nothing ("None on record"), which is worth saying.
     Connection: every facts-list in the section below. */
  if ((value === null || value === "" || value === false) && state !== "no_records_found") return null;
  return (
    <div>
      <dt>{term}</dt>
      <dd>
        {value} <State state={state} note={note} />
      </dd>
    </div>
  );
}
const valued = <T,>(v: Valued<T> | undefined, show: (x: T) => ReactNode) => ({
  value: v && v.value !== null ? show(v.value) : null,
  state: v?.state ?? ("data_unavailable" as EvidenceState),
  note: v?.note ?? null,
});

/**
 * @summary Full per-listing evidence on the Property page.
 * Syntax: a `<section>` with five groups, each a heading plus a `<dl className="facts-list">`.
 * Logic: price assessment (HUD fair rent, area rank, 0.25-mi comparables), category scores
 *   (each alone, no overall score), nearby places (straight line), "Nearby building records
 *   (approximate match, N m)" for the closest parcel, and flags as observations. Every value has
 *   its state; owner of record is labeled as not the responsible party.
 * Connection: rendered by Property in src/screens.tsx when `home.evidence` exists; data from
 *   src/data/listingEvidence.ts; the same fields come back from /api/listings/:id.
 */
export function ListingEvidenceSection({ home }: { home: Home }) {
  /* Syntax: state holds the full evidence once fetched; the effect's cleanup flag stops a late
     reply updating another listing. Logic: cards carry slim evidence; opening a listing fetches
     its neighbourhood's full file (building detail, commute to 7 places, park, quiet, safety) and
     falls back to the slim copy if the download fails. Connection: loadAreaEvidence() in
     src/data/listingEvidence.ts; files from scripts/refresh-listing-evidence.mjs. */
  const [full, setFull] = useState<ListingEvidence | undefined>(undefined);
  useEffect(() => {
    let active = true;
    loadAreaEvidence(home.area)
      .then(() => {
        if (active) setFull(evidenceFor(home.id));
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [home.id, home.area]);
  /* Syntax: state holds the building's City violation record once the shared file has loaded.
     Logic: only a listing with a confirmed building is looked up, by its parcel id; a failed
     download leaves `isd` undefined and the row is not drawn. Connection: isdViolations.ts. */
  const [isd, setIsd] = useState<IsdViolations | undefined>(undefined);
  const matchedId = home.evidence?.parcel.match === "verified" ? home.evidence.parcel.parcelId : null;
  useEffect(() => {
    let active = true;
    if (!matchedId) return;
    loadIsdViolations()
      .then(() => {
        if (active) setIsd(isdFor(matchedId));
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [matchedId]);
  const ev = full?.listingId === home.id ? full : home.evidence;
  if (!ev) return null;
  const { fairRent, ratings, nearby, nearestParcel: np, records, flags } = ev;
  const rs = records.rentsmart;
  const src = evidenceFile.sources;
  const verified = ev.parcel.match === "verified";
  const noParcel = ev.parcel.match === "none";
  return (
    <section
      className="bento listing-evidence"
      aria-labelledby="listing-evidence-title"
    >
      <h2 id="listing-evidence-title">Listing evidence</h2>
      <p className="muted small">
        Scores run 1–10 against similar listings and buildings; higher is
        better. There is no overall score.
      </p>
      {/* Syntax: the address line renders for a matched building; each link only when its URL
          exists. Logic: the next step for a renter comes first: which building this is, a live
          search for that address, the street view, and the September ad if MAPC kept its link
          (it has usually expired). Connection: nearestParcel/outboundUrl/streetViewUrl from
          scripts/refresh-listing-evidence.mjs; home.listing.url from scripts/import-listings.mjs. */}
      <div className="evidence-next">
        {verified && np.address?.value && (
          <p>
            <strong>
              {np.address.value}
              {fairRent.zip ? ", Boston " + fairRent.zip : ""}
            </strong>{" "}
            <span className="muted small">
              building matched to City records (parcel {ev.parcel.parcelId}); the unit is not known
            </span>
          </p>
        )}
        <p className="small">
          {ev.outboundUrl && (
            <a href={safeHttpUrl(ev.outboundUrl)} target="_blank" rel="noopener noreferrer">
              {verified ? "Search this address for current rentals" : (ev.outboundLabel ?? "See current rentals")} ↗
            </a>
          )}
          {ev.streetViewUrl && (
            <>
              {" · "}
              <a href={safeHttpUrl(ev.streetViewUrl)} target="_blank" rel="noopener noreferrer">
                Street View ↗
              </a>
            </>
          )}
          {home.listing?.url && (
            <>
              {" · "}
              <a href={safeHttpUrl(home.listing.url)} target="_blank" rel="noopener noreferrer">
                September ad (may have expired) ↗
              </a>
            </>
          )}
        </p>
      </div>
      <div className="evidence-groups">
        <div className="evidence-group">
          <h3>Price assessment</h3>
          <dl className="facts-list">
            <Row
              term={
                "HUD fair rent · " +
                bedLabel(home.beds) +
                (fairRent.zip ? " · ZIP " + fairRent.zip : "")
              }
              value={
                fairRent.hudSafmr !== null && fairRent.deltaPct !== null
                  ? money(fairRent.hudSafmr) +
                    " · this rent is " +
                    rentVsFair(fairRent.deltaPct)
                  : null
              }
              state={fairRent.state}
            />
            <Row
              term={"Price vs " + home.area}
              value={
                ratings.priceAreaBenchmark.score !== null
                  ? ratings.priceAreaBenchmark.score +
                    "/10 · " +
                    plain(ratings.priceAreaBenchmark.basis)
                  : null
              }
              state={ratings.priceAreaBenchmark.state}
            />
            <Row
              term="Price vs homes within 0.25 mi"
              value={
                scoreText(ratings.price)
                  ? scoreText(ratings.price) + " · " + plain(ratings.price.basis)
                  : null
              }
              state={ratings.price.state}
            />
          </dl>
        </div>
        <div className="evidence-group">
          <h3>Scores by category</h3>
          <dl className="facts-list">
            <Row
              term="Maintenance"
              value={
                scoreText(ratings.maintenance) &&
                scoreText(ratings.maintenance) +
                  " · " +
                  ratings.maintenance.basis
              }
              state={ratings.maintenance.state}
              note={ratings.maintenance.note}
            />
            <Row
              term="Daily life"
              value={
                scoreText(ratings.dailyLife) &&
                scoreText(ratings.dailyLife) + " · " + ratings.dailyLife.basis
              }
              state={ratings.dailyLife.state}
            />
            <Row
              term="Commute"
              value={
                scoreText(ratings.commute) &&
                scoreText(ratings.commute) +
                  (ev.commute?.routedMin != null
                    ? " · " + ev.commute.routedMin + " min walk to " + ev.commute.destination
                    : "")
              }
              state={ratings.commute.state}
              note={ratings.commute.score === null ? null : "walking route; no transit times yet"}
            />
            <Row
              term="Quiet"
              value={
                scoreText(ratings.quiet) &&
                scoreText(ratings.quiet) + (ratings.quiet.basis ? " · " + ratings.quiet.basis : "")
              }
              state={ratings.quiet.state}
              note="from road type and noise complaints, not a sound measurement"
            />
            {ratings.safety && (
              <Row
                term={"Safety · " + home.area + " as a whole"}
                value={
                  scoreText(ratings.safety) &&
                  scoreText(ratings.safety) + (ratings.safety.basis ? " · " + ratings.safety.basis : "")
                }
                state={ratings.safety.state}
                note={"police reports per resident for the neighborhood; the same for every home in " + home.area}
              />
            )}
          </dl>
        </div>
        <div className="evidence-group">
          <h3>Nearby</h3>
          <dl className="facts-list">
            <Row
              term="Nearest T stop"
              value={
                nearby.tStop.distM !== undefined
                  ? placeName(nearby.tStop) +
                    (nearby.tStop.walkMin != null
                      ? " · " + nearby.tStop.walkMin + " min walk (" + nearby.tStop.distM + " m, routed)"
                      : " · " + metres(nearby.tStop.distM))
                  : null
              }
              state={nearby.tStop.state}
              note={nearby.tStop.walkMin != null ? null : "walk time not routed"}
            />
            <Row
              term="Café"
              value={
                nearby.cafe.distM !== undefined
                  ? placeName(nearby.cafe) + " · " + metres(nearby.cafe.distM)
                  : null
              }
              state={nearby.cafe.state}
            />
            <Row
              term="Grocery"
              value={
                nearby.grocery.distM !== undefined
                  ? placeName(nearby.grocery) +
                    " · " +
                    metres(nearby.grocery.distM)
                  : null
              }
              state={nearby.grocery.state}
            />
            <Row
              term="Park"
              value={
                nearby.park.distM !== undefined
                  ? placeName(nearby.park) + " · " + metres(nearby.park.distM)
                  : null
              }
              state={nearby.park.state}
              note={nearby.park.note}
            />
            <Row
              term="Cafés and shops within 0.5 mi"
              value={nearby.amenitiesWithin800m != null ? String(nearby.amenitiesWithin800m) : null}
              state={nearby.amenitiesWithin800m != null ? "records_found" : ratings.dailyLife.state}
            />
          </dl>
        </div>
        <div className="evidence-group">
          {/* Syntax: three headings chosen by ev.parcel.match. Logic: say plainly whether this is
              the matched building, an approximate match, or no match at all. Connection:
              parcel.match from scripts/refresh-listing-evidence.mjs. */}
          <h3>
            {verified
              ? "Building records (matched building)"
              : noParcel
                ? "Building records"
                : "Building records (approximate match, " + np.distanceM + " m)"}
          </h3>
          <p className="muted small">
            {verified
              ? "City records for the building this ad was matched to, not for a specific unit. A record does not say whether something was repaired."
              : noParcel
                ? (np.note ?? "No building could be matched to this listing.") + " Ask for the exact address."
                : "MAPC names this parcel, but the map point does not confirm it. A record is not a repair status."}
          </p>
          {np.unitsInBuilding ? (
            <dl className="facts-list">
              <Row term="Address" {...valued(np.address, String)} />
              <Row term="Building type" {...valued(np.buildingType, String)} />
              <Row
                term="Units in building"
                {...valued(np.unitsInBuilding, String)}
              />
              <Row term="Owner-occupied" {...valued(np.ownerOccupied, yesNo)} />
              <Row
                term="City problem-property flag"
                {...valued(np.problemProperty, yesNo)}
              />
              <Row
                term="Open violations (City STR list)"
                value={
                  np.strOpenViolations && np.strOpenViolations.value !== null
                    ? np.strOpenViolations.value +
                      " · " +
                      np.strOpenViolations.last6Months +
                      " in the last 6 months"
                    : null
                }
                state={np.strOpenViolations?.state ?? "data_unavailable"}
              />
              <Row
                term="Owner of record"
                {...valued(np.ownerOfRecord, String)}
                note={np.ownerOfRecord?.state === "records_found" ? "the owner on the tax record, who may not manage the building" : null}
              />
              {/* Syntax: drawn once `isd` has loaded for a matched building. Logic: the City's
                  Building and Property Violations file is the one source here that says open or
                  closed; show the counts and dates, list the open ones, and say "None on record"
                  when the building has none. Connection: public/buildings/violations.json. */}
              {isd && matchedId === ev.parcel.parcelId && (
                <div>
                  <dt>Building-code violations (City inspectors)</dt>
                  <dd>
                    {isd.open + isd.closed === 0 ? (
                      <span className="muted small evidence-plain">
                        None on record since {isdWindow()?.from.slice(0, 4) ?? "2009"}
                      </span>
                    ) : (
                      <>
                        {isd.open} open, {isd.closed} closed
                        {isd.firstDate && isd.latestDate ? " · " + isd.firstDate + " to " + isd.latestDate : ""}
                        {isd.openItems.length > 0 && (
                          <ul className="evidence-open-items">
                            {isd.openItems.map((item, i) => (
                              <li key={i}>
                                Open{item[0] ? " since " + item[0] : ""}: {item[2] || item[1]}
                              </li>
                            ))}
                          </ul>
                        )}
                        <span className="muted small evidence-plain">
                          for the building, not a unit; open means the City's case is open
                        </span>
                      </>
                    )}
                  </dd>
                </div>
              )}
              <Row term="Land use" {...valued(np.landUse, String)} />
              <Row term="Year built" {...valued(np.yearBuilt, String)} />
              {np.heating && <Row term="Heating (building record)" {...valued(np.heating, String)} />}
              <Row
                term="Housing violations and complaints (RentSmart)"
                value={
                  rs.total
                    ? rs.total +
                      " (" +
                      Object.entries(rs.byType ?? {})
                        .map(([k, v]) => v + " " + (reportLabel[k] ?? k))
                        .join(", ") +
                      ") · " +
                      rs.earliestDate +
                      " to " +
                      rs.latestDate
                    : null
                }
                state={rs.state}
                note={rs.total ? "this source does not say whether they were resolved" : null}
              />
            </dl>
          ) : (
            <p className="muted small">No building details on record.</p>
          )}
        </div>
        <div className="evidence-group">
          <h3>Flags</h3>
          {flags.length ? (
            <ul className="evidence-flag-list">
              {flags.map((f) => (
                <li key={f.type}>
                  <span className="evidence-flag">Flag: {flagLabel(f)}</span>
                  <span>
                    {flagExplain(f)}. Source: {f.source}. {f.note} An
                    observation, not a verdict.
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="muted small">
              No warning signs found: not on the City's problem-property list,
              and not among the buildings with the most violation records.
            </p>
          )}
        </div>
      </div>
      <p className="muted small evidence-sources">
        Built {evidenceFile.capturedAt.slice(0, 10)} from MAPC listings (
        {src.listings.period}), City of Boston parcels, FY2026 assessment and
        RentSmart (built {src.parcelsAndReports.capturedAt.slice(0, 10)}),{" "}
        {src.safmr.kind}, Boston Police incident reports, MassDOT roads and
        OpenStreetMap. Information, not advice.
      </p>
    </section>
  );
}
