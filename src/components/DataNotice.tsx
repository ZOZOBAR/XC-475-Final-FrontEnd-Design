import { useEffect, useRef } from "react";
import { BROWSER_ONLY_SENTENCE, SAVED, SAVED_NOTES, SAVED_SENTENCE } from "../../backend/saved-data.mjs";
import { useAiApiOn } from "../data/aiApi";

/**
 * @summary The data notice: one sentence where data is first collected, and the list it links to.
 * Syntax: two components. `DataNotice` is a paragraph with a link-styled button; `onOpen` opens
 *   the persona panel at the list. `WhatNestqSaves` is a native <details> fold; `open` (true
 *   when the visitor came through the link) opens it, scrolls it into view and focuses its
 *   heading line so keyboard and screen-reader users land on it.
 * Logic: the sentence must be true whatever the two switches are (the site build's
 *   VITE_AI_API and the server's AI_ENABLED). Only when BOTH are on does the browser send
 *   answers, clicks and chat messages to be saved: the sentence then says so and the list
 *   names every table. In every other combination nothing is sent, so the sentence says the
 *   answers stay in this browser. The list's wording
 *   lives in backend/saved-data.mjs, next to a test that compares it with the migrations.
 * Connection: used in the survey's first step (src/HomeStory.tsx), the chat panel
 *   (src/components/HelperChat.tsx) and the persona panel (src/components/PersonaPanel.tsx).
 *   Styles: .data-notice and .saves-list in src/styles/redesign-pages.css (sizes provisional).
 */
export function DataNotice({ onOpen }: { onOpen: () => void }) {
  // Both switches on (this build and the server): see useAiApiOn() in src/data/aiApi.ts.
  const aiOn = useAiApiOn();
  return (
    <p className="data-notice">
      {aiOn ? SAVED_SENTENCE : BROWSER_ONLY_SENTENCE}{" "}
      <button type="button" className="data-notice-link" onClick={onOpen}>
        What NestQ saves
      </button>
    </p>
  );
}

export function WhatNestqSaves({ open }: { open: boolean }) {
  const fold = useRef<HTMLDetailsElement>(null);
  const aiOn = useAiApiOn();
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
      {aiOn ? (
        <div className="saves-list">
          <p>NestQ's server saves these, under a random id with no name or email:</p>
          <dl>
            {SAVED.map((item) => (
              <div key={item.table}>
                <dt>{item.title}</dt>
                <dd>{item.text}</dd>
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
