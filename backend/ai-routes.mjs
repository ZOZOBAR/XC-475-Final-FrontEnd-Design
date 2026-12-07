/**
 * @summary The /api/ai/* routes: the only part of the API that reads D1 and accepts POST.
 * Syntax: `aiRoute(request, url, env, cors)` returns a `{ status, body, headers? }` object, never
 *   a Response, so the Worker entry adds the shared headers in one place. `env.DB` is the D1
 *   binding; `env.AI_ENABLED` and the other settings are plain strings from wrangler.toml [vars].
 * Logic (PR 1 of brief 12): one read route, GET /api/ai/status, which says whether the database
 *   is bound and loaded and whether AI is switched on. It never returns the key or any part of
 *   it. POST requests pass a gate first (allowed origin, JSON content type, small body, a JSON
 *   object) and then look up a handler in POST_ROUTES, which is empty until the persona, review
 *   and chat PRs add theirs. These routes never touch the big snapshot the other routes parse, so
 *   they stay inside the Worker CPU limit.
 * Connection: called by backend/cf-handler.mjs for every path under /api/ai/. Tables are in
 *   backend/d1/migrations/. The browser will reach these through a helper added in a later PR.
 */
export const MAX_BODY_BYTES = 8192;

/** Syntax: a map of path → async (body, env) => result. Logic: empty in PR 1; an unknown path is
 * 404. Connection: readJsonBody() below runs before any entry here is called. */
export const POST_ROUTES = {};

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
 * Logic: only `application/json`, at most 8 kB, and only a plain object (not an array, string or
 *   null). The error text never repeats what was sent.
 * Connection: aiRoute() below; every future POST route receives the parsed object.
 */
export async function readJsonBody(request) {
  const refuse = (status, error) => ({ error: { status, body: { error } } });
  if (!(request.headers.get("content-type") ?? "").toLowerCase().startsWith("application/json")) return refuse(415, "Send JSON");
  if (Number(request.headers.get("content-length") ?? 0) > MAX_BODY_BYTES) return refuse(413, "Request too large");
  const text = await request.text();
  if (new TextEncoder().encode(text).length > MAX_BODY_BYTES) return refuse(413, "Request too large");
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
    return { status: 200, body: { status: "ok", d1: await d1Status(env), ai: { enabled: aiEnabled(env), model: aiEnabled(env) ? (env.AI_MODEL ?? null) : null } } };
  }
  if (request.method !== "POST") return { status: 405, body: { error: "Method not allowed" }, headers: { Allow: "GET, POST, OPTIONS" } };
  // A browser always sends Origin on a cross-site POST. This stops other websites from spending
  // the budget through a visitor's browser; it does not stop a script, which the caps handle.
  if (!originAllowed) return { status: 403, body: { error: "Origin not allowed" } };
  const handler = Object.hasOwn(POST_ROUTES, path) ? POST_ROUTES[path] : null;
  if (!handler) return { status: 404, body: { error: "Not found" } };
  const parsed = await readJsonBody(request);
  if (parsed.error) return parsed.error;
  return handler(parsed.body, env);
}
