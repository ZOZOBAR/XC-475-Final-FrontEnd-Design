-- Syntax: SQLite ALTER TABLE adds one nullable column; existing rows read NULL.
-- Logic (brief 13 D): marks a chat answer that used web search ('web'). A web answer is kept
--   only as chat history: later turns label it as found on the web and never count its numbers
--   as NestQ's records, and nothing copies it into listings, ai_reviews, ai_boxes or summaries.
-- Connection: backend/ai-chat.mjs chatRoute() writes and reads it.
ALTER TABLE chat_messages ADD COLUMN source TEXT;
