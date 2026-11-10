import { DatabaseSync } from "node:sqlite";
import { mkdirSync, readFileSync } from "node:fs";
import { dirname } from "node:path";
/**
 * @summary Local persistent snapshot store: one SQLite row holding the reviewed public snapshot.
 * Syntax: `node:sqlite`'s DatabaseSync is Node's built-in synchronous SQLite driver; the
 *   `process.argv[1]?.endsWith("store.mjs")` check runs the import block only when executed directly.
 * Logic: openStore() wraps the table; run as a script, it imports backend/data/neighborhoods.json.
 * Connection: backend/server.mjs opens it on start (seeding from the JSON if empty) and
 *   backend/api.test.mjs tests it. The Cloudflare Worker does not use it (it embeds the snapshot).
 */
/**
 * @summary Opens (or creates) the SQLite file and returns version/load/save/close helpers.
 * Syntax: a default parameter reads NESTQ_DB_PATH; `?.captured_at` yields undefined when no row.
 * Logic: create the folder and table (WAL mode), then expose methods that read or upsert the
 *   single id=1 row; save() rejects a snapshot without schemaVersion 1, reports or neighborhoods.
 * Connection: backend/server.mjs calls load()/save() on start and version() per request to pick
 *   up a re-import; the CLI block below seeds the file.
 */
export function openStore(
  path = process.env.NESTQ_DB_PATH || "backend/data/nestq.sqlite",
) {
  mkdirSync(dirname(path), { recursive: true });
  const db = new DatabaseSync(path);
  db.exec(
    "PRAGMA journal_mode=WAL; CREATE TABLE IF NOT EXISTS snapshots (id INTEGER PRIMARY KEY CHECK(id=1), captured_at TEXT NOT NULL, body TEXT NOT NULL)",
  );
  return {
    version: () =>
      db.prepare("SELECT captured_at FROM snapshots WHERE id=1").get()
        ?.captured_at,
    load: () => {
      const row = db.prepare("SELECT body FROM snapshots WHERE id=1").get();
      return row ? JSON.parse(row.body) : null;
    },
    save: (data) => {
      if (
        data.schemaVersion !== 1 ||
        !data.reports?.length ||
        !data.neighborhoods?.features?.length
      )
        throw new Error("Invalid snapshot");
      db.prepare(
        "INSERT INTO snapshots VALUES (1,?,?) ON CONFLICT(id) DO UPDATE SET captured_at=excluded.captured_at,body=excluded.body",
      ).run(data.capturedAt, JSON.stringify(data));
    },
    close: () => db.close(),
  };
}
if (process.argv[1]?.endsWith("store.mjs")) {
  const store = openStore();
  store.save(
    JSON.parse(readFileSync("backend/data/neighborhoods.json", "utf8")),
  );
  store.close();
  console.log("Imported snapshot into persistent SQLite store");
}
