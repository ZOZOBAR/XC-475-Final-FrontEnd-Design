#!/usr/bin/env node
import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { parseArgs } from "node:util";
import { FILES, hideParagraph, hideText, perListing, perSession, readme, toCsv } from "./lib/export-activity.mjs";

/**
 * @summary Exports everything recorded about visitors to CSV files, with a README beside them.
 * Syntax: `parseArgs` reads the flags; `execFileSync("node_modules/.bin/wrangler", [...])` runs
 *   this repo's wrangler without a shell; `--json` makes it print rows as JSON. Run from the
 *   repo root with Node 24.
 * Logic: read-only: it runs SELECT statements and nothing else. Each table is read in pages of
 *   2,000 rows in key order, so a big table never comes back in one reply. Seven tables are
 *   written as they are, two summaries are worked out from them (per visit and per home), and
 *   README.md explains every file and column. Typed text (chat messages, the visitor's own
 *   words, searched addresses) is LEFT OUT unless `--with-text` is given.
 *     node scripts/export-activity.mjs --remote
 *     node scripts/export-activity.mjs --remote --with-text --out exports/demo-day
 *   The output folder is under exports/, which is git-ignored: an export must not be committed.
 * Connection: tables in backend/d1/migrations/0002 to 0005; the CSV and README code is in
 *   scripts/lib/export-activity.mjs; described in docs/backend.md "Activity recording".
 */
const { values } = parseArgs({ options: { local: { type: "boolean", default: false }, remote: { type: "boolean", default: false }, "with-text": { type: "boolean", default: false }, out: { type: "string" } } });
function stop(message) {
  console.error(message);
  process.exit(1);
}
if (values.local === values.remote) stop("Say which database: --local or --remote (exactly one).");
const when = new Date().toISOString();
const out = values.out ?? "exports/" + when.slice(0, 16).replace(/[:T]/g, "-");
if (!/^exports\/[A-Za-z0-9._-]+$/.test(out) || out.includes("..")) stop("--out must be a folder directly under exports/ (which is git-ignored), for example exports/demo-day.");
const withText = values["with-text"];

/* Syntax: one SELECT through wrangler; returns the rows. Logic: a failed command prints
   wrangler's own message (for example "no such table" before migration 0005 is applied) and
   stops, with nothing written yet. Connection: `wrangler d1 execute nestq`. */
function query(sql) {
  try {
    const text = execFileSync("node_modules/.bin/wrangler", ["d1", "execute", "nestq", values.remote ? "--remote" : "--local", "--json", "--command", sql], { encoding: "utf8", stdio: ["ignore", "pipe", "inherit"], maxBuffer: 256 * 1024 * 1024 });
    return JSON.parse(text)[0]?.results ?? [];
  } catch (error) {
    let text = error.message;
    try {
      text = JSON.parse(error.stdout).error.text;
    } catch {
      /* keep the plain message */
    }
    stop("wrangler could not read the database: " + text);
  }
}
/* Syntax: LIMIT and OFFSET in key order. Logic: read 2,000 rows at a time until a page comes
   back short, so no single reply is large. Connection: every table below. */
function readAll(table, order) {
  const rows = [];
  for (let offset = 0; ; offset += 2000) {
    const page = query("SELECT * FROM " + table + " ORDER BY " + order + " LIMIT 2000 OFFSET " + offset);
    rows.push(...page);
    if (page.length < 2000) return rows;
  }
}

const visitors = readAll("visitors", "id");
const sessions = readAll("sessions", "id");
const activity = readAll("activity", "session_id, seq");
const personaEvents = readAll("events", "id");
const snapshots = readAll("persona_snapshots", "id");
const chat = readAll("chat_messages", "id");
const reviews = readAll("reviews", "id");

const data = {
  "visitors.csv": visitors,
  "sessions.csv": sessions,
  "activity.csv": hideText(activity, "search_text", withText),
  "persona_events.csv": personaEvents,
  "persona_snapshots.csv": hideParagraph(snapshots, withText),
  "chat_messages.csv": hideText(chat, "text", withText),
  "reviews.csv": reviews,
  "per_session.csv": perSession(sessions, activity),
  "per_listing.csv": perListing(activity, personaEvents),
};
mkdirSync(out, { recursive: true });
const counts = {};
for (const file of FILES) {
  const rows = data[file.name];
  // The columns are the documented ones; a hidden text column is written as its length.
  const hidden = { "activity.csv": "search_text", "chat_messages.csv": "text" }[file.name];
  const columns = Object.keys(file.columns).map((c) => (!withText && c === hidden ? c + "_length" : c));
  writeFileSync(out + "/" + file.name, toCsv(rows, columns));
  counts[file.name] = rows.length;
  console.log(file.name.padEnd(24) + String(rows.length).padStart(8) + " rows");
}
writeFileSync(out + "/README.md", readme({ when, database: values.remote ? "live (remote)" : "local", withText, counts }));
console.log("\nWritten to " + out + "/ with a README.md." + (withText ? " This export contains typed text: keep it private." : " Typed text was left out (use --with-text to include it)."));
