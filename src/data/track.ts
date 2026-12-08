import { aiReady, visitorId } from "./aiApi";

/**
 * @summary Records what a visitor does on the site, for analysis after Demo Day.
 * Syntax: a plain module, no React. `track(event, fields)` adds one action to a queue;
 *   `startTracking()` (called once from src/main.tsx) records page views by itself.
 *   `sessionStorage` lasts for one tab; `fetch(..., { keepalive: true })` lets a request finish
 *   while the tab is closing.
 * Logic:
 *   - Separate from persona points. This file imports nothing from the persona code and sends
 *     to its own route, POST /api/ai/activity. Recording never changes what NestQ guesses.
 *   - Both switches. Nothing is stored or sent until aiReady() says the site build and the
 *     server are both on. Until then actions wait in memory; if the answer is "off" they are
 *     thrown away and nothing is ever written or sent.
 *   - A session is one visit in one tab: a random id kept in sessionStorage, renewed after 30
 *     minutes without activity. Every action gets the next number in its session (seq), which
 *     is also what lets the server ignore a batch it has already stored.
 *   - Batching. Actions are sent together 10 seconds after the first one waits, at once when
 *     30 are waiting, and when the tab is hidden or closed. Waiting actions are also kept in
 *     sessionStorage, so a batch that did not arrive is sent again on the next page load in
 *     the tab. A batch that fails three times is dropped. Nothing here ever blocks the page or
 *     shows an error.
 *   - Limits. 1,500 actions a session; the server may also answer "stop" (daily ceiling or
 *     visitor cap), after which this tab sends nothing more.
 *   - What is never read: input values, keystrokes, page text, the visitor's location. The only
 *     typed text that can be sent is an address search, through trackAddressSearch() below.
 *   - Context sent once per session: phone/tablet/desktop, screen and window size (the server
 *     rounds them), the browser's family and major version (worked out here; the full
 *     user-agent text is never sent), and the host name of the site the visitor came from.
 * Connection: route and event list in backend/activity.mjs; tables in migration 0005; tests in
 *   backend/activity.test.mjs (what this file may listen to) and tests/activity.spec.ts.
 */
const SESSION_KEY = "nestq.session.v1";
const QUEUE_KEY = "nestq.activity.v1";
const IDLE_MS = 30 * 60 * 1000;
const BATCH = 30;
const SEND_AFTER_MS = 10000;
const SESSION_MAX = 1500;
const MAX_TRIES = 3;

type Fields = { page?: string; listingId?: string | null; area?: string | null; target?: string; value?: string; num?: number; extra?: Record<string, string | number | boolean> };
type Queued = Fields & { seq: number; event: string; at: string; pageSeq: number; searchText?: string; tries?: number };
type Session = { id: string; startedAt: string; seq: number; pageSeq: number; last: number; known: boolean; stopped: boolean };

/* Syntax: try/catch around storage. Logic: a browser may block storage; then the session and
   queue live in memory for this page only. Connection: every function below. */
function load<T>(key: string): T | null {
  try {
    const text = window.sessionStorage.getItem(key);
    return text ? (JSON.parse(text) as T) : null;
  } catch {
    return null;
  }
}
function save(key: string, value: unknown) {
  try {
    window.sessionStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* keep the in-memory copy */
  }
}

let session: Session | null = null;
let queue: Queued[] = [];
let ready: boolean | null = null; // null until both switches are known
let asked = false;
let timer: number | null = null;
let sending = false;

/** Syntax: returns the current session, making a new one when there is none or the last one
 * has been idle for 30 minutes. Logic: a new session starts its numbering at 0 and has not yet
 * told the server its context. Connection: enqueue() and flush(). */
function currentSession(): Session {
  const now = Date.now();
  if (!session) session = load<Session>(SESSION_KEY);
  if (!session || typeof session.id !== "string" || now - session.last > IDLE_MS) session = { id: crypto.randomUUID(), startedAt: new Date(now).toISOString(), seq: 0, pageSeq: 0, last: now, known: false, stopped: false };
  return session;
}

/** Syntax: the screen's name from the URL hash ("#explore" → "explore"). Logic: the same rule
 * App.tsx uses to pick the screen; an empty or odd hash is the home page.
 * Connection: page_view and the `page` of every action. */
function screenName(): string {
  const name = window.location.hash.slice(1).split(/[/?&]/)[0];
  return /^[a-z][a-z-]{0,29}$/.test(name) ? name : "landing";
}

/** Syntax: family and major version, e.g. "Chrome 142", or null. Logic: read from the browser's
 * own brand list when it has one, else from the user-agent text; only the two words are kept
 * and the text itself is never sent. Connection: the session context. */
