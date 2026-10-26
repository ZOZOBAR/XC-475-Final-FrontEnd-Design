import { useRef, useState, type CSSProperties } from "react";
import { AreaContext } from "./components/AreaContext";
import { publicAsset } from "./data/assets";
import type { Home, Preferences } from "./data/demo";
import {
  landlordQuestions,
  money,
  roommates,
  downloadSummary,
} from "./data/demo";
import {
  Button,
  EvidenceGroups,
  EvidenceRow,
  HomeFacts,
  PageHeading,
  PropertyVisual,
} from "./components/UI";
import { HousingMap } from "./components/HousingMap";

/** Syntax: this shared prop type is the screens' contract with App.
 * Logic: screens display data and report actions; they never fetch their own copy.
 * Connection: adding a backend changes the adapter/App, not every screen. */
export type Screen =
  | "landing"
  | "explore"
  | "property"
  | "compare"
  | "decision"
  | "shortlist"
  | "landlords"
  | "neighborhoods";
export type DemoContext = {
  home: Home;
  homes: Home[];
  visible: Home[];
  preferences: Preferences;
  saved: string[];
  compare: string[];
  optedIn: boolean;
  introduction: string;
  navigate: (screen: Screen) => void;
  select: (id: string) => void;
  toggleSave: (id: string) => void;
  addCompare: (id: string) => void;
  setCompare: (ids: string[]) => void;
  editPreferences: () => void;
  resetPreferences: () => void;
  setAreaFilter: (area: string) => void;
  setOptedIn: (value: boolean) => void;
  introduce: (name: string) => void;
  notify: (message: string) => void;
};

/** Syntax: destructuring reads the actions this screen needs.
 * Logic: introduce the journey before the map.
 * Connection: buttons route into App's shared state. */
export function Landing({ navigate, editPreferences }: DemoContext) {
  return (
    <main className="landing" data-node-id="28:410">
      <section className="hero">
        <header className="hero-header">
          <button className="wordmark" onClick={() => navigate("landing")}>
            RIAI
          </button>
          <span className="mono">RENTAL INTELLIGENCE / BOSTON</span>
        </header>
        <div className="hero-grid">
          <div className="hero-copy">
            <p className="mono signal-text">BOS / 42.35° N · 71.10° W</p>
            <h1>
              RENTAL
              <br />
              UNCERTAINTY,
              <br />
              MADE READABLE.
            </h1>
            <p className="hero-lines">
              Explore homes.
              <br />
              Understand the evidence.
              <br />
              Compare the trade-offs.
              <br />
              Know what to verify.
            </p>
            <div className="action-row">
              <Button onClick={() => navigate("explore")}>
                EXPLORE BOSTON →
              </Button>
              <Button kind="text" onClick={editPreferences}>
                START WITH YOUR PREFERENCES
              </Button>
            </div>
          </div>
          <div
            className="brand-diagram"
            aria-label="Abstract Boston neighborhood diagram"
          >
            <span className="allston">ALLSTON</span>
            <span className="brookline">BROOKLINE</span>
            <span className="fenway">FENWAY</span>
            <span className="cambridge">CAMBRIDGE</span>
            <i className="brand-route" />
            <div className="brand-anchor">
              <img src={publicAsset("design/brand-marker.svg")} alt="" />
              <span className="mono">BOS</span>
            </div>
            <p className="mono">GREEN LINE / URBAN EVIDENCE SYSTEM</p>
          </div>
        </div>
      </section>
      <section className="landing-body">
        <h2>WHAT RIAI MAKES LEGIBLE</h2>
        <p className="muted">
          A student rental decision-support demo. Inspect the information; keep
          the decision yours.
        </p>
        <div className="landing-steps">
          {[
            ["EXPLORE", "Map-first housing discovery."],
            ["UNDERSTAND", "Evidence and uncertainty side by side."],
            ["COMPARE", "Trade-offs without a forced winner."],
          ].map(([title, text], i) => (
            <button
              key={title}
              onClick={() => navigate(i === 2 ? "compare" : "explore")}
            >
              <span>{`0${i + 1}`}</span>
              <strong>{title}</strong>
              <p>{text}</p>
            </button>
          ))}
        </div>
        <footer className="mono muted">
          <span>RIAI / BOSTON / VISUAL SYSTEM V1</span>
          <span>EVIDENCE BEFORE JUDGMENT</span>
        </footer>
      </section>
    </main>
  );
}

