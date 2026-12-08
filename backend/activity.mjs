/**
 * @summary Activity recording: the list of events NestQ may record, and POST /api/ai/activity.
 * Syntax: `ACTIVITY_EVENTS` is a frozen list of `{ name, group, text }`; `cleanActivity` and
 *   `cleanSession` return a safe copy or null; `recordActivity(body, env)` is the route and
 *   returns `{ status, body }`. `INSERT OR IGNORE` skips a row whose key already exists.
 * Logic: this is for analysis after Demo Day and is kept apart from persona points on purpose:
 *   it has its own tables (migration 0005), its own route and its own browser queue, and it
 *   imports nothing from backend/persona.mjs. Rules:
 *   1. Only names in ACTIVITY_EVENTS are stored; anything else is dropped and counted.
 *   2. `target`, `value`, `page`, `area` and the values inside `extra` must be short labels
 *      (at most 64 of letters, digits, space and . _ : / + - $ , %). That keeps out sentences;
 *      the real guarantee is in the browser, where only labels written in the code are passed
 *      (src/data/track.ts, checked by backend/activity.test.mjs).
 *   3. The one typed text allowed is `searchText`, only on `address_search`: control characters
 *      removed, spaces collapsed, cut to 120 characters. It is never logged.
 *   4. Nothing is stored unless AI_ENABLED is "true" (the server's half of the two switches).
 *   5. Limits: 40 events a request, ACTIVITY_PER_VISITOR_PER_DAY per visitor, and the whole
 *      site stops at ACTIVITY_DAILY_ROWS a day (wrangler.toml, 60,000). The site count is of
 *      every row this route writes: the actions, the session row and the two counter rows of
 *      each request, so the ceiling is this route's real share of D1's free 100,000 written
 *      rows a day. Counts live in `activity_counts`.
 *   6. A batch sent twice (a retry after a closed tab) is stored once: the key is
 *      (session_id, seq), and only rows really inserted are counted.
 *   The network address is never read here, so it is never stored.
 * Connection: registered in backend/ai-routes.mjs POST_ROUTES (after the origin and JSON gate);
 *   sent by src/data/track.ts; the catalogue is shown to visitors through backend/saved-data.mjs
 *   and explained in the export's README (scripts/lib/export-activity.mjs).
 */
export const ACTIVITY_EVENTS = Object.freeze([
  { name: "page_view", group: "Pages", text: "A page was opened, and which page came before it." },
  { name: "page_leave", group: "Pages", text: "A page was left, and how many seconds it was on screen." },
  { name: "tab_hidden", group: "Pages", text: "The tab was hidden or minimised, and the seconds on the page so far." },
  { name: "tab_shown", group: "Pages", text: "The tab was looked at again." },
  { name: "session_end", group: "Pages", text: "The tab was closed or left; the page it happened on is the exit page." },
  { name: "click", group: "Clicks", text: "A named button, card, tab or link was clicked." },
  { name: "outbound_click", group: "Clicks", text: "A link to another site was clicked: Zillow, Street View or the original ad." },
  { name: "filter_change", group: "Filters and search", text: "A filter was changed, and to what." },
  { name: "address_search", group: "Filters and search", text: "An address was searched: the address as typed, whether it matched, and the matched building and area." },
  { name: "scroll_depth", group: "Reading", text: "How far down a page was scrolled: a quarter, half, three quarters or all of it." },
  { name: "section_open", group: "Reading", text: "A folded section was opened or expanded." },
  { name: "chart_shown", group: "Reading", text: "A graph came into view." },
  { name: "hover", group: "Reading", text: "The pointer rested on a listing card or a map building for a second or more." },
  { name: "map_move", group: "Map", text: "The map was moved or zoomed, the zoom level and the area in view." },
  { name: "map_building_click", group: "Map", text: "A building on the map was clicked." },
  { name: "walk_mode", group: "Map", text: "Walk mode was switched on or off, and for how long it was used." },
  { name: "survey_step", group: "Survey", text: "A survey question was shown, and the seconds spent on the one before." },
  { name: "survey_change", group: "Survey", text: "An earlier survey answer was changed (which question, not the answer)." },
  { name: "survey_exit", group: "Survey", text: "The survey was closed before the end, and on which question." },
  { name: "survey_done", group: "Survey", text: "The survey was finished." },
  { name: "review_shown", group: "AI", text: "A review was shown, and whether Claude wrote it for you, it was written ahead of time, or by rules." }, // wording: brief 13 PR 4 ("Powered by Claude" in place of "written by AI")
  { name: "review_expand", group: "AI", text: "A review's records were opened." },
  { name: "review_update_click", group: "AI", text: "“Update review” was clicked." },
  { name: "chat_open", group: "AI", text: "The Ask NestQ panel was opened." },
  { name: "chat_starter", group: "AI", text: "A starter question was used (which one)." },
  { name: "chat_answer", group: "AI", text: "An answer arrived: its length, and whether it was kept or not shown." },
]);
const NAMES = new Set(ACTIVITY_EVENTS.map((e) => e.name));
export const ACTIVITY_MAX_PER_REQUEST = 40;
export const ACTIVITY_PER_VISITOR_PER_DAY = 3000;
export const ACTIVITY_DAILY_ROWS_DEFAULT = 60000;
export const SEARCH_TEXT_MAX = 120;

