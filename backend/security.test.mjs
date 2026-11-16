import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { execFileSync, spawn } from "node:child_process";
import { request as httpRequest } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ROUTES, SECURITY_HEADERS } from "./api.mjs";

/**
 * @summary Abuse tests for the read-only API (prompts/05-security-hardening.md, Step 3).
 * Syntax: `node:test` cases; `spawn` starts the real backend/server.mjs on a spare port with a
 *   throw-away SQLite file; `httpRequest({ path })` sends the request target exactly as written
 *   (fetch() would tidy up "//host" and ".." first); the Worker bundle is built and imported from
 *   a data: URL the same way backend/worker.test.mjs does.
 * Logic: every hostile request (missing, huge, negative, wrong-type, encoded-traversal, script
 *   tag, NUL, emoji, prototype names) must answer 400 or 404 on BOTH runtimes, never 500 or 503,
 *   with a short JSON `{ error }` body that does not echo the input or contain a stack trace or
 *   file path, and with the shared security headers. Every real route must still answer 200.
 * Connection: guards docs/security-review.md findings A1–A8. `npm run test:backend` (and so
 *   `npm run verify` and CI) picks this file up through the backend/*.test.mjs glob.
 */
const big = "A".repeat(1500);
const traversal = "..%2F..%2F..%2Fetc%2Fpasswd";
const script = encodeURIComponent("<script>alert(1)</script>");
// Requests that must be rejected: [path, why]. Grouped by route so a gap is easy to see.
const hostile = [
  // Unknown routes and traversal in the path
  ["/api/nope", "unknown route"],
  ["/api", "bare prefix"],
  ["/", "root"],
  ["/api/" + traversal, "encoded traversal as a route"],
  ["/api/%2e%2e/%2e%2e/etc/passwd", "encoded dot segments"],
  ["/api/..%252f..%252fetc%252fpasswd", "double-encoded traversal"],
  ["/api/health/" + traversal, "traversal under a real route"],
  ["/api/" + "a/".repeat(300), "very long path"],
  ["/api/health?" + script + "=1", "script tag as a query key"],
  ["/api/health?__proto__=1", "prototype name as a query key"],
  ["/api/health?constructor=1", "constructor as a query key"],
  // Shared filters (checked on every route)
  ["/api/map?neighborhood=" + traversal, "traversal as neighborhood"],
  ["/api/map?neighborhood=" + script, "script as neighborhood"],
  ["/api/map?neighborhood=" + big, "huge neighborhood"],
  ["/api/map?neighborhood=allston&neighborhood=fenway", "repeated key"],
  ["/api/map?bbox=1,2,3", "bbox with three parts"],
  ["/api/map?bbox=NaN,NaN,NaN,NaN", "non-numeric bbox"],
  ["/api/map?bbox=0x1,0x2,0x3,0x4", "hex bbox"],
  ["/api/map?bbox=-999,-999,999,999", "out-of-range bbox"],
  ["/api/map?bbox=" + big, "huge bbox"],
  ["/api/charts?from=" + script, "script as date"],
  ["/api/charts?from=2025-02-30", "impossible date"],
  ["/api/charts?from=-1", "negative date"],
  ["/api/charts?from=2025-06-01&to=2025-01-01", "reversed range"],
  ["/api/charts?type=" + big, "huge type"],
  ["/api/charts?type=%00", "NUL as type"],
  ["/api/charts?neighborhood=" + encodeURIComponent("😀"), "emoji neighborhood"],
  // Path ids
  ["/api/neighborhoods/" + traversal, "traversal as neighborhood id"],
  ["/api/neighborhoods/__proto__", "prototype name as id"],
  ["/api/neighborhoods/" + big, "huge neighborhood id"],
  ["/api/neighborhoods/" + script, "script as neighborhood id"],
  ["/api/neighborhoods/-1", "negative id"],
  ["/api/neighborhoods/allston/evaluation?from=" + script, "script in evaluation filter"],
  ["/api/neighborhoods/" + traversal + "/evaluation", "traversal before /evaluation"],
  ["/api/neighborhoods/constructor/evaluation", "constructor as evaluation id"],
  ["/api/neighborhoods/" + traversal + "/context", "traversal before /context"],
  ["/api/neighborhoods/12345/context", "wrong-type context id"],
  ["/api/properties/", "missing property id"],
  ["/api/properties/%", "malformed percent-escape (was 500/503)"],
  ["/api/properties/%E0%A4%A", "truncated UTF-8 escape (was 500/503)"],
  ["/api/properties/" + traversal, "traversal as property id"],
  ["/api/properties/" + big, "huge property id"],
  ["/api/properties/-1", "negative property id"],
  ["/api/properties/" + script, "script as property id"],
  ["/api/listings/" + traversal, "traversal as listing id"],
  ["/api/listings/" + big, "huge listing id"],
  ["/api/listings/%00", "NUL listing id"],
  ["/api/listings/__proto__", "prototype name as listing id"],
  // Numbers
  ["/api/listings?limit=0", "limit below range"],
  ["/api/listings?limit=101", "limit above range"],
  ["/api/listings?limit=-5", "negative limit"],
  ["/api/listings?limit=abc", "non-numeric limit"],
  ["/api/listings?limit=0x10", "hex limit"],
  ["/api/listings?limit=1e1", "exponent limit"],
  ["/api/listings?limit=%205", "padded limit"],
  ["/api/listings?limit=", "empty limit"],
  ["/api/listings?limit=1.5", "fractional limit"],
  ["/api/listings?limit=" + "9".repeat(400), "huge limit"],
  ["/api/listings?budget=-1", "negative budget"],
  ["/api/listings?budget=Infinity", "infinite budget"],
  ["/api/listings?beds=99", "beds above range"],
  ["/api/listings?beds=two", "wrong-type beds"],
  ["/api/listings?offset=10001", "offset above range"],
  ["/api/listings?offset=-1", "negative offset"],
  ["/api/reports?limit=51", "reports limit above range"],
  ["/api/reports?limit=-1", "negative reports limit"],
  ["/api/reports?offset=99999999999", "huge offset"],
  ["/api/reports?q=ab", "search too short"],
  ["/api/reports?q=" + big, "huge search"],
  ["/api/reports?q=%00%00%00", "NUL search"],
  ["/api/reports?neighborhood=" + traversal, "traversal in reports"],
  // Required parameters
  ["/api/geocode", "missing q"],
  ["/api/geocode?q=", "empty q"],
  ["/api/geocode?q=" + big, "huge q"],
  ["/api/geocode?q=%0A%0D%09", "control characters as q"],
  ["/api/buildings", "missing address"],
  ["/api/buildings?address=ab", "address too short"],
  ["/api/buildings?address=" + big, "huge address"],
  ["/api/buildings?address=" + encodeURIComponent("😀😀😀"), "emoji-only address"],
  ["/api/distance", "missing points"],
  ["/api/distance?point=,&destination=,", "empty coordinates (was read as 0,0)"],
  ["/api/distance?point=1e999,2&destination=3,4", "exponent coordinate"],
  ["/api/distance?point=abc,def&destination=3,4", "wrong-type coordinates"],
  ["/api/distance?point=-999,-999&destination=3,4", "out-of-range coordinates"],
  ["/api/distance?point=1,2,3&destination=3,4", "three-part point"],
  ["/api/compare", "missing areas"],
  ["/api/compare?areas=allston", "one area"],
  ["/api/compare?areas=allston,allston", "duplicate areas"],
  ["/api/compare?areas=a,b,c,d,e", "too many unknown areas"],
  ["/api/compare?areas=allston," + traversal, "traversal as area"],
  ["/api/fit?area=" + script, "script as fit area"],
  ["/api/fit?area=" + big, "huge fit area"],
  ["/api/fit?area=-1", "negative fit area"],
];
// Request targets only a raw HTTP client can send; the local server must reject them itself.
const rawOnly = [
  ["//evil.example/api/health", "scheme-relative target"],
  ["http://evil.example/api/health", "absolute-form target"],
  ["/api/../../etc/passwd", "literal dot segments"],
  ["/api/health?x=" + "B".repeat(5000), "5,000-character query"],
  ["/" + "C".repeat(5000), "5,000-character path"],
];
// One valid request per route family; these must keep working.
const valid = [
  "/api/health",
  "/api/map?neighborhood=allston&bbox=-71.15,42.34,-71.1,42.37",
  "/api/neighborhoods",
  "/api/neighborhoods/allston",
  "/api/neighborhoods/brookline",
  "/api/neighborhoods/fenway/evaluation?from=2025-01-01&to=2025-12-31",
  "/api/neighborhoods/allston/context",
  "/api/charts?neighborhood=allston&from=2025-01-01&to=2025-12-31&type=Housing%20Complaints",
  "/api/reports?neighborhood=fenway&limit=3&offset=3&q=street",
  "/api/buildings?address=59%20Hopedale%20St",
  "/api/geocode?q=Brighton",
  "/api/distance?point=-71.1,42.35&destination=-71.11,42.36",
  "/api/compare?areas=allston,brighton",
  "/api/fit?area=allston",
  "/api/fit",
  "/api/properties/parcel-2201444000",
  "/api/listings?budget=3000&beds=1&limit=2&offset=0",
  "/api/listings/mapc-564aab17954cb5d8",
];
/**
 * @summary Shared assertions for one rejected response.
 * Syntax: `headers` is a plain object of lower-case header names; `text` is the raw body.
 * Logic: status is 400 or 404; the body is JSON with exactly one short `error` string; nothing
 *   that looks like a stack frame, a file path or the hostile input itself appears in it; the
 *   shared security headers are present.
 * Connection: called for the local server and for the Worker, so both are held to one rule.
 */
