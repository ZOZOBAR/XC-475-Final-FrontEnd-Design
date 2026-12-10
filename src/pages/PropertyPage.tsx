import { useState } from "react";
import { bedsLabel, buildingZillowUrl, commuteLabel, landlordQuestions, money } from "../data/demo";
import type { DemoContext } from "../screens";
import { NeighborhoodMap } from "../components/NeighborhoodMap";
import { WalkCircle } from "../components/WalkCircle";
import { Emoji } from "../components/BrandUi";
import { StatusLabel } from "../components/StatusLabel";
import { ListingReviewCard } from "../components/ListingReviewCard";
import { PageAiBox } from "../components/PageAiBox";
import { tourPoints } from "../data/boxRules";
import { evidenceMeta, statusOf, type Rating } from "../data/listingEvidence";
import { useFullEvidence, useIsdViolations } from "../data/useListingEvidence";
import { bedLabel, fairRentText, flagLabel, matchedAddress, plainBasis, reportLabel, scoreText } from "../data/evidenceText";
import { safeHttpUrl, streetViewUrl } from "../data/safe";
import { areaPhoto, areaPhotoAlt, postedLabel } from "./HomeCard";
import { flyBirdToShortlist } from "../motion/BirdFlight";
import { PriceCheckCard, TravelTimesCard } from "../components/HomeCharts";

/**
 * @summary A home's page (Figma v4.1 · Property 749:340). Replaces Property() in screens.tsx.
 * Syntax: function component; `checks` is local state for the "To verify" ticks (this visit only).
 * Logic: title → area photo + cream status card (price, three icon rows, Save / Compare) → three
 *   cards (At a glance, Costs, To verify) → shared map → 15-minute walk (reserved) → Before you
 *   tour + Building records → actions → one fold for what the page can't tell you.
 *   Removed on Dec 6: the scripted "public context" review (NeighborhoodEvidence) and the
 *   EducationalReview panel; area facts live on Neighborhoods. Unknowns stay "not listed".
 * Connection: App.tsx "property" screen; data from context.home (src/data/demo.ts); photo from
 *   HomeCard.areaPhoto (the old HomePhoto path was broken on the live site). Styles §26.
 */
/**
 * @summary One row of the "How it compares" card: icon, category, a short basis line, and the
 *   1–10 score drawn as a ten-step meter with the number beside it.
 * Syntax: a list item in a 4-column CSS grid (.score-rows). `scoreText()` gives "9/10" or null;
 *   `statusOf()` maps the evidence state to one of the five shared status phrases.
 * Logic (Dec 7, less text): the score reads first as a bar, then the number. Only the short basis
 *   sentence from the data stays in the row; long caveats moved to the card's footnote. No score →
 *   no meter, the status phrase stands in its place. There is still no overall score.
 * Connection: PropertyPage below; ratings from scripts/refresh-listing-evidence.mjs; styles
 *   .score-rows in src/styles/redesign-pages.css.
 */
function ScoreRow({ icon, label, rating, line, estimateLabel = "Estimate" }: { icon: string; label: string; rating: Rating | undefined; line?: string; estimateLabel?: string }) {
  if (!rating) return null;
  const score = scoreText(rating);
  const n = typeof rating.score === "number" ? Math.max(0, Math.min(10, Math.round(rating.score))) : null;
  const status = statusOf(rating.state, { have: rating.have, need: rating.need });
  return (
    <li>
      <Emoji name={icon} />
      <div className="score-text">
        {/* Syntax: a ternary between a plain-word pill and the shared StatusLabel.
            Logic (Dhruv, Dec 6): a score that exists but is an estimate says what kind ("Estimate",
              "Area-level") instead of "Not verified"; rows with no score keep the shared phrase.
            Connection: estimateLabel from the rows below; .status-label styles. */}
        <strong><em>{label}</em>{score && status.status === "not_verified"
          ? <span className="status-label" data-status="not_verified">{estimateLabel}</span>
          : <StatusLabel status={status.status} />}</strong>
        <span>{score ? line ?? plainBasis(rating.basis) : status.note}</span>
      </div>
      {/* Syntax: ten <i> steps; "on" ones are filled. aria-hidden because the number beside says it.
          Logic: a glanceable bar instead of a sentence. Connection: .score-meter in redesign-pages.css. */}
      {n !== null ? (
        <span className="score-meter" aria-hidden="true">
          {Array.from({ length: 10 }, (_, k) => <i key={k} className={k < n ? "on" : ""} />)}
        </span>
      ) : <span className="score-meter" />}
      <span className="score-num">{score ?? ""}</span>
    </li>
  );
}

