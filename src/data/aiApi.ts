import type { Persona, PersonaEvent, PersonaFacts, Review } from "../../backend/persona.mjs";

/**
 * @summary Sends the visitor's activity and persona to the NestQ API, when that API exists.
 * Syntax: `import.meta.env.VITE_AI_API` is a public build setting ("on" or unset);
 *   `crypto.randomUUID()` makes a random id; `fetch(..., { keepalive: true })` lets a request
 *   finish while the page is closing. Every storage and network call is wrapped so a failure
 *   changes nothing on screen.
 * Logic: the persona always lives in this browser and everything works without a server. Only
 *   when the site was built for the Cloudflare Worker (VITE_AI_API=on) are events and the
 *   persona also sent to POST /api/ai/events, under an anonymous random visitor id, so later
 *   features (saved reviews, chat) can use them. Events are batched: sent 4 seconds after the
 *   last one, or when the page is hidden. With the setting off, no request is ever made, so the
 *   current live site and the local API see nothing new. A failed send is dropped, not retried:
 *   the browser copy is the one that matters.
 * Connection: src/data/persona.ts calls queueEvent() and queuePersona(); the route is
 *   backend/ai-routes.mjs saveActivity(). `localStorage["nestq-ai-api"] = "on"` switches it on in
 *   one browser for testing (tests/persona-panel.spec.ts mocks the route).
 */
const VISITOR_KEY = "nestq.visitor.v1";
const MAX_BATCH = 40;

/** Syntax: true or false. Logic: the build setting, or the per-browser test switch. */
export function aiApiOn(): boolean {
  if (import.meta.env.VITE_AI_API === "on") return true;
  try {
    return window.localStorage.getItem("nestq-ai-api") === "on";
  } catch {
    return false;
  }
}

let memoryId: string | null = null;
/** Syntax: reads or creates the id. Logic: random, not derived from anything about the person or
 * the device; kept in this browser so the same visitor is recognised next time. If storage is
 * blocked the id lasts for this page only. Connection: sent as `visitorId`. */
export function visitorId(): string {
  if (memoryId) return memoryId;
  try {
    const saved = window.localStorage.getItem(VISITOR_KEY);
    if (saved && /^[a-z0-9-]{16,64}$/.test(saved)) return (memoryId = saved);
  } catch {
    /* storage blocked: fall through to a page-only id */
  }
  memoryId = crypto.randomUUID();
  try {
    window.localStorage.setItem(VISITOR_KEY, memoryId);
  } catch {
    /* keep the in-memory id */
  }
  return memoryId;
}

const events: PersonaEvent[] = [];
let persona: Persona | null = null;
let timer: number | null = null;
let listening = false;

/** Syntax: one POST with whatever is waiting. Logic: take the batch first so a slow request
 * never sends an event twice; the persona goes without its event list (events travel on their
 * own). Connection: schedule() and the pagehide listener below. */
function flush() {
  if (timer !== null) window.clearTimeout(timer);
  timer = null;
  if (!events.length && !persona) return;
  const batch = events.splice(0, MAX_BATCH);
  const body: Record<string, unknown> = { visitorId: visitorId() };
  if (batch.length) body.events = batch;
  if (persona) {
    const { events: _events, signals: _signals, ...stated } = persona;
    void _events;
    void _signals;
    body.persona = stated;
    persona = null;
  }
  fetch((import.meta.env.VITE_API_BASE_URL || "") + "/api/ai/events", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    keepalive: true,
  }).catch(() => undefined);
  if (events.length) schedule();
}
function schedule() {
  if (!listening) {
    listening = true;
    window.addEventListener("pagehide", flush);
  }
  if (timer !== null) window.clearTimeout(timer);
  timer = window.setTimeout(flush, 4000);
}
export function queueEvent(event: PersonaEvent) {
  if (!aiApiOn()) return;
  events.push(event);
  schedule();
}
export function queuePersona(next: Persona) {
  if (!aiApiOn()) return;
  persona = next;
  schedule();
}

/**
 * @summary Asks the NestQ API for a review or a reading of the visitor's words.
 * Syntax: `postAi` sends one JSON POST and returns the parsed answer, or null on any failure
 *   (switched off, offline, timeout after 25 s, a non-200 answer). `AbortSignal.timeout` cancels
 *   a slow request.
 * Logic: null always means "use what the browser can do alone": the rule-written review, or
 *   the rules that read a sentence. The page never shows an error for a missing AI answer.
 *   Only a listing id, the persona and NestQ's guesses are sent; listing facts are never sent,
 *   because the server reads those itself.
 * Connection: src/components/ListingReviewCard.tsx and PersonaPanel.tsx; routes in backend/ai-review.mjs.
 */
