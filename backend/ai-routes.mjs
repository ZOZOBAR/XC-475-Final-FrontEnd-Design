import { cleanEvent, cleanPersona } from "./persona.mjs";
import { reviewRoute, paragraphRoute, todayCounts } from "./ai-review.mjs";
import { chatRoute, digRoute } from "./ai-chat.mjs";
import { boxRoute } from "./ai-boxes.mjs";
import { recordActivity } from "./activity.mjs";
import { reserveWrites, readCappedText } from "./ai-limits.mjs";

/**
 * @summary The /api/ai/* routes: the only part of the API that reads D1 and accepts POST.
 * Syntax: `aiRoute(request, url, env, cors)` returns a `{ status, body, headers? }` object, never
 *   a Response, so the Worker entry adds the shared headers in one place. `env.DB` is the D1
 *   binding; `env.AI_ENABLED` and the other settings are plain strings from wrangler.toml [vars].
 * Logic (brief 12): GET /api/ai/status says whether the database is bound and loaded and whether
 *   AI is switched on. It never returns the key or any part of it. POST requests pass a gate
 *   first (allowed origin, JSON content type, small body, a JSON object) and then look up a
 *   handler in POST_ROUTES: /api/ai/events stores activity and the persona (PR 2); the review and
 *   chat PRs add theirs. These routes never touch the big snapshot the other routes parse, so
 *   they stay inside the Worker CPU limit.
 * Connection: called by backend/cf-handler.mjs for every path under /api/ai/. Tables are in
 *   backend/d1/migrations/. The browser will reach these through a helper added in a later PR.
 */
export const MAX_BODY_BYTES = 16384;
export const MAX_EVENTS_PER_REQUEST = 40;
export const MAX_EVENTS_PER_VISITOR_PER_DAY = 2000;

/** Syntax: first 16 hex characters of SHA-256, using Web Crypto (present in Workers and Node).
 * Logic: a short fingerprint to tell whether a persona changed since it was last saved.
 * Connection: saveActivity() below. */
