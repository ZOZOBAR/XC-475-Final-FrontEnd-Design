import { useState } from "react";
import { bedsLabel, commuteLabel, downloadSummary, landlordQuestions, money } from "../data/demo";
import type { DemoContext } from "../screens";
import { Emoji } from "../components/BrandUi";
import { areaPhoto, areaPhotoAlt } from "./HomeCard";

/**
 * @summary "Before you decide" (Figma v4.1 · Decision 750:288). Replaces Decision() in screens.tsx.
 * Syntax: wrapper keyed by home id, so ticks and notes reset when another home is chosen.
 * Logic: selected home + a real "n of 4" count (four segments fill as you tick) → What to verify
 *   as icon rows with checkboxes → Next steps (notes, building, tour questions, verification) →
 *   save a summary → one fold for the fine print. Same features as before, fewer words.
 * Connection: App.tsx "decision" screen; downloadSummary and landlordQuestions in src/data/demo.ts.
 */
export function DecisionPage(context: DemoContext) {
  return <DecisionForHome key={context.home.id} context={context} />;
}

function DecisionForHome({ context }: { context: DemoContext }) {
  const { home, navigate, notify } = context;
  const items = [
    ["bar_chart", "Total move-in costs", "Rent, deposit, fees and utilities"],
    ["metro", "Commute and transit", commuteLabel(home)],
    ["clipboard", "Lease terms", "Length, subletting, renewal"],
    ["spiral_calendar", "Listing source and date", "Is it still available?"],
  ] as const;
  const [checked, setChecked] = useState<boolean[]>(items.map(() => false));
  const [notes, setNotes] = useState("");
  const [open, setOpen] = useState<"" | "notes" | "questions">("");
  const [verification, setVerification] = useState(false);
  const done = checked.filter(Boolean).length;
  /** Syntax: toggles one panel. Logic: only one of notes / questions is open at a time. */
  const toggle = (p: "notes" | "questions") => setOpen((o) => (o === p ? "" : p));
  return (
    <main className="page decision-v41">
      <header className="page-header">
        <h1>Before you decide</h1>
        <p className="supporting-text">What you know, what's unclear, and what to check next.</p>
      </header>

      {/* Section: selected home + progress count */}
      <div className="decision-top-v41">
        <article className="bento-card decision-home">
          <img src={areaPhoto(home.area)} alt={areaPhotoAlt(home.area)} />
          <div>
            <strong className="decision-price">{money(home.rent)} / mo</strong>
            <span className="supporting-text">{bedsLabel(home.beds)} · {home.area}</span>
            <button className="text-link" onClick={() => navigate("property")}>Back to the home →</button>
          </div>
        </article>
        <section className="nq-status decision-count" aria-label="Progress">
          <div className="nq-status-body">
            <strong className="big-number">{done} of {items.length}</strong>
            <span className="supporting-text">checks done</span>
            <div className="readiness-v41" role="img" aria-label={done + " of " + items.length + " checks done"}>
              {checked.map((v, i) => <span key={i} className={v ? "is-on" : ""} />)}
            </div>
            <span className="supporting-text">Your checklist, not a property rating.</span>
          </div>
        </section>
      </div>

      <div className="decision-bottom-v41">
        {/* Section: what to verify */}
        <article className="bento-card">
          <h3><Emoji name="check_mark_button" size={28} />What to verify</h3>
          <ul className="verify-rows">
            {items.map(([icon, label, hint], i) => (
              <li key={label}>
                <label>
                  <input
                    type="checkbox"
                    checked={checked[i]}
                    onChange={(e) => setChecked((old) => old.map((v, k) => (k === i ? e.target.checked : v)))}
                  />
                  <Emoji name={icon} size={24} />
                  <span><strong>{label}</strong><small>{hint}</small></span>
                </label>
              </li>
            ))}
          </ul>
        </article>

        {/* Section: next steps */}
        <article className="bento-card">
          <h3><Emoji name="speech_balloon" size={28} />Next steps</h3>
          <button className="step-row" aria-expanded={open === "notes"} onClick={() => toggle("notes")}>Save notes <span aria-hidden="true">→</span></button>
          {open === "notes" && (
            <label className="notes-field">
              <span className="sr-only">Your notes</span>
              <textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={3} placeholder="Your notes stay in this visit." />
            </label>
          )}
          <button className="step-row" onClick={() => navigate("landlords")}>Check the building <span aria-hidden="true">→</span></button>
          <button className="step-row" aria-expanded={open === "questions"} onClick={() => toggle("questions")}>Prepare tour questions <span aria-hidden="true">→</span></button>
          {open === "questions" && (
            <ul className="dot-list">{landlordQuestions.map((q) => <li key={q}>{q}</li>)}</ul>
          )}
          <button className="btn btn-primary" onClick={() => setVerification(true)}>Continue to verification</button>
          {verification && (
            <div className="verification-next" role="status">
              <strong>Bring these questions to your tour.</strong>
              <p>Ask for the lease, full costs, repair history and source dates. NestQ can't verify them for you.</p>
              <a href="https://www.boston.gov/departments/inspectional-services/inspecting-housing-boston" target="_blank" rel="noopener noreferrer">
                Boston housing inspections ↗
              </a>
            </div>
          )}
        </article>
      </div>

      <div className="page-actions">
        <button
          className="btn btn-secondary"
          onClick={() => {
            downloadSummary(home, [
              ...landlordQuestions,
              ...items.map(([, q], i) => (checked[i] ? "Reviewed: " : "Still to check: ") + q),
              ...(notes ? ["My note: " + notes] : []),
            ]);
            notify("Decision summary downloaded.");
          }}
        >
          Save decision summary
        </button>
        <a className="text-link" href="https://www.zillow.com/boston-ma/rentals/" target="_blank" rel="noopener noreferrer">
          Continue to an outside rental search ↗
        </a>
      </div>

      <details className="fold-row">
        <summary>No booking, payment or referral fee in this demo</summary>
        <p>NestQ doesn't take bookings or payments and earns nothing from outside links. Notes stay in this visit unless you save the summary.</p>
      </details>
    </main>
  );
}
