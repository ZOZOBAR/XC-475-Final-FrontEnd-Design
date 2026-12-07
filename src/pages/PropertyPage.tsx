import { useState } from "react";
import { bedsLabel, commuteLabel, landlordQuestions, money } from "../data/demo";
import type { DemoContext } from "../screens";
import { NeighborhoodMap } from "../components/NeighborhoodMap";
import { WalkCircle } from "../components/WalkCircle";
import { Emoji } from "../components/BrandUi";
import { areaPhoto, postedLabel } from "./HomeCard";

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
export function PropertyPage(context: DemoContext) {
  const { home, preferences, navigate } = context;
  const [checks, setChecks] = useState<string[]>([]);
  const saved = context.saved.includes(home.id);
  const kind = home.beds === 0 ? "Studio" : bedsLabel(home.beds);
  const posted = postedLabel(home);
  const baths = home.baths === null || home.baths === undefined ? "bath not listed" : home.baths + " bath";
  const verify = ["Unit address and floor", "Total move-in costs", "Heat and hot water", "Who handles repairs"];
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
          <img src={areaPhoto(home.area)} alt={"Area photo of " + home.area + ", not this unit"} />
        </figure>
        <section className="nq-status nq-status-tall" aria-label="Summary">
          <div className="nq-status-body">
            <p className="property-price-v41">{money(home.rent)}</p>
            <p className="supporting-text">
              per month · {home.rent <= preferences.budget ? "within" : "above"} your {money(preferences.budget)} budget
            </p>
            <ul className="status-rows">
              <li><Emoji name="house" /><div><strong>{kind} · {baths}</strong><span>{home.listing ? (posted ? posted + " listing snapshot" : "Listing snapshot") : "Sample home"}</span></div></li>
              <li><Emoji name="metro" /><div><strong>{home.transit || "Route not verified"}</strong><span>{commuteLabel(home)}</span></div></li>
              <li><Emoji name="clipboard" /><div><strong>Condition and lease unverified</strong><span>Ask before you pay anything</span></div></li>
            </ul>
            <div className="page-actions">
              <button className="btn btn-primary" aria-pressed={saved} onClick={() => context.toggleSave(home.id)}>
                <Emoji name={saved ? "red_heart" : "white_heart"} size={20} />
                {saved ? "Saved" : "Save home"}
              </button>
              <button className="btn btn-secondary" onClick={() => context.addCompare(home.id)}>Compare</button>
            </div>
          </div>
        </section>
      </div>

      {/* Section: three cards. Logic: what we know, what it costs, what to check. */}
      <div className="nq-bento nq-bento-3 property-cards-v41">
        <article className="bento-card">
          <h3><Emoji name="information" size={28} />At a glance</h3>
          <ul className="status-rows">
            <li><Emoji name="house" /><div><strong>Home</strong><span>{kind} · {baths}</span></div></li>
            <li><Emoji name="metro" /><div><strong>Getting around</strong><span>{home.transit || "Route not verified"}</span></div></li>
            <li><Emoji name="spiral_calendar" /><div><strong>Lease</strong><span>Terms and availability not verified</span></div></li>
          </ul>
        </article>
        <article className="bento-card">
          <h3><Emoji name="bar_chart" size={28} />Costs</h3>
          <strong className="big-number">{money(home.rent)}</strong>
          <span className="supporting-text">rent per month</span>
          <p>Fees, deposit and utilities aren't in the listing. Ask for the full move-in cost.</p>
          <p className="source-line">{home.listing ? "MAPC listing · observed " + home.listing.observedAt.slice(0, 10) : "Sample home"}</p>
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
      </div>

      {/* Section: the shared map (CityMap via NeighborhoodMap), this home only. */}
      <NeighborhoodMap area={home.area} homes={[home]} selectedHomeId={home.id} onHomeSelect={context.select} />

      {/* Section: reserved 15-minute walk (src/data/walkCircle.ts). */}
      <WalkCircle home={home} />

      {/* Section: tour questions + building records */}
      <div className="property-pair-v41">
        <article className="bento-card">
          <h3><Emoji name="speech_balloon" size={28} />Before you tour</h3>
          <ul className="dot-list">
            {landlordQuestions.map((q) => <li key={q}>{q}</li>)}
          </ul>
        </article>
        <article className="bento-card bento-sand">
          <h3><Emoji name="office_building" size={28} />Building records</h3>
          <p>See what the City of Boston has recorded at an address, in plain words.</p>
          <button className="btn btn-primary" onClick={() => navigate("landlords")}>Check this building →</button>
          <p className="source-line">City of Boston RentSmart · snapshot Oct 14 2026</p>
        </article>
      </div>

      <div className="page-actions">
        <button className="btn btn-primary" onClick={() => navigate("decision")}>Review decision checklist</button>
        <button className="btn btn-secondary" onClick={() => navigate("explore")}>Back to homes</button>
      </div>

      {/* Section: what this page can't tell you, folded (v4.1: no small print by default). */}
      <details className="fold-row">
        <summary>What this page can't tell you yet</summary>
        <p>
          Whether the unit is still available, its exact address, bathrooms, heating, real commute
          times, and whether a city record matches this exact unit. The photo shows the area, not the
          apartment.{home.listing?.url ? " " : ""}
          {home.listing?.url && <a href={home.listing.url} target="_blank" rel="noreferrer">Original listing ↗</a>}
        </p>
      </details>
    </main>
  );
}
