import { useEffect, useState } from "react";
import type { Screen } from "./screens";
import { AnimatePresence, motion } from "motion/react";
import { layoutSoft } from "./motion/presets";

/**
 * @summary The AI helper: a dot in the bottom-right corner that opens a small panel.
 * Syntax: `open` is local state; Escape closes it through a keydown listener added only while open.
 * Logic: closed by default on every page (Figma 08 · AI helper). AI generation is paused, so the
 *   answers are fixed, written text and the panel says "Scripted preview". Asking a question
 *   shows its answer; the action button moves to the page that helps with it.
 * Connection: rendered once by App.tsx after the footer; `navigate` is App's screen setter.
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

export function AiHelper({ navigate }: { navigate: (s: Screen) => void }) {
  const [open, setOpen] = useState(false);
  const [picked, setPicked] = useState<number | null>(null);
  /* Syntax: effect with cleanup. Logic: Esc closes the panel. Connection: window keydown. */
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);
  /* Syntax: effect with cleanup. Logic: the panel closes when the page changes, so it never
     covers a new page by itself. Connection: App changes location.hash on navigate. */
  useEffect(() => {
    const onHash = () => setOpen(false);
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);
  const item = picked === null ? null : answers[picked];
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
          <span className="info-tag">Scripted preview, not live AI</span>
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
        <motion.svg
          width="22"
          height="22"
          viewBox="0 0 24 24"
          aria-hidden="true"
          animate={{ rotate: open ? 45 : 0 }}
          transition={layoutSoft}
        >
          <path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8L12 3z" fill="currentColor" />
          <path d="M18.5 15l.7 2 2 .7-2 .7-.7 2-.7-2-2-.7 2-.7.7-2z" fill="currentColor" />
        </motion.svg>
      </motion.button>
    </div>
  );
}
