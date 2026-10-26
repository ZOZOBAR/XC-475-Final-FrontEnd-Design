import { useRef, useEffect, useState } from "react";
import {
  defaultPreferences,
  demoAreas,
  parsePreferences,
  type Preferences,
} from "../data/demo";
import { Button } from "./UI";

/** Syntax: a ref points to the native dialog; effect runs when it mounts.
 * Logic: native showModal traps focus; user confirms editable fields before use.
 * Connection: no API is called. App receives validated numeric/area preferences. */
export function PreferencesDialog({
  current,
  onApply,
  onClose,
}: {
  current: Preferences;
  onApply: (p: Preferences) => void;
  onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [draft, setDraft] = useState(current);
  const [sentence, setSentence] = useState(
    "Near BU and the T, under $3,000, within 25 minutes. I prefer quieter evenings.",
  );
  const [notice, setNotice] = useState("");
  useEffect(() => {
    dialog.current?.showModal();
  }, []);
  return (
    <dialog
      ref={dialog}
      className="preferences-dialog"
      onCancel={onClose}
      onClose={onClose}
      aria-labelledby="preferences-title"
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          onApply(draft);
        }}
      >
        <div className="dialog-top">
          <span className="mono muted">YOUR RENTER PROFILE</span>
          <Button kind="text" onClick={onClose} aria-label="Close preferences">
            ✕
          </Button>
        </div>
        <h2 id="preferences-title">TELL US WHAT MATTERS.</h2>
        <p>Start with a sentence. Check the labels before exploring.</p>
        <label>
          Your preferences
          <textarea
            aria-label="Your preferences"
            value={sentence}
            onChange={(e) => setSentence(e.target.value)}
            rows={3}
          />
        </label>
        <Button
          kind="outline"
          onClick={() => {
            setDraft(parsePreferences(sentence, draft));
            setNotice(
              "Demo labels extracted. Edit the fields below. Unspecified values stay unchanged.",
            );
          }}
        >
          EXTRACT DEMO LABELS →
        </Button>
        <p className="mono muted">RULE-BASED PREVIEW / NO LIVE AI CALL</p>
        <p role="status" className="form-notice">
          {notice}
        </p>
        <div className="form-grid">
          <label>
            Maximum monthly rent ($)
            <input
              type="number"
              min="1"
              max="20000"
              step="1"
              required
              value={draft.budget}
              onChange={(e) =>
                setDraft({ ...draft, budget: Number(e.target.value) })
              }
            />
          </label>
          <label>
            Maximum commute (minutes)
            <input
              type="number"
              min="1"
              max="120"
              required
              value={draft.commute}
              onChange={(e) =>
                setDraft({ ...draft, commute: Number(e.target.value) })
              }
            />
          </label>
        </div>
        <label>
          Area
          <select
            aria-label="Area"
            value={draft.area}
            onChange={(e) => setDraft({ ...draft, area: e.target.value })}
          >
            {demoAreas.map((a) => (
              <option key={a}>{a}</option>
            ))}
          </select>
        </label>
        <label className="check-label">
          <input
            type="checkbox"
            checked={draft.quiet}
            onChange={(e) => setDraft({ ...draft, quiet: e.target.checked })}
          />{" "}
          I prefer a quieter area
        </label>
        <p className="small muted">
          Noise is not verified. This preference prompts a question rather than
          hiding homes.
        </p>
        <div className="action-row">
          <Button type="submit">APPLY & EXPLORE →</Button>
          <Button
            kind="text"
            onClick={() => {
              setDraft(defaultPreferences);
              setNotice("Default BU demo preferences restored.");
            }}
          >
            RESET
          </Button>
        </div>
      </form>
    </dialog>
  );
}
