import { useEffect, useRef, useState } from "react";
import { meaningfulChange, personaFacts, reviewListing, type PersonaFacts, type Review } from "../../backend/persona.mjs";
import type { ListingEvidence } from "../data/listingEvidence";
import { getPersona, usePersona } from "../data/persona";
import { aiReady, fetchReview, useAiApiOn } from "../data/aiApi";
import { reviewPoints } from "../data/boxRules";
import { continueInSidebar, digDeeper } from "../data/assistant";
import { useChat } from "../data/chat";
import { AiBox } from "./AiBox";
import { AboutYouLink } from "./AboutYouLink";

/**
 * @summary The review on a listing page, as an AI box (brief 12 part C, reshaped by brief 13).
 * Syntax: `shown` is what is on screen now; `shownFacts` is the persona it was written for;
 *   `pending` is a personal version that arrived while the visitor was reading. `usePersona()`
 *   re-renders when the persona changes; `meaningfulChange()` compares the two. `useRef` holds
 *   a counter so an answer that arrives late for an older request is ignored, and the time the
 *   card first came into view.
 * Logic:
 *   1. At once, the rule-written points from the records (no waiting, no blank card).
 *   2. Then ask the NestQ API (only when both AI switches are on). With no persona it returns
 *      the general box (shared by every visitor); with one, a personal box. Either way, 2 to 4
 *      points and the full review behind them, checked against the records by the server.
 *      If AI is off, slow, capped or its answer fails the checks, the rules' points stay.
 *   3. Text never changes under someone reading it: the AI points replace the rules' points
 *      only if the card has been in view for less than READ_MS. After that, a "Show it" button
 *      offers the new version. The points list keeps its height either way.
 *   4. When the persona changes in a way that matters, an "Update review" button appears; one
 *      click, a hover or a long read does not make it appear.
 *   5. "Dig deeper" (or a question typed in the box) opens Ask NestQ with the full review as
 *      its first message (src/data/assistant.ts). The records are listed in a fold under it.
 *   NEW SURFACE: no Figma frame; sizes provisional. Needs Siyu's review.
 * Connection: rendered by src/pages/PropertyPage.tsx for real listings; data from
 *   src/data/aiApi.ts (POST /api/ai/review) and backend/persona.mjs; opens the persona panel
 *   through `openPersona`. Styles: .review-card and .ai-box in src/styles/redesign-pages.css.
 */
type Shown = { source: "ai" | "summary" | "rules"; points: string[]; byClaude: boolean; text: string; reason: string | null; review: Review };
const READ_MS = 3000;

/** Syntax: string join. Logic: the full review when only rules are available: the headline,
 *  one sentence per thing the visitor asked for, then what is not known. The server writes the
 *  same text for "Dig deeper" (digRoute in backend/ai-chat.mjs). */
const rulesText = (r: Review) => [r.headline, ...r.fits.map((f) => f.text), r.unknowns.length ? "Not known: " + r.unknowns.join(" ") : ""].filter(Boolean).join(" ");

/**
 * Brief 17 A3 and A4 (roof card): two optional props.
 * Syntax: `chat` is passed straight to AiBox; `subject` is one short line naming the home.
 * Logic: with `chat="inline"` the conversation happens inside this box. It is a real Ask NestQ
 *   conversation with its own id on the server (useChat): the first "Dig deeper" or question
 *   stores the full review as NestQ's first message (the same /api/ai/dig call the sidebar
 *   makes), then questions go to /api/ai/chat with this listing as the page. Same endpoints,
 *   caps and checker as the sidebar. "Continue in sidebar" gives that conversation's id and
 *   messages to the sidebar, labelled with `subject`, so it carries on there. Without the prop
 *   (the listing page) nothing changes: useChat() is created but never sends anything.
 * Connection: src/map/RoofCard.tsx passes both; AiBox.tsx draws the thread; assistant.ts
 *   continueInSidebar(); src/AiHelper.tsx adopts it.
 */
