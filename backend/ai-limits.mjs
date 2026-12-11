/**
 * @summary Limits that protect the day's AI budget and the database from a script (brief 20, part 3).
 * Syntax: a plain ES module with no imports, so the Worker and Node's test runner load it the same
 *   way. `env` is the Worker's settings object; every setting read here is optional and has a
 *   default, so nothing in wrangler.toml has to change for this file to work.
 * Logic: the caps that existed before this file are per visitor and per network address, per
 *   day. A visitor id is chosen by the browser, so a script that sends a new id with every request
 *   is held only by the per-address caps, and those are large on purpose (a whole room shares one
 *   address on Demo Day). Three things are added, and no existing cap is lowered:
 *     1. a short-burst limit: model calls per address per minute (all kinds together);
 *     2. an owner pass: visitor ids listed in the secret AI_OWNER_VISITORS skip the per-address
 *        cap and the burst limit and may spend a reserved slice of the daily budget, so the
 *        presenter's own laptop keeps its AI when a script has used up the room's share;
 *     3. row ceilings for the two routes that write without calling the model (/api/ai/events
 *        and /api/ai/dig), per address and for the whole site, so a script cannot fill the database.
 *   All counters live in the existing `usage` table under scope and kind names nothing else
 *   reads, so no database migration is needed.
 * Connection: reserveCall() in backend/ai-review.mjs (every model call passes through it),
 *   saveActivity() in backend/ai-routes.mjs and digRoute() in backend/ai-chat.mjs. Tests:
 *   backend/ai-limits.test.mjs. Explained for Ved in docs/security-review.md.
 */
export const BURST_PER_ADDRESS_PER_MINUTE = 180;
export const OWNER_RESERVE_USD = 2;
// Rows a day. events: 60,000 per address is 300 visitors with 200 actions each; dig: the same
// number as a day's review boxes per address (CAPS.review.ip), three rows per press.
export const WRITE_CAPS = Object.freeze({ events: { ip: 60000, all: 300000 }, dig: { ip: 3750 * 3, all: 60000 } });

const VISITOR_ID = /^[a-z0-9-]{16,64}$/;

/** Syntax: first 16 hex characters of SHA-256 (Web Crypto). Logic: the address is hashed with
 * the day, exactly as reserveCall() does, so the stored value is not an address and changes daily.
 * Connection: addressScope() below; the same recipe as hash16() in backend/ai-review.mjs. */
