import { route, InputError, SECURITY_HEADERS } from "./api.mjs";
import { aiRoute, aiEnabled, d1Status } from "./ai-routes.mjs";
import { livePlanes, PLANES_PATH, PLANES_CACHE_SECONDS } from "./live-planes.mjs";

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
/**
 * @summary Every web address the site is served from, as the default CORS allow-list.
 * Syntax: one comma-separated string, the same format as the ALLOWED_ORIGINS setting.
 * Logic (2026-12-07): the site moved to its own domain, nestq.org. The old GitHub Pages address
 *   stays first, so an unknown or absent origin still gets that one back as before, and a browser
 *   on nestq.org or www.nestq.org gets its own origin back and may read the reply.
 * Connection: used below when ALLOWED_ORIGINS is not set; wrangler.toml sets the same list;
 *   scripts/deploy-pages.mjs publishes the site to that domain.
 */
export const SITE_ORIGINS = PAGES_ORIGIN + ",https://nestq.org,https://www.nestq.org";

export function createHandler({ loadSnapshot }) {
  let snapshot;
  return {
    async fetch(request, env = {}) {
      const allowed = String(env.ALLOWED_ORIGINS || SITE_ORIGINS).split(",").map((o) => o.trim()).filter(Boolean);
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
        // Syntax: an exact path match, answered before the snapshot is loaded. Logic (brief 17):
        // live aircraft over Boston for the map. It takes no parameters, reads no database and
        // never fails loudly: with the feeds down it answers 200 with an empty list. A short
        // cache time, because positions go stale in seconds. Connection: backend/live-planes.mjs.
        if (url.pathname === PLANES_PATH) return json(await livePlanes(env.PLANES_FETCH ?? fetch), 200, { "Cache-Control": "public, max-age=" + PLANES_CACHE_SECONDS });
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
