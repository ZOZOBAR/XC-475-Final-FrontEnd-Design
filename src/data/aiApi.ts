import { useSyncExternalStore } from "react";
import type { Persona, PersonaEvent, PersonaFacts, Review } from "../../backend/persona.mjs";
import type { BoxKind } from "./assistant";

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

/**
 * @summary Whether the AI features are on, which needs BOTH switches: this site build and the server.
 * Syntax: `built()` reads the build setting (or the per-browser test switch); `server` is
 *   "unknown" until GET /api/ai/status has answered once, then "on" or "off"; `aiReady()` is a
 *   promise for that answer; `useAiApiOn()` is a React hook (useSyncExternalStore) that redraws
 *   a component when the answer arrives.
 * Logic: there are two switches. `VITE_AI_API=on` builds the site to use the AI routes, and
 *   `AI_ENABLED` on the Worker is the kill switch. Before, the browser looked only at the first,
 *   so with the server switched off it still sent answers and clicks to be saved and still said
 *   "Written by AI" above an unavailable chat. Now the features are on only when both are:
 *   until the server has answered, and whenever it says off or cannot be reached, nothing is
 *   sent and the site behaves exactly as an AI-off build. That keeps the data notice true in
 *   every combination: "NestQ saves…" is shown only while things really are being saved.
 *   The per-browser switch `localStorage["nestq-ai-api"]`: "on" forces the features on without
 *   asking (tests that mock the routes), "server" behaves like the build setting.
 * Connection: every function below; DataNotice.tsx, AiHelper.tsx, ListingReviewCard.tsx,
 *   PersonaPanel.tsx; the status route is aiStatus in backend/ai-routes.mjs.
 */
type ServerState = "unknown" | "on" | "off";
function localSwitch(): string | null {
  try {
    return window.localStorage.getItem("nestq-ai-api");
  } catch {
    return null;
  }
}
const built = (): boolean => import.meta.env.VITE_AI_API === "on" || localSwitch() === "on" || localSwitch() === "server";
let server: ServerState = "unknown";
// Brief 13 D: whether the Worker offers web search (its switch AI_WEB_SEARCH), from the same status answer.
let webOffered = false;
let asking: Promise<boolean> | null = null;
const listeners = new Set<() => void>();
function settle(next: ServerState): boolean {
  server = next;
  listeners.forEach((listener) => listener());
  return next === "on";
}
/** Syntax: resolves true or false, once; later calls reuse the same promise. Logic: off when the
 * site was not built for AI; on at once for the forced test switch; otherwise whatever the
 * server's status route says (a failed or slow request counts as off). */
export function aiReady(): Promise<boolean> {
  if (!built()) return Promise.resolve(false);
  if (asking) return asking;
  if (localSwitch() === "on") {
    webOffered = true;
    return (asking = Promise.resolve(settle("on")));
  }
  asking = fetch((import.meta.env.VITE_API_BASE_URL || "") + "/api/ai/status", { signal: AbortSignal.timeout(8000) })
    .then((response) => (response.ok ? response.json() : null))
    .then((status: { ai?: { enabled?: boolean; webSearch?: boolean } } | null) => {
      webOffered = status?.ai?.webSearch === true;
      return settle(status?.ai?.enabled === true ? "on" : "off");
    })
    .catch(() => settle("off"));
  return asking;
}
/** Syntax: true or false, right now. Logic: true only when both switches are known to be on;
 * calling it also starts the question to the server if it has not been asked yet. */
