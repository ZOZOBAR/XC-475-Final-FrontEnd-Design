-- Brief 13, PR 1: the AI boxes (a few short points and the full answer behind them).
-- Syntax: plain SQLite DDL, applied after 0004 (0005 is the activity tables, PR #51). A UNIQUE
--   index over several columns makes "one box per kind, subject, persona, facts and model", so
--   `INSERT OR IGNORE` keeps the first of two answers written at the same moment.
-- Logic:
--   ai_boxes    one checked box per (kind, subject, persona, facts, model). kind is 'review' (a
--               listing's review), and later 'tour', 'compare', 'area'. subject is the listing id,
--               the compared ids or the area. persona_hash 'none' is the general box: it holds
--               nothing about any visitor, is written once and is shared by everyone, and its
--               visitor_id is left empty. A personal box keeps the id that first asked for it.
--               points_json is the list of 2 to 4 points; answer is the full text behind them.
--               A data refresh changes facts_hash, so an old box is never shown against new facts.
--   The brief-12 `reviews` table stays as it is (older saved reviews; no longer written).
-- Connection: generateBox() in backend/ai-review.mjs writes and reads it; digRoute() in
--   backend/ai-chat.mjs reads it; listed in backend/saved-data.mjs ("What NestQ saves").
CREATE TABLE IF NOT EXISTS ai_boxes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  kind TEXT NOT NULL,
  subject TEXT NOT NULL,
  persona_hash TEXT NOT NULL,       -- 'none' for the general box
  facts_hash TEXT NOT NULL,
  model TEXT NOT NULL,
  points_json TEXT NOT NULL,
  answer TEXT NOT NULL,
  visitor_id TEXT,                  -- who first asked for a personal box; empty for a general one
  account_id TEXT,
  created_at TEXT NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS ai_boxes_key ON ai_boxes (kind, subject, persona_hash, facts_hash, model);