export type AiReview = {
  source: "ai" | "summary" | "rules";
  text: string | null;
  model: string | null;
  cached: boolean;
  reason: string | null;
  generatedAt: string | null;
  disclaimer: string;
  review: Review;
};
async function postAi<T>(path: string, body: unknown): Promise<T | null> {
  if (!aiApiOn()) return null;
  try {
    const response = await fetch((import.meta.env.VITE_API_BASE_URL || "") + path, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(25000),
    });
    if (!response.ok) return null;
    return (await response.json()) as T;
  } catch {
    return null;
  }
}
/** Syntax: the persona goes without its event list, signal log and paragraph. Logic: the review
 * needs what the visitor wants, not their browsing record or their own words. */
export function fetchReview(listingId: string, current: Persona, guesses: PersonaFacts["guesses"]): Promise<AiReview | null> {
  const { events: _events, signals: _signals, paragraph: _paragraph, ...stated } = current;
  void _events;
  void _signals;
  void _paragraph;
  return postAi<AiReview>("/api/ai/review", { visitorId: visitorId(), listingId, persona: stated, guesses });
}
/** Syntax: returns checked answers or null. Logic: the server reads the words with a model and
 * checks the result; null means the browser's own rules read them instead. */
export async function readParagraph(text: string): Promise<{ source: "ai" | "rules"; answers: Record<string, unknown> } | null> {
  const result = await postAi<{ source: "ai" | "rules"; answers: Record<string, unknown> }>("/api/ai/paragraph", { visitorId: visitorId(), text });
  return result && result.answers && typeof result.answers === "object" ? result : null;
}

/**
 * @summary Sends one chat question and reports the answer as it arrives.
 * Syntax: `response.body.getReader()` reads the reply piece by piece; `TextDecoder` turns bytes
 *   into text; each complete line is one JSON object (see backend/ai-chat.mjs). `onEvent` is
 *   called for every line. The promise resolves with how the exchange ended.
 * Logic: the browser sends ids, the persona and the question, never listing facts or earlier
 *   messages (the server keeps those). The result is "done" (a full, checked answer),
 *   "discarded" (the answer failed a check and must be taken back) or "unavailable" with a
 *   reason (switched off, a limit, the network). It never throws, so the panel always has a
 *   state to show.
 * Connection: src/AiHelper.tsx; route POST /api/ai/chat.
 */
export type ChatListing = { id: string; area: string; rent: number; beds: number; address: string | null };
export type ChatEvent = { type: "tool"; name: string } | { type: "sentence"; text: string };
export type ChatEnd = { end: "done"; listings: ChatListing[] } | { end: "discarded"; reason: string } | { end: "unavailable"; reason: string };
export async function askNestq(
  input: { conversationId: string; message: string; persona: Persona; guesses: PersonaFacts["guesses"]; screen: string; listingId: string | null; shortlist: string[] },
  onEvent: (event: ChatEvent) => void,
): Promise<ChatEnd> {
  if (!aiApiOn()) return { end: "unavailable", reason: "ai_off" };
  const { events: _events, signals: _signals, paragraph: _paragraph, ...stated } = input.persona;
  void _events;
  void _signals;
  void _paragraph;
  // Once the answer has started arriving, a failure means "take it back", not "unavailable".
  let streaming = false;
  try {
    const response = await fetch((import.meta.env.VITE_API_BASE_URL || "") + "/api/ai/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        visitorId: visitorId(),
        conversationId: input.conversationId,
        message: input.message,
        persona: stated,
        guesses: input.guesses,
        page: { screen: input.screen, ...(input.listingId ? { listingId: input.listingId } : {}) },
        shortlist: input.shortlist.slice(0, 8),
      }),
      signal: AbortSignal.timeout(60000),
    });
    if (!response.ok) return { end: "unavailable", reason: response.status === 400 ? "bad_request" : "network" };
    if (!(response.headers.get("content-type") ?? "").includes("ndjson") || !response.body) {
      const reply = (await response.json()) as { reason?: string };
      return { end: "unavailable", reason: typeof reply.reason === "string" ? reply.reason : "network" };
    }
    streaming = true;
    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let pending = "";
    let end: ChatEnd | null = null;
    for (;;) {
      const { value, done } = await reader.read();
      pending += decoder.decode(value ?? new Uint8Array(), { stream: !done });
      const lines = pending.split("\n");
      pending = done ? "" : (lines.pop() ?? "");
      for (const line of lines) {
        if (!line.trim()) continue;
        const event = JSON.parse(line) as { type: string; text?: string; name?: string; reason?: string; listings?: ChatListing[] };
        if (event.type === "sentence" && typeof event.text === "string") onEvent({ type: "sentence", text: event.text });
        else if (event.type === "tool" && typeof event.name === "string") onEvent({ type: "tool", name: event.name });
        else if (event.type === "discard") end = { end: "discarded", reason: event.reason ?? "check_failed" };
        else if (event.type === "done") end = { end: "done", listings: Array.isArray(event.listings) ? event.listings : [] };
      }
      if (done) break;
    }
    // A stream that stops without saying how it ended is not a checked answer.
    return end ?? { end: "discarded", reason: "model_unavailable" };
  } catch {
    return streaming ? { end: "discarded", reason: "model_unavailable" } : { end: "unavailable", reason: "network" };
  }
}

