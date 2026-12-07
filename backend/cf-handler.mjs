import { route, InputError, SECURITY_HEADERS } from "./api.mjs";
import { aiRoute, aiEnabled, d1Status } from "./ai-routes.mjs";

/**
 * @summary The request handler for the Worker on Ved's Cloudflare account (brief 12).
 * Syntax: `createHandler({ loadSnapshot })` returns `{ fetch(request, env) }`, the Worker module
 *   shape. `loadSnapshot` is a function returning a promise of the reviewed snapshot; passing it
 *   in lets tests supply the data directly while the real entry (backend/cf-worker.mjs) inflates
 *   the bundled gzip. `env` carries the D1 binding (`DB`), settings and secrets.
 * Logic: every existing route behaves exactly as on the first Worker (backend/worker.mjs): GET
 *   and OPTIONS only, 405 otherwise, the same headers, the same route() and the same error
 *   mapping. Three things are new: 1) paths under /api/ai/ go to backend/ai-routes.mjs, may use
 *   POST, are never cached and never load the snapshot; 2) the allowed origins come from the
 *   ALLOWED_ORIGINS setting (the Pages origin by default), so local development can be allowed
 *   without a code change; 3) /api/health gains an `ai` block. No field is removed.
 * Connection: backend/cf-worker.mjs (wrangler.toml `main`) wraps this; backend/cf-worker.test.mjs
 *   tests it. backend/worker.mjs and scripts/build-api-worker.mjs remain for the first host and
 *   are not changed.
 */
export const PAGES_ORIGIN = "https://vedantkejariwal.github.io";

export function createHandler({ loadSnapshot }) {
  let snapshot;
  return {
    async fetch(request, env = {}) {
      const allowed = String(env.ALLOWED_ORIGINS || PAGES_ORIGIN).split(",").map((o) => o.trim()).filter(Boolean);
      const origin = request.headers.get("Origin");
      const originAllowed = origin !== null && allowed.includes(origin);
      let url;
      try {
        url = new URL(request.url);
      } catch {
        url = null;
      }
      const isAi = url?.pathname.startsWith("/api/ai/") ?? false;
      const headers = {
        "Content-Type": "application/json; charset=utf-8",
        // A disallowed or absent origin gets the Pages origin back, exactly as the first Worker
        // answers everyone, so a browser on another site still cannot read the reply.
        "Access-Control-Allow-Origin": originAllowed ? origin : allowed[0],
        "Access-Control-Allow-Methods": isAi ? "GET, POST, OPTIONS" : "GET, OPTIONS",
        ...(isAi ? { "Access-Control-Allow-Headers": "Content-Type", "Access-Control-Max-Age": "600" } : {}),
        Vary: "Origin",
        ...SECURITY_HEADERS,
        "Strict-Transport-Security": "max-age=31536000",
        "Cache-Control": isAi ? "no-store" : "public, max-age=300",
      };
      const json = (body, status, extra = {}) => Response.json(body, { status, headers: { ...headers, ...extra } });
      if (request.method === "OPTIONS") return new Response(null, { status: 204, headers });
      try {
        if (!url || request.url.length > 2048) throw new InputError("URL too long");
        if (isAi) {
          const out = await aiRoute(request, url, env, { originAllowed });
          // Syntax: `out.stream` is a web ReadableStream. Logic: the chat answers line by line,
          // so its result is passed through as it is produced instead of being turned into one
          // JSON body. Same shared headers; only the content type differs. Connection: ai-chat.mjs.
          if (out.stream) return new Response(out.stream, { status: out.status, headers: { ...headers, "Cache-Control": "no-store", ...(out.headers ?? {}) } });
          return json(out.body, out.status, { "Cache-Control": "no-store", ...(out.headers ?? {}) });
        }
        if (request.method !== "GET") return json({ error: "Read-only API" }, 405, { Allow: "GET, OPTIONS" });
        // `??=` loads the snapshot once per isolate. A failed load is forgotten so the next
        // request tries again instead of failing forever.
        snapshot ??= Promise.resolve().then(loadSnapshot).catch((error) => {
          snapshot = undefined;
          throw error;
        });
        let body = route(url, await snapshot);
        if (body && url.pathname === "/api/health") body = { ...body, ai: { d1: (await d1Status(env)) !== null, enabled: aiEnabled(env) } };
        return json(body ?? { error: "Not found" }, body ? 200 : 404);
      } catch (error) {
        return json({ error: error instanceof InputError ? error.message : "Service unavailable" }, error instanceof InputError ? 400 : 503, { "Cache-Control": "no-store" });
      }
    },
  };
}