const ID = /^[a-z0-9-]{16,64}$/;
const LABEL = /^[A-Za-z0-9 ._:/+$,%-]{1,64}$/;
const LISTING = /^[A-Za-z0-9_-]{1,64}$/;
const EVENT_KEYS = ["seq", "event", "at", "page", "pageSeq", "listingId", "area", "target", "value", "num", "extra", "searchText"];
const SESSION_KEYS = ["id", "startedAt", "device", "screenW", "screenH", "viewportW", "viewportH", "browser", "referrerHost", "landingPage"];

const label = (v) => (typeof v === "string" && LABEL.test(v) ? v : null);
const int = (v, min, max) => (Number.isInteger(v) && v >= min && v <= max ? v : null);
const isoTime = (v) => (typeof v === "string" && v.length <= 30 && Number.isFinite(Date.parse(v)) ? new Date(Date.parse(v)).toISOString() : null);

/** Syntax: `\p{C}` matches every control and invisible formatting character (the `u` flag turns
 *   Unicode classes on). Logic: the typed address is made safe to store and to put in a CSV:
 *   control characters become spaces, runs of spaces become one, and the text is cut to 120
 *   characters. Empty text is null. Connection: cleanActivity() below, for address_search only. */
export function cleanSearchText(v) {
  if (typeof v !== "string") return null;
  const text = v.replace(/\p{C}/gu, " ").replace(/\s+/g, " ").trim().slice(0, SEARCH_TEXT_MAX).trim();
  return text || null;
}

/** Syntax: returns a JSON string or null. Logic: `extra` may hold up to 8 short entries whose
 *   values are numbers, true/false or short labels; anything else is left out, so it cannot
 *   carry typed text or a nested object. Connection: the `extra` column. */
function cleanExtra(raw) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const out = {};
  for (const [key, v] of Object.entries(raw).slice(0, 8)) {
    if (!/^[a-z][A-Za-z0-9]{0,23}$/.test(key)) continue;
    if (typeof v === "boolean" || (typeof v === "number" && Number.isFinite(v))) out[key] = v;
    else if (label(v)) out[key] = v;
  }
  return Object.keys(out).length ? JSON.stringify(out) : null;
}

/** Syntax: one raw event in, one safe event or null out. Logic: an unknown name, an unknown
 *   field, a missing order number or a bad time makes the whole event unusable; a bad optional
 *   value is stored as empty. `searchText` anywhere but on address_search is refused outright.
 *   Connection: recordActivity() below; the same shape is built by src/data/track.ts. */
