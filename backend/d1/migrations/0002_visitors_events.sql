-- Brief 12, PR 2: who is browsing (an anonymous random id), what they did, and their persona.
-- Syntax: plain SQLite DDL, applied once by `wrangler d1 migrations apply nestq` after 0001.
--   `INTEGER PRIMARY KEY AUTOINCREMENT` numbers rows in arrival order.
-- Logic: no name, email or IP address is stored. `visitor_id` is a random id made in the
--   visitor's browser. Every table also has a nullable `account_id`: when sign-in arrives, an
--   account can claim a visitor's rows by filling that column, with no table change.
--   `events` keeps the activity that persona points are worked out from (type, listing, time);
--   points themselves are never stored, they are recomputed from the events when needed.
--   `persona_snapshots` keeps the persona the visitor's browser sent, including their own
--   paragraph. That free text is stored here and nowhere else, and is never logged.
-- Connection: written by POST /api/ai/events (backend/ai-routes.mjs); the browser side is
--   src/data/aiApi.ts. Reviews, usage and chat tables arrive with their own PRs (0003+).

CREATE TABLE IF NOT EXISTS visitors (
  id TEXT PRIMARY KEY,
  account_id TEXT,
  created_at TEXT NOT NULL,
  last_seen_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  visitor_id TEXT NOT NULL,
  account_id TEXT,
  type TEXT NOT NULL,               -- open | shortlist | unshortlist | compare | dwell | mapArea | hover
  listing_id TEXT,
  area TEXT,
  beds INTEGER,
  rent INTEGER,
  seconds INTEGER,                  -- only for dwell
  at TEXT NOT NULL,                 -- when it happened in the browser (ISO time)
  received_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS events_visitor ON events (visitor_id, received_at);

CREATE TABLE IF NOT EXISTS persona_snapshots (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  visitor_id TEXT NOT NULL,
  account_id TEXT,
  persona_hash TEXT NOT NULL,       -- first 16 hex of sha256(persona_json); skips unchanged saves
  persona_json TEXT NOT NULL,       -- stated answers, dismissed guesses, the visitor's paragraph
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS persona_snapshots_visitor ON persona_snapshots (visitor_id, id);
