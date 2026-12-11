import { useEffect, useRef, useState, type ReactNode } from "react";
import { NestqBird } from "./BrandUi";
import { ChatMessages } from "./HelperChat";
import type { ChatMessage } from "../data/chat";

/**
 * @summary What an AI box needs to hold a conversation inside itself (brief 17 A3).
 * Syntax: plain data and callbacks; the box that owns the conversation (useChat) passes them.
 * Logic: `moved` is true after "Continue in sidebar": the conversation is then in Ask NestQ,
 *   so the box stops taking questions and says where it went. `onRestart` starts a new one here.
 * Connection: built by ListingReviewCard.tsx from src/data/chat.ts useChat().
 */
export type AiBoxThread = {
  messages: ChatMessage[];
  busy: boolean;
  status: string;
  unavailable: string;
  moved: boolean;
  onContinue: () => void;
  onRestart: () => void;
};

/**
 * @summary The shared AI box (brief 13): a few short points, "Dig deeper", and a small question box.
 * Syntax: a presentational component; the page passes the points and what to do on a click.
 *   `points === null` draws the loading bars. `live` says whether the Ask NestQ chat exists in
 *   this build and right now (both switches on); `onDig(question?)` opens it.
 * Logic: every AI box on the site looks and behaves the same:
 *   1. 2 to 4 points, one line each, in Siyu's green-dot list, so the box can be scanned.
 *   2. "Dig deeper" opens the Ask NestQ panel with the full answer behind the points as NestQ's
 *      first message; the visitor carries on from there.
 *   3. A small question box. Typing a question and pressing Enter opens the panel and sends
 *      the question there. Since brief 18 (item 3) the panel then opens on what the visitor was
 *      reading: these points as NestQ's first message, then the question (see dig() in
 *      src/data/chat.ts for what the server is given). One conversation, never a second
 *      chat inside the card (Ved's choice offered in brief 13; reasons in the PR).
 *   When the chat is not available (AI off for this build or the server), there is nowhere to
 *   continue a conversation: "Dig deeper" opens the full text inside the card instead, and the
 *   question box is not drawn.
 *   The points list keeps the height of four lines whatever it holds, so swapping the rules'
 *   points for the AI's never moves what is below.
 *   The source line is "Powered by Claude" when Claude wrote the points, and "From NestQ's
 *   records" when the rules did. No disclaimer lines (Ved, brief 13 part E).
 *   Brief 17 (roof card only, today): `chat="inline"` keeps the conversation INSIDE the box.
 *   "Dig deeper" and a typed question are answered in a small log under the points, the
 *   visitor can keep asking there, and "Continue in sidebar" carries the whole conversation
 *   into Ask NestQ. The default, `chat="sidebar"`, is the behaviour above, unchanged; a page
 *   adopts the inline chat with this one prop plus a `thread`.
 *   NEW SURFACE: no Figma frame; sizes provisional; reuses .bento-card, .dot-list, .btn. Needs Siyu.
 * Connection: src/components/ListingReviewCard.tsx (and, next, the tour, Compare and
 *   Neighborhoods boxes). Styles: .ai-box in src/styles/redesign-pages.css.
 */
