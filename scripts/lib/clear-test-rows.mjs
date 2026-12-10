/**
 * @summary Builds the SQL that counts and deletes test rows from the eight visitor tables.
 * Syntax: pure functions, no database and no wrangler here. `parseBound` turns "2026-12-07" or
 *   a full ISO time into the ISO text the tables store; `clearPlan` returns
 *   `{ tables: [{ table, count, remove }], kept }` where `count` and `remove` are SQL strings.
 *   Values are checked against strict patterns before being placed in the SQL, because
 *   `wrangler d1 execute` takes whole statements and has no bound parameters.
 * Logic: the tables are visitors, persona_snapshots, events, chat_messages, reviews, and the
 *   two activity tables, activity (which includes searched addresses) and sessions, and
 *   ai_boxes (brief 13), only the boxes written for one visitor: a general box has no visitor id,
 *   is shared by everyone and holds nothing a visitor did, so it is never cleared. Every
 *   time column holds `new Date().toISOString()` (UTC), so comparing text compares time.
 *   - By date range: a row is chosen when its server time is inside [from, to). A visitor row
 *     is chosen only when it was first AND last seen inside the range, so someone who was also
 *     seen outside the range keeps their id (their rows inside the range still go).
 *   - By visitor id: every row of that id, and the visitor row itself.
 *   - Both: that id's rows inside the range.
 *   Reviews with no visitor id are chosen by date only. `usage`, `ai_checks` and
 *   `activity_counts` (daily counts and site totals) are never touched: they hold the budget,
 *   the eval history and the day's activity ceiling, and contain nothing a visitor did or typed.
 *   Child tables are deleted before `visitors` so a failure part-way never leaves a visitor
 *   row gone while its rows remain.
 * Connection: scripts/clear-test-rows.mjs runs these through wrangler; tested against the real
 *   migrations in backend/clear-test-rows.test.mjs; tables in backend/d1/migrations/0002-0006.
 */
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const VISITOR = /^[a-z0-9-]{16,64}$/; // the same pattern the server accepts (src/data/aiApi.ts)

/** Syntax: returns ISO text or throws. Logic: a bare date means the start of that day in UTC;
 * for `--to`, `endOfDay` moves a bare date to the start of the next day so the day is included. */
export function parseBound(value, endOfDay = false) {
  const text = String(value ?? "").trim();
  const date = new Date(DAY.test(text) ? text + "T00:00:00.000Z" : text);
  if (!text || Number.isNaN(date.getTime()) || !/^\d{4}-\d{2}-\d{2}/.test(text)) throw new Error('Not a date: "' + text + '". Use YYYY-MM-DD or a full ISO time such as 2026-12-07T14:00:00Z.');
  if (DAY.test(text) && endOfDay) date.setUTCDate(date.getUTCDate() + 1);
  return date.toISOString();
}

/** Each table's visitor column and the time column that says when the server stored the row. */
const CHILDREN = [
  { table: "events", who: "visitor_id", when: "received_at" },
  { table: "persona_snapshots", who: "visitor_id", when: "created_at" },
  { table: "chat_messages", who: "visitor_id", when: "created_at" },
  { table: "reviews", who: "visitor_id", when: "created_at" },
  // AI boxes (migration 0006). `personal` keeps the shared general boxes (no visitor id) out.
  { table: "ai_boxes", who: "visitor_id", when: "created_at", personal: true },
  // Activity recording (migration 0005). `activity` holds the searched addresses (search_text),
  // so clearing it clears them too. `sessions` goes by when the server first stored the visit.
  { table: "activity", who: "visitor_id", when: "received_at" },
  { table: "sessions", who: "visitor_id", when: "received_at" },
];

export function clearPlan({ from, to, visitors = [] } = {}) {
  const ids = [...new Set(visitors)];
  for (const id of ids) if (!VISITOR.test(id)) throw new Error('Not a visitor id: "' + id + '". Expected 16 to 64 of a-z, 0-9 and "-".');
  const ranged = from !== undefined || to !== undefined;
  if (ranged && (from === undefined || to === undefined)) throw new Error("Give both --from and --to.");
  if (!ranged && !ids.length) throw new Error("Give a date range (--from and --to), a visitor id (--visitor), or both.");
  // The values below passed the patterns above, so they contain no quote characters.
  const start = ranged ? parseBound(from) : null;
  const end = ranged ? parseBound(to, true) : null;
  if (ranged && !(start < end)) throw new Error("--from must be before --to.");
  const idList = ids.map((id) => "'" + id + "'").join(", ");
  const where = (who, columns) => {
    const parts = [];
    if (ids.length) parts.push(who + " IN (" + idList + ")");
    if (ranged) for (const c of columns) parts.push(c + " >= '" + start + "' AND " + c + " < '" + end + "'");
    return parts.join(" AND ");
  };
  const tables = [...CHILDREN.map((c) => ({ table: c.table, where: (c.personal ? c.who + " IS NOT NULL AND " : "") + where(c.who, [c.when]) })), { table: "visitors", where: where("id", ["created_at", "last_seen_at"]) }].map(({ table, where: w }) => ({
    table,
    count: "SELECT COUNT(*) AS n FROM " + table + " WHERE " + w,
    remove: "DELETE FROM " + table + " WHERE " + w,
  }));
  return { tables, from: start, to: end, visitors: ids };
}
