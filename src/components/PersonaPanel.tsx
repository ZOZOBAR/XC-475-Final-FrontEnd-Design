import { useEffect, useRef, useState, type FormEvent } from "react";
import { personaItems, type PersonaItem } from "../../backend/persona.mjs";
import { clearPersona, recordSignal, usePersona, WORDS_MAX } from "../data/persona";
import { readParagraph } from "../data/aiApi";
import { DataNotice, WhatNestqSaves } from "./DataNotice";

/**
 * @summary "What NestQ thinks you want": the visible, editable persona (brief 12, part B).
 * Syntax: a native <dialog> opened with showModal(), which traps focus, closes on Esc and gives
 *   focus back to the button that opened it. `usePersona()` re-renders the list whenever the
 *   persona changes. `provisional` in the styles marks sizes not measured from Figma.
 * Logic: a slide-over from the right edge (a short task that should not leave the page). It
 *   lists every item NestQ holds, says where each came from ("You said" or "Guessed from 2 homes
 *   you saved"), and lets the visitor remove any one. Below the list the visitor can add a few
 *   words of their own; a model reads them when the new API is on, rules otherwise, and whatever was
 *   understood appears in the list, where it can be removed. Reset asks first, inside the same
 *   panel (never a second dialog on top), names what will be removed, and focuses Cancel.
 *   Points are explained in words in a fold; they are never shown as a score of the person.
 *   NEW SURFACE: needs Siyu's review.
 * Connection: opened through `context.openPersona()` (App.tsx) from Explore's status card.
 *   `onRemove` is App's handler, which also puts the matching Explore filter back so the removed
 *   answer does not return. Data: src/data/persona.ts → backend/persona.mjs. Styles:
 *   .persona-panel in src/styles/redesign-pages.css.
 */
// Kept between openings so closing the panel by accident does not lose a half-written sentence.
let draft = "";