export function AiBox({
  id,
  title,
  points,
  byClaude,
  live,
  fullText,
  askLabel,
  onDig,
  notice,
  placeholder = "Is heat included?",
  sourceLine,
  chat = "sidebar",
  thread,
  children,
}: {
  id: string;
  title: string;
  points: string[] | null;
  byClaude: boolean;
  live: boolean;
  fullText: string | null;
  askLabel: string;
  onDig: (question?: string) => void;
  notice?: ReactNode;
  /** Brief 13 PR 3: an example question for this box (each page has its own). */
  placeholder?: string;
  /** Brief 18 item 5: the source line in full, when neither of the two usual ones is the whole truth. */
  sourceLine?: string;
  /** Where a conversation happens: in the Ask NestQ sidebar (default) or inside this box. */
  chat?: "sidebar" | "inline";
  /** The conversation to draw when `chat` is "inline". */
  thread?: AiBoxThread;
  children?: ReactNode;
}) {
  const [draft, setDraft] = useState("");
  const [error, setError] = useState("");
  const [inline, setInline] = useState(false);
  const inBox = chat === "inline" && live && thread !== undefined;
  const started = inBox && thread.messages.length > 0;
  /* Syntax: effect on the message list. Logic: keep the newest sentence in view.
     Connection: .ai-box-thread. */
  const log = useRef<HTMLDivElement>(null);
  useEffect(() => {
    // The box never scrolls by itself (no scroll area inside a scroll area): the page or card
    // that holds it brings the newest message into view.
    log.current?.lastElementChild?.scrollIntoView({ block: "nearest" });
  }, [thread?.messages, thread?.status]);
  /** Syntax: a form submit handler. Logic: an empty question says so instead of doing nothing.
   *  Connection: onDig() with the question; the panel sends it after the full answer. */
  const ask = () => {
    const q = draft.trim();
    if (!q) {
      setError("Type a question first.");
      return;
    }
    if (inBox && thread.busy) return; // one question at a time, as in the sidebar
    setError("");
    setDraft("");
    onDig(q.slice(0, 500));
  };
  return (
    <article className="bento-card ai-box" aria-labelledby={id + "-title"} aria-busy={points === null}>
      <h3 id={id + "-title"}>
        <NestqBird size={32} />
        {title}
      </h3>
      {/* Section: the points. Syntax: a list, or the shared loading bars while nothing is known
          yet. Logic: the list reserves four lines, so a swap never moves the rest of the card. */}
      {points === null ? (
        <div className="nq-skeleton ai-box-points" role="status" aria-busy="true">
          <span className="sr-only">Loading</span>
          <span /><span /><span />
        </div>
      ) : (
        <ul className="dot-list ai-box-points">
          {points.map((p) => (
            <li key={p}>{p}</li>
          ))}
        </ul>
      )}
      {notice}
      {/* Section: actions. Logic: "Dig deeper" is the one button; the source line sits beside it. */}
      <div className="ai-box-actions">
        <button
          type="button"
          className="btn btn-secondary"
          aria-expanded={live ? undefined : inline}
          onClick={() => (live ? onDig() : setInline(!inline))}
          disabled={points === null || started}
        >
          {/* Syntax: a span holding Siyu's bird, unchanged. Logic (Ved, Dec 8, PR 4): a light disc
              behind the 22 px bird so it reads as a mark, not a speck; a trial for Siyu.
              Connection: .nq-bird-disc in redesign-pages.css. */}
          {(live || !inline) && (
            <span className="nq-bird-disc" aria-hidden="true">
              <NestqBird size={22} />
            </span>
          )}
          {live || !inline ? "Dig deeper" : "Show less"}
        </button>
        <span className="supporting-text ai-box-source">{sourceLine ?? (byClaude ? "Powered by Claude" : "From NestQ's records")}</span>
      </div>
      {!live && inline && fullText && <p className="ai-box-full">{fullText}</p>}
      {/* Section: the conversation inside the box (chat="inline"). Syntax: role="log" announces
          new messages politely; the same bubbles as the sidebar (ChatMessages). Logic: drawn once
          something was asked. A withheld answer is the same soft note the sidebar shows.
          "Continue in sidebar" hands the conversation over; after that this box says where it is. */}
      {started && (
        <>
          <div className="ai-box-thread" ref={log} role="log" aria-live="polite" aria-label="Conversation about this home">
            {/* Brief 18 item 3. Syntax: filter() drops the message that stands for the points.
                Logic: in the box the points are already on screen just above, so the thread starts
                with the visitor's question; the message stays in the conversation and is the first
                thing shown after "Continue in sidebar". Connection: useChat().dig() in chat.ts. */}
            <ChatMessages messages={thread.messages.filter((m) => !m.points)} />
            {thread.unavailable && <p className="ai-box-unavailable" role="status">{thread.unavailable}</p>}
          </div>
          <p className="helper-chat-status" role="status" aria-live="polite">
            {thread.status}
          </p>
          <div className="ai-box-thread-actions">
            {thread.moved ? (
              <>
                <span className="supporting-text">This conversation is open in Ask NestQ.</span>
                <button type="button" className="text-link" onClick={thread.onRestart}>
                  Start a new one here
                </button>
              </>
            ) : (
              <button type="button" className="btn btn-secondary" onClick={() => !thread.busy && thread.onContinue()} aria-disabled={thread.busy || undefined}>
                Continue in sidebar
              </button>
            )}
          </div>
        </>
      )}
      {/* Section: the question box. Syntax: a real form with a visible label; Enter submits.
          Logic: drawn only when the chat can take the question. Connection: ask() above. */}
      {live && !(inBox && thread.moved) && (
        <form
          className="ai-box-ask"
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            ask();
          }}
        >
          <label htmlFor={id + "-ask"}>{askLabel}</label>
          <div className="ai-box-ask-row">
            <input
              id={id + "-ask"}
              type="text"
              maxLength={500}
              value={draft}
              placeholder={placeholder}
              aria-invalid={error ? true : undefined}
              aria-describedby={error ? id + "-ask-error" : undefined}
              onChange={(e) => {
                setDraft(e.target.value);
                if (error) setError("");
              }}
            />
            <button type="submit" className="btn btn-secondary" aria-disabled={(inBox && thread.busy) || undefined}>
              {inBox && thread.busy ? "Answering…" : "Ask"}
            </button>
          </div>
          {error && (
            <p id={id + "-ask-error"} className="ai-box-error" role="alert">
              {error}
            </p>
          )}
        </form>
      )}
      {children}
    </article>
  );
}
