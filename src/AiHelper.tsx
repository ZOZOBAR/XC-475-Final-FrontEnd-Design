import { useEffect, useRef, useState } from "react";
import type { Screen } from "./screens";
import { AnimatePresence, motion } from "motion/react";
import { NestqBird } from "./components/BrandUi";
import { useAiApiOn } from "./data/aiApi";
import { HelperChat } from "./components/HelperChat";
import { useChat, type ChatPage } from "./data/chat";
import { SIDEBAR, clampWidth, setAssistantOpen, setAssistantWidth, useAssistant } from "./data/assistant";

/**
 * @summary Ask NestQ: a dot in the bottom-right corner that opens a docked sidebar (brief 13 part A).
 * Syntax: open/closed and width live in src/data/assistant.ts (remembered between visits);
 *   `--assistant-w` is a CSS variable on <html> that the page reads to make room.
 * Logic (Ved, Dec 8): on a window 1,120 px or wider the panel docks on the right and the page
 *   makes room: the shell gets right padding equal to the panel's width, so the centred content
 *   column first uses up its empty side margins, keeps its size while it can, then narrows and
 *   reflows; it stays centred in the space left and never sits under the panel. The top bar
 *   recentres; the map redraws through its own ResizeObserver. Open, close and drag animate
 *   for 200 ms (none while dragging, so the edge follows the pointer). Width: a quarter of the
 *   window, 320 to 560 px (always leaving the page 800 px), dragged from the left edge or set with the arrow keys.
 *   Narrower, the panel is a full-width sheet over the page; nothing moves under it.
 *   Closed until the visitor opens it, then open across pages until they close it. Two modes:
 *   1. The AI API is off for this build (the live site today): the answers are fixed, written
 *      text and the panel says "Scripted preview". Asking a question shows its answer; the
 *      action button moves to the page that helps with it. Nothing about this mode changed.
 *   2. The AI API is on (brief 12, part D): the panel is a live chat (HelperChat). If the chat
 *      is unavailable, the same written answers are shown under a note saying so.
 * Connection: rendered once by App.tsx after the footer; `navigate` is App's screen setter;
 *   `page` says which screen, listing and shortlist the visitor has; `openHome` opens a listing.
 *   Styles: .helper* and .assistant-* in src/styles/redesign.css; the padding rule on .app-shell.
 *   NEW SURFACE (docked sidebar): no Figma frame, sizes provisional; needs Siyu's review.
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

/** The slide's timing, shared by the panel and (in CSS) the page's padding: 280 ms, ease-out
 *  cubic-bezier(0.2, 0, 0, 1). Change both together (src/styles/redesign.css :root). */
const SLIDE = { duration: 0.28, ease: [0.2, 0, 0, 1] as [number, number, number, number] };