export function PersonaPanel({ onClose, onRemove, onAnswer, showSaves = false }: { onClose: () => void; onRemove: (key: string) => void; onAnswer: () => void; showSaves?: boolean }) {
  // True once the visitor asks for the list from inside the panel; `showSaves` covers arriving through a link elsewhere.
  const [savesAsked, setSavesAsked] = useState(0);
  const dialog = useRef<HTMLDialogElement>(null);
  const cancel = useRef<HTMLButtonElement>(null);
  const persona = usePersona();
  const [words, setWords] = useState(draft);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [confirming, setConfirming] = useState(false);
  const [reading, setReading] = useState(false);
  /* Syntax: effect on mount with a cleanup that runs when the panel is removed. Logic: open as a
     modal dialog, and remember the button that opened it. App.tsx removes the panel from the
     page as soon as it closes, which is before the browser would hand focus back by itself, so
     the cleanup returns focus to that button (if it is still on the page).
     Connection: the <dialog> below; the "See what NestQ thinks you want" buttons. */
  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    dialog.current?.showModal();
    return () => {
      if (opener?.isConnected) opener.focus();
    };
  }, []);
  /* Syntax: effect keyed on the confirm step. Logic: the safe choice has the focus first. */
  useEffect(() => {
    if (confirming) cancel.current?.focus();
  }, [confirming]);
  // `now` is read once per render so the list and its "guessed from" lines agree with each other.
  const items = personaItems(persona, new Date().toISOString());
  const remove = (item: PersonaItem) => {
    onRemove(item.key);
    setNotice("Removed “" + item.label + "”.");
  };
  /** Syntax: form submit handler. Logic: the button is always clickable; an empty box explains
   *  what to write instead of doing nothing. The sentence is read by a model or by rules (parseFreeText) and
   *  the count of things understood is announced; nothing is guessed from words it does not know.
   *  Connection: recordSignal({ type: "freeText" }) in src/data/persona.ts. */
  const read = async (e: FormEvent) => {
    e.preventDefault();
    if (reading) return;
    const text = words.trim();
    if (!text) {
      setError("Write a few words first, like “quiet studio near Northeastern under $2,500”.");
      return;
    }
    const before = personaItems(persona, new Date().toISOString()).filter((i) => i.source === "said").map((i) => i.label);
    // Brief 12, PR 3: when the new API is on, a model reads the words and the server checks the
    // result; `answers` is null when it is off or unavailable, and the rules read them instead.
    setReading(true);
    const reading_ = await readParagraph(text); // null when the AI features are off: the rules read it
    setReading(false);
    const next = recordSignal(reading_ ? { type: "freeText", text, answers: reading_.answers } : { type: "freeText", text });
    const added = personaItems(next, new Date().toISOString()).filter((i) => i.source === "said" && !before.includes(i.label)).length;
    setNotice(
      added
        ? "Added " + added + (added === 1 ? " thing" : " things") + " from your words. Check the list above."
        : "Saved your words, but we couldn't pick out a budget, size, place or priority. Try naming one.",
    );
    draft = "";
    setWords("");
  };
  return (
    <dialog ref={dialog} className="persona-panel" aria-labelledby="persona-title" onCancel={onClose} onClose={onClose}>
      <header className="persona-head">
        <h2 id="persona-title">What NestQ thinks you want</h2>
        <button className="icon-button" aria-label="Close" title="Close (Esc)" onClick={onClose}>✕</button>
      </header>
      {confirming ? (
        /* Section: reset confirmation, in place of the list. Syntax: role="alertdialog" content
           inside the same dialog. Logic: names exactly what is removed; Cancel is focused; Esc
           closes the panel without resetting. Connection: clearPersona() in src/data/persona.ts. */
        <div className="persona-confirm" role="group" aria-labelledby="persona-confirm-title">
          <h3 id="persona-confirm-title">Reset what NestQ thinks you want?</h3>
          <p>
            This removes {items.length === 1 ? "the 1 item" : "all " + items.length + " items"} in the list, your own words, and the
            record of homes you opened and saved that guesses are made from. Your shortlist and filters stay.
          </p>
          <div className="page-actions">
            <button ref={cancel} className="btn btn-secondary" onClick={() => setConfirming(false)}>Cancel</button>
            <button
              className="btn persona-danger"
              onClick={() => {
                clearPersona();
                setConfirming(false);
                setNotice("Reset. NestQ holds nothing about what you want.");
              }}
            >
              Reset everything
            </button>
          </div>
        </div>
      ) : (
        <>
          <p className="supporting-text">Remove anything that's wrong. What you say always replaces a guess.</p>
          {/* Section: the list. Syntax: one <li> per item from personaItems(). Logic: the label,
              then where it came from in plain words, then its own Remove button (44px target).
              Connection: backend/persona.mjs personaItems(); onRemove → App.tsx. */}
          {items.length ? (
            <ul className="persona-items">
              {items.map((item) => (
                <li key={item.key}>
                  <div>
                    <strong>{item.label}</strong>
                    <span>{item.because}</span>
                  </div>
                  <button className="text-link" aria-label={"Remove " + item.label} onClick={() => remove(item)}>Remove</button>
                </li>
              ))}
            </ul>
          ) : (
            /* Section: empty state. Logic: says what fills the list and offers the quickest way. */
            <div className="persona-empty">
              <p>Nothing yet. Answer five short questions, write a few words below, or save a home, and it shows up here.</p>
              <button className="btn btn-primary" onClick={onAnswer}>Answer five questions</button>
            </div>
          )}
          {persona.paragraph && (
            <p className="persona-words">
              <span>Your words: “{persona.paragraph}”</span>{" "}
              <button className="text-link" aria-label="Remove your words" onClick={() => { onRemove("paragraph"); setNotice("Removed your words."); }}>Remove</button>
            </p>
          )}
          {/* Section: the visitor's own words. Syntax: a <form> so Enter in the button submits; a
              visible <label>; the error replaces the hint in the same slot and clears on typing.
              Logic: optional free text, limited to 1,000 characters, with a reminder not to add
              personal details. Connection: read() above. */}
          <form className="persona-form" onSubmit={read} noValidate>
            <label htmlFor="persona-words">Tell NestQ more, in your own words</label>
            <textarea
              id="persona-words"
              rows={3}
              maxLength={WORDS_MAX}
              value={words}
              aria-describedby="persona-words-hint"
              aria-invalid={error ? true : undefined}
              onChange={(e) => {
                draft = e.target.value;
                setWords(e.target.value);
                setError("");
              }}
            />
            {error ? (
              <p id="persona-words-hint" className="form-error" role="alert">{error}</p>
            ) : (
              <p id="persona-words-hint" className="supporting-text">For example: a quiet 2 bed near BU under $2,800. Leave out your name and address.</p>
            )}
            <button className="btn btn-secondary" aria-busy={reading}>{reading ? "Reading…" : "Read my words"}</button>
          </form>
          <p className="persona-notice" role="status" aria-live="polite">{notice}</p>
          {/* Section: how guesses work. Logic: the rules in plain words, folded by default. They
              are called points on purpose: plain sums, nothing to do with an AI model.
              Connection: POINTS and POINT_RULES in backend/persona.mjs (same numbers). */}
          <details className="fold-row fold-outline">
            <summary>How guesses work</summary>
            <p>
              NestQ adds up points for what you do here: 5 for saving a home, 3 for comparing one, 1 for opening one, 1 or 2 for
              reading one for a while, and half a point for looking at an area. Points halve every 7 days. A guess appears only
              when one answer has at least 5 points and 40% of the points for that question. Only the list above is used to
              describe what you want; the points themselves are never shared with an AI model.
            </p>
          </details>
          {/* Section: the data notice. Syntax: a fold with the full list, then the one-sentence
              notice in the footer whose link opens that fold. Logic (brief 12): say what is
              saved where the data is collected, and let the visitor read exactly what the
              tables hold. `key` remounts the fold so the link works every time it is pressed.
              Connection: src/components/DataNotice.tsx; backend/saved-data.mjs. */}
          <WhatNestqSaves key={savesAsked} open={showSaves || savesAsked > 0} />
          <footer className="persona-foot">
            <DataNotice onOpen={() => setSavesAsked((n) => n + 1)} />
            {/* Logic: Reset is offered only when there is something to reset. */}
            {(items.length > 0 || persona.paragraph || persona.events.length > 0) && (
              <button className="text-link persona-reset" onClick={() => setConfirming(true)}>Reset</button>
            )}
          </footer>
        </>
      )}
    </dialog>
  );
}
