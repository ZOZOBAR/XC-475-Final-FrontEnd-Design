/**
 * @summary The parts of the export that need no database: CSV writing, the two summaries and
 *   the README that explains every file and column.
 * Syntax: pure functions. `toCsv(rows, columns)` returns text; `perSession` and `perListing`
 *   take the raw rows and return summary rows; `readme(options)` returns Markdown.
 * Logic: typed text is left out unless `withText` is true: chat messages, the words a visitor
 *   typed in the survey (inside persona_json) and the addresses typed into the address search.
 *   Without the flag those columns are replaced by their length, so analysis can still count
 *   them. Cells that start with = + - @ get a leading apostrophe so a spreadsheet does not run
 *   them as formulas.
 * Connection: scripts/export-activity.mjs reads the tables through wrangler and calls these;
 *   tested in backend/export-activity.test.mjs; event names come from backend/activity.mjs.
 */
import { ACTIVITY_EVENTS } from "../../backend/activity.mjs";

/** Syntax: RFC 4180 quoting: a cell with a comma, quote or line break is wrapped in quotes and
 * its quotes doubled. Logic: null is an empty cell. Connection: every file the export writes. */
export function toCsv(rows, columns) {
  const cell = (v) => {
    if (v === null || v === undefined) return "";
    let text = String(v);
    if (typeof v === "string" && /^[=+\-@]/.test(text)) text = "'" + text;
    return /[",\n\r]/.test(text) ? '"' + text.replace(/"/g, '""') + '"' : text;
  };
  return [columns.join(","), ...rows.map((row) => columns.map((c) => cell(row[c])).join(","))].join("\n") + "\n";
}

/** Syntax: returns new rows; the input is not changed. Logic: without the flag, each typed
 * text column is removed and a `<column>_length` number takes its place.
 * Connection: chat_messages.text and activity.search_text. */
export function hideText(rows, column, withText) {
  if (withText) return rows;
  return rows.map(({ [column]: text, ...rest }) => ({ ...rest, [column + "_length"]: typeof text === "string" ? text.length : null }));
}
/** Logic: the saved answers stay; only the visitor's own paragraph inside them is cut out.
 * Connection: persona_snapshots.persona_json. */
export function hideParagraph(rows, withText) {
  if (withText) return rows;
  return rows.map((row) => {
    try {
      const { paragraph, ...rest } = JSON.parse(row.persona_json);
      return { ...row, persona_json: JSON.stringify({ ...rest, paragraph_length: typeof paragraph === "string" ? paragraph.length : null }) };
    } catch {
      return { ...row, persona_json: null };
    }
  });
}

/** Syntax: groups activity rows by session. Logic: one row per visit: who, when, device, how
 * many pages and actions, the pages in the order they were opened, the first and last page
 * (the last is the exit page) and the seconds between the first and last action.
 * Connection: per_session.csv. */
export function perSession(sessions, activity) {
  const bySession = new Map();
  for (const a of activity) {
    if (!bySession.has(a.session_id)) bySession.set(a.session_id, []);
    bySession.get(a.session_id).push(a);
  }
  const known = new Map(sessions.map((s) => [s.id, s]));
  return [...bySession.entries()].map(([id, list]) => {
    list.sort((a, b) => a.seq - b.seq);
    const views = list.filter((a) => a.event === "page_view");
    const s = known.get(id) ?? {};
    return {
      session_id: id,
      visitor_id: list[0].visitor_id,
      started_at: s.started_at ?? list[0].at,
      device: s.device ?? null,
      browser: s.browser ?? null,
      referrer_host: s.referrer_host ?? null,
      actions: list.length,
      page_views: views.length,
      page_order: views.map((v) => v.page).join(" > "),
      landing_page: views[0]?.page ?? s.landing_page ?? null,
      exit_page: list[list.length - 1].page,
      seconds_visible: list.filter((a) => a.event === "page_leave").reduce((sum, a) => sum + (a.num ?? 0), 0),
      seconds_first_to_last: Math.round((Date.parse(list[list.length - 1].at) - Date.parse(list[0].at)) / 1000),
      ended_cleanly: list.some((a) => a.event === "session_end") ? 1 : 0,
    };
  });
}

/** Syntax: groups by listing id. Logic: one row per home that appears anywhere: how many
 * visitors and sessions touched it, counts of each recorded action on it, and the persona
 * events (opened, saved, compared, seconds read) from the separate `events` table.
 * Connection: per_listing.csv. */
export function perListing(activity, personaEvents) {
  const out = new Map();
  const row = (id) => {
    if (!out.has(id)) out.set(id, { listing_id: id, visitors: new Set(), sessions: new Set(), actions: 0, clicks: 0, hovers: 0, outbound_clicks: 0, reviews_shown: 0, review_expands: 0, map_building_clicks: 0, opens: 0, saves: 0, unsaves: 0, compares: 0, dwell_seconds: 0 });
    return out.get(id);
  };
  const bump = { click: "clicks", hover: "hovers", outbound_click: "outbound_clicks", review_shown: "reviews_shown", review_expand: "review_expands", map_building_click: "map_building_clicks" };
  for (const a of activity) {
    if (!a.listing_id) continue;
    const r = row(a.listing_id);
    r.visitors.add(a.visitor_id);
    r.sessions.add(a.session_id);
    r.actions += 1;
    if (bump[a.event]) r[bump[a.event]] += 1;
  }
  const personaBump = { open: "opens", shortlist: "saves", unshortlist: "unsaves", compare: "compares" };
  for (const e of personaEvents) {
    if (!e.listing_id) continue;
    const r = row(e.listing_id);
    r.visitors.add(e.visitor_id);
    if (personaBump[e.type]) r[personaBump[e.type]] += 1;
    if (e.type === "dwell") r.dwell_seconds += e.seconds ?? 0;
  }
  return [...out.values()].map((r) => ({ ...r, visitors: r.visitors.size, sessions: r.sessions.size }));
}

/** The files the export writes: name, what one row is, and each column in plain words. */
export const FILES = [
  { name: "visitors.csv", row: "one browser (a random id, no name or email)", columns: { id: "the random id", account_id: "empty: there are no accounts yet", created_at: "first seen (UTC)", last_seen_at: "last seen by the persona or chat routes (UTC)" } },
  { name: "sessions.csv", row: "one visit in one tab", columns: { id: "the session's random id", visitor_id: "whose visit", account_id: "empty", started_at: "when the visit started, by the browser's clock (UTC)", received_at: "when the server first stored it", device: "phone, tablet or desktop", screen_w: "screen width, rounded to 10", screen_h: "screen height, rounded to 10", viewport_w: "window width, rounded to 50", viewport_h: "window height, rounded to 50", browser: "browser family and main version", referrer_host: "the site the visitor came from, host name only", landing_page: "the first page opened" } },
  { name: "activity.csv", row: "one recorded action, in order inside its session", columns: { session_id: "which visit", seq: "its number in the visit: 1, 2, 3 ...", visitor_id: "whose", account_id: "empty", event: "what happened (names are explained below)", at: "when, by the browser's clock (UTC)", received_at: "when the server stored it", page: "the page it happened on", page_seq: "1 for the first page opened in the visit, 2 for the next ...", listing_id: "the home, when the action is about one", area: "the neighbourhood, when known", target: "the named button, card, tab, link or section", value: "a short label, such as a filter's new setting or matched / no_match", num: "a number: seconds, percent scrolled, zoom or a length", extra: "a few more short labels and numbers, as JSON", search_text: "the address as typed, only for address_search (only with --with-text; otherwise search_text_length)" } },
  { name: "persona_events.csv", row: "one action that persona points are worked out from (a separate record from activity.csv)", columns: { id: "row number", visitor_id: "whose", account_id: "empty", type: "open, shortlist, unshortlist, compare, dwell, mapArea or hover", listing_id: "the home", area: "its neighbourhood", beds: "its bedrooms", rent: "its monthly rent", seconds: "seconds read, for dwell", at: "when, by the browser's clock", received_at: "when the server stored it" } },
  { name: "persona_snapshots.csv", row: "the visitor's stated answers each time they changed", columns: { id: "row number", visitor_id: "whose", account_id: "empty", persona_hash: "a short fingerprint of the answers", persona_json: "the answers as JSON; the visitor's own paragraph is included only with --with-text (otherwise paragraph_length)", created_at: "when it was saved" } },
  { name: "chat_messages.csv", row: "one chat message", columns: { id: "row number", visitor_id: "whose", account_id: "empty", conversation_id: "which chat", role: "user (the visitor) or assistant (NestQ)", text: "the message (only with --with-text; otherwise text_length)", created_at: "when", source: "'web' when the answer used a web search, else empty (brief 13 D)" } },
  { name: "reviews.csv", row: "one AI-written review that was saved", columns: { id: "row number", listing_id: "the home", persona_hash: "fingerprint of the answers it was written for", facts_hash: "fingerprint of the home's records at the time", model: "the AI model", text: "the review (written by NestQ, not typed by a visitor)", visitor_id: "who first asked for it", account_id: "empty", created_at: "when" } },
  { name: "per_session.csv", row: "one visit, summarised from activity.csv", columns: { session_id: "which visit", visitor_id: "whose", started_at: "when it started", device: "phone, tablet or desktop", browser: "browser family and main version", referrer_host: "where the visitor came from", actions: "recorded actions in the visit", page_views: "pages opened", page_order: "the pages in the order they were opened", landing_page: "the first page", exit_page: "the page of the last recorded action", seconds_visible: "seconds the pages were on screen (sum of page_leave)", seconds_first_to_last: "seconds from the first to the last action", ended_cleanly: "1 when the tab's closing was recorded, 0 when the visit just stops" } },
  { name: "per_listing.csv", row: "one home, summarised from activity.csv and persona_events.csv", columns: { listing_id: "the home", visitors: "different visitors", sessions: "different visits with a recorded action on it", actions: "recorded actions about it", clicks: "named clicks", hovers: "pointer rests of a second or more", outbound_clicks: "clicks to Zillow, Street View or the original ad", reviews_shown: "times its review was shown", review_expands: "times the review's records were opened", map_building_clicks: "clicks on its building on the map", opens: "times opened (persona events)", saves: "times saved", unsaves: "times removed", compares: "times added to Compare", dwell_seconds: "seconds read (persona events)" } },
];

/** Syntax: returns Markdown text. Logic: says when and from where the export was made, whether
 * typed text is in it, what each file and column means and what every event name means.
 * Connection: written as README.md beside the CSVs. */
export function readme({ when, database, withText, counts }) {
  const lines = [
    "# NestQ activity export",
    "",
    "Made " + when + " from the " + database + " database. Times are UTC.",
    "",
    withText
      ? "**This export contains what visitors typed** (chat messages, their own words in the survey, addresses they searched). Keep it private and do not put it in the repository."
      : "Typed text is left out: chat messages, the visitor's own words in the survey and searched addresses are replaced by their length. Run the export again with `--with-text` to include them.",
    "",
    "Visitors are random ids. There are no names, emails, network addresses or locations in these files.",
    "",
  ];
  for (const file of FILES) {
    lines.push("## " + file.name + (counts?.[file.name] !== undefined ? " (" + counts[file.name] + " rows)" : ""), "", "One row is " + file.row + ".", "");
    for (const [column, text] of Object.entries(file.columns)) lines.push("- `" + column + "`: " + text);
    lines.push("");
  }
  lines.push("## Event names in activity.csv", "");
  for (const e of ACTIVITY_EVENTS) lines.push("- `" + e.name + "` (" + e.group + "): " + e.text);
  lines.push("", "Not every event is recorded yet: page_view, page_leave, tab_hidden, tab_shown and session_end are recorded from the first release; the others arrive as each page is wired up.", "");
  return lines.join("\n");
}