export function PropertyPage(context: DemoContext) {
  const { home, preferences, navigate } = context;
  const [checks, setChecks] = useState<string[]>([]);
  const saved = context.saved.includes(home.id);
  const kind = home.beds === 0 ? "Studio" : bedsLabel(home.beds);
  const posted = postedLabel(home);
  const baths = home.baths === null || home.baths === undefined ? "bath not listed" : home.baths + " bath";
  const verify = ["Unit address and floor", "Total move-in costs", "Heat and hot water", "Who handles repairs"];
  /* Syntax: two hooks, then plain values derived from the evidence; every one is null when the
       data has nothing, and the JSX below falls back to the original v4 wording.
     Logic (brief 11): Dhruv's per-listing evidence fills Siyu's existing slots. `address` exists
       only for a verified building match. `tLine` is the nearest T stop with its routed walk,
       `buWalk` the routed walk to BU from the full evidence file. Sample homes have no evidence,
       so the page looks exactly as it did.
     Connection: src/data/useListingEvidence.ts, src/data/evidenceText.ts; files in
       public/evidence/ and public/buildings/violations.json. */
  const ev = useFullEvidence(home);
  const isd = useIsdViolations(ev);
  const address = matchedAddress(ev);
  const np = ev?.nearestParcel;
  const rs = ev?.records.rentsmart;
  const tStop = ev?.nearby.tStop;
  const tLine = tStop?.name ? tStop.name + (tStop.walkMin != null ? " · " + tStop.walkMin + " min walk" : "") : null;
  const buWalk = ev?.commute?.routedMin != null ? ev.commute.routedMin + " min walk to " + ev.commute.destination : null;
  const fair = ev?.fairRent;
  const zillow = safeHttpUrl(buildingZillowUrl(ev));
  const street = home.listing ? streetViewUrl(home.listing.latitude, home.listing.longitude) : undefined;
  return (
    <main className="page property-v41" key={home.id}>
      {/* Section: back link and title */}
      <header className="page-header">
        <button className="text-link back-link" onClick={() => navigate("explore")}>← Back to homes</button>
        <h1>{kind} in {home.area}</h1>
      </header>

      {/* Section: photo + status card. Syntax: two-column grid that stacks on phones.
          Logic: the price and three plain facts first; buttons below them. */}
      <div className="property-top-v41">
        <figure className="property-photo-v41">
          <img src={areaPhoto(home.area)} alt={areaPhotoAlt(home.area)} />
        </figure>
        <section className="nq-status nq-status-tall" aria-label="Summary">
          <div className="nq-status-body">
            <p className="property-price-v41">{money(home.rent)}</p>
            <p className="supporting-text">
              per month · {home.rent <= preferences.budget ? "within" : "above"} your {money(preferences.budget)} budget
            </p>
            <ul className="status-rows">
              <li><Emoji name="house" /><div><strong>{kind} · {baths}</strong><span>{home.listing ? (posted ? posted + " listing snapshot" : "Listing snapshot") : "Sample home"}</span></div></li>
              {/* Syntax: `??` falls back to the original line when the evidence has no value.
                  Logic: the nearest T stop and the walk to BU are routed on foot; there are no transit
                  times, and the row says so. The third row names the matched building (City record
                  address) when the match is verified; otherwise it keeps the original caution.
                  Connection: tLine, buWalk, address above. */}
              <li><Emoji name="metro" /><div><strong>{tLine ?? (home.transit || "Route not verified")}</strong><span>{buWalk ? buWalk + " · no transit times yet" : commuteLabel(home)}</span></div></li>
              {address ? (
                <li><Emoji name="office_building" /><div><strong>{address}{fair?.zip ? ", Boston " + fair.zip : ""}</strong><span>Building matched to City records. The unit is not known.</span></div></li>
              ) : (
                <li><Emoji name="clipboard" /><div><strong>Condition and lease unverified</strong><span>Ask before you pay anything</span></div></li>
              )}
            </ul>
            <div className="page-actions">
              {/* Syntax: data-bird makes ClickSpark skip this button; e.currentTarget is the button.
                  Logic (Dec 7): the same save flight as the heart on a card: the NestQ bird flies
                  to Shortlist when the home is added, and nothing flies when it is removed.
                  Connection: src/motion/BirdFlight.ts. */}
              <button
                className="btn btn-primary"
                aria-pressed={saved}
                /* Brief 14 §B1: the same words as the heart's tooltip on the cards. */
                title={saved ? "Saved to Shortlist" : "Add to Shortlist"}
                data-bird=""
                onClick={(e) => {
                  if (!saved) flyBirdToShortlist(e.currentTarget.querySelector("img") ?? e.currentTarget);
                  context.toggleSave(home.id);
                }}
              >
                <Emoji name={saved ? "red_heart" : "white_heart"} size={20} />
                {saved ? "Saved" : "Save home"}
              </button>
              <button className="btn btn-secondary" onClick={() => context.addCompare(home.id)}>Compare</button>
            </div>
          </div>
        </section>
      </div>

      {/* Section: the review (brief 12). Syntax: rendered only when the listing's full evidence
          has loaded (the short copy that ships with the page has no rent or dates, and a review
          written from it would have holes), so sample homes never show it. Logic: AI-written when the new API is on,
          rule-written otherwise, always with its records underneath.
          Connection: src/components/ListingReviewCard.tsx. */}
      {ev && typeof ev.rent === "number" && <ListingReviewCard evidence={ev} openPersona={context.openPersona} />}
      {/* Section: 15-minute walk. Syntax: the same <WalkCircle> as before, placed higher.
          Logic (Siyu, Dec 7: "不要太下面"): what is around the home comes right after the review of the
          home, before the numbers. Connection: src/components/WalkCircle.tsx (Figma H′ 886:159). */}
      <WalkCircle home={home} />

      {/* Section: three cards. Logic: what we know, what it costs, what to check. */}
      <div className="nq-bento nq-bento-3 property-cards-v41">
        <article className="bento-card">
          <h3><Emoji name="information" size={28} />At a glance</h3>
          <ul className="status-rows">
            <li><Emoji name="house" /><div><strong>Home</strong><span>{kind} · {baths}</span></div></li>
            <li><Emoji name="metro" /><div><strong>Getting around</strong><span>{tLine ?? (home.transit || "Route not verified")}</span></div></li>
            <li><Emoji name="spiral_calendar" /><div><strong>Lease</strong><span>Ask the landlord for terms and availability</span></div></li>
          </ul>
        </article>
        <article className="bento-card">
          <h3><Emoji name="bar_chart" size={28} />Costs</h3>
          <strong className="big-number">{money(home.rent)}</strong>
          <span className="supporting-text">rent per month</span>
          {/* Syntax: rendered only when both the HUD figure and the gap exist.
              Logic: the asking rent against HUD's Small Area Fair Market Rent for this ZIP and
              bedroom count: a voucher benchmark, not a market median, and the line names it.
              Connection: fairRent from scripts/refresh-listing-evidence.mjs (backend/data/safmr.json). */}
          {fair && fair.deltaPct !== null && fair.hudSafmr !== null && (
            <p>{fairRentText(fair.deltaPct)} for a {bedLabel(home.beds)} in ZIP {fair.zip} ({money(fair.hudSafmr)}).</p>
          )}
          <p>Fees, deposit and utilities aren't in the listing. Ask for the full move-in cost.</p>
          <p className="source-line">{home.listing ? "MAPC listing · observed " + home.listing.observedAt.slice(0, 10) + (fair?.hudSafmr ? " · " + evidenceMeta.sources.safmr.kind : "") : "Sample home"}</p>
        </article>
        <article className="bento-card">
          <h3><Emoji name="check_mark_button" size={28} />To verify</h3>
          <ul className="check-list-v41">
            {verify.map((v) => (
              <li key={v}>
                <label>
                  <input
                    type="checkbox"
                    checked={checks.includes(v)}
                    onChange={() => setChecks((c) => (c.includes(v) ? c.filter((x) => x !== v) : [...c, v]))}
                  />
                  {v}
                </label>
              </li>
            ))}
          </ul>
        </article>
        {/*
          Syntax: a fourth card, drawn only when the home has evidence; ScoreRow is defined above.
          Logic (brief 11; NEW CARD, needs Siyu's review): Dhruv's category scores, one row each,
            added at the end of this section as the contract allows. Each is a 1–10 rank against
            similar listings or buildings; a category without a score shows its status instead.
            There is deliberately no total.
          Connection: ev.ratings from public/evidence/<area>.json; tests/layout-baseline.json
            records the new "How it compares" heading.
        */}
        {/* Syntax: the inline `gridColumn: "1 / -1"` makes this one card span the whole row.
            Logic: a fourth card in a three-column row would sit alone at one-third width; spanning
            the row keeps the grid tidy without adding a CSS rule. Flagged for Siyu with the card. */}
        {ev && (
          <article className="bento-card" style={{ gridColumn: "1 / -1" }}>
            <h3><Emoji name="clipboard" size={28} />How it compares</h3>
            <ul className="score-rows">
              <ScoreRow icon="house" label={"Price vs " + home.area} rating={ev.ratings.priceAreaBenchmark} />
              <ScoreRow icon="house" label="Price vs homes within 0.25 mi" rating={ev.ratings.price} />
              <ScoreRow icon="wrench" label="Building upkeep" rating={ev.ratings.maintenance} />
              <ScoreRow icon="shopping_cart" label="Daily life" rating={ev.ratings.dailyLife} />
              <ScoreRow icon="metro" label="Walk to BU" rating={ev.ratings.commute} />
              <ScoreRow icon="crescent_moon" label="Quiet" rating={ev.ratings.quiet} />
              {/* Syntax: one more ScoreRow, present only when the evidence carries a safety rating.
                  Logic (Ved's decision 2): the provisional neighborhood rank from police reports is
                  shown as built, with its "Not verified" label, and worded so it cannot read as a
                  verdict on this home: the label names the area "as a whole" and the note says it
                  is the same for every home there. The full panel and caveats are on Neighborhoods.
                  Connection: ev.ratings.safety; SafetyCard in src/pages/NeighborhoodsPage.tsx. */}
              <ScoreRow icon="information" label={"Safety · " + home.area + " as a whole"} rating={ev.ratings.safety} estimateLabel="Area-level" line={"Provisional, the same for every home in " + home.area + ", not about this building"} />
            </ul>
            {/* Syntax: one plain footnote paragraph. Logic (Dec 7): the two long caveats that sat
                inside the Quiet and Safety rows live here, said once. Connection: ScoreRow above. */}
            <p className="supporting-text">
              Each score is 1 to 10 against similar listings or buildings. Higher is better. There is no
              overall score. Quiet comes from road type and noise reports, not a sound measurement.
              Safety is a provisional rank from police reports per resident; details on Neighborhoods.
            </p>
            <p className="source-line">MAPC {evidenceMeta.sources.listings.period} · City of Boston · OpenStreetMap · built {evidenceMeta.capturedAt.slice(0, 10)}</p>
          </article>
        )}
      </div>

      {/* Section: two graphs for this home (Dhruv, Dec 7; NEW CARDS, need Siyu's look).
          Syntax: rendered only for real listings; each card decides by itself whether it has
          enough data to draw. Logic: "Price check" places the asking rent among same-size ads in
          the area, with the middle rent and HUD's benchmark; "Getting there" shows walk and bike
          minutes to seven places. Both use the Landlords graph style.
          Connection: src/components/HomeCharts.tsx; numbers from backend/home-charts.mjs. */}
      {home.listing && (
        <div className="home-charts">
          <PriceCheckCard home={home} evidence={ev} />
          <TravelTimesCard evidence={ev} />
        </div>
      )}

      {/* Section: the shared map (CityMap via NeighborhoodMap), this home only. */}
      <NeighborhoodMap area={home.area} homes={[home]} selectedHomeId={home.id} onHomeSelect={context.select} />


      {/* Section: building records + tour questions.
          Syntax: same two cards; CSS (.property-pair-v41) stacks them, records first.
          Logic (Dec 7, Siyu-approved reference): a short card beside a tall one left an empty block.
            Records now run full width with rows in two columns; the questions sit under them as one
            strip of three. Connection: styles in src/styles/redesign-pages.css section 26/Dec 7. */}
      <div className="property-pair-v41">
        {/* Syntax: a real listing gets the AI box; a sample home keeps the fixed card.
            Logic (brief 13 PR 3): three questions from this listing's own records, open
              building-code violations first, written by rules at once and by Claude when ready
              (one shared box per listing). Same box behaviour as the review: Dig deeper and a
              question box that continue in Ask NestQ.
            Connection: PageAiBox.tsx; tourPoints() in src/data/boxRules.ts; isd above. */}
        {ev && typeof ev.rent === "number" ? (
          <PageAiBox
            id="tour"
            title="Before you tour, ask"
            subject={{ kind: "tour", listingId: ev.listingId }}
            rulesPoints={tourPoints(ev, isd?.open ?? 0)}
            askLabel="Ask about touring this home"
            placeholder="What should I check on a visit?"
          />
        ) : (
          <article className="bento-card">
            <h3><Emoji name="speech_balloon" size={28} />Before you tour, ask</h3>
            <ul className="dot-list">
              {landlordQuestions.map((q) => <li key={q}>{q}</li>)}
            </ul>
          </article>
        )}
        {/*
          Syntax: one card, two versions chosen by `address` (a verified building match or not).
          Logic (brief 11): with a verified match the card shows the City's records for that
            building: what it is, RentSmart violations and complaints (this source has no
            open/closed field, and the row says so), the City inspectors' building-code cases with
            open and closed counts, the owner of record (labelled as not necessarily the manager),
            and any flag as an observation. A record is not a repair status. Without a match the
            original card stays. Links open Zillow's search for the address and Street View.
          Connection: ev.nearestParcel / ev.records (public/evidence/<area>.json), isd from
            public/buildings/violations.json, buildingZillowUrl() in src/data/demo.ts.
        */}
        {address && np && rs ? (
          <article className="bento-card bento-sand">
            <h3><Emoji name="office_building" size={28} />Building records</h3>
            {/* Dec 7 (Siyu: less text): one caveat said once here; rows below carry only the facts. */}
            <p>City records for this building, not the unit. A record does not say whether something was repaired.</p>
            {/* Syntax: one line per flag, above the rows. Logic (Dec 7): the flag is the one thing to
                notice, so it leads as a short warm line (its full sentence in the tooltip); the four
                record rows then sit evenly in two columns. Connection: ev.flags; .records-flag CSS. */}
            {ev.flags.map((f) => (
              <p key={f.type} className="records-flag" title={f.evidence}><Emoji name="warning" />{flagLabel(f)}</p>
            ))}
            <ul className="status-rows">
              <li><Emoji name="house" /><div><strong>{address}</strong><span>{[np.buildingType?.value, np.yearBuilt?.value ? "built " + np.yearBuilt.value : null, np.unitsInBuilding?.value ? np.unitsInBuilding.value + " units" : null].filter(Boolean).join(" · ")}</span></div></li>
              <li><Emoji name="clipboard" /><div><strong>Housing violations and complaints</strong><span>{rs.total
                ? rs.total + " on record" + (rs.byType && Object.keys(rs.byType).length === 1 ? " · " + (reportLabel[Object.keys(rs.byType)[0]] ?? Object.keys(rs.byType)[0]) : "") + (rs.earliestDate ? " · " + rs.earliestDate.slice(0, 4) + "–" + rs.latestDate?.slice(0, 4) : "") 
                : <StatusLabel status={statusOf(rs.state).status} />}</span></div></li>
              {isd && (
                <li><Emoji name="wrench" /><div><strong>Building-code violations</strong><span>{isd.open + isd.closed === 0
                  ? <StatusLabel status="no_records_found" />
                  : isd.open + " open, " + isd.closed + " closed" + (isd.firstDate && isd.latestDate ? " · " + (isd.firstDate.slice(0, 4) === isd.latestDate.slice(0, 4) ? isd.firstDate.slice(0, 4) : isd.firstDate.slice(0, 4) + "–" + isd.latestDate.slice(0, 4)) : "") }</span></div></li>
              )}
              <li><Emoji name="bust_in_silhouette" /><div><strong>Owner of record</strong><span>{np.ownerOfRecord?.value
                ? np.ownerOfRecord.value + " · may not manage the building"
                : <StatusLabel status={statusOf(np.ownerOfRecord?.state ?? "data_unavailable").status} />}</span></div></li>
            </ul>
            <p>
              {zillow && <a className="text-link" href={zillow} target="_blank" rel="noopener noreferrer">This building on Zillow ↗</a>}
              {zillow && street ? " " : ""}
              {street && <a className="text-link" href={street} target="_blank" rel="noopener noreferrer">Street View ↗</a>}
            </p>
            <button className="btn btn-primary" onClick={() => navigate("landlords")}>Check this building →</button>
            <p className="source-line">City of Boston RentSmart, Assessment FY2026, building violations · built {evidenceMeta.sources.parcelsAndReports.capturedAt.slice(0, 10)}</p>
          </article>
        ) : (
          <article className="bento-card bento-sand">
            <h3><Emoji name="office_building" size={28} />Building records</h3>
            <p>See what the City of Boston has recorded at an address, in plain words.</p>
            <button className="btn btn-primary" onClick={() => navigate("landlords")}>Check this building →</button>
            <p className="source-line">City of Boston RentSmart · snapshot Oct 14 2026</p>
          </article>
        )}
      </div>

      <div className="page-actions">
        <button className="btn btn-primary" onClick={() => navigate("decision")}>Review decision checklist</button>
        <button className="btn btn-secondary" onClick={() => navigate("explore")}>Back to homes</button>
      </div>

      {/* Section: what this page can't tell you, folded (v4.1: no small print by default). */}
      <details className="fold-row">
        <summary>What this page can't tell you yet</summary>
        <p>
          Whether the unit is still available, {address ? "which unit in the building it is" : "its exact address"}, bathrooms, heating, transit
          times, and whether a city record is about this exact unit. The photo shows the area, not the
          apartment.{home.listing?.url ? " " : ""}
          {home.listing?.url && <a href={safeHttpUrl(home.listing.url)} target="_blank" rel="noopener noreferrer">September ad (may have expired) ↗</a>}
        </p>
      </details>
    </main>
  );
}
