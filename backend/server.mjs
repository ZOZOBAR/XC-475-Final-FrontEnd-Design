import { createServer } from "node:http";
import { readFileSync } from "node:fs";
import { openStore } from "./store.mjs";
import { route, InputError } from "./api.mjs";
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
const listings = JSON.parse(
  readFileSync(
    new URL("../src/data/listings-snapshot.json", import.meta.url),
    "utf8",
  ),
);
let data = { ...store.load(), listings };
const origins = (
  process.env.CORS_ORIGINS ||
  "https://vedantkejariwal.github.io,http://localhost:5173,http://127.0.0.1:4186"
).split(",");
const server = createServer((req, res) => {
  const headers = {
    "Content-Type": "application/json; charset=utf-8",
    "X-Content-Type-Options": "nosniff",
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
    if (store.version() !== data.capturedAt)
      data = { ...store.load(), listings };
    const body = route(new URL(req.url, "http://localhost"), data);
    res.writeHead(body ? 200 : 404, headers);
    res.end(JSON.stringify(body ?? { error: "Not found" }));
  } catch (e) {
    const status = e instanceof InputError ? 400 : 500;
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
