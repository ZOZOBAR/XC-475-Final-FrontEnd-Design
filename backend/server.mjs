import { createServer } from "node:http";
import { readFileSync } from "node:fs";
import { openStore } from "./store.mjs";
import { route, InputError, SECURITY_HEADERS } from "./api.mjs";
import { loadDatasets } from "./datasets.mjs";
import { livePlanes, PLANES_PATH, PLANES_CACHE_SECONDS } from "./live-planes.mjs";
const store = openStore();
if (!store.load())
  store.save(
    JSON.parse(
      readFileSync(
        new URL("./data/neighborhoods.json", import.meta.url),
        "utf8",
      ),
    ),
  );
// Syntax: loadDatasets() returns only the optional dataset files present on disk.
// Logic: listings, destinations, SAFMR, buildings and ACS ride alongside the SQLite snapshot;
//   a missing file leaves its block "coming_later" instead of crashing the server.
// Connection: backend/datasets.mjs lists the files; the Worker builder embeds the same set.
const datasets = loadDatasets();
let data = { ...store.load(), ...datasets };
const origins = (
  process.env.CORS_ORIGINS ||
  "https://vedantkejariwal.github.io,https://nestq.org,https://www.nestq.org,http://localhost:5173,http://127.0.0.1:4186"
).split(",");
/**
 * @summary Local read-only API server: one request handler around the shared route().
 * Syntax: `createServer((req, res) => …)` runs the callback per request; `...SECURITY_HEADERS`
 *   spreads the shared header set; `req.url` is the raw request target ("/api/map?x=1").
 * Logic: answer CORS preflight, refuse every method but GET with 405, then validate the request
 *   target before parsing it: it must be a plain path starting with one "/" and at most 2,048
 *   characters, otherwise 400 (an absolute or "//host" target used to replace the URL base, and
 *   a malformed one threw and became a 500). route() null means 404 JSON; InputError means 400
 *   with its short message; anything else is logged here and answered with a fixed
 *   "Request failed", so no stack trace or file path ever reaches a client.
 * Connection: `npm run api` and the Playwright web server start this file; backend/worker.mjs is
 *   the production twin. No request path is ever used as a file path: the only file reads are
 *   the fixed snapshot files at startup above.
 */
const server = createServer((req, res) => {
  const headers = {
    "Content-Type": "application/json; charset=utf-8",
    ...SECURITY_HEADERS,
    "Cache-Control": "public, max-age=60",
    Vary: "Origin",
  };
  if (origins.includes(req.headers.origin))
    headers["Access-Control-Allow-Origin"] = req.headers.origin;
  if (req.method === "OPTIONS") {
    res.writeHead(204, {
      ...headers,
      "Access-Control-Allow-Methods": "GET, OPTIONS",
    });
    return res.end();
  }
  try {
    if (req.method !== "GET") {
      res.writeHead(405, { ...headers, Allow: "GET, OPTIONS" });
      return res.end(JSON.stringify({ error: "Read-only API" }));
    }
    if (req.url.length > 2048) throw new InputError("URL too long");
    if (!req.url.startsWith("/") || req.url.startsWith("//"))
      throw new InputError("Invalid request target");
    // Section: live aircraft (Dec 11). Syntax: livePlanes() is async, so this branch answers
    // through a promise and returns early. Logic: the same fixed-box, fails-soft route the
    // Cloudflare Worker serves, so `npm run api` shows real aircraft too (before, only the Worker
    // had it and the local map said "Feed not answering"). Connection: live-planes.mjs,
    // cf-handler.mjs (the Worker's copy), src/map/livePlanes.ts (the caller).
    if (new URL(req.url, "http://localhost").pathname === PLANES_PATH) {
      livePlanes(fetch).then(
        (body) => {
          res.writeHead(200, { ...headers, "Cache-Control": "public, max-age=" + PLANES_CACHE_SECONDS });
          res.end(JSON.stringify(body));
        },
        () => {
          res.writeHead(200, { ...headers, "Cache-Control": "no-store" });
          res.end(JSON.stringify({ planes: [], source: null }));
        },
      );
      return;
    }
    if (store.version() !== data.capturedAt)
      data = { ...store.load(), ...datasets };
    const body = route(new URL(req.url, "http://localhost"), data);
    res.writeHead(body ? 200 : 404, headers);
    res.end(JSON.stringify(body ?? { error: "Not found" }));
  } catch (e) {
    const status = e instanceof InputError ? 400 : 500;
    // Unexpected errors are logged on the server only; the client gets a fixed message.
    if (status === 500) console.error("NestQ API error:", e?.message);
    res.writeHead(status, { ...headers, "Cache-Control": "no-store" });
    res.end(
      JSON.stringify({ error: status === 400 ? e.message : "Request failed" }),
    );
  }
});
server.listen(
  Number(process.env.PORT || 8787),
  process.env.HOST || "127.0.0.1",
  () => console.log("NestQ API listening on " + (process.env.PORT || 8787)),
);
for (const signal of ["SIGINT", "SIGTERM"])
  process.on(signal, () =>
    server.close(() => {
      store.close();
      process.exit(0);
    }),
  );