export function cleanActivity(raw) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw) || !NAMES.has(raw.event)) return null;
  if (Object.keys(raw).some((k) => !EVENT_KEYS.includes(k))) return null;
  if (raw.searchText !== undefined && raw.event !== "address_search") return null;
  const seq = int(raw.seq, 1, 1000000);
  const at = isoTime(raw.at);
  if (seq === null || !at) return null;
  return {
    seq,
    event: raw.event,
    at,
    page: label(raw.page),
    pageSeq: int(raw.pageSeq, 1, 100000),
    listingId: typeof raw.listingId === "string" && LISTING.test(raw.listingId) ? raw.listingId : null,
    area: label(raw.area),
    target: label(raw.target),
    value: label(raw.value),
    num: typeof raw.num === "number" && Number.isFinite(raw.num) && Math.abs(raw.num) <= 1e9 ? Math.round(raw.num * 100) / 100 : null,
    extra: cleanExtra(raw.extra),
    searchText: raw.event === "address_search" ? cleanSearchText(raw.searchText) : null,
  };
}

/** Syntax: the session's context in, a safe copy or null out. Logic: sizes are rounded again
 *   here (screen to 10, window to 50) so an exact size is never stored even if a browser sends
 *   one; the browser is a family name and a major version; the referrer is a host name only.
 *   Connection: the `sessions` table. */
export function cleanSession(raw) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw) || typeof raw.id !== "string" || !ID.test(raw.id)) return null;
  if (Object.keys(raw).some((k) => !SESSION_KEYS.includes(k))) return null;
  const startedAt = isoTime(raw.startedAt);
  if (!startedAt) return null;
  const size = (v, step) => (typeof v === "number" && Number.isFinite(v) && v > 0 && v <= 20000 ? Math.round(v / step) * step : null);
  return {
    id: raw.id,
    startedAt,
    device: ["phone", "tablet", "desktop"].includes(raw.device) ? raw.device : null,
    screenW: size(raw.screenW, 10),
    screenH: size(raw.screenH, 10),
    viewportW: size(raw.viewportW, 50),
    viewportH: size(raw.viewportH, 50),
    browser: typeof raw.browser === "string" && /^[A-Za-z ]{2,20} \d{1,4}$/.test(raw.browser) ? raw.browser : null,
    referrerHost: typeof raw.referrerHost === "string" && /^[a-z0-9.-]{1,80}$/.test(raw.referrerHost) ? raw.referrerHost : null,
    landingPage: label(raw.landingPage),
  };
}

/** Syntax: reads the ceiling from the Worker's settings; a missing or bad value means the
 *   default. Logic: a config value, so it can change without a code change.
 *   Connection: wrangler.toml [vars] ACTIVITY_DAILY_ROWS. */
export const dailyCeiling = (env) => {
  const n = Number(env?.ACTIVITY_DAILY_ROWS);
  return Number.isInteger(n) && n >= 0 ? n : ACTIVITY_DAILY_ROWS_DEFAULT;
};

/**
 * @summary POST /api/ai/activity: stores one batch of recorded actions for one session.
 * Syntax: body = { visitorId, sessionId, session?, events: [...] }. `env.DB.batch([...])` runs
 *   the inserts as one transaction and one D1 query; each result's `meta.changes` is 1 when the
 *   row was new and 0 when it was already there.
 * Logic: 1) refuse unknown fields and bad ids; 2) when the server's switch is off, store
 *   nothing and say so; 3) clean every event, drop the unusable ones; 4) read today's two
 *   counters and stop at the site ceiling or the visitor cap, telling the browser which, so it
 *   stops sending; 5) insert the session row (first batch only) and the events, ignoring
 *   repeats; 6) add what was really written to the two counters (site: all rows; visitor: actions). The reply never
 *   repeats anything that was sent, and nothing sent is logged.
 * Connection: POST_ROUTES in backend/ai-routes.mjs; tables in migration 0005; tests in
 *   backend/activity.test.mjs.
 */
