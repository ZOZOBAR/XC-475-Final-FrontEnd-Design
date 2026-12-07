import type { Persona, PersonaEvent } from "../../backend/persona.mjs";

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