/** Syntax: props and conditionals build map/results or an empty state.
 * Logic: panel and map represent the same filtered home.
 * Connection: commit the visible ID before opening detail. */
export function Explore(context: DemoContext) {
  const [mapPercent, setMapPercent] = useState(38);
  const layout = useRef<HTMLDivElement>(null);
  const changeWidth = (value: number) =>
    setMapPercent(Math.max(25, Math.min(70, value)));
  const {
    home,
    visible,
    preferences,
    saved,
    navigate,
    select,
    toggleSave,
    editPreferences,
    resetPreferences,
  } = context;
  return (
    <main data-node-id="24:267">
      <section className="context-strip">
        <div className="context-top mono muted">
          <span>SEARCH CONTEXT / BOSTON</span>
          <span>PREFERENCES / 04</span>
        </div>
        <div className="context-controls">
          <button className="filter-chip active" onClick={editPreferences}>
            ≤ {money(preferences.budget)} / MONTH
          </button>
          <button className="filter-chip" onClick={editPreferences}>
            ≤ {preferences.commute} MIN → BU
          </button>
          <button className="filter-chip" onClick={editPreferences}>
            GREEN LINE
          </button>
          <button className="filter-chip" onClick={editPreferences}>
            {preferences.area !== "All areas"
              ? preferences.area.toUpperCase()
              : preferences.quiet
                ? "QUIETER AREA"
                : "SOCIAL AREA"}
          </button>
          <Button kind="text" onClick={editPreferences}>
            EDIT PREFERENCES
          </Button>
        </div>
      </section>
      <section className="layout-controls" aria-label="Map and evidence layout">
        <span className="mono">GIVE THE EVIDENCE MORE ROOM</span>
        <label>
          Map space{" "}
          <input
            aria-label="Map space percentage"
            type="range"
            min="25"
            max="70"
            value={mapPercent}
            onChange={(e) => changeWidth(Number(e.target.value))}
          />
          <output>{mapPercent}%</output>
        </label>
        <Button
          kind="text"
          onClick={() => changeWidth(mapPercent < 55 ? 65 : 30)}
        >
          {mapPercent < 55 ? "EXPAND MAP" : "FOCUS ON EVIDENCE"}
        </Button>
      </section>
      {visible.length ? (
        <div
          ref={layout}
          className="explore-layout resizable"
          style={
            {
              "--map-width": mapPercent + "%",
              "--mobile-map-height": 210 + mapPercent * 3 + "px",
            } as CSSProperties
          }
        >
          <HousingMap homes={visible} selected={home} onSelect={select} />
          <div
            className="resize-handle"
            role="separator"
            aria-label="Resize map and evidence panels"
            aria-orientation="vertical"
            aria-valuemin={25}
            aria-valuemax={70}
            aria-valuenow={mapPercent}
            tabIndex={0}
            onKeyDown={(e) => {
              if (["ArrowLeft", "ArrowRight"].includes(e.key)) {
                e.preventDefault();
                changeWidth(mapPercent + (e.key === "ArrowRight" ? 5 : -5));
              }
            }}
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId);
              e.preventDefault();
            }}
            onPointerMove={(e) => {
              const bounds = layout.current?.getBoundingClientRect();
              if (e.buttons === 1 && bounds)
                changeWidth(
                  Math.round(((e.clientX - bounds.left) / bounds.width) * 100),
                );
            }}
          >
            <span aria-hidden="true">⋮</span>
          </div>
          <aside className="property-panel">
            <p className="mono muted property-id">PROPERTY / {home.id}</p>
            <h1>
              {home.id === "024" ? (
                <>
                  COMMONWEALTH
                  <br />
                  AVE
                </>
              ) : (
                home.title.toUpperCase()
              )}
            </h1>
            <p className="mono muted">{home.area.toUpperCase()} / BOSTON</p>
            <hr />
            <HomeFacts home={home} />
            <hr />
            <EvidenceGroups home={home} compact />
            <AreaContext
              area={home.area}
              onExplore={() => navigate("neighborhoods")}
              onEvidence={() => navigate("landlords")}
            />
            <div className="panel-actions">
              <Button
                onClick={() => {
                  select(home.id);
                  navigate("property");
                }}
              >
                VIEW EVIDENCE →
              </Button>
              <Button
                kind="outline"
                onClick={() => toggleSave(home.id)}
                aria-pressed={saved.includes(home.id)}
              >
                {saved.includes(home.id) ? "SAVED ✓" : "SAVE HOME"}
              </Button>
            </div>
            <p className="mono muted panel-note">
              {visible.length} SAMPLE HOMES / NOT VERIFIED LISTINGS
            </p>
          </aside>
        </div>
      ) : (
        <section className="empty-state">
          <p className="mono">NO MATCHES / SAMPLE DATASET</p>
          <h1>LET’S WIDEN THE MAP.</h1>
          <p>
            Your rent, commute or area filter rules out our five demo homes.
          </p>
          <p className="muted">
            Try a higher budget, a longer commute or another area. Quietness is
            not a verified filter.
          </p>
          <div className="action-row">
            <Button onClick={editPreferences}>EDIT ONE REQUIREMENT →</Button>
            <Button kind="outline" onClick={resetPreferences}>
              RESET DEMO FILTERS
            </Button>
          </div>
        </section>
      )}
    </main>
  );
}

