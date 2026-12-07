-- Brief 12, PR 1: the facts the AI reads, copied from Dhruv's files by scripts/load-d1.mjs.
-- Syntax: plain SQLite DDL. `IF NOT EXISTS` makes the file safe to apply twice. D1 applies each
--   file in this folder once, in name order (`wrangler d1 migrations apply nestq`).
-- Logic: four tables. `listings` has a few plain columns the chat's search tool can filter on and
--   the full evidence object as JSON for everything else; `areas` holds neighbourhood context;
--   `summaries` holds the pre-written generic summaries when their file exists; `data_meta` says
--   which data version is loaded. Every row carries `data_version`, so a reload replaces rows and
--   then deletes the ones left over from an older version.
-- Connection: written by scripts/load-d1.mjs (rows from scripts/lib/d1-facts.mjs), read by
--   backend/ai-routes.mjs. The files in public/evidence/ stay the single source; this is a copy.
--   Tables for visitors, events, reviews and chat arrive with the PRs that use them (0002+).

CREATE TABLE IF NOT EXISTS data_meta (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS listings (
  id TEXT PRIMARY KEY,              -- listingId, e.g. mapc-0865ce70540bec04
  area_id TEXT NOT NULL,            -- planning neighbourhood id, e.g. mission-hill
  area TEXT NOT NULL,
  in_scope INTEGER NOT NULL,        -- 1 for the five areas the interface offers
  rent INTEGER NOT NULL,            -- asking rent in the ad, dollars per month
  beds INTEGER NOT NULL,            -- 0 is a studio
  observed_date TEXT,               -- when the ad was seen; not current availability
  match TEXT NOT NULL,              -- building match: verified | approximate | none
  address TEXT,                     -- matched building's address (not the unit); null if unknown
  parcel_id TEXT,
  t_stop TEXT,
  t_stop_walk_min INTEGER,          -- routed walk; null when not routed
  bu_walk_min INTEGER,              -- routed walk to BU Charles River; null when not routed
  fair_rent_delta_pct INTEGER,      -- % above (+) or below (-) HUD's ZIP benchmark; null if none
  open_code_violations INTEGER,     -- open City building-code cases for the matched building
  facts_hash TEXT NOT NULL,         -- first 16 hex of sha256(facts_json)
  facts_json TEXT NOT NULL,         -- the full evidence object plus buildingCodeViolations
  data_version TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS listings_search ON listings (in_scope, area_id, beds, rent);

CREATE TABLE IF NOT EXISTS areas (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  in_scope INTEGER NOT NULL,
  shown_listings INTEGER NOT NULL,  -- rows of this area in `listings`
  facts_json TEXT NOT NULL,         -- median rents, safety context with its caveats, census
  data_version TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS summaries (
  listing_id TEXT PRIMARY KEY,
  text TEXT NOT NULL,
  facts_hash TEXT NOT NULL,         -- the summary file's own hash of the packet it was written from
  model TEXT,
  generated_at TEXT,
  data_version TEXT NOT NULL        -- the listings data version it was checked against at load
);
