import { useEffect, useState, type ReactNode } from "react";
import type { Home } from "../data/demo";
import { money } from "../data/demo";
import { safeHttpUrl } from "../data/safe";
import {
  evidenceFile,
  evidenceFor,
  loadAreaEvidence,
  statusOf,
  type EvidenceFlag,
  type EvidenceState,
  type ListingEvidence,
  type NearbyPlace,
  type Rating,
  type Valued,
} from "../data/listingEvidence";
import { StatusLabel } from "./StatusLabel";

/**
 * @summary StatusLabel for any evidence state, including "not_enough_data".
 * Syntax: small wrapper component; `statusOf()` maps the state to StatusLabel's enum and note.
 * Logic: records_found renders nothing (the value is the message); every gap gets one of the four
 *   Design System phrases, so no number or blank is ever shown without its state.
 * Connection: used by every row below; StatusLabel.tsx owns the wording.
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
  const s = statusOf(state, { have, need });
  return <StatusLabel status={s.status} note={s.note ?? note ?? null} />;
}

/**
 * @summary Plain-language helpers for the evidence values.
 * Syntax: pure functions returning strings; `Math.abs` drops the sign for "below/above" wording.
 * Logic: say direction in words ("28% below HUD fair rent") and keep every distance labeled
 *   straight-line, since nothing is routed yet.
 * Connection: ListingEvidenceChips and ListingEvidenceSection below.
 */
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
      <li className="evidence-chip price">
        {fairRent.deltaPct !== null ? (
          fairRentText(fairRent.deltaPct)
        ) : (
          <>
            HUD fair rent <State state={fairRent.state} />
          </>
        )}
      </li>
      <li className="evidence-chip">
        Price vs {area}{" "}
        {scoreText(ratings.priceAreaBenchmark) ?? (
          <State
            state={ratings.priceAreaBenchmark.state}
            have={ratings.priceAreaBenchmark.have}
          />
        )}
      </li>
      <li className="evidence-chip">
        Daily life{" "}
        {scoreText(ratings.dailyLife) ?? (
          <State state={ratings.dailyLife.state} />
        )}
      </li>
      <li className="evidence-chip">
        <span className="chip-text">
          Maintenance {scoreText(ratings.maintenance)}
        </span>{" "}
        <State state={ratings.maintenance.state} />
      </li>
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
        Each category stands alone; there is no overall score. Scores rank this
        listing 1–10 against peers: higher means lower rent, fewer violation
        records than similar buildings, a shorter walk, or more cafés and
        shops nearby.
      </p>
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
            <div>
              <dt>Within 0.25 mi</dt>
              <dd>
                {scoreText(ratings.price)
                  ? scoreText(ratings.price) +
                    " · " +
                    plain(ratings.price.basis)
                  : null}{" "}
                <State
                  state={ratings.price.state}
                  have={ratings.price.have}
                  need={ratings.price.need}
                />
              </dd>
            </div>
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
              note={ratings.commute.score === null ? "routing unavailable" : "routed on foot; no transit times yet"}
            />
            <Row
              term="Quiet"
              value={
                scoreText(ratings.quiet) &&
                scoreText(ratings.quiet) + (ratings.quiet.basis ? " · " + ratings.quiet.basis : "")
              }
              state={ratings.quiet.state}
              note={ratings.quiet.note ?? "proxy, not a sound measurement"}
            />
            {ratings.safety && (
              <Row
                term={"Safety records · " + home.area}
                value={
                  scoreText(ratings.safety) &&
                  scoreText(ratings.safety) + " (provisional)" + (ratings.safety.basis ? " · " + ratings.safety.basis : "")
                }
                state={ratings.safety.state}
                note={ratings.safety.note ?? "neighbourhood level, not this building"}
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
              ? "MAPC's parcel id and this listing's map point agree on this City parcel. These are the building's records, not a specific unit's. A record is not a repair status."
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
                note={
                  np.ownerOfRecord?.state === "records_found"
                    ? "not the responsible party"
                    : np.ownerOfRecord?.note
                }
              />
              <Row term="Land use" {...valued(np.landUse, String)} />
              <Row term="Year built" {...valued(np.yearBuilt, String)} />
              {np.heating && <Row term="Heating (building record)" {...valued(np.heating, String)} />}
              <Row
                term="RentSmart records"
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
                note={rs.total ? "open or closed status not in source" : null}
              />
            </dl>
          ) : (
            <p>
              <State state={np.state ?? "no_records_found"} />
            </p>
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
              None of the flag checks matched (problem property, violation
              records above 9 in 10 similar buildings).
            </p>
          )}
        </div>
      </div>
      {/* Syntax: links render only when the full evidence carries them. Logic: the original ad
          has usually expired, so offer a live search for the matched address (or the area) and
          the street-level photo. Connection: outboundUrl/streetViewUrl from the evidence build. */}
      {ev.outboundUrl && (
        <p className="small">
          <a href={safeHttpUrl(ev.outboundUrl)} target="_blank" rel="noopener noreferrer">
            {ev.outboundLabel ?? "See current rentals"} ↗
          </a>
          {ev.streetViewUrl && (
            <>
              {" · "}
              <a href={safeHttpUrl(ev.streetViewUrl)} target="_blank" rel="noopener noreferrer">
                Street View near this pin ↗
              </a>
            </>
          )}
        </p>
      )}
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