function assertRejected(label, status, headers, text) {
  assert.ok([400, 404].includes(status), `${label}: status ${status}, body ${text.slice(0, 120)}`);
  const body = JSON.parse(text);
  assert.deepEqual(Object.keys(body), ["error"], label);
  assert.equal(typeof body.error, "string", label);
  assert.ok(body.error.length > 0 && body.error.length <= 80, `${label}: message length ${body.error.length}`);
  assert.doesNotMatch(text, /\bat \w|node:|\.mjs|\.js:\d|\/Users\/|\/home\/|\/tmp\/|[A-Za-z]:\\|Error:|<script|AAAA|etc\/passwd/i, label);
  assertHeaders(label, headers);
}
function assertHeaders(label, headers) {
  for (const [name, value] of Object.entries(SECURITY_HEADERS))
    assert.equal(headers[name.toLowerCase()], value, `${label}: ${name}`);
  assert.match(headers["content-type"] ?? "", /^application\/json/, label);
}
/** Sends one raw request to the local server and resolves { status, headers, text }. */
function raw(port, path, method = "GET", extraHeaders = {}) {
  return new Promise((resolve, reject) => {
    const req = httpRequest({ host: "127.0.0.1", port, path, method, headers: extraHeaders }, (res) => {
      let text = "";
      res.setEncoding("utf8");
      res.on("data", (chunk) => (text += chunk));
      res.on("end", () => resolve({ status: res.statusCode, headers: res.headers, text }));
    });
    req.on("error", reject);
    req.end();
  });
}

