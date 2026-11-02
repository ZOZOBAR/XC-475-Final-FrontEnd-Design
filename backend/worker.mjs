// Generated hosting bundles contain only these handlers, shared pure API code,
// and a compressed reviewed public snapshot. No credentials or write endpoints.
let snapshot;
export default {
  async fetch(request) {
    const headers = {
      "Content-Type": "application/json; charset=utf-8",
      "Access-Control-Allow-Origin": "https://vedantkejariwal.github.io",
      "Access-Control-Allow-Methods": "GET, OPTIONS",
      Vary: "Origin",
      "X-Content-Type-Options": "nosniff",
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
