-- Brief 12, PR 4: Ask NestQ chat.
-- Syntax: SQLite (Cloudflare D1). Applied in order by `wrangler d1 migrations apply`.
-- Logic: one row per chat message. A visitor's question is stored when it is accepted; NestQ's
--   answer is stored only when it passed the checks and was shown in full. The last few rows of
--   a conversation are read back as context for the next question, so the browser never sends
--   the history itself (a browser could invent "what NestQ said earlier").
--   Messages may contain personal details: they are stored here, sent to the model, and never
--   logged. `account_id` is empty until sign-in exists (PR 5), like the other visitor tables.
-- Connection: backend/ai-chat.mjs; visitors is in 0002_visitors_events.sql.

CREATE TABLE IF NOT EXISTS chat_messages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  visitor_id TEXT NOT NULL,
  account_id TEXT,
  conversation_id TEXT NOT NULL,    -- random id made by the browser for one open chat
  role TEXT NOT NULL,               -- user | assistant
  text TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS chat_messages_conversation ON chat_messages (visitor_id, conversation_id, id);