test("local server: hostile input answers 400 or 404 JSON, never 500, never a stack trace", async (t) => {
  const dir = mkdtempSync(join(tmpdir(), "nestq-security-"));
  const port = 20000 + (process.pid % 20000);
  const server = spawn(process.execPath, ["backend/server.mjs"], {
    env: { ...process.env, PORT: String(port), HOST: "127.0.0.1", NESTQ_DB_PATH: join(dir, "db.sqlite"), CORS_ORIGINS: "https://vedantkejariwal.github.io" },
    stdio: ["ignore", "pipe", "pipe"],
  });
  let log = "";
  server.stdout.on("data", (d) => (log += d));
  server.stderr.on("data", (d) => (log += d));
  t.after(() => {
    server.kill();
    rmSync(dir, { recursive: true, force: true });
  });
  // Wait for the "listening" line (the first start seeds SQLite from the snapshot).
  for (let i = 0; i < 200 && !log.includes("listening"); i++) await new Promise((r) => setTimeout(r, 100));
  assert.ok(log.includes("listening"), "server did not start: " + log.slice(0, 300));

  for (const [path, why] of [...hostile, ...rawOnly]) {
    const r = await raw(port, path);
    assertRejected(`${why} → ${path.slice(0, 80)}`, r.status, r.headers, r.text);
  }
  for (const path of valid) {
    const r = await raw(port, path);
    assert.equal(r.status, 200, path + " → " + r.text.slice(0, 120));
    assertHeaders(path, r.headers);
    JSON.parse(r.text);
  }
  // Methods: read-only. Anything but GET/OPTIONS is 405 with the same safe headers.
  for (const method of ["POST", "PUT", "PATCH", "DELETE"]) {
    const r = await raw(port, "/api/map", method);
    assert.equal(r.status, 405, method);
    assert.equal(r.headers.allow, "GET, OPTIONS");
    assertHeaders(method, r.headers);
  }
  assert.equal((await raw(port, "/api/map", "OPTIONS")).status, 204);
  // CORS: only an allow-listed origin is reflected; a stranger gets no allow-origin header.
  const stranger = await raw(port, "/api/health", "GET", { Origin: "https://evil.example" });
  assert.equal(stranger.headers["access-control-allow-origin"], undefined);
  const pages = await raw(port, "/api/health", "GET", { Origin: "https://vedantkejariwal.github.io" });
  assert.equal(pages.headers["access-control-allow-origin"], "https://vedantkejariwal.github.io");
  // The health route advertises the route families the website checks before calling.
  assert.deepEqual(JSON.parse(pages.text).routes, [...ROUTES]);
  // Nothing the hostile requests did was unexpected enough to be logged as a server error.
  assert.doesNotMatch(log, /NestQ API error/, log.slice(-400));
});

