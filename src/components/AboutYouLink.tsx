import type { ReactNode } from "react";
import { describePersona, personaFacts } from "../../backend/persona.mjs";
import { useAiApiOn } from "../data/aiApi";
import { usePersona } from "../data/persona";

/**
 * @summary A quiet line under a general AI box: "This is the general version. Make this about you" (brief 18 item 5).
 * Syntax: `usePersona()` redraws when the persona changes; `describePersona()` lists what the
 *   visitor said and `personaFacts().guesses` what NestQ guessed; `fallback` is drawn instead
 *   when the line does not apply. The default click sends the window event App.tsx listens for.
 * Logic: someone who has not answered the questions still gets the AI review and the chat; the
 *   review is then the general one, shared by every visitor. This line says so in plain words
 *   and offers the way to make it personal (the panel with the five questions and the "in your
 *   own words" box). It is a link, never a gate: nothing waits on it. It is drawn only when the
 *   visitor has said nothing AND NestQ has guessed nothing (the server's own test for "no
 *   persona", personaInputs() in backend/ai-review.mjs), and only when AI is on, so an AI-off
 *   build looks exactly as before.
 * Connection: ListingReviewCard.tsx and PageAiBox.tsx draw it inside AiBox; the event
 *   "nestq:open-persona" is handled in src/App.tsx; styles: .ai-box-general in redesign-pages.css.
 *   NEW SURFACE: no Figma frame; reuses .supporting-text and .text-link. Needs Siyu's review.
 */
export function AboutYouLink({ onOpen, fallback = null }: { onOpen?: () => void; fallback?: ReactNode }) {
  const live = useAiApiOn();
  const persona = usePersona();
  const general = describePersona(persona).length === 0 && Object.values(personaFacts(persona, new Date().toISOString()).guesses).every((v) => v === null);
  if (!live || !general) return <>{fallback}</>;
  return (
    <p className="supporting-text ai-box-general">
      This is the general version, the same for every visitor.{" "}
      <button type="button" className="text-link" onClick={onOpen ?? (() => window.dispatchEvent(new CustomEvent("nestq:open-persona")))}>
        Make this about you
      </button>
    </p>
  );
}
