import { useEffect, useRef, useState } from "react";
import { meaningfulChange, personaFacts, reviewListing, type PersonaFacts, type Review } from "../../backend/persona.mjs";
import type { ListingEvidence } from "../data/listingEvidence";
import { getPersona, usePersona } from "../data/persona";
import { aiReady, fetchReview } from "../data/aiApi";
import { Emoji } from "./BrandUi";

/**
 * @summary The review on a listing page (brief 12, part C): AI-written when available, and
 *   always with the records it was written from underneath.
 * Syntax: `shown` is what is on screen now; `shownFacts` is the persona it was written for.
 *   `usePersona()` re-renders when the persona changes; `meaningfulChange()` compares the two.
 *   `useRef` holds a counter so an answer that arrives late for an older request is ignored.
 * Logic:
 *   1. On opening a listing, ask the NestQ API for a review (only when the site is built for the
 *      new Worker). With no persona the API returns the pre-written summary; with one, a
 *      personal review. If the API is off, slow, capped, over budget or its answer fails the
 *      checks, the rule-written review is shown instead, built in the browser from the same
 *      records. The card never shows an error and the page never waits on it.
 *   2. The text is labelled by who wrote it: AI, AI ahead of time, or fixed rules.
 *   3. The text is never swapped while someone is reading. When the persona changes in a way
 *      that matters (something the visitor said, the shortlist, a flipped guess), an "Update
 *      review" button appears; one click, a hover or a long read does not make it appear.
 *   4. The records are listed under the text, with what is unknown and what to ask.
 *   NEW SURFACE: no Figma frame; sizes are provisional and reuse the bento card. Needs Siyu's review.
 * Connection: rendered by src/pages/PropertyPage.tsx for real listings; data from
 *   src/data/aiApi.ts (POST /api/ai/review) and backend/persona.mjs; opens the persona panel
 *   through `openPersona`. Styles: .review-card in src/styles/redesign-pages.css.
 */
type Shown = { source: "ai" | "summary" | "rules"; text: string | null; reason: string | null; review: Review };

const VERDICT: Record<string, string> = { match: "Matches", mismatch: "Doesn't match", mixed: "Mixed", unknown: "Unknown" };
const LIMIT_REASONS = ["budget", "visitor_cap", "address_cap"];

/** Syntax: one sentence per source. Logic: the label says who wrote the text and, when rules
 *  stand in for AI, why, in plain words. Connection: the label line under the heading. */
function sourceLabel(shown: Shown): string {
  if (shown.source === "ai") return "Written by AI from the records below. It can be wrong, so check the records.";
  if (shown.source === "summary") return "Written by AI ahead of time from this listing's records. It can be wrong, so check the records.";
  if (shown.reason && LIMIT_REASONS.includes(shown.reason)) return "AI reviews have reached today's limit, so this one is written by fixed rules, not AI.";
  if (shown.reason === "model_unavailable" || shown.reason === "check_failed" || shown.reason === "unreachable") return "The AI review isn't available right now, so this one is written by fixed rules, not AI.";
  return "Written by fixed rules from the records below, not by AI.";
}

