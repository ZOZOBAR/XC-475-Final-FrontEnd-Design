import { useEffect, useRef, useState } from "react";
import { CHAT_MAX, type useChat } from "../data/chat";
import { DataNotice } from "./DataNotice";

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

export function HelperChat({ chat, openHome, fallback, openDataNotice }: { chat: ReturnType<typeof useChat>; openHome: (id: string) => boolean; fallback: React.ReactNode; openDataNotice: () => void }) {
  const [draft, setDraft] = useState("");
  const [error, setError] = useState("");
  const log = useRef<HTMLDivElement>(null);
  const box = useRef<HTMLTextAreaElement>(null);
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
      <p className="helper-chat-source">Written by AI from NestQ's records, and checked against them. Information, not advice.</p>
      {/* Logic: the data notice sits where chat messages are first collected (brief 12).
          Connection: src/components/DataNotice.tsx; the link opens the persona panel's list. */}
      <DataNotice onOpen={openDataNotice} />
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
        {chat.messages.map((m) =>
          m.role === "user" ? (
            <p key={m.id} className="helper-chat-you">
              <span className="sr-only">You asked: </span>
              {m.text}
            </p>
          ) : (
            <div key={m.id} className={"helper-chat-answer" + (m.state === "removed" ? " is-removed" : "")}>
              {m.text ? <p>{m.text}</p> : <p className="helper-chat-wait" aria-hidden="true" />}
              {m.state === "done" && m.listings.length > 0 && (
                <ul className="helper-chat-homes" aria-label="Homes in this answer">
                  {m.listings.map((l) => (
                    <li key={l.id}>
                      <button type="button" className="helper-chat-link" onClick={() => openHome(l.id)}>
                        {l.address ?? l.area} · {bedsLabel(l.beds)} · ${l.rent.toLocaleString("en-US")}
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          ),
        )}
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
