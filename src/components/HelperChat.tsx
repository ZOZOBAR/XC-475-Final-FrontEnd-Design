import { useEffect, useRef, useState } from "react";
import { useWebSearchOffered } from "../data/aiApi";
import { safeHttpUrl } from "../data/safe";
import { CHAT_MAX, setWebSearchOn, webSearchOn, type ChatMessage, type useChat } from "../data/chat";

/**
 * @summary The live Ask NestQ chat inside the helper panel (brief 12, part D).
 * Syntax: `useChat()` (src/data/chat.ts) holds the conversation and is called by AiHelper, which
 *   stays mounted, so the messages survive closing and reopening the panel. `HelperChat` draws it. `role="log"`
 *   with `aria-live="polite"` makes a screen reader read each new sentence without moving focus.
 * Logic: the visitor types a question (up to 500 characters). The answer arrives sentence by
 *   sentence, each one already checked by the server against NestQ's records. If a check fails
 *   the server says so and the whole answer is taken back and replaced by a plain explanation.
 *   If chat is switched off, over a limit or unreachable, the panel says "chat isn't available"
 *   and shows the written answers instead; the page never breaks. The browser sends ids, the
 *   persona and the question only: no listing facts and no earlier messages.
 * Connection: src/AiHelper.tsx; src/data/aiApi.ts askNestq(); backend/ai-chat.mjs. Styles:
 *   .helper-chat* in src/styles/redesign.css (sizes provisional: no Figma frame for the chat).
 */
