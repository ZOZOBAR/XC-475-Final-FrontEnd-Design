import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { SAVED, SAVED_NOTES, SAVED_SENTENCE } from "./saved-data.mjs";

/**
 * @summary Keeps "What NestQ saves" true: it must match the database migrations exactly.
 * Syntax: node:test. A regular expression pulls each `CREATE TABLE name ( ... );` block out of
 *   the migration files; each line's first word is a column name (comments are removed first).
 * Logic: every table that can hold something about a visitor (migrations 0002 onwards) must be
 *   in the list with exactly its columns, and the list must not name a table or column that
 *   does not exist. Adding a column without updating the notice fails this test.
 * Connection: backend/saved-data.mjs; backend/d1/migrations/.
 */
const dir = new URL("./d1/migrations/", import.meta.url);
const tables = new Map();
for (const file of readdirSync(dir).filter((f) => f.endsWith(".sql") && !f.startsWith("0001_")).sort()) {
  const sql = readFileSync(new URL(file, dir), "utf8").replace(/--.*$/gm, "");
  for (const m of sql.matchAll(/CREATE TABLE IF NOT EXISTS (\w+) \(([\s\S]*?)\n\)(?: WITHOUT ROWID)?;/g)) {
    const columns = m[2].split("\n").map((line) => line.trim().split(/\s+/)[0]).filter((word) => word && !["PRIMARY", "UNIQUE", "FOREIGN", "CHECK"].includes(word));
    tables.set(m[1], columns);
  }
  // A column added later (0007: chat_messages.source) counts as the table's too.
  for (const m of sql.matchAll(/ALTER TABLE (\w+) ADD COLUMN (\w+)/g)) tables.get(m[1])?.push(m[2]);
}

test("the list names every visitor table and every column, and nothing that does not exist", () => {
  assert.ok(tables.size >= 7, "the migrations were read");
  assert.deepEqual(SAVED.map((s) => s.table).sort(), [...tables.keys()].sort());
  for (const item of SAVED) assert.deepEqual([...item.columns].sort(), [...tables.get(item.table)].sort(), item.table);
  for (const item of SAVED) assert.ok(item.title && item.text.length > 20 && !/\b(TEXT|INTEGER|json|hash16)\b/.test(item.text), "plain words: " + item.table);
});

test("the sentences say what the code does", () => {
  assert.match(SAVED_SENTENCE, /answers, what you do on the site, addresses you search and your chat messages/);
  assert.match(SAVED_SENTENCE, /no name or email/);
  // No table has a column for a name, an email, a phone number or a raw network address.
  const all = [...tables.values()].flat();
  assert.ok(!all.some((c) => /name|email|phone|address|^ip$/.test(c)), "no identifying column");
  // No column for a location, a user-agent string or a fingerprint either (activity recording).
  assert.ok(!all.some((c) => /^lat|^lng|^lon|geo|location|user_agent|^ua$|fingerprint|language|timezone/.test(c)), "no location or fingerprint column");
  // Typed addresses are saved (Ved, Dec 8): the list and the notes must say so plainly.
  assert.ok(SAVED_NOTES.some((n) => /Addresses you type into the address search are saved/.test(n)), "says searched addresses are saved");
  assert.ok(tables.get("activity").includes("search_text"), "the column that holds them exists");
  assert.ok(SAVED_NOTES.some((n) => /Nothing you type anywhere else is saved/.test(n)), "says nothing else typed is saved");
  // Brief 13 D: a question can become a web search; the note says so and names the switch.
  assert.ok(SAVED_NOTES.some((n) => /Search the web/.test(n) && /search provider/.test(n)), "says a question may become a web search");
  assert.ok(SAVED_NOTES.some((n) => /not available yet/.test(n)), "says that server-side delete is not built");
  assert.ok(SAVED_NOTES.some((n) => /Anthropic/.test(n)), "says who the AI provider is");
});
