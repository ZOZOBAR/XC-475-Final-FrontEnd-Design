-- Activity recording for analysis after Demo Day (Ved, December 8).
-- Syntax: SQLite (Cloudflare D1), applied after 0004. `WITHOUT ROWID` stores a table in its
--   primary key's order with no second hidden index, so one event is ONE row written. D1's free
--   plan allows 100,000 rows written a day and counts every index as another row, which is why
--   `activity` has no other index: analysis reads an exported CSV, not this table.
-- Logic:
--   sessions         one row per visit in one browser tab: when it started and coarse context
--                    (phone/tablet/desktop, screen and window size rounded, browser family and
--                    major version, the site the visitor came from by host name only, first page).
--                    No full user-agent text, no IP address, no location, no language or fonts.
--   activity         one row per recorded action, numbered in order inside its session
--                    (session_id, seq). `event` is a short fixed name from the catalogue in
--                    backend/activity.mjs; target/value are short labels written in the code,
--                    never text a visitor typed. The one exception is `search_text`: the address
--                    typed into the address search, only on the event `address_search`,
--                    shortened to 120 characters, never logged.
--   activity_counts  how many activity rows were stored today, for the whole site ('all') and
--                    per visitor ('v:<id>'), so the route can stop at the daily ceiling and the
--                    per-visitor cap without counting the big table.
--   This is a separate record from `events` (0002), which persona points are worked out from.
--   Nothing here is read by the persona code, the reviews or the chat.
-- Connection: written by POST /api/ai/activity (backend/activity.mjs); sent by src/data/track.ts;
--   exported by scripts/export-activity.mjs; listed for visitors in backend/saved-data.mjs.

CREATE TABLE IF NOT EXISTS sessions (
  id TEXT PRIMARY KEY,              -- random id made by the browser for one visit in one tab
  visitor_id TEXT NOT NULL,
  account_id TEXT,
  started_at TEXT NOT NULL,         -- browser time (ISO)
  received_at TEXT NOT NULL,
  device TEXT,                      -- phone | tablet | desktop
  screen_w INTEGER,                 -- rounded to 10
  screen_h INTEGER,
  viewport_w INTEGER,               -- rounded to 50
  viewport_h INTEGER,
  browser TEXT,                     -- family and major version only, e.g. "Chrome 142"
  referrer_host TEXT,               -- host name only, never a path or query
  landing_page TEXT
) WITHOUT ROWID;

CREATE TABLE IF NOT EXISTS activity (
  session_id TEXT NOT NULL,
  seq INTEGER NOT NULL,             -- 1, 2, 3 ... in the order things happened in the session
  visitor_id TEXT NOT NULL,
  account_id TEXT,
  event TEXT NOT NULL,              -- a name from ACTIVITY_EVENTS in backend/activity.mjs
  at TEXT NOT NULL,                 -- browser time (ISO)
  received_at TEXT NOT NULL,
  page TEXT,                        -- the screen it happened on
  page_seq INTEGER,                 -- 1 for the first page viewed in the session, 2 for the next ...
  listing_id TEXT,
  area TEXT,
  target TEXT,                      -- the named element, e.g. nav.explore
  value TEXT,                       -- a short label, e.g. a filter's new setting
  num REAL,                         -- seconds, percent, a count or a length
  extra TEXT,                       -- small JSON of short labels and numbers
  search_text TEXT,                 -- only for address_search: the address as typed, shortened
  PRIMARY KEY (session_id, seq)
) WITHOUT ROWID;

CREATE TABLE IF NOT EXISTS activity_counts (
  day TEXT NOT NULL,                -- YYYY-MM-DD (UTC)
  scope TEXT NOT NULL,              -- 'all' | 'v:<visitor id>'
  n INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (day, scope)
) WITHOUT ROWID;