export function aiApiOn(): boolean {
  if (!built()) return false;
  if (server === "unknown") void aiReady();
  return server === "on";
}
function subscribeAi(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
/** Syntax: a hook; the component redraws when the server's answer arrives. */
export function useAiApiOn(): boolean {
  return useSyncExternalStore(subscribeAi, aiApiOn, () => false);
}
/** Syntax: a hook like useAiApiOn(). Logic: true when the chat is on and the Worker offers web
 * search; the sidebar shows its "Search the web" switch only then. Connection: HelperChat.tsx. */
export function useWebSearchOffered(): boolean {
  return useSyncExternalStore(subscribeAi, () => aiApiOn() && webOffered, () => false);
}
/**
 * @summary The same two switches as useAiApiOn(), with "not known yet" kept apart from "off".
 * Syntax: returns one of three strings; `useSyncExternalStore` redraws the component when
 *   settle() runs. Strings compare by value, so an unchanged answer causes no redraw.
 * Logic: "off" at once when this site was not built for AI (no request is made, so it is
 *   already certain). Otherwise "waiting" until GET /api/ai/status has answered, then "on" or
 *   "off". Text that must not change in front of the visitor draws nothing while "waiting".
 * Connection: src/components/DataNotice.tsx. Everything that sends data still uses aiReady().
 */
export type AiSwitch = "waiting" | "on" | "off";
function aiApiState(): AiSwitch {
  if (!built()) return "off";
  if (server === "unknown") void aiReady();
  return server === "unknown" ? "waiting" : server;
}
export function useAiApiState(): AiSwitch {
  return useSyncExternalStore(subscribeAi, aiApiState, () => "off" as const);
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
/* Syntax: `aiReady().then(...)` waits for the server's answer (already known after the first
   time). Logic: nothing is queued, and so nothing is sent, unless both switches are on.
   Connection: src/data/persona.ts. */
export function queueEvent(event: PersonaEvent) {
  void aiReady().then((on) => {
    if (!on) return;
    events.push(event);
    schedule();
  });
}
export function queuePersona(next: Persona) {
  void aiReady().then((on) => {
    if (!on) return;
    persona = next;
    schedule();
  });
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
  /** Brief 13: 2 to 4 short points written with `text`; null when the text is the pre-written summary or rules. */
  points: string[] | null;
  model: string | null;
  cached: boolean;
  reason: string | null;
  generatedAt: string | null;
  disclaimer: string;
  review: Review;
};
async function postAi<T>(path: string, body: unknown): Promise<T | null> {
  if (!(await aiReady())) return null;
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
/**
 * @summary "Dig deeper": asks the server to put a box's full answer into the chat (brief 13).
 * Syntax: one POST; resolves with the text the server stored, or null on any failure.
 * Logic: the server finds the answer itself from the ids and the persona (no model call), so
 *   the browser never tells it what NestQ said. Null means the panel keeps the text the box
 *   showed and the conversation simply starts without it on the server.
 * Connection: src/data/chat.ts useChat().dig(); route digRoute() in backend/ai-chat.mjs.
 */
export function postDig(input: { conversationId: string; kind: BoxKind; listingId?: string; listingIds?: string[]; area?: string; persona: Persona; guesses: PersonaFacts["guesses"] }): Promise<{ text: string; source: string } | null> {
  const { events: _events, signals: _signals, paragraph: _paragraph, ...stated } = input.persona;
  void _events;
  void _signals;
  void _paragraph;
  return postAi<{ text: string; source: string }>("/api/ai/dig", { visitorId: visitorId(), conversationId: input.conversationId, kind: input.kind, listingId: input.listingId, listingIds: input.listingIds, area: input.area, persona: stated, guesses: input.guesses });
}
/**
 * @summary Asks for the tour, Compare or Neighborhoods box (brief 13 PR 3).
 * Syntax: one POST to /api/ai/box with the kind, the subject (one listing id, 2 to 4 ids, or an
 *   area name), the persona without its event log or paragraph, and NestQ's guesses.
 * Logic: resolves with the box when the server has one (stored, or written and checked now);
 *   null when AI is off, a limit was reached, a check failed or the network failed. Null means
 *   the page keeps the points it wrote from its own records.
 * Connection: src/components/PageAiBox.tsx; route boxRoute() in backend/ai-boxes.mjs.
 */
export type BoxSubject = { kind: "tour"; listingId: string } | { kind: "compare"; listingIds: string[] } | { kind: "area"; area: string };
export type BoxAnswer = { points: string[]; text: string; source: string } | { reason: string } | null;
/** Dec 8: a refused box now says why (`{ reason }`), so the page can retry after "wait". */
export async function fetchBox(subject: BoxSubject, current: Persona, guesses: PersonaFacts["guesses"]): Promise<BoxAnswer> {
  const { events: _events, signals: _signals, paragraph: _paragraph, ...stated } = current;
  void _events;
  void _signals;
  void _paragraph;
  const answer = await postAi<{ points: string[] | null; text: string | null; source: string; reason: string | null }>("/api/ai/box", { visitorId: visitorId(), ...subject, persona: stated, guesses });
  if (answer && Array.isArray(answer.points) && typeof answer.text === "string") return { points: answer.points, text: answer.text, source: answer.source };
  return answer && typeof answer.reason === "string" ? { reason: answer.reason } : null;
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
 *   messages (the server keeps those). On the Compare page the ids of the compared homes go too. The result is "done" (a full, checked answer),
 *   "discarded" (the answer failed a check and must be taken back) or "unavailable" with a
 *   reason (switched off, a limit, the network). It never throws, so the panel always has a
 *   state to show.
 * Connection: src/AiHelper.tsx; route POST /api/ai/chat.
 */
export type ChatListing = { id: string; area: string; rent: number; beds: number; address: string | null };
export type ChatEvent = { type: "tool"; name: string } | { type: "sentence"; text: string };
/** One page a web answer used (brief 13 D): shown as "Found on the web · site · date", linked. */
export type WebSource = { url: string; title: string; site: string; date: string | null; cited?: boolean };
export type ChatEnd = { end: "done"; listings: ChatListing[]; web: WebSource[] | null } | { end: "discarded"; reason: string } | { end: "unavailable"; reason: string };
const cleanSources = (web: unknown): WebSource[] | null => {
  const sources = (web as { sources?: unknown } | undefined)?.sources;
  if (!Array.isArray(sources)) return null;
  return sources.filter((s): s is WebSource => !!s && typeof s.url === "string" && /^https:\/\//.test(s.url) && typeof s.site === "string").slice(0, 3);
};
export async function askNestq(
  input: { conversationId: string; message: string; persona: Persona; guesses: PersonaFacts["guesses"]; screen: string; listingId: string | null; shortlist: string[]; compared?: string[]; web: boolean },
  onEvent: (event: ChatEvent) => void,
): Promise<ChatEnd> {
  if (!(await aiReady())) return { end: "unavailable", reason: "ai_off" };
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
        // Brief 20 (chat context). Syntax: a conditional spread; the key is absent unless two or
        // more homes are being compared. Logic: ids only, inside `page` (a Worker from before
        // this change ignores unknown keys there, where a new top-level key would be a 400).
        // Connection: cleanChatBody() in backend/ai-chat.mjs reads it on the Compare page only.
        page: { screen: input.screen, ...(input.listingId ? { listingId: input.listingId } : {}), ...(input.compared && input.compared.length >= 2 ? { compared: input.compared.slice(0, 4) } : {}) },
        shortlist: input.shortlist.slice(0, 8),
        web: input.web,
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
        const event = JSON.parse(line) as { type: string; text?: string; name?: string; reason?: string; listings?: ChatListing[]; web?: unknown };
        if (event.type === "sentence" && typeof event.text === "string") onEvent({ type: "sentence", text: event.text });
        else if (event.type === "tool" && typeof event.name === "string") onEvent({ type: "tool", name: event.name });
        else if (event.type === "discard") end = { end: "discarded", reason: event.reason ?? "check_failed" };
        else if (event.type === "done") end = { end: "done", listings: Array.isArray(event.listings) ? event.listings : [], web: cleanSources(event.web) };
      }
      if (done) break;
    }
    // A stream that stops without saying how it ended is not a checked answer.
    return end ?? { end: "discarded", reason: "model_unavailable" };
  } catch {
    return streaming ? { end: "discarded", reason: "model_unavailable" } : { end: "unavailable", reason: "network" };
  }
}

