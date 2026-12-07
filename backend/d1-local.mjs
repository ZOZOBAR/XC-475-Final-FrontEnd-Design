import { DatabaseSync } from "node:sqlite";
import { readFileSync, readdirSync } from "node:fs";

/**
 * @summary A stand-in for Cloudflare D1 that runs on Node's built-in SQLite, for tests.
 * Syntax: D1's API is `db.prepare(sql).bind(a, b).first() / .all() / .run()`, `db.batch([...])`
 *   and `db.exec(sql)`, all returning promises. This wraps `node:sqlite`'s synchronous
 *   DatabaseSync in the same method names and result shapes ({ results }, { meta }).
 * Logic: D1 is SQLite, so the same migration files and the same queries run here unchanged.
 *   That lets `npm run test:backend` cover the database code with no Cloudflare account, no
 *   wrangler and no network. Only the methods the backend uses are provided.
 * Connection: backend/d1.test.mjs and backend/cf-worker.test.mjs pass this as `env.DB`. Real
 *   requests get the real binding from wrangler (wrangler.toml → [[d1_databases]]).
 */
export function openLocalD1(path = ":memory:") {
  const db = new DatabaseSync(path);
  const statement = (sql, args = []) => ({
    bind: (...next) => statement(sql, next),
    first: async (column) => {
      const row = db.prepare(sql).get(...args) ?? null;
      return column && row ? row[column] : row;
    },
    all: async () => ({ success: true, results: db.prepare(sql).all(...args) }),
    run: async () => {
      const info = db.prepare(sql).run(...args);
      return { success: true, meta: { changes: Number(info.changes), last_row_id: Number(info.lastInsertRowid) } };
    },
  });
  return {
    prepare: (sql) => statement(sql),
    exec: async (sql) => void db.exec(sql),
    // D1 runs a batch as one transaction: all statements succeed or none do.
    batch: async (statements) => {
      db.exec("BEGIN");
      try {
        const out = [];
        for (const s of statements) out.push(await s.run());
        db.exec("COMMIT");
        return out;
      } catch (error) {
        db.exec("ROLLBACK");
        throw error;
      }
    },
    close: () => db.close(),
  };
}

/** Syntax: reads every .sql file in the migrations folder in name order and runs it.
 * Logic: the same files wrangler applies to the real database, so a test database always has
 *   the real table shapes. Connection: backend/d1/migrations/; used by the two test files. */
export async function migrate(db, dir = "backend/d1/migrations") {
  for (const file of readdirSync(dir).filter((f) => f.endsWith(".sql")).sort()) await db.exec(readFileSync(`${dir}/${file}`, "utf8"));
  return db;
}
