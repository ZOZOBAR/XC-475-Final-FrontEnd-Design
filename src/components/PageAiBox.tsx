import { useEffect, useRef, useState } from "react";
import { personaFacts } from "../../backend/persona.mjs";
import { getPersona } from "../data/persona";
import { aiReady, fetchBox, useAiApiOn, type BoxSubject } from "../data/aiApi";
import { digDeeper } from "../data/assistant";
import { AiBox } from "./AiBox";
import { AboutYouLink } from "./AboutYouLink";

/**
 * @summary The tour, Compare and Neighborhoods boxes (brief 13 PR 3): rules first, Claude when ready.
 * Syntax: `subject` names the box for the server (kind plus a listing id, ids, or an area);
 *   `key` is a string made from it, so the effect runs again only when the subject changes.
 *   `useRef` holds a request counter (a late answer for an older subject is ignored) and the
 *   time the box first came into view.
 * Logic:
 *   1. At once, the points the page wrote from its own records (`rulesPoints`): no blank box.
 *   2. Then, when both AI switches are on, ask the server. A general box is shared by every
 *      visitor and stored, so most views cost no model call; a personal one is written for this
 *      visitor's persona. If nothing comes back (off, a limit, a failed check, the network),
 *      the rules' points stay and the source line says so.
 *   3. Text never changes under someone reading it: Claude's points replace the rules' only if
 *      the box has been in view for under READ_MS; after that a "Show the new version" button
 *      offers them. The points list keeps four lines of height, so nothing below moves.
 *   4. "Dig deeper" or a typed question opens Ask NestQ with the full answer as its first
 *      message (one conversation; src/data/assistant.ts).
 *   NEW SURFACE: no Figma frame; reuses AiBox. Needs Siyu's review.
 * Connection: PropertyPage.tsx (tour), ComparePage.tsx (compare), NeighborhoodsPage.tsx (area).
 */
const READ_MS = 3000;
/* Dec 8 (Ved): the server writes one personal box of a kind per visitor every 10 seconds
   (CAPS.minGapSeconds). A box refused with "wait" (say, a second Neighborhoods tab opened right
   after the first) asks again after WAIT_MS, at most WAIT_TRIES times, instead of keeping the
   records' points. Connection: the effect below; reserveCall() in backend/ai-review.mjs. */
const WAIT_MS = 10500;
const WAIT_TRIES = 2;
type Shown = { points: string[]; text: string; byClaude: boolean };
export function PageAiBox({
  id,
  title,
  subject,
  rulesPoints,
  askLabel,
  placeholder,
}: {
  id: string;
  title: string;
  subject: BoxSubject;
  rulesPoints: string[];
  askLabel: string;
  placeholder?: string;
}) {
  const live = useAiApiOn();
  const rules: Shown = { points: rulesPoints, text: rulesPoints.join(" "), byClaude: false };
  const [ai, setAi] = useState<{ key: string; shown: Shown; pending: boolean } | null>(null);
  const request = useRef(0);
  const box = useRef<HTMLDivElement>(null);
  const seenAt = useRef<number | null>(null);
  const key = JSON.stringify(subject);

  /* Syntax: IntersectionObserver. Logic: remember when half the box first came into view; that
     is when reading can start. Connection: the swap rule in the effect below. */
  useEffect(() => {
    const el = box.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting && seenAt.current === null) seenAt.current = Date.now();
    }, { threshold: 0.5 });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  /* Syntax: effect keyed on the subject; `cancelled` and the counter drop stale answers.
     Logic: one request per subject; a persona change alone does not reload the box. */
  useEffect(() => {
    const mine = ++request.current;
    seenAt.current = null;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const attempt = async (tries: number) => {
      if (!(await aiReady())) return;
      const persona = getPersona();
      const answer = await fetchBox(JSON.parse(key) as BoxSubject, persona, personaFacts(persona, new Date().toISOString()).guesses);
      if (!answer || mine !== request.current) return;
      if ("reason" in answer) {
        if (answer.reason === "wait" && tries < WAIT_TRIES) timer = setTimeout(() => void attempt(tries + 1), WAIT_MS);
        return;
      }
      const reading = seenAt.current !== null && Date.now() - seenAt.current > READ_MS;
      setAi({ key, shown: { points: answer.points, text: answer.text, byClaude: true }, pending: reading });
    };
    void attempt(0);
    return () => clearTimeout(timer);
  }, [key]);

  const current = ai && ai.key === key && !ai.pending ? ai.shown : rules;
  const waiting = ai && ai.key === key && ai.pending;
  return (
    <div className="page-ai-box" ref={box}>
      <AiBox
        id={id}
        title={title}
        points={current.points}
        byClaude={current.byClaude}
        live={live}
        fullText={current.text}
        askLabel={askLabel}
        placeholder={placeholder}
        // Brief 18 item 3: the points on screen go with the seed, so a typed question opens the
        // sidebar on exactly what the visitor was reading (useChat().dig in src/data/chat.ts).
        onDig={(question) => digDeeper({ ...subject, text: current.text, points: current.points, question })}
        notice={
          waiting ? (
            <p className="review-notice" role="status">
              A new version is ready.{" "}
              <button type="button" className="text-link" onClick={() => setAi({ ...ai, pending: false })}>
                Show the new version
              </button>
            </p>
          ) : null
        }
      >
        {/* Brief 18 item 5. Logic: a visitor with no stated wants gets the general box; one quiet
            line says so and offers the persona panel. Drawn only with AI on and no persona.
            Connection: src/components/AboutYouLink.tsx; "nestq:open-persona" in src/App.tsx. */}
        <AboutYouLink />
      </AiBox>
    </div>
  );
}