export function ListingReviewCard({ evidence, openPersona, chat = "sidebar", subject }: { evidence: ListingEvidence; openPersona: () => void; chat?: "sidebar" | "inline"; subject?: string }) {
  const talk = useChat({ screen: "neighborhoods", listingId: evidence.listingId, shortlist: [] });
  const [moved, setMoved] = useState(false);
  const persona = usePersona();
  const live = useAiApiOn();
  /* Syntax: lazy initial state (the function runs once). Logic: the rules' version is ready
     before the first paint, so the card is never empty. */
  const [shown, setShown] = useState<Shown>(() => {
    const review = reviewListing(getPersona(), evidence);
    return { source: "rules", points: reviewPoints(review, evidence), byClaude: false, text: rulesText(review), reason: null, review };
  });
  const [shownFacts, setShownFacts] = useState<PersonaFacts | null>(null);
  const [pending, setPending] = useState<Shown | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const request = useRef(0);
  const card = useRef<HTMLDivElement>(null);
  const seenAt = useRef<number | null>(null);

  /* Syntax: IntersectionObserver calls back when the card enters or leaves the screen.
     Logic: remember when at least half of it first came into view; that is when reading can
     start. Connection: `reading()` below. */
  useEffect(() => {
    const el = card.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting && seenAt.current === null) seenAt.current = Date.now();
    }, { threshold: 0.5 });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  const reading = () => seenAt.current !== null && Date.now() - seenAt.current > READ_MS;

  /** Syntax: async, no state changes: it only returns what to show. Logic: read the persona at
   *  the moment of asking, try the API, fall back to the browser's rules.
   *  Connection: show() below. */
  const ask = async () => {
    const current = getPersona();
    const facts = personaFacts(current, new Date().toISOString());
    const on = await aiReady();
    const answer = on ? await fetchReview(evidence.listingId, current, facts.guesses) : null;
    const review = answer?.review ?? reviewListing(current, evidence);
    const next: Shown = {
      source: answer?.source ?? "rules",
      points: answer?.points ?? reviewPoints(review, evidence),
      byClaude: Array.isArray(answer?.points),
      text: answer?.text ?? rulesText(review),
      reason: answer ? answer.reason : on ? "unreachable" : null,
      review,
    };
    return { facts, wait: answer?.reason === "wait", next };
  };
  /** Syntax: `id` marks this request so a newer one wins. Logic: a first answer replaces the
   *  rules' points unless the visitor is already reading; an update (a click) always replaces.
   *  Connection: the effect and the Update button below. */
  const show = (isUpdate: boolean) => {
    const id = ++request.current;
    return ask().then(({ facts, wait, next }) => {
      if (id !== request.current) return;
      setBusy(false);
      if (isUpdate && wait) {
        setNotice("Reviews update at most every few seconds. Try again shortly.");
        return;
      }
      setShownFacts(facts);
      if (!isUpdate && next.byClaude && reading()) {
        setPending(next);
        return;
      }
      setShown(next);
      setPending(null);
      if (isUpdate) setNotice("Review updated.");
    });
  };
  /* Syntax: effect keyed on the listing (the listing page is re-created for each home).
     Logic: one request per listing opened; a persona change alone never reloads it. */
  useEffect(() => {
    const counter = request;
    void show(false);
    return () => {
      counter.current++;
    };
  }, [evidence.listingId]); // eslint-disable-line react-hooks/exhaustive-deps

  const stale = shownFacts ? meaningfulChange(shownFacts, personaFacts(persona, new Date().toISOString())).length > 0 : false;
  const personal = shown.review.basedOn.length > 0 || shown.source === "ai";
  return (
    <div className="review-card" ref={card}>
      <AiBox
        id="review"
        title={personal ? "How this home fits what you want" : "About this home"}
        points={shown.points}
        byClaude={shown.byClaude}
        // Brief 18 item 5. Syntax: undefined keeps AiBox's own two labels. Logic: when the general
        // box could not be written, the server sends the summary Claude wrote ahead of time as the
        // full text and no points, so the points here are the rules' ("from NestQ's records") and
        // the text behind "Dig deeper" is Claude's. The line says both instead of only the first.
        sourceLine={shown.source === "summary" && !shown.byClaude ? "Points from NestQ's records · full review written by Claude" : undefined}
        live={live}
        fullText={shown.text}
        askLabel="Ask about this home"
        chat={chat}
        thread={{
          messages: talk.messages,
          busy: talk.busy,
          status: talk.status,
          unavailable: talk.unavailable,
          moved,
          onContinue: () => {
            if (talk.busy) return;
            // The first message says which home this is, so the sidebar never reads as a new chat.
            continueInSidebar({ conversationId: talk.conversationId(), listingId: evidence.listingId, messages: talk.messages.map((m, i) => (i === 0 && subject ? { ...m, label: subject } : m)) });
            setMoved(true);
          },
          onRestart: () => {
            talk.reset();
            setMoved(false);
          },
        }}
        onDig={(question) => {
          // Brief 18 item 3: `points` are what is on screen now; with a typed question they are the
          // conversation's first message instead of the full review (useChat().dig in chat.ts).
          const seed = { kind: "review" as const, listingId: evidence.listingId, text: shown.text, points: shown.points, question };
          if (chat !== "inline" || !live) return digDeeper(seed);
          // Inline: the first step puts the full review into the conversation; later questions just ask.
          if (talk.messages.length === 0) void talk.dig(seed);
          else if (question) void talk.ask(question);
        }}
        notice={
          <>
            {/* Section: a personal version that arrived while the visitor was reading. */}
            {pending && (
              <div className="review-update">
                {/* Brief 18 item 5: only a personal version ("ai") is "written for what you want";
                    the general one, which a visitor with no stated wants gets, says what it is. */}
                <span>{pending.source === "ai" ? "A version written for what you want is ready." : "A version written by Claude is ready."}</span>
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => {
                    setShown(pending);
                    setPending(null);
                  }}
                >
                  Show it
                </button>
              </div>
            )}
            {/* Section: update. Logic: offered, never automatic, and only for a meaningful change. */}
            {stale && !pending && (
              <div className="review-update">
                <span>What NestQ thinks you want has changed since this was written.</span>
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => {
                    setBusy(true);
                    setNotice("");
                    void show(true);
                  }}
                >
                  {busy ? "Updating…" : "Update review"}
                </button>
              </div>
            )}
            <p className="review-notice" role="status" aria-live="polite">{notice}</p>
          </>
        }
      >
        {/* Section: the records. Syntax: a fold, closed at first (Siyu, Dec 7: less text first).
            Logic: every record the review was written from, then what is not known and what to
            ask. Connection: review.basics / unknowns / questions from backend/persona.mjs. */}
        <details className="fold-row fold-outline">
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
        {/* Brief 18 item 5. Syntax: AboutYouLink draws its line, or `fallback` when it does not apply.
            Logic: a visitor with no stated wants reads the general review; the same link to the
            persona panel then says so and offers to make it personal. Everyone else, and every
            AI-off build, keeps the link as it was. Connection: src/components/AboutYouLink.tsx. */}
        <AboutYouLink onOpen={openPersona} fallback={<button type="button" className="text-link" onClick={openPersona}>See what NestQ thinks you want</button>} />
      </AiBox>
    </div>
  );
}
