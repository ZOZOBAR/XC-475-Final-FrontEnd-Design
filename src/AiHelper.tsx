import { useEffect, useRef, useState } from "react";
import type { Screen } from "./screens";
import { AnimatePresence, motion } from "motion/react";
import { Emoji } from "./components/BrandUi";
import { layoutSoft } from "./motion/presets";
import { useAiApiOn } from "./data/aiApi";
import { HelperChat } from "./components/HelperChat";
import { useChat, type ChatPage } from "./data/chat";
import { setAssistantOpen, useAssistant } from "./data/assistant";

/**
 * @summary The AI helper: a dot in the bottom-right corner that opens a small panel.
 * Syntax: `open` is local state; Escape closes it through a keydown listener added only while open.
 * Logic: closed until the visitor opens it, then open across pages until they close it (Figma 08 · AI helper). Two modes:
 *   1. The AI API is off for this build (the live site today): the answers are fixed, written
 *      text and the panel says "Scripted preview". Asking a question shows its answer; the
 *      action button moves to the page that helps with it. Nothing about this mode changed.
 *   2. The AI API is on (brief 12, part D): the panel is a live chat (HelperChat). If the chat
 *      is unavailable, the same written answers are shown under a note saying so.
 * Connection: rendered once by App.tsx after the footer; `navigate` is App's screen setter;
 *   `page` says which screen, listing and shortlist the visitor has; `openHome` opens a listing.
 *   Styles: .helper* in src/styles/redesign.css. Removing it removes only the dot.
 */
const answers: { q: string; a: string; go?: Screen; label?: string }[] = [
  {
    q: "Is this rent normal for the area?",
    a: "Compare it with the other homes in the same area on Explore. Our homes are real posts from September 2026, so treat them as a guide, not today's market.",
    go: "explore",
    label: "Open Explore",
  },
  {
    q: "What should I ask the landlord?",
    a: "Ask who handles repairs at night, when the heating was last serviced, and whether any city report was about this unit. Landlords shows what was recorded at an address.",
    go: "landlords",
    label: "Check a building",
  },
  {
    q: "Which area is quieter?",
    a: "Each neighborhood guide has a 'How it feels' section. In Fenway, the West Fens side is calmer than the blocks around the ballpark.",
    go: "neighborhoods",
    label: "See neighborhoods",
  },
];

export function AiHelper({ navigate, page, openHome, openDataNotice }: { navigate: (s: Screen) => void; page: ChatPage; openHome: (id: string) => boolean; openDataNotice: () => void }) {
  /* Syntax: open/closed lives in src/data/assistant.ts, not in local state. Logic (brief 13):
     an AI box anywhere on the page can open this panel with its full answer ("Dig deeper").
     Connection: digDeeper() in src/data/assistant.ts; AiBox.tsx. */
  const { open, seq, seed } = useAssistant();
  const setOpen = setAssistantOpen;
  const [picked, setPicked] = useState<number | null>(null);
  // Syntax: read once per mount. Logic: the build setting (or the test switch) picks the mode.
  // Live chat only when both switches are on (this build and the server); otherwise the
  // scripted preview. Connection: useAiApiOn() in src/data/aiApi.ts.
  const live = useAiApiOn();
  // The chat's state lives here, not in the panel, so it survives closing and reopening.
  const chat = useChat(page);
  /* Syntax: effect keyed on `seq`, which goes up with every "Dig deeper". Logic: put the box's
     full answer into the conversation (and send the visitor's question, if they typed one).
     Only in live mode: the scripted preview has no conversation to add to. A ref remembers the
     last seed handled, so a redraw never adds it twice. Connection: useChat().dig(). */
  const handled = useRef(0);
  useEffect(() => {
    if (!live || !seed || seq === handled.current) return;
    handled.current = seq;
    void chat.dig(seed);
  }, [live, seq, seed, chat]);
  /* Syntax: effect with cleanup. Logic: Esc closes the panel. Connection: window keydown. */
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setAssistantOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);
  /* Logic (Dec 7, Ved): the panel no longer closes when the page changes. A visitor can keep the
     chat open while moving between pages, with the conversation in place; only the dot, the
     ✕ and Esc close it. Connection: AiHelper is rendered once by App.tsx, outside the pages,
     so `open` and useChat() both survive a page change (tests/ask-nestq-chat.spec.ts). */
  const item = picked === null ? null : answers[picked];
  const written = (
    <>
      {item ? (
        <div className="helper-answer">
          <p>{item.a}</p>
          {item.go && (
            <button
              className="text-link"
              onClick={() => {
                setOpen(false);
                navigate(item.go!);
              }}
            >
              {item.label} →
            </button>
          )}
        </div>
      ) : (
        <p className="supporting-text">Pick a question to see a short answer.</p>
      )}
      <div className="helper-questions">
        {answers.map((x, i) => (
          <button
            key={x.q}
            className="helper-question"
            aria-pressed={picked === i}
            onClick={() => setPicked(i)}
          >
            {x.q}
          </button>
        ))}
      </div>
    </>
  );
  return (
    <div className="helper">
      {/* Syntax: AnimatePresence + motion.section. Logic: the panel grows out of the dot (scale
          from its bottom-right corner) and shrinks back into it on close. Connection: the dot. */}
      <AnimatePresence>
      {open && (
        <motion.section
          key="panel"
          className="helper-panel"
          role="dialog"
          aria-label="Ask NestQ"
          style={{ transformOrigin: "bottom right" }}
          initial={{ opacity: 0, scale: 0.4, y: 24 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.4, y: 24 }}
          transition={layoutSoft}
        >
          <header>
            <h2>Ask NestQ</h2>
            <button className="icon-button" aria-label="Close" onClick={() => setOpen(false)}>
              ✕
            </button>
          </header>
          {/* Syntax: one of two bodies. Logic: `written` is the fixed questions and answers; it is
              the whole panel when the AI API is off, and the fallback inside the chat when the
              chat is unavailable. Connection: HelperChat in src/components/HelperChat.tsx. */}
          {live ? (
            <HelperChat
              chat={chat}
              /* Syntax: matchMedia asks the browser whether the window is phone width right now.
                 Logic: a home link in an answer opens that home. On a wide screen the panel sits
                 in the corner, so it stays open beside the home. On a phone the panel covers
                 most of the screen and would hide the home just opened, so it closes there; the
                 conversation is kept and is back when the dot is tapped.
                 Connection: App's openHome; 740px is the phone breakpoint in redesign.css. */
              openHome={(id) => {
                const opened = openHome(id);
                if (opened && window.matchMedia("(max-width: 740px)").matches) setOpen(false);
                return opened;
              }}
              fallback={written}
              openDataNotice={openDataNotice}
            />
          ) : (
            <>
              <span className="info-tag">Scripted preview, not live AI</span>
              {written}
            </>
          )}
        </motion.section>
      )}
      </AnimatePresence>
      <motion.button
        whileTap={{ scale: 0.94 }}
        className={"helper-dot" + (open ? " is-open" : "")}
        aria-label={open ? "Close NestQ helper" : "Open NestQ helper"}
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        {/* Syntax: Fluent sparkles when closed, a plain ✕ when open. Logic: v4.1 uses Fluent 3D
            icons instead of drawn symbols; the ✕ stays text so it reads as "close".
            Connection: public/design/emoji/sparkles_3d.png. */}
        {open ? <span className="helper-close" aria-hidden="true">✕</span> : <Emoji name="sparkles" size={30} />}
      </motion.button>
    </div>
  );
}