export function ListingReviewCard({ evidence, openPersona }: { evidence: ListingEvidence; openPersona: () => void }) {
  const persona = usePersona();
  const [shown, setShown] = useState<Shown | null>(null);
  const [shownFacts, setShownFacts] = useState<PersonaFacts | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  // Syntax: a constant start state. Logic (Dec 7, Siyu: fold by default, less text first): the
  // records start closed on every width; the summary line says how many there are.
  const [recordsOpen] = useState(false);
  const request = useRef(0);

  /** Syntax: async, no state changes: it only returns what to show. Logic: read the persona at
   *  the moment of asking, try the API, fall back to the browser's rules.
   *  Connection: show() below. */
  const ask = async () => {
    const current = getPersona();
    const facts = personaFacts(current, new Date().toISOString());
    // Both switches on? (Waits for the server's answer the first time.)
    const on = await aiReady();
    const answer = on ? await fetchReview(evidence.listingId, current, facts.guesses) : null;
    const rules: Shown = { source: "rules", text: null, reason: on ? "unreachable" : null, review: reviewListing(current, evidence) };
    return { facts, wait: answer?.reason === "wait", next: answer ? ({ source: answer.source, text: answer.text, reason: answer.reason, review: answer.review } as Shown) : rules };
  };
  /** Syntax: `id` marks this request so a newer one wins; state is set only after the answer
   *  arrives. Logic: a "wait" answer to an update (the once-a-minute limit) keeps the text
   *  already on screen. Connection: the effect and the Update button below. */
  const show = (isUpdate: boolean) => {
    const id = ++request.current;
    return ask().then(({ facts, wait, next }) => {
      if (id !== request.current) return;
      setBusy(false);
      if (isUpdate && wait) {
        setNotice("Reviews update at most once a minute. Try again shortly.");
        return;
      }
      setShown(next);
      setShownFacts(facts);
      if (isUpdate) setNotice("Review updated.");
    });
  };
  /* Syntax: effect keyed on the listing (the listing page is re-created for each home, so this
     card always starts empty). Logic: one review per listing opened; a persona change alone
     never reloads it (see `stale` below). Connection: show() above. */
  useEffect(() => {
    const counter = request;
    void show(false);
    // Leaving the page: a late answer for this listing must not be shown.
    return () => {
      counter.current++;
    };
  }, [evidence.listingId]); // eslint-disable-line react-hooks/exhaustive-deps

  const stale = shownFacts ? meaningfulChange(shownFacts, personaFacts(persona, new Date().toISOString())).length > 0 : false;
  const personal = shown ? shown.review.basedOn.length > 0 || shown.source === "ai" : false;
  return (
    <article className="bento-card review-card" aria-labelledby="review-title" aria-busy={busy}>
      <h3 id="review-title"><Emoji name="sparkles" size={28} />{personal ? "How this home fits what you want" : "About this home"}</h3>
      {!shown ? (
        /* Section: loading. Syntax: bars drawn by .nq-skeleton after 100 ms. Logic: the card
           keeps its place while the review loads; the rest of the page is already usable. */
        <div className="nq-skeleton" role="status" aria-busy="true">
          <span className="sr-only">Loading the review</span>
          <span /><span /><span /><span />
        </div>
      ) : (
        <>
          <p className="supporting-text review-source">{sourceLabel(shown)}</p>
          {personal && shown.review.basedOn.length > 0 && <p className="supporting-text">Based on what you told NestQ: {shown.review.basedOn.join(" · ")}.</p>}
          {/* Section: the text. Logic: the AI's prose when there is one; otherwise the rule-written
              headline and one line per thing the visitor asked for. */}
          {shown.text ? (
            <p className="review-text">{shown.text}</p>
          ) : (
            <>
              <p className="review-text">{shown.review.headline}</p>
              {shown.review.fits.length > 0 && (
                <ul className="review-fits">
                  {shown.review.fits.map((fit) => (
                    <li key={fit.topic + fit.text}><strong>{VERDICT[fit.verdict] ?? "Unknown"}.</strong> {fit.text}</li>
                  ))}
                </ul>
              )}
            </>
          )}
          {/* Section: update. Logic: offered, never automatic, and only for a meaningful change. */}
          {stale && (
            <div className="review-update">
              <span>What NestQ thinks you want has changed since this was written.</span>
              <button
                className="btn btn-secondary"
                onClick={() => {
                  setBusy(true);
                  setNotice("");
                  void show(true);
                }}
              >{busy ? "Updating…" : "Update review"}</button>
            </div>
          )}
          <p className="review-notice" role="status" aria-live="polite">{notice}</p>
          {/* Section: the records. Syntax: a fold; `open` is its starting state only, the visitor
              can open or close it. Logic: every record the review was written from, in the
              wording the data build gave it, then what is not known and what to ask. It starts
              open on desktop and closed on phone widths, where it would push the rest of the
              page far down (Ved, December 7). Connection: review.basics / unknowns / questions
              from backend/persona.mjs reviewListing(); the 740px line is the stylesheet's. */}
          <details className="fold-row fold-outline" open={recordsOpen}>
            <summary>Records this is based on ({shown.review.basics.length})</summary>
            <div className="review-records">
              <ul>
                {shown.review.basics.map((record) => (
                  <li key={record.topic + record.text}>{record.text}</li>
                ))}
              </ul>
              {shown.review.unknowns.length > 0 && (
                <>
                  <strong>Not known</strong>
                  <ul>{shown.review.unknowns.map((u) => <li key={u}>{u}</li>)}</ul>
                </>
              )}
              {shown.review.questions.length > 0 && (
                <>
                  <strong>Questions to ask</strong>
                  <ul>{shown.review.questions.map((q) => <li key={q}>{q}</li>)}</ul>
                </>
              )}
            </div>
          </details>
          <p className="supporting-text">{shown.review.disclaimer}</p>
          <button className="text-link" onClick={openPersona}>See what NestQ thinks you want</button>
        </>
      )}
    </article>
  );
}
