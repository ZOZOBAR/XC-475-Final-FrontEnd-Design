-- Brief 12, PR 3: saved reviews, usage counts (the caps and the daily budget) and check counts.
-- Syntax: plain SQLite DDL, applied after 0002. A PRIMARY KEY over several columns makes
--   "one row per day, scope and kind", which `INSERT ... ON CONFLICT DO UPDATE` then adds to.
-- Logic:
--   reviews     one saved AI review per (listing, persona, facts, model). The same listing and
--               the same persona reuse the saved text; a data refresh changes facts_hash, so an
--               old review is never shown against new facts.
--   usage       counters per day. scope 'all' is the whole site (its cost is the daily budget);
--               'v:<visitor id>' and 'ip:<hash>' are the per-visitor and per-address caps. The
--               address is stored only as a hash that changes every day. Cost is kept in
--               millionths of a dollar so it stays a whole number.
--   ai_checks   how often a model answer passed the check or was thrown away, and why (a short
--               code such as check:number). No answer text and no visitor text is stored here.
-- Connection: backend/ai-review.mjs; GET /api/ai/status reports today's counts; scripts/eval-ai.mjs
--   reads the same codes.

CREATE TABLE IF NOT EXISTS reviews (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  listing_id TEXT NOT NULL,
  persona_hash TEXT NOT NULL,
  facts_hash TEXT NOT NULL,
  model TEXT NOT NULL,
  text TEXT NOT NULL,
  visitor_id TEXT,                  -- who first asked for it
  account_id TEXT,
  created_at TEXT NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS reviews_key ON reviews (listing_id, persona_hash, facts_hash, model);

CREATE TABLE IF NOT EXISTS usage (
  day TEXT NOT NULL,                -- YYYY-MM-DD (UTC)
  scope TEXT NOT NULL,              -- 'all' | 'v:<visitor id>' | 'ip:<daily hash>'
  kind TEXT NOT NULL,               -- 'review' | 'parse' | 'chat'
  calls INTEGER NOT NULL DEFAULT 0,
  input_tokens INTEGER NOT NULL DEFAULT 0,
  output_tokens INTEGER NOT NULL DEFAULT 0,
  cost_micro_usd INTEGER NOT NULL DEFAULT 0,
  last_at TEXT,
  PRIMARY KEY (day, scope, kind)
);

CREATE TABLE IF NOT EXISTS ai_checks (
  day TEXT NOT NULL,
  kind TEXT NOT NULL,               -- 'review' | 'parse' | 'chat'
  outcome TEXT NOT NULL,            -- 'ok' | 'check:<reason>' | 'refusal' | 'max_tokens' | 'error'
  n INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (day, kind, outcome)
);