function browserName(): string | null {
  const brands = (navigator as Navigator & { userAgentData?: { brands?: { brand: string; version: string }[] } }).userAgentData?.brands ?? [];
  for (const family of ["Microsoft Edge", "Opera", "Google Chrome", "Chromium"]) {
    const hit = brands.find((b) => b.brand === family);
    if (hit) return family.replace("Microsoft ", "").replace("Google ", "") + " " + parseInt(hit.version, 10);
  }
  const ua = navigator.userAgent;
  const found = /(Edg|OPR|Firefox|Chrome)\/(\d+)/.exec(ua) ?? (/Safari\//.test(ua) ? /(Version)\/(\d+)/.exec(ua) : null);
  if (!found) return null;
  const names: Record<string, string> = { Edg: "Edge", OPR: "Opera", Firefox: "Firefox", Chrome: "Chrome", Version: "Safari" };
  return names[found[1]] + " " + found[2];
}

/** Syntax: the once-per-session context object. Logic: coarse on purpose (see the summary);
 * the referrer is a host name only, and our own host is left out.
 * Connection: cleanSession() in backend/activity.mjs rounds and checks it again. */
function context(s: Session) {
  const width = window.innerWidth;
  let referrerHost: string | undefined;
  try {
    const host = document.referrer ? new URL(document.referrer).host.toLowerCase() : "";
    if (host && host !== window.location.host) referrerHost = host;
  } catch {
    /* no referrer */
  }
  return {
    id: s.id,
    startedAt: s.startedAt,
    device: width <= 740 ? "phone" : width <= 1100 ? "tablet" : "desktop",
    screenW: window.screen.width,
    screenH: window.screen.height,
    viewportW: width,
    viewportH: window.innerHeight,
    ...(browserName() ? { browser: browserName() } : {}),
    ...(referrerHost ? { referrerHost } : {}),
    landingPage: landing,
  };
}
let landing = "landing";

/** Syntax: one POST with up to 30 waiting actions. Logic: only when both switches are on and
 * the server has not said stop. On success the sent actions leave the queue; on failure they
 * stay and are tried again, three times at most. `last` (true when the tab is closing) sends
 * even while another request is in flight, because there will be no later chance; the server
 * ignores anything it receives twice. Connection: schedule() and the tab listeners. */
function flush(last = false) {
  if (timer !== null) window.clearTimeout(timer);
  timer = null;
  if (ready !== true || !queue.length || (sending && !last)) return;
  const s = currentSession();
  if (s.stopped) {
    queue = [];
    save(QUEUE_KEY, queue);
    return;
  }
  const batch = queue.slice(0, BATCH);
  const body = JSON.stringify({ visitorId: visitorId(), sessionId: s.id, ...(s.known ? {} : { session: context(s) }), events: batch.map((e) => ({ ...e, tries: undefined })) });
  const done = (ok: boolean, stop?: boolean) => {
    sending = false;
    const sent = new Set(batch.map((e) => e.seq));
    if (ok) {
      queue = queue.filter((e) => !sent.has(e.seq));
      s.known = true;
      if (stop) {
        s.stopped = true;
        queue = [];
      }
    } else {
      for (const e of queue) if (sent.has(e.seq)) e.tries = (e.tries ?? 0) + 1;
      queue = queue.filter((e) => (e.tries ?? 0) < MAX_TRIES);
    }
    save(SESSION_KEY, s);
    save(QUEUE_KEY, queue);
    if (queue.length) schedule();
  };
  sending = true;
  fetch((import.meta.env.VITE_API_BASE_URL || "") + "/api/ai/activity", { method: "POST", headers: { "Content-Type": "application/json" }, body, keepalive: true })
    .then((response) => (response.ok ? response.json() : null))
    .then((reply: { stop?: string } | null) => done(reply !== null, typeof reply?.stop === "string"))
    .catch(() => done(false));
}
function schedule() {
  if (queue.length >= BATCH) flush();
  else if (timer === null) timer = window.setTimeout(flush, SEND_AFTER_MS);
}

/** Syntax: the one place an action enters the queue. Logic: give it the next number and the
 * time; keep it in memory until the switches are known, then also in sessionStorage. The first
 * call asks aiReady() once: "off" empties the queue for good, "on" starts sending.
 * Connection: track() and trackAddressSearch() below. */
function enqueue(event: string, fields: Fields & { searchText?: string }) {
  if (ready === false) return;
  const s = currentSession();
  if (s.stopped || s.seq >= SESSION_MAX) return;
  s.seq += 1;
  s.last = Date.now();
  queue.push({ ...fields, seq: s.seq, event, at: new Date().toISOString(), page: fields.page ?? screenName(), pageSeq: Math.max(1, s.pageSeq) });
  if (ready === true) {
    save(SESSION_KEY, s);
    save(QUEUE_KEY, queue);
    schedule();
  }
  if (asked) return;
  asked = true;
  void aiReady().then((on) => {
    ready = on;
    if (!on) {
      queue = [];
      return;
    }
    // Actions from an earlier page load in this tab that were never confirmed go first.
    const waiting = load<Queued[]>(QUEUE_KEY) ?? [];
    const have = new Set(queue.map((e) => e.seq));
    queue = [...waiting.filter((e) => e && typeof e.seq === "number" && !have.has(e.seq)), ...queue];
    save(SESSION_KEY, currentSession());
    save(QUEUE_KEY, queue);
    schedule();
  });
}

/**
 * @summary Records one action. Safe to call anywhere, any number of times.
 * Syntax: `event` is a name from ACTIVITY_EVENTS (backend/activity.mjs); `fields` are short
 *   labels and numbers. There is no field for typed text here, on purpose.
 * Logic: pass only labels written in the code (a button's name, a filter's setting), never
 *   something the visitor typed. Unknown names are dropped by the server.
 * Connection: page views below; the per-page hooks (clicks, filters, map, survey, AI) call
 *   this when they are added.
 */
export function track(event: string, fields: Fields = {}) {
  enqueue(event, fields);
}

/**
 * @summary Records one address search: the only typed text this module can send.
 * Syntax: `text` is the address as typed; `matched` says whether a building was found;
 *   `buildingId` and `area` describe the match when there is one.
 * Logic: Ved's decision (Dec 8): the typed address is saved, cut to 120 characters here and
 *   cleaned again by the server, and never logged. Only the address search may call this
 *   (backend/activity.test.mjs lists the allowed callers).
 * Connection: the `search_text` column; "What NestQ saves" says so in plain words.
 */
export function trackAddressSearch(text: string, matched: boolean, buildingId?: string | null, area?: string | null) {
  enqueue("address_search", { searchText: text.slice(0, 120), value: matched ? "matched" : "no_match", ...(buildingId ? { target: buildingId } : {}), ...(area ? { area } : {}) });
}

/* Page timing. Syntax: `shownAt` is when the current page last became visible, `visibleMs` the
   time it has been on screen before that. Logic: only time with the tab visible counts.
   Connection: page_leave, tab_hidden and session_end below. */
let page = "landing";
let shownAt = 0;
let visibleMs = 0;
let started = false;
const secondsOnPage = () => Math.round((visibleMs + (shownAt ? Date.now() - shownAt : 0)) / 1000);

function viewPage(from?: string) {
  const s = currentSession();
  s.pageSeq += 1;
  page = screenName();
  visibleMs = 0;
  shownAt = document.visibilityState === "visible" ? Date.now() : 0;
  track("page_view", { page, ...(from ? { extra: { from } } : {}) });
}

/**
 * @summary Starts page recording: page views, time on page, page order and the exit page.
 * Syntax: four window/document listeners; nothing is attached to any input or to the page's
 *   content. Runs once (a second call does nothing).
 * Logic: a page is a screen named by the URL hash. Opening one records page_view (with the
 *   page before it); leaving it records page_leave with the seconds it was visible. Hiding the
 *   tab records tab_hidden with the seconds so far and sends what is waiting, because on a
 *   phone that is often the last chance; closing the tab records page_leave and session_end,
 *   whose page is the exit page. A page restored from the back/forward cache counts as a new
 *   view.
 * Connection: called from src/main.tsx; needs no change in App.tsx or any page file.
 */
export function startTracking() {
  if (started || typeof window === "undefined") return;
  started = true;
  landing = screenName();
  viewPage();
  window.addEventListener("hashchange", () => {
    if (screenName() === page) return;
    const from = page;
    track("page_leave", { page: from, num: secondsOnPage() });
    viewPage(from);
  });
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") {
      track("tab_hidden", { page, num: secondsOnPage() });
      visibleMs += shownAt ? Date.now() - shownAt : 0;
      shownAt = 0;
      flush(true);
    } else {
      shownAt = Date.now();
      track("tab_shown", { page });
    }
  });
  window.addEventListener("pagehide", () => {
    track("page_leave", { page, num: secondsOnPage() });
    track("session_end", { page });
    flush(true);
  });
  window.addEventListener("pageshow", (e) => {
    if (e.persisted) viewPage(page);
  });
}