const STARTERS = ["What are the lowest rents for a 1-bedroom in Allston?", "What do the records say about the home on this page?", "What should I ask the landlord before I visit?"];
const bedsLabel = (beds: number) => (beds === 0 ? "Studio" : beds + " bed");
// "2026-12-06" -> "Dec 6, 2026", read as a calendar date (UTC), so no time zone shifts the day.
const webDay = (date: string | null) => (date ? new Date(date + "T00:00:00Z").toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" }) : "no date given");

/**
 * @summary The bubbles of a conversation: questions on the right, answers on the left.
 * Syntax: a component of its own (brief 17) so the sidebar and an AI box with an inline chat
 *   draw messages with the same markup and classes; `openHome` is optional because a card that
 *   is already about one home has nowhere else to go.
 * Logic: unchanged from the sidebar: a withheld answer is a plain note, homes an answer looked
 *   at are links, web sources are listed as "Found on the web". New: `m.label` is one small
 *   line above a message saying what it is about (set when a card's conversation is carried
 *   into the sidebar).
 * Connection: HelperChat below; src/components/AiBox.tsx (`chat="inline"`).
 */
export function ChatMessages({ messages, openHome }: { messages: ChatMessage[]; openHome?: (id: string) => boolean }) {
  return (
    <>
    {messages.map((m) =>
        m.role === "user" ? (
          <p key={m.id} className="helper-chat-you">
            <span className="sr-only">You asked: </span>
            {m.text}
          </p>
        ) : (
          <div key={m.id} className={"helper-chat-answer" + (m.state === "removed" ? " is-removed" : "")}>
            {m.label && <p className="helper-chat-context">{m.label}</p>}
            {/* Brief 18 item 3. Syntax: `m.points` is set only on a message that stands for an AI
                box's short points. Logic: the visitor asked from those points, so the conversation
                opens with the same list they were reading (the box's own green-dot list), not the
                long review. Connection: useChat().dig() in src/data/chat.ts; .helper-chat-points
                in src/styles/redesign.css. */}
            {m.points ? (
              <ul className="dot-list helper-chat-points">
                {m.points.map((p) => (
                  <li key={p}>{p}</li>
                ))}
              </ul>
            ) : m.text ? <p>{m.text}</p> : <p className="helper-chat-wait" aria-hidden="true" />}
            {m.state === "done" && m.listings.length > 0 && (
              <ul className="helper-chat-homes" aria-label="Homes in this answer">
                {m.listings.map((l) => (
                  <li key={l.id}>
                    <button type="button" className="helper-chat-link" onClick={() => openHome?.(l.id)}>
                      {l.address ?? l.area} · {bedsLabel(l.beds)} · ${l.rent.toLocaleString("en-US")}
                    </button>
                  </li>
                ))}
              </ul>
            )}
            {/* Syntax: rendered only for an answer that searched (`m.web` is set by the server's
                "done" event). Logic (brief 13 D): every page the answer cited, as "Found on the
                web · site · date" ("Searched the web" for a page it read but did not cite),
                the site linking to the page in a new tab; the label is
                never "verified", which on NestQ means a City record match. An answer that
                searched but cited no page says so. Answers from NestQ's records show nothing.
                Connection: webAnswerParts() in backend/ai-chat.mjs; .helper-chat-web styles. */}
            {m.state === "done" && m.web && (
              <ul className="helper-chat-web" aria-label="Found on the web">
                {m.web.length === 0 ? (
                  <li>Searched the web · no page cited</li>
                ) : (
                  m.web.map((s) => (
                    <li key={s.url}>
                      {s.cited === false ? "Searched the web" : "Found on the web"} ·{" "}
                      {/* Syntax: safeHttpUrl() gives the address back only when it is http(s), else undefined (plain text).
                          Logic: a web-search result's address comes from the internet through the Worker; the Worker and
                          aiApi.ts already keep https only, and this is the same guard every other data link uses.
                          Connection: src/data/safe.ts; docs/security-review.md (December 10). */}
                      <a href={safeHttpUrl(s.url)} target="_blank" rel="noopener noreferrer" title={s.title}>
                        {s.site}
                        <span className="sr-only"> (opens in a new tab)</span>
                      </a>{" "}
                      · {webDay(s.date)}
                    </li>
                  ))
                )}
              </ul>
            )}
          </div>
        ),
      )}
    </>
  );
}

export function HelperChat({ chat, openHome, fallback }: { chat: ReturnType<typeof useChat>; openHome: (id: string) => boolean; fallback: React.ReactNode }) {
  const [draft, setDraft] = useState("");
  const [error, setError] = useState("");
  const log = useRef<HTMLDivElement>(null);
  const box = useRef<HTMLTextAreaElement>(null);
  // Brief 13 D: the switch shows only when the Worker offers web search; the choice is remembered.
  const webOffered = useWebSearchOffered();
  const [web, setWeb] = useState(webSearchOn);
  /* Syntax: effect on the message list. Logic: keep the newest sentence in view inside the log.
     Connection: the log is the only scrolling part of the panel. */
  useEffect(() => {
    const el = log.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [chat.messages, chat.status]);

  function send(text: string) {
    const question = text.trim();
    if (!question) {
      setError("Type a question first.");
      box.current?.focus();
      return;
    }
    if (chat.busy) return;
    setError("");
    setDraft("");
    void chat.ask(question.slice(0, CHAT_MAX));
  }

  return (
    <div className="helper-chat">
      {/* Logic (Ved, Dec 8): no source line and no data notice here; the panel opens straight
          into the conversation. The one entry point to "What NestQ saves" is the site footer
          link (src/App.tsx). */}
      {/* Section: the conversation. Syntax: role="log" announces additions politely.
          Logic: questions on the right, answers on the left; an answer that failed a check is
          shown as a plain note, never as the answer. Links open homes the answer looked at.
          Connection: useChat() messages. */}
      <div className="helper-chat-log" ref={log} role="log" aria-live="polite" aria-label="Conversation" tabIndex={0}>
        {chat.messages.length === 0 && !chat.unavailable && (
          <div className="helper-chat-empty">
            <p className="supporting-text">Ask about homes and neighbourhoods in the areas NestQ covers. Or start with one of these:</p>
            <div className="helper-questions">
              {STARTERS.map((q) => (
                <button key={q} type="button" className="helper-question" onClick={() => send(q)}>
                  {q}
                </button>
              ))}
            </div>
          </div>
        )}
        <ChatMessages messages={chat.messages} openHome={openHome} />
        {chat.unavailable && (
          <div className="helper-chat-unavailable">
            <p role="status">{chat.unavailable}</p>
            {fallback}
          </div>
        )}
      </div>
      <p className="helper-chat-status" role="status" aria-live="polite">
        {chat.status}
      </p>
      {/* Section: the question box. Syntax: a real form; Enter sends, Shift+Enter makes a new
          line. Logic: a visible label, a format hint as the placeholder, a character count, and
          a Send button that is never disabled (an empty send explains itself instead).
          Connection: send() above; the 500 limit is CHAT.maxChars in backend/ai-chat.mjs. */}
      <form
        className="helper-chat-form"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          send(draft);
        }}
      >
        {/* Syntax: a button with role="switch" and aria-checked is a real on/off control for
            screen readers; it is a button, so the form never submits from it (type="button").
            Logic (Ved, Dec 8): web search is on by default and the visitor can turn it off here;
            the choice is kept in this browser and sent with every question. Hidden when the
            Worker's AI_WEB_SEARCH switch is off. Connection: webSearchOn() in src/data/chat.ts. */}
        {webOffered && (
          <button
            type="button"
            role="switch"
            aria-checked={web}
            className="helper-web-switch"
            onClick={() => {
              setWebSearchOn(!web);
              setWeb(!web);
            }}
          >
            <span className="helper-web-track" aria-hidden="true" />
            <span>Search the web when NestQ's records don't have it</span>
          </button>
        )}
        <label htmlFor="helper-chat-box">Your question</label>
        <textarea
          id="helper-chat-box"
          ref={box}
          rows={2}
          maxLength={CHAT_MAX}
          value={draft}
          placeholder="2 beds near BU under $3,000"
          aria-describedby="helper-chat-hint"
          aria-invalid={error ? true : undefined}
          onChange={(e) => {
            setDraft(e.target.value);
            if (error) setError("");
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault();
              send(draft);
            }
          }}
        />
        <div className="helper-chat-meta">
          <p id="helper-chat-hint" className={error ? "helper-chat-error" : "supporting-text"} role={error ? "alert" : undefined}>
            {error || draft.length + " / " + CHAT_MAX}
          </p>
          <div className="helper-chat-actions">
            {chat.messages.length > 0 && (
              <button type="button" className="helper-chat-link" onClick={chat.reset} aria-disabled={chat.busy || undefined}>
                New chat
              </button>
            )}
            <button type="submit" className="helper-chat-send" aria-disabled={chat.busy || undefined}>
              {chat.busy ? "Answering…" : "Send"}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}