test("production Worker: same hostile input, same answers, GET/OPTIONS only, CORS fixed to Pages", async () => {
  const dir = mkdtempSync(join(tmpdir(), "nestq-worker-security-"));
  try {
    execFileSync(process.execPath, ["scripts/build-api-worker.mjs", dir]);
    const code = readFileSync(dir + "/server/index.js", "utf8");
    const { default: worker } = await import("data:text/javascript;base64," + Buffer.from(code).toString("base64"));
    const call = async (path, init) => {
      const response = await worker.fetch(new Request("https://api.test" + path, init));
      return { status: response.status, headers: Object.fromEntries(response.headers), text: await response.text() };
    };
    for (const [path, why] of hostile) {
      const r = await call(path);
      assertRejected(`worker ${why} → ${path.slice(0, 80)}`, r.status, r.headers, r.text);
      assert.equal(r.headers["access-control-allow-origin"], "https://vedantkejariwal.github.io");
    }
    // The Worker receives an absolute URL, so a 5,000-character one is rejected by its own cap.
    assertRejected("worker long URL", ...Object.values(await call("/api/health?x=" + "B".repeat(5000))));
    for (const path of valid) {
      const r = await call(path);
      assert.equal(r.status, 200, "worker " + path + " → " + r.text.slice(0, 120));
      assertHeaders("worker " + path, r.headers);
      assert.match(r.headers["strict-transport-security"] ?? "", /max-age=\d+/);
    }
    for (const method of ["POST", "PUT", "PATCH", "DELETE", "HEAD"]) {
      const r = await call("/api/map", { method });
      assert.equal(r.status, 405, "worker " + method);
      assert.equal(r.headers.allow, "GET, OPTIONS");
    }
    const preflight = await call("/api/map", { method: "OPTIONS", headers: { Origin: "https://evil.example" } });
    assert.equal(preflight.status, 204);
    assert.equal(preflight.headers["access-control-allow-origin"], "https://vedantkejariwal.github.io");
    assert.equal(preflight.headers["access-control-allow-methods"], "GET, OPTIONS");
    assert.deepEqual(JSON.parse((await call("/api/health")).text).routes, [...ROUTES]);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