async function hash16(text) {
  const bytes = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text)));
  return [...bytes.slice(0, 8)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
export const addressScope = async (day, ip) => "ip:" + (await hash16(day + "|" + (ip || "unknown")));

/**
 * @summary True when this visitor id is on the owner's list (the secret AI_OWNER_VISITORS).
 * Syntax: the setting is one string of ids separated by commas or spaces; `split(/[\s,]+/)` cuts
 *   it up. Only ids of the normal visitor-id shape count, so an empty or broken setting means "no one".
 * Logic: off by default: with the setting absent every visitor is treated the same, as before.
 *   The ids are not printed, logged or returned by any route.
 * Connection: reserveCall() in backend/ai-review.mjs. Ved sets the secret (docs/security-review.md,
 *   "Only Ved can do").
 */
export function isOwnerVisitor(env, visitorId) {
  if (typeof env?.AI_OWNER_VISITORS !== "string" || typeof visitorId !== "string" || !VISITOR_ID.test(visitorId)) return false;
  return env.AI_OWNER_VISITORS.split(/[\s,]+/).some((id) => VISITOR_ID.test(id) && id === visitorId);
}

/**
 * @summary The daily budget in millionths of a dollar: all of it for an owner, less the reserve for everyone else.
 * Syntax: returns a number. `Number.isFinite` guards settings that are missing or not numbers.
 * Logic: the reserve exists only when an owner list is set, so a Worker without the secret
 *   behaves exactly as before (the whole budget for everyone). The reserve is AI_OWNER_RESERVE_USD
 *   (default 2 dollars) and never more than half the budget.
 * Connection: reserveCall() compares today's spend with this.
 */
export function budgetMicroUsd(env, owner) {
  const set = Number(env?.AI_DAILY_BUDGET_USD);
  const budget = (Number.isFinite(set) && set >= 0 ? set : 5) * 1e6;
  const hasOwners = typeof env?.AI_OWNER_VISITORS === "string" && env.AI_OWNER_VISITORS.split(/[\s,]+/).some((id) => VISITOR_ID.test(id));
  if (owner || !hasOwners) return budget;
  const want = Number(env?.AI_OWNER_RESERVE_USD);
  const reserve = Math.min((Number.isFinite(want) && want >= 0 ? want : OWNER_RESERVE_USD) * 1e6, budget / 2);
  return budget - reserve;
}

/** Syntax: reads AI_BURST_PER_MINUTE, a whole number of 1 or more; anything else means the default.
 * Logic: a setting, not code, so Ved can raise it for a bigger room without a code change.
 * Connection: reserveCall(). */
export function burstLimit(env) {
  const n = Number(env?.AI_BURST_PER_MINUTE);
  return Number.isInteger(n) && n >= 1 ? n : BURST_PER_ADDRESS_PER_MINUTE;
}
/** Syntax: "2026-12-11T21:05:09.000Z" → "minute:21:05". Logic: the `kind` under which one
 * address's model calls in one minute are counted in `usage`. Connection: reserveCall(). */
export const minuteKind = (now) => "minute:" + now.slice(11, 16);

/**
 * @summary Makes room for rows a no-model route is about to write, or says which ceiling is full.
 * Syntax: returns null when allowed, or "address_cap" / "site_cap". One read, then one upsert
 *   batch that adds `rows` to two counters (`calls` column) in the `usage` table.
 * Logic: the scopes "rows:all" and "rows:ip:<daily hash>" are used by nothing else, so these
 *   counters never mix with model-call counts or with spend. Counted before the write, so
 *   parallel requests cannot slip past by much. A missing address shares one "unknown" bucket.
 * Connection: saveActivity() (kind "events") and digRoute() (kind "dig").
 */
export async function reserveWrites(env, { kind, ip, now, rows }) {
  const day = now.slice(0, 10);
  const scope = "rows:" + (await addressScope(day, ip));
  const found = (await env.DB.prepare("SELECT scope, calls FROM usage WHERE day = ? AND kind = ? AND (scope = 'rows:all' OR scope = ?)").bind(day, kind, scope).all()).results;
  const used = (s) => found.find((r) => r.scope === s)?.calls ?? 0;
  if (used(scope) + rows > WRITE_CAPS[kind].ip) return "address_cap";
  if (used("rows:all") + rows > WRITE_CAPS[kind].all) return "site_cap";
  const add = (s) => env.DB.prepare("INSERT INTO usage (day, scope, kind, calls, last_at) VALUES (?, ?, ?, ?, ?) ON CONFLICT(day, scope, kind) DO UPDATE SET calls = calls + excluded.calls, last_at = excluded.last_at").bind(day, s, kind, rows, now);
  await env.DB.batch([add("rows:all"), add(scope)]);
  return null;
}

/**
 * @summary Reads a request body as text, giving up as soon as it is larger than `maxBytes`.
 * Syntax: `request.body.getReader()` reads the body piece by piece; `reader.cancel()` stops the
 *   upload. Returns the text, or null when the body is too large.
 * Logic: `request.text()` would first hold the whole body in memory, however large, and only
 *   then could its size be checked; a body sent without a Content-Length header skipped the early
 *   check. Reading in pieces means at most `maxBytes` plus one piece is ever held.
 * Connection: readJsonBody() in backend/ai-routes.mjs.
 */
export async function readCappedText(request, maxBytes) {
  if (!request.body) return "";
  const reader = request.body.getReader();
  const parts = [];
  let size = 0;
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > maxBytes) {
      await reader.cancel().catch(() => {});
      return null;
    }
    parts.push(value);
  }
  const all = new Uint8Array(size);
  let at = 0;
  for (const part of parts) {
    all.set(part, at);
    at += part.byteLength;
  }
  return new TextDecoder().decode(all);
}