async function hash16(text) {
  const bytes = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text)));
  return [...bytes.slice(0, 8)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/**
 * @summary POST /api/ai/events: stores a visitor's recent activity and, optionally, their persona.
 * Syntax: body = { visitorId, events?: [...], persona?: {...} }. `env.DB.batch([...])` runs all
 *   the statements as one transaction. `ON CONFLICT ... DO UPDATE` is SQLite's "insert or update".
 * Logic: 1) only the three known keys are accepted, and the visitor id must look like a random
 *   id; 2) each event goes through cleanEvent() from backend/persona.mjs, the same check the
 *   browser uses, and unusable ones are dropped and counted; 3) the persona goes through
 *   cleanPersona() and is saved only when it differs from the last one saved; 4) a visitor may
 *   store at most 2,000 events a day, so one browser cannot fill the database. Nothing a
 *   visitor typed is logged. No model is called and no points are stored.
 * Connection: POST_ROUTES below; tables in backend/d1/migrations/0002_visitors_events.sql; sent
 *   by src/data/aiApi.ts.
 * Brief 20 (security): Syntax: `ip` is the caller's address, used only as a daily hash.
 *   Logic: 5) the rows of one request (its events, one for the visitor, plus 10 for a new persona
 *   snapshot, which is the larger row) are counted against a ceiling per address and one for the whole site
 *   (reserveWrites), because a script that sends a new visitor id each time is not held by the
 *   per-visitor limit and could otherwise fill the database. Over a ceiling the answer is the
 *   same 429 as the per-visitor limit. Connection: backend/ai-limits.mjs WRITE_CAPS.events.
 */
export async function saveActivity(body, env, now = new Date().toISOString(), ip = null) {
  if (!env?.DB) return { status: 503, body: { error: "Storage unavailable" } };
  if (Object.keys(body).some((k) => !["visitorId", "events", "persona"].includes(k))) return { status: 400, body: { error: "Unknown field" } };
  const visitorId = body.visitorId;
  if (typeof visitorId !== "string" || !/^[a-z0-9-]{16,64}$/.test(visitorId)) return { status: 400, body: { error: "Invalid visitor id" } };
  if (body.events !== undefined && (!Array.isArray(body.events) || body.events.length > MAX_EVENTS_PER_REQUEST)) return { status: 400, body: { error: "Too many events" } };
  if (body.persona !== undefined && (!body.persona || typeof body.persona !== "object" || Array.isArray(body.persona))) return { status: 400, body: { error: "Invalid persona" } };
  const events = (body.events ?? []).map(cleanEvent).filter(Boolean);
  const day = now.slice(0, 10);
  const today = await env.DB.prepare("SELECT COUNT(*) AS n FROM events WHERE visitor_id = ? AND received_at >= ?").bind(visitorId, day).first("n");
  if (today + events.length > MAX_EVENTS_PER_VISITOR_PER_DAY) return { status: 429, body: { error: "Daily limit reached" } };
  const statements = [env.DB.prepare("INSERT INTO visitors (id, created_at, last_seen_at) VALUES (?, ?, ?) ON CONFLICT(id) DO UPDATE SET last_seen_at = excluded.last_seen_at").bind(visitorId, now, now)];
  for (const e of events) statements.push(env.DB.prepare("INSERT INTO events (visitor_id, type, listing_id, area, beds, rent, seconds, at, received_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)").bind(visitorId, e.type, e.listingId, e.area, e.beds, e.rent, e.seconds ?? null, e.at, now));
  let personaSaved = false;
  if (body.persona !== undefined) {
    const { events: _events, signals: _signals, ...stated } = cleanPersona(body.persona);
    void _events, void _signals;
    const json = JSON.stringify(stated);
    const hash = await hash16(json);
    const last = await env.DB.prepare("SELECT persona_hash FROM persona_snapshots WHERE visitor_id = ? ORDER BY id DESC LIMIT 1").bind(visitorId).first("persona_hash");
    if (last !== hash) {
      statements.push(env.DB.prepare("INSERT INTO persona_snapshots (visitor_id, persona_hash, persona_json, created_at) VALUES (?, ?, ?, ?)").bind(visitorId, hash, json, now));
      personaSaved = true;
    }
  }
  if (await reserveWrites(env, { kind: "events", ip, now, rows: events.length + (personaSaved ? 10 : 0) + 1 })) return { status: 429, body: { error: "Daily limit reached" } };
  await env.DB.batch(statements);
  return { status: 200, body: { saved: events.length, dropped: (body.events ?? []).length - events.length, personaSaved } };
}

/** Syntax: a map of path → async (body, env, ctx) => result; ctx carries the caller's address. Logic: an unknown path is 404.
 * Connection: readJsonBody() below runs before any entry here is called. */
export const POST_ROUTES = {
  "/api/ai/events": (body, env, ctx) => saveActivity(body, env, undefined, ctx?.ip ?? null),
  "/api/ai/review": (body, env, ctx) => reviewRoute(body, env, ctx),
  "/api/ai/paragraph": (body, env, ctx) => paragraphRoute(body, env, ctx),
  // Returns `{ stream }` instead of `{ body }` when it answers: see backend/ai-chat.mjs.
  "/api/ai/chat": (body, env, ctx) => chatRoute(body, env, ctx),
  // "Dig deeper" (brief 13): copies a box's full answer into the chat; no model call.
  "/api/ai/dig": (body, env, ctx) => digRoute(body, env, ctx),
  // Brief 13 PR 3: the tour, Compare and Neighborhoods boxes (backend/ai-boxes.mjs).
  "/api/ai/box": (body, env, ctx) => boxRoute(body, env, ctx),
  // Activity recording for analysis (Dec 8). Kept apart from /api/ai/events, which feeds
  // persona points: its own tables, caps and daily ceiling. See backend/activity.mjs.
  "/api/ai/activity": (body, env) => recordActivity(body, env),
};

/** Syntax: string settings compared with `===`. Logic: AI is on only when the switch says "true"
 * AND a key is present, so a missing secret can never look like a working service.
 * Connection: wrangler.toml [vars] AI_ENABLED; the secret ANTHROPIC_API_KEY (never in the repo). */
export const aiEnabled = (env) => env?.AI_ENABLED === "true" && typeof env?.ANTHROPIC_API_KEY === "string" && env.ANTHROPIC_API_KEY.length > 0;

/**
 * @summary What is loaded in D1 right now, or null when no database is bound or it is empty.
 * Syntax: one query; `results` is an array of { key, value } rows turned into an object.
 * Logic: a database without the tables (migrations not applied yet) throws; that is reported as
 *   null, not as a failed request, so /api/health keeps working during setup.
 * Connection: GET /api/ai/status and the `ai` block of /api/health (backend/cf-handler.mjs).
 */
export async function d1Status(env) {
  if (!env?.DB) return null;
  try {
    const { results } = await env.DB.prepare("SELECT key, value FROM data_meta").all();
    const meta = Object.fromEntries(results.map((r) => [r.key, r.value]));
    if (!meta.data_version) return null;
    return { dataVersion: meta.data_version, listings: Number(meta.listings), listingsInScope: Number(meta.listings_in_scope), areas: Number(meta.areas), summaries: Number(meta.summaries), loadedAt: meta.loaded_at ?? null };
  } catch {
    return null;
  }
}

/**
 * @summary Reads a small JSON object from a POST body, or says why it was refused.
 * Syntax: returns `{ body }` or `{ error: { status, body } }`. `request.text()` reads the whole
 *   body; the Content-Length check refuses an oversized one before reading it, and the length
 *   check after reading covers a missing or wrong header.
 * Logic: only `application/json`, at most MAX_BODY_BYTES (16 kB), and only a plain object (not
 *   an array, string or null). The error text never repeats what was sent. Brief 20 (security):
 *   the body is read in pieces and dropped as soon as it passes the limit (readCappedText), so a
 *   huge body sent without a Content-Length header is never held in memory.
 * Connection: aiRoute() below; every future POST route receives the parsed object.
 */
export async function readJsonBody(request) {
  const refuse = (status, error) => ({ error: { status, body: { error } } });
  if (!(request.headers.get("content-type") ?? "").toLowerCase().startsWith("application/json")) return refuse(415, "Send JSON");
  if (Number(request.headers.get("content-length") ?? 0) > MAX_BODY_BYTES) return refuse(413, "Request too large");
  const text = await readCappedText(request, MAX_BODY_BYTES);
  if (text === null) return refuse(413, "Request too large");
  try {
    const body = JSON.parse(text);
    if (!body || typeof body !== "object" || Array.isArray(body)) return refuse(400, "Send a JSON object");
    return { body };
  } catch {
    return refuse(400, "Invalid JSON");
  }
}

export async function aiRoute(request, url, env, { originAllowed }) {
  const path = url.pathname;
  if (request.method === "GET") {
    if (path !== "/api/ai/status" || url.search) return { status: path === "/api/ai/status" ? 400 : 404, body: { error: path === "/api/ai/status" ? "Unsupported query" : "Not found" } };
    return { status: 200, body: { status: "ok", d1: await d1Status(env), ai: { enabled: aiEnabled(env), model: aiEnabled(env) ? (env.AI_MODEL ?? null) : null, webSearch: aiEnabled(env) && env.AI_WEB_SEARCH !== "false", today: await todayCounts(env) } } };
  }
  if (request.method !== "POST") return { status: 405, body: { error: "Method not allowed" }, headers: { Allow: "GET, POST, OPTIONS" } };
  // A browser always sends Origin on a cross-site POST. This stops other websites from spending
  // the budget through a visitor's browser; it does not stop a script, which the caps handle.
  if (!originAllowed) return { status: 403, body: { error: "Origin not allowed" } };
  const handler = Object.hasOwn(POST_ROUTES, path) ? POST_ROUTES[path] : null;
  if (!handler) return { status: 404, body: { error: "Not found" } };
  const parsed = await readJsonBody(request);
  if (parsed.error) return parsed.error;
  // The address is passed on only to be hashed for the per-address cap; it is never stored as is.
  return handler(parsed.body, env, { ip: request.headers.get("cf-connecting-ip") });
}