/** Syntax: conditional rendering chooses a supported sample or missing-evidence story.
 * Logic: facts, scenario and next question stay separate; age alone is no diagnosis.
 * Connection: future grounded model output must use this same evidence boundary. */
function EducationalReview({ home }: { home: Home }) {
  return (
    <section className="educational-review">
      <div className="review-intro">
        <p className="mono">A DETAIL YOU MAY NOT HAVE ASKED ABOUT</p>
        <h2>PICTURE LIVING HERE.</h2>
        <p className="muted">
          Illustrative explanation / not a live AI assessment
        </p>
      </div>
      <div className="review-cards">
        <article>
          <span className="mono">01 / THE SAMPLE RECORD</span>
          <h3>
            {home.heating ? "A heating complaint." : "A gap in the record."}
          </h3>
          <p>
            {home.heating
              ? "Our fictional record, dated Jan 12, 2026, mentions unreliable heating. Its repair status is unknown."
              : "This fictional home has no repair-status details in the demo. Missing information does not prove a problem."}
          </p>
          <p className="mono muted">MOCK RECORD / RIAI-BOS-{home.id}</p>
        </article>
        <article>
          <span className="mono">02 / WHAT IT COULD MEAN</span>
          <h3>
            {home.heating
              ? "A cold evening after class."
              : "Your first week at home."}
          </h3>
          <p>
            {home.heating
              ? "Imagine coming home from a late class in January. You put the kettle on, but keep your coat on too. If the heating issue is still unresolved, evenings like this could be uncomfortable. The record does not tell us whether it was fixed."
              : "Imagine settling in, then needing a repair. You want to know who to contact and what happens next. We cannot infer the answer from a blank record."}
          </p>
        </article>
        <article>
          <span className="mono">03 / ASK BEFORE DECIDING</span>
          <h3>Turn the unknown into a question.</h3>
          <p>
            {home.heating
              ? "“Was the heating issue repaired? What changed, and when? Could you show me the repair record?”"
              : "“Who handles maintenance, and how do I report a repair? Could I see the recent repair history?”"}
          </p>
        </article>
      </div>
    </section>
  );
}

/** Syntax: shared components receive this selected Home as a prop.
 * Logic: separate facts, unknowns and the educational scenario.
 * Connection: save/compare actions update App, not a separate screen store. */