export function AiHelper({ navigate, page, openHome }: { navigate: (s: Screen) => void; page: ChatPage; openHome: (id: string) => boolean }) {
  /* Syntax: open/closed lives in src/data/assistant.ts, not in local state. Logic (brief 13):
     an AI box anywhere on the page can open this panel with its full answer ("Dig deeper").
     Connection: digDeeper() in src/data/assistant.ts; AiBox.tsx. */
  const { open, seq, seed, width, handSeq, handoff } = useAssistant();
  const setOpen = setAssistantOpen;
  /* Syntax: the window width as state, updated on resize. Logic: decides docked or sheet, the
     default width (a quarter of the window) and the widest the panel may be: it leaves at least
     800 px for the page (SIDEBAR.minPage), so the top bar and the page's desktop layout fit.
     Connection: the CSS variable effect and the drag handle below. */
  const [vw, setVw] = useState(() => window.innerWidth);
  useEffect(() => {
    const onResize = () => setVw(window.innerWidth);
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);
  const docked = vw >= SIDEBAR.dockFrom;
  const widest = Math.max(SIDEBAR.min, Math.min(SIDEBAR.max, vw - SIDEBAR.minPage));
  const w = Math.min(widest, width ?? clampWidth(vw * SIDEBAR.share));
  /* Syntax: style.setProperty on <html>. Logic: 0px when closed or on a phone, so the page is
     exactly as before; the panel's width when docked open. Connection: `.app-shell` padding and
     `.top-nav` right edge in src/styles/redesign.css. */
  useEffect(() => {
    document.documentElement.style.setProperty("--assistant-w", open && docked ? w + "px" : "0px");
  }, [open, docked, w]);
  useEffect(() => () => document.documentElement.style.setProperty("--assistant-w", "0px"), []);
  /* Syntax: pointer capture keeps the drag going when the pointer leaves the handle; the class
     on <html> turns transitions off while dragging. Logic: width = distance from the pointer to
     the window's right edge, clamped; saved once, on release. Connection: .assistant-resize. */
  const startDrag = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    const handle = e.currentTarget;
    handle.setPointerCapture(e.pointerId);
    document.documentElement.classList.add("assistant-dragging");
    let last = w;
    const move = (ev: PointerEvent) => {
      last = Math.min(widest, window.innerWidth - ev.clientX);
      setAssistantWidth(last, false);
    };
    const end = () => {
      handle.removeEventListener("pointermove", move);
      handle.removeEventListener("pointerup", end);
      handle.removeEventListener("pointercancel", end);
      document.documentElement.classList.remove("assistant-dragging");
      setAssistantWidth(last);
    };
    handle.addEventListener("pointermove", move);
    handle.addEventListener("pointerup", end);
    handle.addEventListener("pointercancel", end);
  };
  /** Syntax: the window-splitter keys. Logic: arrows move the edge 24 px, Home/End jump to the
   *  narrowest/widest. Connection: the separator's onKeyDown. */
  const keyResize = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const step: Record<string, number> = { ArrowLeft: w + 24, ArrowRight: w - 24, Home: SIDEBAR.min, End: widest };
    if (!(e.key in step)) return;
    e.preventDefault();
    setAssistantWidth(Math.min(widest, step[e.key]));
  };
  const panelRef = useRef<HTMLElement>(null);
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
  /* Syntax: the same pattern as the effect above, keyed on `handSeq`. Logic (brief 17 A4): a
     conversation started in the map's roof card arrives here whole; the chat adopts its id and
     messages, so it continues instead of starting again. Connection: continueInSidebar(). */
  const adopted = useRef(0);
  useEffect(() => {
    if (!live || !handoff || handSeq === adopted.current) return;
    adopted.current = handSeq;
    chat.adopt(handoff);
  }, [live, handSeq, handoff, chat]);
  /* Syntax: effect with cleanup. Logic: Esc closes the panel. Docked, the page beside it stays
     usable, so Esc closes it only when focus is inside it; as a phone sheet it covers the page,
     so Esc anywhere closes it. Connection: window keydown. */
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && (!docked || panelRef.current?.contains(document.activeElement)) && setAssistantOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, docked]);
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
    <>
      {/* Syntax: AnimatePresence + motion.aside; SLIDE is the shared timing. Logic (Ved, Dec 8:
          "like the Gemini panel in Chrome"): the panel slides in from the edge in 280 ms with a
          gentle ease-out while the page's padding eases over by the same width on the same curve
          (the CSS variable animates with identical timing), so it reads as one motion; closing
          plays it backwards. The contents fade in just after the panel lands and fade out first
          on close, so nothing pops. Reduce Motion: Motion skips the slide (MotionConfig in
          App.tsx) and the CSS skips the padding ease; only the short fade stays.
          Connection: --assistant-w (effect above); :root transition in src/styles/redesign.css. */}
      <AnimatePresence>
      {open && (
        <motion.aside
          key="panel"
          ref={panelRef}
          className={"helper-panel assistant-sidebar " + (docked ? "is-docked" : "is-sheet")}
          aria-label="Ask NestQ"
          style={docked ? { width: w } : undefined}
          /* Docked: the slide is pure CSS, `translateX(100% - var(--assistant-w))`, so the panel
             and the page read the SAME animated variable and cannot drift apart (a separate JS
             slide ran up to 108 px ahead of the page in the frame test). Motion only keeps the
             panel mounted for the 280 ms close (a near-invisible opacity change of that length).
             As a phone sheet there is no page movement, so Motion slides it. */
          initial={docked ? false : { x: "100%" }}
          animate={docked ? { opacity: 1 } : { x: 0 }}
          exit={docked ? { opacity: 0.999, transition: { duration: SLIDE.duration } } : { x: "100%" }}
          transition={SLIDE}
        >
          {/* Section: the drag edge. Syntax: role="separator" with aria-value* is the ARIA window
              splitter; tabIndex makes it reachable by keyboard. Logic: drawn only when docked. */}
          {docked && (
            <div
              className="assistant-resize"
              role="separator"
              aria-orientation="vertical"
              aria-label="Resize Ask NestQ"
              aria-valuemin={SIDEBAR.min}
              aria-valuemax={widest}
              aria-valuenow={w}
              tabIndex={0}
              onPointerDown={startDrag}
              onKeyDown={keyResize}
            />
          )}
          {/* Section: the contents, faded in after the slide (delay ≈ the slide's settle). */}
          <motion.div
            className="assistant-body"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1, transition: { delay: 0.2, duration: 0.18, ease: "easeOut" } }}
            exit={{ opacity: 0, transition: { duration: 0.1 } }}
          >
          <header>
            <h2>
              <NestqBird size={30} />
              Ask NestQ
            </h2>
            <button className="icon-button" aria-label="Close NestQ helper" onClick={() => setOpen(false)}>
              ✕
            </button>
          </header>
          {/* Syntax: one of two bodies. Logic: `written` is the fixed questions and answers; it is
              the whole panel when the AI API is off, and the fallback inside the chat when the
              chat is unavailable. Connection: HelperChat in src/components/HelperChat.tsx. */}
          {live ? (
            <HelperChat
              chat={chat}
              /* Syntax: `docked` is computed above from the window width.
                 Logic: a home link in an answer opens that home. Docked, the panel sits beside
                 the page, so it stays open next to the home. As a sheet it covers the page and
                 would hide the home just opened, so it closes there; the conversation is kept
                 and is back when the dot is tapped. Connection: App's openHome. */
              openHome={(id) => {
                const opened = openHome(id);
                if (opened && !docked) setOpen(false);
                return opened;
              }}
              fallback={written}
            />
          ) : (
            <>
              <span className="info-tag">Scripted preview, not live AI</span>
              {written}
            </>
          )}
          </motion.div>
        </motion.aside>
      )}
      </AnimatePresence>
      {/* Section: the dot. Logic: shown only while the panel is closed; the panel's own ✕ closes
          it (the dot would sit on top of the docked panel). Dec 8: the NestQ bird replaces the
          sparkle (NestqBird, public/brand/nestq-bird.svg). */}
      {!open && (
        <div className="helper">
          <motion.button
            whileTap={{ scale: 0.94 }}
            className="helper-dot"
            aria-label="Open NestQ helper"
            aria-expanded={false}
            onClick={() => setOpen(true)}
          >
            <NestqBird size={34} />
          </motion.button>
        </div>
      )}
    </>
  );
}
