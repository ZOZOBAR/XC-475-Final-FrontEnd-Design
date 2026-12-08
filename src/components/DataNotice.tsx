import { useEffect, useRef } from "react";
import { SAVED, SAVED_NOTES } from "../../backend/saved-data.mjs";
import { ACTIVITY_EVENTS } from "../../backend/activity.mjs";
import { useAiApiState } from "../data/aiApi";

/**
 * @summary "What NestQ saves": the full list of what is kept, and where.
 * Syntax: `WhatNestqSaves` is a native <details> fold; `open` (true when the visitor came
 *   through the site footer's link) opens it, scrolls it into view and focuses its heading line
 *   so keyboard and screen-reader users land on it.
 * Logic: the list must be true whatever the two switches are (the site build's VITE_AI_API and
 *   the server's AI_ENABLED). Only when BOTH are on does the browser send answers, clicks and
 *   chat messages to be saved: the list then names every table. In every other combination
 *   nothing is sent and it says so. Until the server has answered it shows one short line. The
 *   wording lives in backend/saved-data.mjs, next to a test that compares it with the
 *   migrations. Dec 8 (Ved): the one-sentence notice that sat in the survey, the chat and this
 *   panel is gone; the site footer's "What NestQ saves" link is the one entry point.
 * Connection: rendered in src/components/PersonaPanel.tsx; opened from the footer in
 *   src/App.tsx (openDataNotice). Styles: .saves-list in src/styles/redesign-pages.css.
 */
export function WhatNestqSaves({ open }: { open: boolean }) {
  const fold = useRef<HTMLDetailsElement>(null);
  const ai = useAiApiState();
  /* Syntax: effect on mount. Logic: arriving through the link opens the fold and brings it into
     view; otherwise it stays closed until the visitor opens it. Connection: App's saves flag. */
  useEffect(() => {
    const el = fold.current;
    if (!open || !el) return;
    el.open = true;
    el.scrollIntoView({ block: "start" });
    el.querySelector("summary")?.focus();
  }, [open]);
  return (
    <details ref={fold} id="what-nestq-saves" className="fold-row fold-outline saves-fold">
      <summary>What NestQ saves</summary>
      {/* Logic: three bodies. While the server has not answered, one short line and neither
          list, for the same reason as the sentence above. Connection: useAiApiState(). */}
      {ai === "waiting" ? (
        <div className="saves-list">
          <p role="status">Checking what this site saves…</p>
        </div>
      ) : ai === "on" ? (
        <div className="saves-list">
          <p>NestQ's server saves these, under a random id with no name or email:</p>
          <dl>
            {SAVED.map((item) => (
              <div key={item.table}>
                <dt>{item.title}</dt>
                <dd>
                  {item.text}
                  {/* Syntax: a native fold inside the "What you do on the site" entry only.
                      Logic: the full list of actions that can be saved, one plain line each,
                      read from the same catalogue the server uses to decide what it stores,
                      so the list cannot fall behind the code.
                      Connection: ACTIVITY_EVENTS in backend/activity.mjs; .saves-events in
                      src/styles/redesign-pages.css. */}
                  {item.table === "activity" && (
                    <details className="saves-events">
                      <summary>Every action that can be saved ({ACTIVITY_EVENTS.length})</summary>
                      <ul>
                        {ACTIVITY_EVENTS.map((e) => (
                          <li key={e.name}>{e.text}</li>
                        ))}
                      </ul>
                    </details>
                  )}
                </dd>
              </div>
            ))}
          </dl>
          <ul>
            {SAVED_NOTES.map((note) => (
              <li key={note}>{note}</li>
            ))}
          </ul>
        </div>
      ) : (
        <div className="saves-list">
          <p>
            On this site today nothing about you is sent to NestQ's server. Your answers, what you click and the homes you save stay in this
            browser. Reset clears them, and so does clearing this site's data in your browser.
          </p>
          <p>NestQ does not ask for your name, email, phone number or home address.</p>
        </div>
      )}
    </details>
  );
}
