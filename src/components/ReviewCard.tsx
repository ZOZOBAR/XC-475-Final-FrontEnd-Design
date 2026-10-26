import { useState } from "react";
import { demoReview, type Scope } from "../data/landlordLab";
import { Segmented } from "./Segmented";

/** Syntax: state chooses one script; the pure adapter supplies source-based facts.
 * Logic: show a useful answer immediately. Changing scope remounts this card.
 * Connection: shared by the full lab and neighborhood context on renter pages. */
export function ReviewCard({
  title = "A little context before you decide",
  scope,
  initialMode = "Renter",
  lens = "reports",
}: {
  title?: string;
  scope: Scope;
  initialMode?: string;
  lens?: string;
}) {
  const [mode, setMode] = useState(initialMode);
  const [version, setVersion] = useState(0);
  const review = demoReview(scope, mode, version, lens);
  return (
    <section className="lab-review human-review" aria-label={title}>
      <div className="lab-review-heading">
        <span className="mono">✦ AI review preview</span>
        <small>Scripted · not live AI</small>
      </div>
      <h2>{title}</h2>
      <Segmented
        label="Review perspective"
        options={["Renter", "City staff", "Owner", "Researcher"]}
        value={mode}
        onChange={(next) => {
          setMode(next);
          setVersion(0);
        }}
      />
      <div className="lab-answer context-answer" role="status">
        <strong>{review.fact}</strong>
        <p>{review.story}</p>
        <p className="review-question">
          <span className="mono">Ask next</span>
          {review.question}
        </p>
        <small>{review.basis}</small>
      </div>
      <button
        className="lab-generate"
        onClick={() => setVersion((v) => (v + 1) % 4)}
      >
        Show another example →
      </button>
      <small>Example {version + 1} of 4</small>
    </section>
  );
}
