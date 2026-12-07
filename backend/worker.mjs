/**
 * @summary Production read-only API handler: the Worker `fetch` entry around the shared route().
 * Syntax: `export default { async fetch(request) }` is the Worker module format; `??=` decodes the
 *   gzip snapshot once per isolate; `route`, `InputError` and `SNAPSHOT_GZIP` are not imported here
 *   because scripts/build-api-worker.mjs concatenates geo.mjs + api.mjs + this file into one bundle.
 * Logic: answer CORS preflight, refuse non-GET (405), reject long URLs, then run route() and map
 *   null to 404, InputError to 400 and anything else to 503 (no-store). Responses cache 5 minutes.
 *   Every answer carries SECURITY_HEADERS (nosniff, no-referrer, a deny-all CSP, no framing) plus
 *   HSTS, since the Worker is only ever reached over HTTPS. CORS allows only the site's own
 *   addresses (nestq.org, www.nestq.org and the old GitHub Pages origin).
 * Connection: built and smoke-tested by backend/worker.test.mjs; the local twin is backend/server.mjs.
 *   SECURITY_HEADERS is defined in backend/api.mjs, which the builder inlines above this file.
 */
// Generated hosting bundles contain only these handlers, shared pure API code,
// and a compressed reviewed public snapshot. No credentials or write endpoints.
let snapshot;
export default {
  async fetch(request) {
    /* Syntax: `includes` checks the request's Origin header against a short fixed list.
       Logic (2026-12-07): the site is served from nestq.org as well as the old GitHub Pages
       address. A request from one of them gets its own origin back; anything else gets the old
       Pages origin, as before, so a browser on another site still cannot read the reply.
       Connection: backend/worker.test.mjs; the same list is SITE_ORIGINS in backend/cf-handler.mjs. */
    const siteOrigins = ["https://vedantkejariwal.github.io", "https://nestq.org", "https://www.nestq.org"];
    const origin = request.headers.get("Origin");
    const headers = {
      "Content-Type": "application/json; charset=utf-8",
      "Access-Control-Allow-Origin": siteOrigins.includes(origin) ? origin : siteOrigins[0],
      "Access-Control-Allow-Methods": "GET, OPTIONS",
      Vary: "Origin",
      ...SECURITY_HEADERS,
      "Strict-Transport-Security": "max-age=31536000",
      "Cache-Control": "public, max-age=300",
    };
    if (request.method === "OPTIONS")
      return new Response(null, { status: 204, headers });
    if (request.method !== "GET")
      return Response.json(
        { error: "Read-only API" },
        { status: 405, headers: { ...headers, Allow: "GET, OPTIONS" } },
      );
    try {
      if (request.url.length > 2048) throw new InputError("URL too long");
      snapshot ??= new Response(
        new Blob([Uint8Array.from(atob(SNAPSHOT_GZIP), (c) => c.charCodeAt(0))])
          .stream()
          .pipeThrough(new DecompressionStream("gzip")),
      ).json();
      const data = await snapshot;
      const body = route(new URL(request.url), data);
      return Response.json(body ?? { error: "Not found" }, {
        status: body ? 200 : 404,
        headers,
      });
    } catch (error) {
      return Response.json(
        {
          error:
            error instanceof InputError ? error.message : "Service unavailable",
        },
        {
          status: error instanceof InputError ? 400 : 503,
          headers: { ...headers, "Cache-Control": "no-store" },
        },
      );
    }
  },
};