export async function recordActivity(body, env, now = new Date().toISOString()) {
  if (!env?.DB) return { status: 503, body: { error: "Storage unavailable" } };
  if (Object.keys(body).some((k) => !["visitorId", "sessionId", "session", "events"].includes(k))) return { status: 400, body: { error: "Unknown field" } };
  const { visitorId, sessionId } = body;
  if (typeof visitorId !== "string" || !ID.test(visitorId)) return { status: 400, body: { error: "Invalid visitor id" } };
  if (typeof sessionId !== "string" || !ID.test(sessionId)) return { status: 400, body: { error: "Invalid session id" } };
  if (!Array.isArray(body.events) || body.events.length > ACTIVITY_MAX_PER_REQUEST) return { status: 400, body: { error: "Too many events" } };
  let session = null;
  if (body.session !== undefined) {
    session = cleanSession(body.session);
    if (!session || session.id !== sessionId) return { status: 400, body: { error: "Invalid session" } };
  }
  const stopped = (reason) => ({ status: 200, body: { saved: 0, dropped: 0, stop: reason } });
  if (env.AI_ENABLED !== "true") return stopped("off");
  const events = body.events.map(cleanActivity).filter(Boolean);
  const dropped = body.events.length - events.length;
  const day = now.slice(0, 10);
  const { results } = await env.DB.prepare("SELECT scope, n FROM activity_counts WHERE day = ? AND scope IN ('all', ?)").bind(day, "v:" + visitorId).all();
  const count = (scope) => Number(results.find((r) => r.scope === scope)?.n ?? 0);
  // Rows this request would write: the actions, the session row, and the two counter rows.
  const cost = events.length + (session ? 1 : 0) + 2;
  if (count("all") + cost > dailyCeiling(env)) return stopped("daily_ceiling");
  if (count("v:" + visitorId) + events.length > ACTIVITY_PER_VISITOR_PER_DAY) return stopped("visitor_cap");
  const statements = [];
  if (session)
    statements.push(
      env.DB.prepare("INSERT OR IGNORE INTO sessions (id, visitor_id, started_at, received_at, device, screen_w, screen_h, viewport_w, viewport_h, browser, referrer_host, landing_page) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)").bind(session.id, visitorId, session.startedAt, now, session.device, session.screenW, session.screenH, session.viewportW, session.viewportH, session.browser, session.referrerHost, session.landingPage),
    );
  for (const e of events)
    statements.push(
      env.DB.prepare("INSERT OR IGNORE INTO activity (session_id, seq, visitor_id, event, at, received_at, page, page_seq, listing_id, area, target, value, num, extra, search_text) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)").bind(sessionId, e.seq, visitorId, e.event, e.at, now, e.page, e.pageSeq, e.listingId, e.area, e.target, e.value, e.num, e.extra, e.searchText),
    );
  if (!statements.length) return { status: 200, body: { saved: 0, dropped } };
  const done = await env.DB.batch(statements);
  const written = done.reduce((sum, r) => sum + (r.meta?.changes ?? 0), 0);
  const saved = done.slice(session ? 1 : 0).reduce((sum, r) => sum + (r.meta?.changes ?? 0), 0);
  if (written > 0) {
    // 'all' counts every row written (plus these two counter rows); the visitor's counts actions.
    const add = "INSERT INTO activity_counts (day, scope, n) VALUES (?, ?, ?) ON CONFLICT(day, scope) DO UPDATE SET n = n + excluded.n";
    await env.DB.batch([env.DB.prepare(add).bind(day, "all", written + 2), env.DB.prepare(add).bind(day, "v:" + visitorId, saved)]);
  }
  return { status: 200, body: { saved, dropped } };
}