export function Property(context: DemoContext) {
  const { home, preferences, saved, navigate, toggleSave, addCompare } =
    context;
  return (
    <main className="page-content" data-node-id="28:215">
      <PageHeading
        eyebrow={`PROPERTY / ${home.id} · UNDERSTANDING`}
        title={home.title.toUpperCase()}
        subtitle={home.area.toUpperCase() + " / BOSTON"}
        meta={`SOURCE / SAMPLE · UPDATED / MOCK · RIAI-BOS-${home.id}`}
      />
      <div className="property-overview">
        <PropertyVisual />
        <section className="fact-emphasis">
          <div className="fact-grid">
            <div>
              <div className="price-line">
                <strong>{money(home.rent)}</strong>
                <span className="mono muted">/ MONTH</span>
              </div>
              <p className="bed-line">
                <span>{home.beds} BED</span>
                <span>{home.baths} BATH</span>
              </p>
            </div>
            <div>
              <h3>{home.commute} MIN → BU</h3>
              <p className="mono muted">GREEN LINE / SAMPLE ESTIMATE</p>
            </div>
          </div>
          <hr />
          <p className="mono">WHY THIS MAY FIT</p>
          <p className="fit-line">
            {home.rent <= preferences.budget ? "WITHIN" : "ABOVE"}{" "}
            {money(preferences.budget)} BUDGET · {home.commute} MIN → BU · GREEN
            LINE ACCESS · AREA FEEL / UNVERIFIED
          </p>
        </section>
      </div>
      <EvidenceGroups home={home} />
      <div className="action-row section-actions">
        <Button onClick={() => addCompare(home.id)}>ADD TO COMPARE →</Button>
        <Button kind="outline" onClick={() => toggleSave(home.id)}>
          {saved.includes(home.id) ? "SAVED ✓" : "SAVE HOME"}
        </Button>
        <Button
          kind="text"
          className="push-right"
          onClick={() => navigate("explore")}
        >
          ← BACK TO MAP
        </Button>
      </div>
      <p className="mono muted">
        ILLUSTRATIVE PROTOTYPE CONTENT / EVIDENCE IS NOT A VERDICT
      </p>
      <EducationalReview home={home} />
    </main>
  );
}

/** Syntax: map converts two IDs into objects and table rows.
 * Logic: selectors prevent duplicate homes; numeric differences use real arithmetic.
 * Connection: all values come from the same sample adapter as the map. */
export function Compare(context: DemoContext) {
  const { homes, compare, setCompare, navigate } = context;
  const chosen = compare
    .map((id) => homes.find((h) => h.id === id))
    .filter((h): h is Home => !!h);
  if (chosen.length < 2)
    return (
      <main className="page-content">
        <PageHeading
          eyebrow="COMPARE / CHOOSE TWO HOMES"
          title="MAKE THE TRADE-OFF VISIBLE."
        />
        <p>
          Add two homes from the map or shortlist to compare their evidence.
        </p>
        <Button onClick={() => navigate("explore")}>CHOOSE HOMES →</Button>
      </main>
    );
  const [a, b] = chosen;
  const rows: [string, (home: Home) => string][] = [
    ["MONTHLY RENT", (h) => `${money(h.rent)} / MONTH`],
    ["COMMUTE TO BU", (h) => `${h.commute} MIN → BU`],
    ["TRANSIT", (h) => h.transit.toUpperCase()],
    ["BED / BATH", (h) => `${h.beds} BED / ${h.baths} BATH`],
    ["AREA PREFERENCE", () => "PARTIAL MATCH"],
    ["BUILDING RECORDS", () => "SUPPORTED IN SAMPLE"],
    ["PROPERTY CONDITION", () => "NEEDS VERIFICATION"],
    ["MANAGEMENT INFORMATION", () => "UNKNOWN"],
  ];
  return (
    <main className="page-content" data-node-id="28:279">
      <PageHeading
        eyebrow="COMPARE / 02 HOMES"
        title="THE TRADE-OFF"
        meta="MOCK COMPARISON · BOS / 02"
      />
      <div className="compare-cards">
        {[a, b].map((home, i) => (
          <article className="compare-card" key={i}>
            <label className="mono muted">
              HOME / {i ? "B" : "A"} · 0{i + 1}
              <select
                aria-label={`Home ${i ? "B" : "A"}`}
                value={home.id}
                onChange={(e) =>
                  setCompare(
                    compare.map((id, index) =>
                      index === i ? e.target.value : id,
                    ),
                  )
                }
              >
                {homes
                  .filter((h) => h.id === home.id || !compare.includes(h.id))
                  .map((h) => (
                    <option key={h.id} value={h.id}>
                      {h.title}
                    </option>
                  ))}
              </select>
            </label>
            <h2>{home.title.toUpperCase()}</h2>
            <p className="mono muted">{home.area.toUpperCase()} / BOS</p>
            <div className="compare-price">
              <strong>{money(home.rent)}</strong>
              <span>{home.commute} MIN → BU</span>
            </div>
          </article>
        ))}
        <span className="versus mono">A / B</span>
      </div>
      <h2 className="mono table-title">COMPARE THE EVIDENCE</h2>
      <div className="table-scroll">
        <table className="compare-table">
          <thead className="sr-only">
            <tr>
              <th>Feature</th>
              <th>{a.title}</th>
              <th>{b.title}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(([label, get]) => (
              <tr key={label}>
                <th scope="row">{label}</th>
                <td>{get(a)}</td>
                <td>{get(b)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="tradeoff">
        <span className="mono signal-text">THE TRADE-OFF</span>
        <p>
          HOME / A · {money(a.rent)} · {a.commute} MIN
        </p>
        <p>
          HOME / B · {money(b.rent)} · {b.commute} MIN
        </p>
        <small>
          Difference: {money(Math.abs(a.rent - b.rent))}/month ·{" "}
          {Math.abs(a.commute - b.commute)} minutes. No forced winner.
        </small>
      </div>
      <div className="action-row">
        <Button
          onClick={() => {
            context.select(a.id);
            navigate("decision");
          }}
        >
          REVIEW DECISION →
        </Button>
        <Button
          kind="text"
          className="push-right"
          onClick={() => navigate("explore")}
        >
          ← RETURN TO EXPLORE
        </Button>
      </div>
    </main>
  );
}

/** Syntax: map renders question items; click handlers invoke actions.
 * Logic: summarize uncertainty and download a fictional decision record.
 * Connection: this ends the demo journey; external search stays separate. */
export function Decision(context: DemoContext) {
  const { home, navigate, notify } = context;
  return (
    <main className="page-content" data-node-id="28:357">
      <PageHeading
        eyebrow={`DECISION CHECK / PROPERTY ${home.id}`}
        title="UNDERSTAND THE DECISION."
      />
      <p className="decision-description muted">
        A calm record of what is supported, what is still unknown, and what to
        verify before you sign.
      </p>
      <div className="decision-columns">
        <section>
          <h2 className="mono">01 / WHAT YOU KNOW</h2>
          <p className="mono muted">RENT</p>
          <h3>{money(home.rent)} / MONTH</h3>
          <p className="mono muted">COMMUTE TO BU</p>
          <p>{home.commute} MIN → BU / SAMPLE ESTIMATE</p>
          <EvidenceRow label="BUILDING RECORDS" status="SUPPORTED" />
          <EvidenceRow label="TRANSIT ACCESS" status="SUPPORTED" />
        </section>
        <section>
          <h2 className="mono">02 / WHAT REMAINS UNKNOWN</h2>
          <EvidenceRow label="PROPERTY CONDITION" status="NEEDS VERIFICATION" />
          <EvidenceRow label="MANAGEMENT RESPONSIVENESS" status="UNKNOWN" />
          <EvidenceRow label="NOISE / LIVED EXPERIENCE" status="UNKNOWN" />
          <p className="mono muted unknown-note">
            UNKNOWN IS NEUTRAL.
            <br />
            IT IS A PROMPT TO VERIFY,
            <br />
            NOT A NEGATIVE CLAIM.
          </p>
        </section>
        <section>
          <h2 className="mono">03 / BEFORE YOU SIGN</h2>
          <ol className="question-list">
            {landlordQuestions.map((q) => (
              <li key={q}>{q}</li>
            ))}
          </ol>
        </section>
      </div>
      <div className="decision-close">
        <h2>YOU HAVE A CLEARER RECORD — NOT A FINAL VERDICT.</h2>
        <p className="mono muted">EVIDENCE FIRST / DECISION YOURS</p>
      </div>
      <div className="action-row">
        <Button
          onClick={() => {
            downloadSummary(home, landlordQuestions);
            notify("Fictional decision summary downloaded.");
          }}
        >
          SAVE DECISION SUMMARY →
        </Button>
        <Button kind="outline" onClick={() => navigate("compare")}>
          RETURN TO COMPARISON
        </Button>
        <Button
          kind="text"
          className="push-right"
          onClick={() => navigate("property")}
        >
          VIEW PROPERTY / {home.id} →
        </Button>
      </div>
      <p className="small muted handoff-note">
        Next step stays with the listing provider. This demo does not book,
        collect payment or earn a referral fee.
      </p>
      <a
        className="external-link"
        href="https://www.zillow.com/boston-ma/rentals/"
        target="_blank"
        rel="noreferrer"
      >
        OPEN BOSTON RENTAL SEARCH ↗
      </a>
    </main>
  );
}

/** Syntax: `includes` checks saved IDs; conditionals enforce profile opt-in.
 * Logic: introductions update a local message only; no student is contacted.
 * Connection: uses the same Home data/actions, plus explicitly fictional profiles. */
export function Shortlist(context: DemoContext) {
  const {
    homes,
    saved,
    navigate,
    select,
    toggleSave,
    addCompare,
    optedIn,
    setOptedIn,
    introduce,
    introduction,
    preferences,
  } = context;
  const matches = preferences.quiet ? roommates : [...roommates].reverse();
  return (
    <main className="page-content">
      <PageHeading
        eyebrow={`SHORTLIST / ${saved.length} HOMES`}
        title="KEEP WHAT MATTERS."
      />
      <div className="saved-grid">
        {homes
          .filter((h) => saved.includes(h.id))
          .map((h) => (
            <article className="saved-card" key={h.id}>
              <p className="mono muted">PROPERTY / {h.id} · SAMPLE</p>
              <h2>{h.title.toUpperCase()}</h2>
              <p>
                {h.area} · {money(h.rent)}/month · {h.commute} min → BU
              </p>
              <div className="action-row">
                <Button
                  onClick={() => {
                    select(h.id);
                    navigate("property");
                  }}
                >
                  VIEW EVIDENCE →
                </Button>
                <Button kind="outline" onClick={() => addCompare(h.id)}>
                  COMPARE
                </Button>
                <Button kind="text" onClick={() => toggleSave(h.id)}>
                  REMOVE
                </Button>
              </div>
            </article>
          ))}
      </div>
      {!saved.length && (
        <div className="empty-state inline-empty">
          <h2>YOUR SHORTLIST STARTS WITH ONE HOME.</h2>
          <p>Save a home on the map, then compare it with another.</p>
          <Button onClick={() => navigate("explore")}>BACK TO EXPLORE →</Button>
        </div>
      )}
      <section className="roommates">
        <div className="roommate-heading">
          <div>
            <p className="mono">PEOPLE / OPT-IN ONLY</p>
            <h2>A ROOMMATE WHO FITS YOUR ROUTINE.</h2>
            <p className="muted">
              Fictional profiles. Preference overlap is not a compatibility
              guarantee.
            </p>
          </div>
          <label className="check-label">
            <input
              type="checkbox"
              checked={optedIn}
              onChange={(e) => setOptedIn(e.target.checked)}
            />{" "}
            Show demo roommate matches
          </label>
        </div>
        {optedIn && (
          <div className="roommate-grid">
            {matches.map((person, i) => (
              <article key={person.id}>
                <div className="initial-avatar" aria-hidden="true">
                  {person.initials}
                </div>
                <div>
                  <p className="mono muted">
                    {i
                      ? "ANOTHER ROUTINE TO EXPLORE"
                      : "YOUR ROUTINE / DEMO MATCH"}
                  </p>
                  <h3>{person.name}</h3>
                  <p>{person.routine}</p>
                  <div className="tag-row">
                    {person.tags.map((tag) => (
                      <span key={tag}>{tag}</span>
                    ))}
                  </div>
                  <Button kind="outline" onClick={() => introduce(person.name)}>
                    PREVIEW INTRODUCTION →
                  </Button>
                </div>
              </article>
            ))}
          </div>
        )}
        <p role="status">{introduction}</p>
      </section>
    </main>
  );
}
